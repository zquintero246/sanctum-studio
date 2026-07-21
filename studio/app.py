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
from sanctum import Tome
from sanctum.omens.tracing import TraceRecorder, render_trace
from sanctum.oracle import Oracle, ScriptedOracle

from studio.history import History
from studio.interpreter import build_rite, validate_spec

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


def _history() -> History:
    global _HISTORY
    if _HISTORY is None:
        _HISTORY = History(DATA / "history.sqlite3")
    return _HISTORY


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
        script = [line for line in config.get("script", []) if str(line).strip()]
        return ScriptedOracle(script=script or ["(the scripted oracle has no responses configured)"])
    if kind == "openai":
        from sanctum.oracle.openai_compat import OpenAICompatibleOracle

        return OpenAICompatibleOracle(
            arcana=config.get("arcana", "local-model"),
            base_url=config.get("base_url", "http://127.0.0.1:8080/v1"),
            api_key=config.get("api_key") or None,
            timeout=float(config.get("timeout", 120.0)),
        )
    raise ValueError(f"unknown oracle kind '{kind}'; use 'scripted' or 'openai'")


def _serialize(omen: Any) -> dict[str, Any]:
    payload = dataclasses.asdict(omen)
    payload["type"] = type(omen).__name__
    return payload


def _slug(name: str) -> str:
    """A filesystem-safe name for a library ritual."""
    cleaned = re.sub(r"[^a-z0-9_-]+", "-", (name or "untitled").lower()).strip("-")
    return cleaned or "untitled"


def _start_run(spec: dict, initial: dict, oracle_cfg: dict) -> str:
    run_id = uuid.uuid4().hex[:12]
    events: queue.Queue = queue.Queue()
    _RUNS[run_id] = events
    TRACES.mkdir(parents=True, exist_ok=True)
    trace_path = TRACES / f"{run_id}.json"
    _history().record_start(
        run_id,
        spec.get("name", "untitled-ritual"),
        spec,
        oracle_cfg.get("kind", "scripted"),
    )

    def work() -> None:
        recorded: list[dict[str, Any]] = []
        state: dict[str, Any] = {"supersteps": 0, "result": None}
        recorder = TraceRecorder(trace_path)

        def push(payload: dict[str, Any]) -> None:
            recorded.append(payload)
            events.put(payload)

        async def main() -> None:
            oracle = _build_oracle(oracle_cfg)
            rite = build_rite(spec, oracle, _load_tome(), extra_wards=[recorder])
            async for omen in rite.astream(
                initial, mode={"omens", "values", "tokens"}
            ):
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
    port = int(os.environ.get("SANCTUM_STUDIO_PORT", "7457"))
    print(f"Sanctum Studio -> http://127.0.0.1:{port}")
    grimoire = _find_grimoire()
    print(f"Grimoire       -> {grimoire or '(none found; spell nodes unavailable)'}")
    print(f"Data           -> {DATA}")
    app.run(host="127.0.0.1", port=port, threaded=True)


if __name__ == "__main__":
    main()
