"""Oracle providers, managed from the UI — plug and play, no terminal.

A provider is a saved connection to an inference backend. Three kinds:

- ``openai``   — any OpenAI-compatible ``/v1`` endpoint (llama-server,
                 vLLM, LM Studio, Ollama's ``/v1``…): base_url + api_key.
- ``ollama``   — a native Ollama daemon: base_url (default
                 ``http://127.0.0.1:11434``).
- ``llamacpp`` — a local ``llama-server`` binary + GGUF file the Studio
                 launches and stops itself (subprocess, log under the
                 data directory). No terminal required.

Configs live in ``data/providers.json``; api_keys stay on disk locally,
never leave the machine. ``test()`` pings the backend and returns its
model list, so the UI can show live status and let the user pick an
arcana without typing it.
"""

from __future__ import annotations

import json
import subprocess
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path
from typing import Any

# Live llama-server processes, keyed by provider id (per Studio process).
_PROCESSES: dict[str, subprocess.Popen] = {}

KINDS = ("openai", "ollama", "llamacpp")


def _http_json(url: str, headers: dict[str, str] | None = None, timeout: float = 6.0):
    request = urllib.request.Request(url, headers=headers or {})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.loads(response.read().decode("utf-8", errors="replace"))


class Providers:
    """The registry of inference backends the Studio can consult."""

    def __init__(self, path: Path) -> None:
        self._path = path
        path.parent.mkdir(parents=True, exist_ok=True)

    # ------------------------------------------------------------ store
    def _read(self) -> list[dict[str, Any]]:
        if not self._path.is_file():
            return []
        try:
            return json.loads(self._path.read_text(encoding="utf-8"))
        except ValueError:
            return []

    def _write(self, items: list[dict[str, Any]]) -> None:
        self._path.write_text(
            json.dumps(items, indent=2, ensure_ascii=False), encoding="utf-8"
        )

    def list(self) -> list[dict[str, Any]]:
        return self._read()

    def get(self, provider_id: str) -> dict[str, Any] | None:
        return next(
            (item for item in self._read() if item["id"] == provider_id), None
        )

    def save(self, config: dict[str, Any]) -> dict[str, Any]:
        """Insert or update a provider config (validated, id minted)."""
        kind = config.get("kind")
        if kind not in KINDS:
            raise ValueError(f"kind must be one of {', '.join(KINDS)}")
        if not config.get("name", "").strip():
            raise ValueError("the provider needs a name")
        if kind == "llamacpp":
            for field in ("server_path", "model_path"):
                if not config.get(field, "").strip():
                    raise ValueError(f"llamacpp providers need {field}")
        item = {
            "id": config.get("id") or uuid.uuid4().hex[:8],
            "kind": kind,
            "name": config["name"].strip(),
            "base_url": (config.get("base_url") or "").strip(),
            "api_key": (config.get("api_key") or "").strip(),
            "arcana": (config.get("arcana") or "").strip(),
            "server_path": (config.get("server_path") or "").strip(),
            "model_path": (config.get("model_path") or "").strip(),
            "port": int(config.get("port") or 8080),
            "ngl": int(config.get("ngl") or 99),
            "ctx": int(config.get("ctx") or 4096),
        }
        if kind == "ollama" and not item["base_url"]:
            item["base_url"] = "http://127.0.0.1:11434"
        items = [existing for existing in self._read() if existing["id"] != item["id"]]
        items.append(item)
        self._write(items)
        return item

    def delete(self, provider_id: str) -> bool:
        self.stop(provider_id)
        items = self._read()
        remaining = [item for item in items if item["id"] != provider_id]
        self._write(remaining)
        return len(remaining) < len(items)

    # ------------------------------------------------------- inference url
    def endpoint(self, item: dict[str, Any]) -> str:
        """The OpenAI-compatible base URL this provider answers at."""
        if item["kind"] == "llamacpp":
            return f"http://127.0.0.1:{item['port']}/v1"
        if item["kind"] == "ollama":
            return item["base_url"].rstrip("/") + "/v1"
        return item["base_url"].rstrip("/")

    # ------------------------------------------------------------- test
    def test(self, provider_id: str) -> dict[str, Any]:
        """Ping the backend; return reachability, latency and its models."""
        item = self.get(provider_id)
        if item is None:
            return {"ok": False, "error": f"unknown provider '{provider_id}'"}
        started = time.time()
        try:
            if item["kind"] == "ollama":
                data = _http_json(item["base_url"].rstrip("/") + "/api/tags")
                models = [m["name"] for m in data.get("models", [])]
            else:
                headers = (
                    {"Authorization": f"Bearer {item['api_key']}"}
                    if item.get("api_key")
                    else {}
                )
                data = _http_json(self.endpoint(item) + "/models", headers)
                models = [m.get("id", "?") for m in data.get("data", [])]
        except urllib.error.URLError as error:
            return {
                "ok": False,
                "error": f"unreachable: {getattr(error, 'reason', error)}",
                "running": self._running(provider_id),
            }
        except Exception as error:
            return {"ok": False, "error": f"{type(error).__name__}: {error}"}
        return {
            "ok": True,
            "models": models,
            "latency_ms": round((time.time() - started) * 1000),
            "running": self._running(provider_id),
        }

    # ------------------------------------------------- llama.cpp process
    def _running(self, provider_id: str) -> bool:
        process = _PROCESSES.get(provider_id)
        return process is not None and process.poll() is None

    def start(self, provider_id: str, log_dir: Path) -> dict[str, Any]:
        """Launch llama-server for this provider (idempotent)."""
        item = self.get(provider_id)
        if item is None or item["kind"] != "llamacpp":
            return {"ok": False, "error": "only llamacpp providers can be started"}
        if self._running(provider_id):
            return {"ok": True, "already": True}
        server = Path(item["server_path"])
        model = Path(item["model_path"])
        if not server.is_file():
            return {"ok": False, "error": f"llama-server not found at {server}"}
        if not model.is_file():
            return {"ok": False, "error": f"GGUF not found at {model}"}
        log_dir.mkdir(parents=True, exist_ok=True)
        log_path = log_dir / f"{provider_id}.log"
        command = [
            str(server), "-m", str(model),
            "--port", str(item["port"]), "--host", "127.0.0.1",
            "-ngl", str(item["ngl"]), "-c", str(item["ctx"]),
            "--jinja",  # native tool-calling grammar when the template allows
        ]
        log_file = open(log_path, "ab")  # noqa: SIM115 — lives with the process
        _PROCESSES[provider_id] = subprocess.Popen(
            command, stdout=log_file, stderr=subprocess.STDOUT
        )
        return {"ok": True, "pid": _PROCESSES[provider_id].pid, "log": str(log_path)}

    def stop(self, provider_id: str) -> dict[str, Any]:
        process = _PROCESSES.pop(provider_id, None)
        if process is None or process.poll() is not None:
            return {"ok": True, "already": True}
        process.terminate()
        try:
            process.wait(timeout=8)
        except subprocess.TimeoutExpired:
            process.kill()
        return {"ok": True}

    def status(self, provider_id: str) -> dict[str, Any]:
        return {"running": self._running(provider_id)}
