"""Triggers — rites that invoke themselves.

The n8n side of the soul: something happens → a library rite runs.
Two kinds, both local-first:

- **Webhook**: ``POST /hook/<ritual-file>`` invokes a library rite with
  the request body as the initial Aether (see ``app.py``). Every library
  rite is webhook-invokable; an optional token in settings.json guards
  the endpoint.
- **Cron**: schedules stored in ``data/triggers.json`` and driven by one
  daemon thread — every ``interval_minutes`` the rite is invoked with a
  stored input and oracle config, and the run lands in the chronicle
  like any other invocation.

The engine stays pure: triggers are entirely a Studio concern.
"""

from __future__ import annotations

import json
import threading
import time
import uuid
from collections.abc import Callable
from pathlib import Path
from typing import Any

_LOCK = threading.Lock()
_THREAD: threading.Thread | None = None


class Triggers:
    """The cron book: persisted schedules, one ticking daemon."""

    def __init__(self, path: Path) -> None:
        self._path = path
        path.parent.mkdir(parents=True, exist_ok=True)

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

    def save(self, config: dict[str, Any]) -> dict[str, Any]:
        ritual = (config.get("ritual") or "").strip()
        interval = int(config.get("interval_minutes") or 0)
        if not ritual:
            raise ValueError("the trigger needs a library ritual file")
        if interval < 1:
            raise ValueError("interval_minutes must be >= 1")
        item = {
            "id": config.get("id") or uuid.uuid4().hex[:8],
            "ritual": ritual,
            "interval_minutes": interval,
            "input": config.get("input") or {},
            "oracle": config.get("oracle") or {"kind": "scripted", "script": []},
            "enabled": bool(config.get("enabled", True)),
            "last_run": 0.0,
            "fired": 0,
        }
        with _LOCK:
            items = [x for x in self._read() if x["id"] != item["id"]]
            items.append(item)
            self._write(items)
        return item

    def delete(self, trigger_id: str) -> bool:
        with _LOCK:
            items = self._read()
            remaining = [x for x in items if x["id"] != trigger_id]
            self._write(remaining)
        return len(remaining) < len(items)

    def toggle(self, trigger_id: str) -> dict[str, Any] | None:
        with _LOCK:
            items = self._read()
            for item in items:
                if item["id"] == trigger_id:
                    item["enabled"] = not item["enabled"]
                    self._write(items)
                    return item
        return None

    def mark_fired(self, trigger_id: str) -> None:
        with _LOCK:
            items = self._read()
            for item in items:
                if item["id"] == trigger_id:
                    item["last_run"] = time.time()
                    item["fired"] = item.get("fired", 0) + 1
            self._write(items)

    def due(self) -> list[dict[str, Any]]:
        now = time.time()
        return [
            item
            for item in self._read()
            if item.get("enabled")
            and now - item.get("last_run", 0) >= item["interval_minutes"] * 60
        ]


def start_daemon(triggers: Triggers, fire: Callable[[dict[str, Any]], None]) -> None:
    """Launch the ticking thread (idempotent, one per process).

    Every ~20s, due schedules fire through `fire(trigger)` — failures
    are recorded per trigger and never kill the loop.
    """
    global _THREAD
    if _THREAD is not None and _THREAD.is_alive():
        return

    def tick() -> None:
        while True:
            try:
                for item in triggers.due():
                    triggers.mark_fired(item["id"])
                    fire(item)
            except Exception:  # noqa: BLE001 — the loop must survive anything
                pass
            time.sleep(20)

    _THREAD = threading.Thread(target=tick, daemon=True)
    _THREAD.start()
