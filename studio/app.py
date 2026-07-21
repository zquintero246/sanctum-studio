"""Sanctum Studio — a local-first visual chamber for the engine.

Flask backend: serves the canvas UI, validates and runs ritual specs
(see ``interpreter``), and streams the run's Omens to the browser over
Server-Sent Events. Everything stays on your machine — no accounts, no
telemetry, no external requests.

Run it::

    python -m studio.app                 # http://127.0.0.1:7457
    SANCTUM_STUDIO_GRIMOIRE=path ...     # where Spells are loaded from
"""

from __future__ import annotations

import asyncio
import dataclasses
import json
import os
import queue
import threading
import uuid
from pathlib import Path
from typing import Any

from flask import Flask, Response, jsonify, request, send_from_directory
from sanctum import Tome
from sanctum.oracle import Oracle, ScriptedOracle

from studio.interpreter import build_rite, validate_spec

ROOT = Path(__file__).resolve().parents[1]
STATIC = ROOT / "static"
EXAMPLES = ROOT / "examples"

app = Flask(__name__, static_folder=None)

# One queue of serialized Omens per active run, keyed by run_id.
_RUNS: dict[str, queue.Queue] = {}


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


def _start_run(spec: dict, initial: dict, oracle_cfg: dict) -> str:
    run_id = uuid.uuid4().hex[:12]
    events: queue.Queue = queue.Queue()
    _RUNS[run_id] = events

    def work() -> None:
        async def main() -> None:
            oracle = _build_oracle(oracle_cfg)
            rite = build_rite(spec, oracle, _load_tome())
            async for omen in rite.astream(
                initial, mode={"omens", "values", "tokens"}
            ):
                events.put(_serialize(omen))

        try:
            asyncio.run(main())
        except Exception as error:  # surfaced to the UI, never swallowed
            events.put(
                {
                    "type": "RunFailed",
                    "error": type(error).__name__,
                    "message": str(error),
                }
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
    app.run(host="127.0.0.1", port=port, threaded=True)


if __name__ == "__main__":
    main()
