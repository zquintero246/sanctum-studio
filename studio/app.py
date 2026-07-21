"""Sanctum Studio — a local-first visual chamber for the engine.

Flask backend: serves the canvas UI, validates and runs ritual specs
(see ``interpreter``), streams each run's Omens to the browser over
Server-Sent Events, and keeps a local chronicle of every invocation
(SQLite, see ``history``) plus a rituals library and per-run traces
rendered with the engine's own viewer. Everything stays on your machine —
no accounts, no telemetry, no external requests.

Run it::

    python -m studio.app                 # http://127.0.0.1:7457
    SANCTUM_STUDIO_GRIMOIRE=path ...     # where Spells are loaded from
    SANCTUM_STUDIO_DATA=path ...         # history/traces/library location
"""

from __future__ import annotations

import asyncio
import dataclasses
import json
import os
import queue
import re
import threading
import uuid
from pathlib import Path
from typing import Any

from flask import Flask, Response, jsonify, request, send_from_directory
from sanctum import Interrupt, Tome
from sanctum.omens.tracing import TraceRecorder, render_trace
from sanctum.oracle import Oracle, ScriptedOracle

from studio import triggers as triggers_module
from studio import workshop
from studio.history import History
from studio.interpreter import build_rite, validate_spec
from studio.providers import Providers
from studio.triggers import Triggers

ROOT = Path(__file__).resolve().parents[1]
STATIC = ROOT / "static"
EXAMPLES = ROOT / "examples"
DATA = Path(os.environ.get("SANCTUM_STUDIO_DATA", ROOT / "data"))
TRACES = DATA / "traces"
RITUALS = DATA / "rituals"

app = Flask(__name__, static_folder=None)

# One queue of serialized Omens per active run, keyed by run_id.
_RUNS: dict[str, queue.Queue] = {}
_HISTORY: History | None = None
_PROVIDERS: Providers | None = None
_CONSOLE_CWD: dict[str, str] = {"cwd": str(ROOT)}


def _history() -> History:
    global _HISTORY
    if _HISTORY is None:
        _HISTORY = History(DATA / "history.sqlite3")
    return _HISTORY


def _providers() -> Providers:
    global _PROVIDERS
    if _PROVIDERS is None:
        _PROVIDERS = Providers(DATA / "providers.json")
    return _PROVIDERS


_TRIGGERS: Triggers | None = None


def _triggers() -> Triggers:
    global _TRIGGERS
    if _TRIGGERS is None:
        _TRIGGERS = Triggers(DATA / "triggers.json")
    return _TRIGGERS


def _library_spec(file_name: str) -> dict[str, Any] | None:
    target = RITUALS / file_name
    if target.parent != RITUALS or not target.is_file():
        return None
    try:
        return json.loads(target.read_text(encoding="utf-8"))
    except ValueError:
        return None


def _fire_trigger(item: dict[str, Any]) -> None:
    spec = _library_spec(item["ritual"])
    if spec is not None:
        _start_run(spec, dict(item.get("input") or {}), dict(item.get("oracle") or {}))


# --------------------------------------------------------------- helpers
def _find_grimoire() -> Path | None:
    """The Tome directory: env var first, then a sibling AgentGrimoire."""
    configured = os.environ.get("SANCTUM_STUDIO_GRIMOIRE")
    if configured:
        return Path(configured)
    sibling = ROOT.parent / "AgentGrimoire"
    return sibling if sibling.is_dir() else None


def _load_tome() -> Tome:
    path = _find_grimoire()
    if path is None or not path.is_dir():
        return Tome()
    return Tome.load_from_directory(path)


def _build_oracle(config: dict[str, Any]) -> Oracle:
    kind = config.get("kind", "scripted")
    if kind == "scripted":
        # A script line ">>cast <spell> {json args}" becomes a native
        # spell call — deterministic ReAct demos without a real model.
        from sanctum.oracle import OracleResponse, SpellCall

        entries: list[Any] = []
        for raw in config.get("script", []):
            line = str(raw).strip()
            if not line:
                continue
            if line.startswith(">>cast "):
                spell_name, _, arg_text = line[7:].strip().partition(" ")
                try:
                    arguments = json.loads(arg_text) if arg_text.strip() else {}
                except ValueError:
                    arguments = {"__malformed_json__": arg_text}
                entries.append(
                    OracleResponse(
                        text="",
                        spell_calls=[
                            SpellCall(spell=spell_name, arguments=arguments)
                        ],
                    )
                )
            else:
                entries.append(line)
        return ScriptedOracle(script=entries or ["(the scripted oracle has no responses configured)"])
    if kind == "provider":
        item = _providers().get(config.get("id", ""))
        if item is None:
            raise ValueError(f"unknown provider '{config.get('id')}'")
        from sanctum.oracle.openai_compat import OpenAICompatibleOracle

        return OpenAICompatibleOracle(
            arcana=config.get("arcana") or item.get("arcana") or "local-model",
            base_url=_providers().endpoint(item),
            api_key=item.get("api_key") or None,
            timeout=float(config.get("timeout", 120.0)),
        )
    if kind == "openai":
        from sanctum.oracle.openai_compat import OpenAICompatibleOracle

        return OpenAICompatibleOracle(
            arcana=config.get("arcana", "local-model"),
            base_url=config.get("base_url", "http://127.0.0.1:8080/v1"),
            api_key=config.get("api_key") or None,
            timeout=float(config.get("timeout", 120.0)),
        )
    raise ValueError(
        f"unknown oracle kind '{kind}'; use 'scripted', 'openai' or 'provider'"
    )


def _serialize(omen: Any) -> dict[str, Any]:
    payload = dataclasses.asdict(omen)
    payload["type"] = type(omen).__name__
    inner = getattr(omen, "omen", None)
    if dataclasses.is_dataclass(inner):  # CircleEchoed keeps the inner type
        payload["omen"]["type"] = type(inner).__name__
    return payload


def _slug(name: str) -> str:
    """A filesystem-safe name for a library ritual."""
    cleaned = re.sub(r"[^a-z0-9_-]+", "-", (name or "untitled").lower()).strip("-")
    return cleaned or "untitled"


def _run_codex():
    """The per-run Seal store (one SQLite file, run_id = invocation_id)."""
    from sanctum.codex import SqliteCodex

    DATA.mkdir(parents=True, exist_ok=True)
    return SqliteCodex(DATA / "codices.sqlite3")


def _start_run(
    spec: dict,
    initial: dict | None,
    oracle_cfg: dict,
    *,
    run_id: str | None = None,
    updates: dict | None = None,
    seal_id: str | None = None,
    previous_omens: list | None = None,
) -> str:
    """Launch (or resume, when `initial` is None) one invocation thread."""
    resuming = initial is None
    run_id = run_id or uuid.uuid4().hex[:12]
    events: queue.Queue = queue.Queue()
    _RUNS[run_id] = events
    TRACES.mkdir(parents=True, exist_ok=True)
    trace_path = TRACES / f"{run_id}.json"
    if resuming:
        _history().mark_running(run_id)
    else:
        _history().record_start(
            run_id,
            spec.get("name", "untitled-ritual"),
            spec,
            oracle_cfg.get("kind", "scripted"),
        )

    def work() -> None:
        recorded: list[dict[str, Any]] = list(previous_omens or [])
        state: dict[str, Any] = {"supersteps": 0, "result": None}
        recorder = TraceRecorder(trace_path)

        def push(payload: dict[str, Any]) -> None:
            recorded.append(payload)
            events.put(payload)

        async def main() -> None:
            oracle = _build_oracle(oracle_cfg)
            rite = build_rite(
                spec, oracle, _load_tome(),
                codex=_run_codex(), extra_wards=[recorder],
            )
            stream = rite.astream(
                None if resuming else initial,
                invocation_id=run_id,
                updates=(updates or None) if resuming else None,
                seal_id=seal_id,
                mode={"omens", "values", "tokens"},
            )
            async for omen in stream:
                payload = _serialize(omen)
                if payload["type"] == "SuperstepCompleted":
                    state["supersteps"] = payload.get("superstep", 0)
                if payload["type"] == "RiteManifested":
                    state["result"] = payload.get("aether")
                push(payload)

        try:
            asyncio.run(main())
            _history().record_end(
                run_id,
                status="manifested",
                supersteps=state["supersteps"],
                omens=recorded,
                result=state["result"],
                trace_path=str(trace_path) if trace_path.exists() else None,
            )
        except Interrupt as pause:
            recorder.flush()
            push(
                {
                    "type": "RunInterrupted",
                    "sigil": pause.sigil,
                    "reason": str(pause.reason or ""),
                }
            )
            _history().record_end(
                run_id,
                status="interrupted",
                supersteps=state["supersteps"],
                omens=recorded,
                error=str(pause.reason or ""),
                trace_path=str(trace_path) if trace_path.exists() else None,
            )
        except Exception as error:  # surfaced to the UI, never swallowed
            recorder.flush()
            push(
                {
                    "type": "RunFailed",
                    "error": type(error).__name__,
                    "message": str(error),
                }
            )
            _history().record_end(
                run_id,
                status="failed",
                supersteps=state["supersteps"],
                omens=recorded,
                error=f"{type(error).__name__}: {error}",
                trace_path=str(trace_path) if trace_path.exists() else None,
            )
        finally:
            events.put(None)  # sentinel: stream is over

    threading.Thread(target=work, daemon=True).start()
    return run_id


# ---------------------------------------------------------------- routes
@app.get("/")
def index() -> Response:
    return send_from_directory(STATIC, "index.html")


@app.get("/static/<path:name>")
def static_files(name: str) -> Response:
    return send_from_directory(STATIC, name)


@app.get("/api/spells")
def spells() -> Response:
    grimoire = _find_grimoire()
    return jsonify(
        {
            "grimoire": str(grimoire) if grimoire else None,
            "spells": [spell.schema() for spell in _load_tome()],
        }
    )


@app.get("/api/examples")
def examples() -> Response:
    out = []
    for path in sorted(EXAMPLES.glob("*.json")):
        spec = json.loads(path.read_text(encoding="utf-8"))
        out.append({"file": path.name, "name": spec.get("name", path.stem), "spec": spec})
    return jsonify(out)


@app.get("/api/rituals")
def rituals_list() -> Response:
    RITUALS.mkdir(parents=True, exist_ok=True)
    out = []
    for path in sorted(RITUALS.glob("*.json")):
        try:
            spec = json.loads(path.read_text(encoding="utf-8"))
        except ValueError:
            continue
        out.append(
            {
                "file": path.name,
                "name": spec.get("name", path.stem),
                "sigils": len(spec.get("sigils", [])),
                "saved": path.stat().st_mtime,
                "spec": spec,
            }
        )
    out.sort(key=lambda item: item["saved"], reverse=True)
    return jsonify(out)


@app.post("/api/rituals")
def rituals_save() -> Response:
    body = request.get_json(force=True)
    spec = body.get("spec", {})
    RITUALS.mkdir(parents=True, exist_ok=True)
    file_name = f"{_slug(spec.get('name', 'untitled'))}.json"
    (RITUALS / file_name).write_text(
        json.dumps(spec, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    return jsonify({"ok": True, "file": file_name})


@app.delete("/api/rituals/<name>")
def rituals_delete(name: str) -> Response:
    target = RITUALS / name
    if target.parent != RITUALS or not target.is_file():
        return jsonify({"error": f"unknown ritual '{name}'"}), 404
    target.unlink()
    return jsonify({"ok": True})


@app.get("/api/runs")
def runs_list() -> Response:
    return jsonify(_history().list_runs(limit=100))


@app.get("/api/runs/<run_id>")
def runs_get(run_id: str) -> Response:
    record = _history().get_run(run_id)
    if record is None:
        return jsonify({"error": f"unknown run '{run_id}'"}), 404
    return jsonify(record)


@app.delete("/api/runs/<run_id>")
def runs_delete(run_id: str) -> Response:
    record = _history().get_run(run_id)
    if record is None:
        return jsonify({"error": f"unknown run '{run_id}'"}), 404
    if record.get("trace_path"):
        trace = Path(record["trace_path"])
        for artifact in (trace, trace.with_suffix(".html")):
            if artifact.is_file():
                artifact.unlink()
    _history().delete_run(run_id)
    return jsonify({"ok": True})


@app.post("/api/runs/<run_id>/resume")
def runs_resume(run_id: str) -> Response:
    """Resume an interrupted run (optionally time-traveling from a Seal)."""
    record = _history().get_run(run_id)
    if record is None:
        return jsonify({"error": f"unknown run '{run_id}'"}), 404
    if record["status"] == "running":
        return jsonify({"error": "run is still in progress"}), 409
    body = request.get_json(force=True, silent=True) or {}
    _start_run(
        record["spec"],
        None,
        body.get("oracle") or {"kind": "scripted", "script": []},
        run_id=run_id,
        updates=body.get("updates") or {},
        seal_id=body.get("seal_id"),
        previous_omens=record.get("omens") or [],
    )
    return jsonify({"ok": True, "run_id": run_id})


@app.get("/api/runs/<run_id>/seals")
def runs_seals(run_id: str) -> Response:
    """The run's Seal history — the raw material of time-travel."""
    import asyncio as _asyncio

    async def load():
        return await _run_codex().list(run_id)

    seals = _asyncio.run(load())
    return jsonify(
        [
            {
                "seal_id": seal.seal_id,
                "superstep": seal.superstep,
                "timestamp": seal.timestamp,
                "frontier": list(seal.frontier),
                "interrupted": bool(seal.metadata.get("interrupted")),
                "sigil": seal.metadata.get("sigil"),
                "reason": seal.metadata.get("reason"),
                "aether": seal.aether,
            }
            for seal in seals
        ]
    )


@app.get("/api/trace/<run_id>")
def trace(run_id: str) -> Response:
    record = _history().get_run(run_id)
    if record is None or not record.get("trace_path"):
        return jsonify({"error": f"no trace recorded for run '{run_id}'"}), 404
    trace_path = Path(record["trace_path"])
    if not trace_path.is_file():
        return jsonify({"error": f"trace file for '{run_id}' is gone"}), 404
    html_path = trace_path.with_suffix(".html")
    if not html_path.is_file():
        render_trace(trace_path, html_path)
    return Response(html_path.read_text(encoding="utf-8"), mimetype="text/html")


@app.get("/api/stats")
def stats() -> Response:
    RITUALS.mkdir(parents=True, exist_ok=True)
    return jsonify(
        {
            **_history().stats(),
            "rituals": len(list(RITUALS.glob("*.json"))),
            "spells": len(list(_load_tome())),
            "grimoire": str(_find_grimoire() or ""),
        }
    )


@app.get("/api/providers")
def providers_list() -> Response:
    out = []
    for item in _providers().list():
        entry = {**item, "running": _providers().status(item["id"])["running"]}
        entry["api_key"] = bool(entry.get("api_key"))  # never echo secrets
        out.append(entry)
    return jsonify(out)


@app.post("/api/providers")
def providers_save() -> Response:
    body = request.get_json(force=True)
    try:
        item = _providers().save(body or {})
    except ValueError as error:
        return jsonify({"ok": False, "error": str(error)}), 400
    if item["kind"] == "llamacpp":
        # Remember the toolchain so the workshop's one-click bind keeps
        # working even after every provider is deleted.
        _save_settings(server_path=item["server_path"])
    return jsonify({"ok": True, "id": item["id"]})


@app.delete("/api/providers/<provider_id>")
def providers_delete(provider_id: str) -> Response:
    return jsonify({"ok": _providers().delete(provider_id)})


@app.post("/api/providers/<provider_id>/test")
def providers_test(provider_id: str) -> Response:
    return jsonify(_providers().test(provider_id))


@app.post("/api/providers/<provider_id>/start")
def providers_start(provider_id: str) -> Response:
    return jsonify(_providers().start(provider_id, DATA / "providers"))


@app.post("/api/providers/<provider_id>/stop")
def providers_stop(provider_id: str) -> Response:
    return jsonify(_providers().stop(provider_id))


def _settings() -> dict[str, Any]:
    settings = DATA / "settings.json"
    if settings.is_file():
        try:
            return json.loads(settings.read_text(encoding="utf-8"))
        except ValueError:
            return {}
    return {}


def _save_settings(**updates: Any) -> None:
    DATA.mkdir(parents=True, exist_ok=True)
    merged = {**_settings(), **updates}
    (DATA / "settings.json").write_text(
        json.dumps(merged, indent=2), encoding="utf-8"
    )


def _models_dir() -> Path:
    """Where GGUFs live: saved setting, else inferred — then PINNED.

    The first successful inference is persisted to settings.json, so the
    directory never silently changes when providers are deleted (that
    once sent a 9GB download to the fallback directory).
    """
    saved = _settings().get("models_dir")
    if saved:
        return Path(saved)
    for item in _providers().list():
        if item["kind"] == "llamacpp" and item.get("model_path"):
            inferred = Path(item["model_path"]).parent
            _save_settings(models_dir=str(inferred))
            return inferred
    return DATA / "models"


def _ollama_url() -> str:
    for item in _providers().list():
        if item["kind"] == "ollama":
            return item["base_url"]
    return "http://127.0.0.1:11434"


@app.get("/api/workshop")
def workshop_state() -> Response:
    models_dir = _models_dir()
    ggufs = sorted(
        ({"filename": p.name, "size_gb": round(p.stat().st_size / 1e9, 2)}
         for p in models_dir.glob("*.gguf")
         if p.stat().st_size >= 100e6),  # skip vocab/test stubs
        key=lambda item: item["filename"],
    ) if models_dir.is_dir() else []
    ollama = {"base_url": _ollama_url(), "models": None, "error": None}
    try:
        import urllib.request as _url

        with _url.urlopen(ollama["base_url"].rstrip("/") + "/api/tags", timeout=4) as r:
            ollama["models"] = [m["name"] for m in json.loads(r.read()).get("models", [])]
    except Exception as error:
        ollama["error"] = f"{type(error).__name__}"
    return jsonify(
        {
            "catalog": workshop.CATALOG,
            "downloads": workshop.list_downloads(),
            "models_dir": str(models_dir),
            "ggufs": ggufs,
            "ollama": ollama,
        }
    )


@app.post("/api/workshop/dir")
def workshop_dir() -> Response:
    body = request.get_json(force=True)
    target = (body.get("models_dir") or "").strip()
    if not target:
        return jsonify({"ok": False, "error": "models_dir is required"}), 400
    _save_settings(models_dir=target)
    return jsonify({"ok": True})


@app.post("/api/workshop/gguf")
def workshop_gguf() -> Response:
    body = request.get_json(force=True)
    url = (body.get("url") or "").strip()
    filename = (body.get("filename") or url.rsplit("/", 1)[-1]).strip()
    if not url or not filename.endswith(".gguf"):
        return jsonify({"ok": False, "error": "need a URL to a .gguf file"}), 400
    download_id = workshop.start_gguf_download(url, filename, _models_dir())
    return jsonify({"ok": True, "id": download_id})


@app.post("/api/workshop/ollama/pull")
def workshop_ollama_pull() -> Response:
    body = request.get_json(force=True)
    model = (body.get("model") or "").strip()
    if not model:
        return jsonify({"ok": False, "error": "model is required"}), 400
    download_id = workshop.start_ollama_pull(
        body.get("base_url") or _ollama_url(), model
    )
    return jsonify({"ok": True, "id": download_id})


@app.delete("/api/workshop/gguf/<filename>")
def workshop_gguf_delete(filename: str) -> Response:
    target = _models_dir() / filename
    if target.parent != _models_dir() or not filename.endswith(".gguf"):
        return jsonify({"ok": False, "error": "invalid filename"}), 400
    if not target.is_file():
        return jsonify({"ok": False, "error": f"{filename} not found"}), 404
    target.unlink()
    return jsonify({"ok": True})


@app.post("/api/workshop/ollama/delete")
def workshop_ollama_delete() -> Response:
    import urllib.request as _url

    body = request.get_json(force=True)
    model = (body.get("model") or "").strip()
    if not model:
        return jsonify({"ok": False, "error": "model is required"}), 400
    try:
        request_obj = _url.Request(
            _ollama_url().rstrip("/") + "/api/delete",
            data=json.dumps({"model": model}).encode(),
            headers={"Content-Type": "application/json"},
            method="DELETE",
        )
        _url.urlopen(request_obj, timeout=15)
    except Exception as error:
        return jsonify({"ok": False, "error": f"{type(error).__name__}: {error}"}), 502
    return jsonify({"ok": True})


@app.post("/api/workshop/dismiss")
def workshop_dismiss() -> Response:
    body = request.get_json(force=True)
    workshop.dismiss(body.get("id") or "")
    return jsonify({"ok": True})


@app.post("/api/workshop/bind")
def workshop_bind() -> Response:
    """Turn a downloaded GGUF into a llamacpp provider, one click."""
    body = request.get_json(force=True)
    filename = (body.get("filename") or "").strip()
    model_path = _models_dir() / filename
    if not model_path.is_file():
        return jsonify({"ok": False, "error": f"{filename} not found"}), 400
    server_path = next(
        (item["server_path"] for item in _providers().list()
         if item["kind"] == "llamacpp" and item.get("server_path")),
        None,
    ) or _settings().get("server_path")
    if not server_path:
        return jsonify(
            {"ok": False,
             "error": "no llama-server known yet — bind one llamacpp oracle manually first"}
        ), 400
    used = {item["port"] for item in _providers().list()}
    port = next(p for p in range(8081, 8200) if p not in used)
    item = _providers().save(
        {
            "kind": "llamacpp",
            "name": model_path.stem,
            "arcana": model_path.stem,
            "server_path": server_path,
            "model_path": str(model_path),
            "port": port,
            "ngl": 99,
            "ctx": 8192,
        }
    )
    return jsonify({"ok": True, "id": item["id"], "port": port})


@app.get("/api/triggers")
def triggers_list() -> Response:
    return jsonify(_triggers().list())


@app.post("/api/triggers")
def triggers_save() -> Response:
    body = request.get_json(force=True)
    if _library_spec((body or {}).get("ritual", "")) is None:
        return jsonify({"ok": False, "error": "unknown library ritual"}), 400
    try:
        item = _triggers().save(body or {})
    except ValueError as error:
        return jsonify({"ok": False, "error": str(error)}), 400
    return jsonify({"ok": True, "id": item["id"]})


@app.delete("/api/triggers/<trigger_id>")
def triggers_delete(trigger_id: str) -> Response:
    return jsonify({"ok": _triggers().delete(trigger_id)})


@app.post("/api/triggers/<trigger_id>/toggle")
def triggers_toggle(trigger_id: str) -> Response:
    item = _triggers().toggle(trigger_id)
    if item is None:
        return jsonify({"ok": False, "error": "unknown trigger"}), 404
    return jsonify({"ok": True, "enabled": item["enabled"]})


@app.post("/hook/<path:file_name>")
def webhook(file_name: str) -> Response:
    """Invoke a library rite from the outside — the webhook trigger.

    The JSON body is the initial Aether (optional keys ``__oracle__``
    to pick the oracle config and ``__token__`` when a hook token is
    set in settings.json).
    """
    body = request.get_json(force=True, silent=True) or {}
    token = _settings().get("hook_token")
    if token and body.pop("__token__", None) != token:
        return jsonify({"error": "invalid hook token"}), 403
    spec = _library_spec(file_name)
    if spec is None:
        return jsonify({"error": f"unknown library ritual '{file_name}'"}), 404
    oracle_cfg = body.pop("__oracle__", None) or (spec.get("demo", {}) or {}).get(
        "oracle", {}
    )
    run_id = _start_run(spec, body, dict(oracle_cfg))
    return jsonify({"ok": True, "run_id": run_id})


@app.post("/api/chat")
def chat_start() -> Response:
    """A séance: talk to one oracle directly, streamed token by token."""
    body = request.get_json(force=True)
    oracle_cfg = body.get("oracle") or {}
    messages = body.get("messages") or []
    chat_id = uuid.uuid4().hex[:12]
    events: queue.Queue = queue.Queue()
    _RUNS[chat_id] = events  # same SSE plumbing as runs

    def work() -> None:
        async def main() -> None:
            oracle = _build_oracle(oracle_cfg)
            async for chunk in oracle.stream_generate(messages):
                events.put({"type": "TokenEmitted", "token": chunk})

        try:
            asyncio.run(main())
        except Exception as error:
            events.put(
                {
                    "type": "RunFailed",
                    "error": type(error).__name__,
                    "message": str(error),
                }
            )
        finally:
            events.put(None)

    threading.Thread(target=work, daemon=True).start()
    return jsonify({"chat_id": chat_id})


@app.post("/api/console")
def console() -> Response:
    """One shell command for the UI console. Local tool, local shell.

    ``cd <dir>`` mutates the console's working directory; everything else
    runs through the system shell with a timeout, stdout+stderr combined.
    """
    import subprocess

    body = request.get_json(force=True)
    command = (body.get("command") or "").strip()
    if not command:
        return jsonify({"output": "", "cwd": _CONSOLE_CWD["cwd"]})
    if command.startswith("cd ") or command == "cd":
        target = command[3:].strip().strip('"').strip("'") or str(ROOT)
        resolved = (Path(_CONSOLE_CWD["cwd"]) / target).resolve()
        if resolved.is_dir():
            _CONSOLE_CWD["cwd"] = str(resolved)
            return jsonify({"output": "", "cwd": _CONSOLE_CWD["cwd"]})
        return jsonify({"output": f"cd: no such directory: {target}",
                        "cwd": _CONSOLE_CWD["cwd"]})
    try:
        result = subprocess.run(
            command, shell=True, capture_output=True, timeout=60,
            cwd=_CONSOLE_CWD["cwd"],
        )
        output = (result.stdout + result.stderr).decode(errors="replace")
        if result.returncode != 0:
            output += f"\n[exit {result.returncode}]"
    except subprocess.TimeoutExpired:
        output = "[timeout after 60s]"
    return jsonify({"output": output.strip(), "cwd": _CONSOLE_CWD["cwd"]})


@app.post("/api/validate")
def validate() -> Response:
    body = request.get_json(force=True)
    spec = body.get("spec", {})
    problems = validate_spec(spec)
    if not problems:
        # A full compile catches graph-level issues (unreachable sigils,
        # dead ends...) with the engine's own actionable messages.
        try:
            build_rite(spec, ScriptedOracle(script=[]), _load_tome())
        except Exception as error:
            problems = [str(error)]
    return jsonify({"ok": not problems, "errors": problems})


@app.post("/api/run")
def run() -> Response:
    body = request.get_json(force=True)
    run_id = _start_run(
        body.get("spec", {}),
        body.get("input", {}) or {},
        body.get("oracle", {}) or {},
    )
    return jsonify({"run_id": run_id})


@app.get("/api/stream/<run_id>")
def stream(run_id: str) -> Response:
    events = _RUNS.get(run_id)
    if events is None:
        return jsonify({"error": f"unknown run '{run_id}'"}), 404

    def feed():
        while True:
            item = events.get()
            if item is None:
                _RUNS.pop(run_id, None)
                yield "event: done\ndata: {}\n\n"
                return
            yield f"data: {json.dumps(item, default=str, ensure_ascii=False)}\n\n"

    return Response(
        feed(),
        mimetype="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


def main() -> None:
    triggers_module.start_daemon(_triggers(), _fire_trigger)
    port = int(os.environ.get("SANCTUM_STUDIO_PORT", "7457"))
    host = os.environ.get("SANCTUM_STUDIO_HOST", "127.0.0.1")
    print(f"Sanctum Studio -> http://{host}:{port}")
    grimoire = _find_grimoire()
    print(f"Grimoire       -> {grimoire or '(none found; spell nodes unavailable)'}")
    print(f"Data           -> {DATA}")
    app.run(host=host, port=port, threaded=True)


if __name__ == "__main__":
    main()
