"""The Workshop — models fetched and forged without leaving the chamber.

Centralizes model acquisition so the Studio never sends you to a
terminal or a browser: a curated GGUF catalog (plus arbitrary URLs)
downloaded straight into the llama.cpp models directory, and Ollama
management — list what the daemon holds, pull new models — proxied
through the daemon's own API. Every transfer reports live progress
through a shared registry the UI polls.
"""

from __future__ import annotations

import json
import threading
import urllib.request
import uuid
from pathlib import Path
from typing import Any

# Live transfers, keyed by download id. Entries are plain dicts the UI
# can render directly: {kind, label, status, done, total, error, path}.
_DOWNLOADS: dict[str, dict[str, Any]] = {}

CATALOG: list[dict[str, Any]] = [
    {
        "label": "Qwen2.5 1.5B Instruct",
        "filename": "qwen2.5-1.5b-instruct-q4_k_m.gguf",
        "url": "https://huggingface.co/bartowski/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/Qwen2.5-1.5B-Instruct-Q4_K_M.gguf",
        "size_gb": 1.0,
        "notes": "tiny scout — fast drafts, weak spell-calling",
    },
    {
        "label": "Qwen2.5 3B Instruct",
        "filename": "qwen2.5-3b-instruct-q4_k_m.gguf",
        "url": "https://huggingface.co/bartowski/Qwen2.5-3B-Instruct-GGUF/resolve/main/Qwen2.5-3B-Instruct-Q4_K_M.gguf",
        "size_gb": 1.9,
        "notes": "balanced familiar — decent tools, quick",
    },
    {
        "label": "Qwen2.5 7B Instruct",
        "filename": "qwen2.5-7b-instruct-q4_k_m.gguf",
        "url": "https://huggingface.co/bartowski/Qwen2.5-7B-Instruct-GGUF/resolve/main/Qwen2.5-7B-Instruct-Q4_K_M.gguf",
        "size_gb": 4.7,
        "notes": "the workhorse — solid spell-calling",
    },
    {
        "label": "Llama 3.2 3B Instruct",
        "filename": "llama-3.2-3b-instruct-q4_k_m.gguf",
        "url": "https://huggingface.co/bartowski/Llama-3.2-3B-Instruct-GGUF/resolve/main/Llama-3.2-3B-Instruct-Q4_K_M.gguf",
        "size_gb": 2.0,
        "notes": "meta's small talker",
    },
    {
        "label": "Qwen2.5 14B Instruct",
        "filename": "qwen2.5-14b-instruct-q4_k_m.gguf",
        "url": "https://huggingface.co/bartowski/Qwen2.5-14B-Instruct-GGUF/resolve/main/Qwen2.5-14B-Instruct-Q4_K_M.gguf",
        "size_gb": 9.0,
        "notes": "the heavyweight — needs ~10GB VRAM at -ngl 99",
    },
]


def list_downloads() -> list[dict[str, Any]]:
    return [{"id": key, **value} for key, value in _DOWNLOADS.items()]


def dismiss(download_id: str) -> None:
    """Drop a finished (or failed) transfer from the registry."""
    entry = _DOWNLOADS.get(download_id)
    if entry and entry["status"] != "downloading":
        _DOWNLOADS.pop(download_id, None)


def _register(kind: str, label: str) -> str:
    download_id = uuid.uuid4().hex[:8]
    _DOWNLOADS[download_id] = {
        "kind": kind, "label": label, "status": "downloading",
        "done": 0, "total": 0, "error": None, "path": None,
    }
    return download_id


def start_gguf_download(url: str, filename: str, dest_dir: Path) -> str:
    """Stream one GGUF from `url` into `dest_dir`, with live progress."""
    dest_dir.mkdir(parents=True, exist_ok=True)
    target = dest_dir / filename
    download_id = _register("gguf", filename)
    entry = _DOWNLOADS[download_id]

    def work() -> None:
        part = target.with_suffix(target.suffix + ".part")
        try:
            request = urllib.request.Request(
                url, headers={"User-Agent": "sanctum-studio"}
            )
            with urllib.request.urlopen(request, timeout=60) as response:
                entry["total"] = int(response.headers.get("Content-Length") or 0)
                with open(part, "wb") as sink:
                    while True:
                        chunk = response.read(1 << 20)
                        if not chunk:
                            break
                        sink.write(chunk)
                        entry["done"] += len(chunk)
            part.replace(target)
            entry["status"] = "done"
            entry["path"] = str(target)
        except Exception as error:
            entry["status"] = "failed"
            entry["error"] = f"{type(error).__name__}: {error}"
            part.unlink(missing_ok=True)

    threading.Thread(target=work, daemon=True).start()
    return download_id


def start_ollama_pull(base_url: str, model: str) -> str:
    """Ask the Ollama daemon to pull `model`, relaying its progress."""
    download_id = _register("ollama", model)
    entry = _DOWNLOADS[download_id]

    def work() -> None:
        try:
            request = urllib.request.Request(
                base_url.rstrip("/") + "/api/pull",
                data=json.dumps({"model": model}).encode(),
                headers={"Content-Type": "application/json"},
            )
            with urllib.request.urlopen(request, timeout=30) as response:
                for raw in response:
                    line = raw.decode("utf-8", errors="replace").strip()
                    if not line:
                        continue
                    event = json.loads(line)
                    if event.get("total"):
                        entry["total"] = event["total"]
                        entry["done"] = event.get("completed", 0)
                    if event.get("error"):
                        raise RuntimeError(event["error"])
                    if event.get("status") == "success":
                        entry["status"] = "done"
            if entry["status"] != "done":
                entry["status"] = "done"
        except Exception as error:
            entry["status"] = "failed"
            entry["error"] = f"{type(error).__name__}: {error}"

    threading.Thread(target=work, daemon=True).start()
    return download_id
