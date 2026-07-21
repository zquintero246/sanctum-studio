"""The Studio's chronicle — every invocation, inscribed and queryable.

Local run history on stdlib sqlite3, one database file under the Studio's
data directory. Each run stores its spec snapshot, the full serialized
Omen stream, the outcome, and (when tracing is on) the path of its
`.sanctum-trace.json`. Nothing leaves the machine.

A connection is opened per operation (same pattern as SqliteCodex): the
Flask dev server is threaded and run threads write from their own thread,
so short-lived connections keep things simple and safe.
"""

from __future__ import annotations

import json
import sqlite3
import time
from pathlib import Path
from typing import Any

_SCHEMA = """
CREATE TABLE IF NOT EXISTS runs (
    run_id      TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    oracle_kind TEXT NOT NULL,
    started     REAL NOT NULL,
    finished    REAL,
    status      TEXT NOT NULL,
    supersteps  INTEGER NOT NULL DEFAULT 0,
    error       TEXT,
    spec        TEXT NOT NULL,
    result      TEXT,
    omens       TEXT,
    trace_path  TEXT
)
"""


class History:
    """Append-only chronicle of Studio runs, backed by SQLite."""

    def __init__(self, path: Path) -> None:
        self._path = path
        path.parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as connection:
            connection.execute(_SCHEMA)

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self._path)
        connection.row_factory = sqlite3.Row
        return connection

    def record_start(
        self, run_id: str, name: str, spec: dict[str, Any], oracle_kind: str
    ) -> None:
        """Inscribe a run the moment it is invoked (status "running")."""
        with self._connect() as connection:
            connection.execute(
                "INSERT INTO runs (run_id, name, oracle_kind, started, status,"
                " spec) VALUES (?, ?, ?, ?, 'running', ?)",
                (run_id, name, oracle_kind, time.time(), json.dumps(spec)),
            )

    def record_end(
        self,
        run_id: str,
        *,
        status: str,
        supersteps: int,
        omens: list[dict[str, Any]],
        result: dict[str, Any] | None = None,
        error: str | None = None,
        trace_path: str | None = None,
    ) -> None:
        """Close a run's record: outcome, final Aether, full Omen stream."""
        with self._connect() as connection:
            connection.execute(
                "UPDATE runs SET finished = ?, status = ?, supersteps = ?,"
                " error = ?, result = ?, omens = ?, trace_path = ?"
                " WHERE run_id = ?",
                (
                    time.time(),
                    status,
                    supersteps,
                    error,
                    json.dumps(result, default=str) if result is not None else None,
                    json.dumps(omens, default=str),
                    trace_path,
                    run_id,
                ),
            )

    def list_runs(self, limit: int = 50) -> list[dict[str, Any]]:
        """Recent runs, newest first, without the heavy columns."""
        with self._connect() as connection:
            rows = connection.execute(
                "SELECT run_id, name, oracle_kind, started, finished, status,"
                " supersteps, error, trace_path IS NOT NULL AS has_trace"
                " FROM runs ORDER BY started DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [dict(row) for row in rows]

    def get_run(self, run_id: str) -> dict[str, Any] | None:
        """One run in full: spec snapshot, result, and every Omen."""
        with self._connect() as connection:
            row = connection.execute(
                "SELECT * FROM runs WHERE run_id = ?", (run_id,)
            ).fetchone()
        if row is None:
            return None
        record = dict(row)
        for key in ("spec", "result", "omens"):
            record[key] = json.loads(record[key]) if record[key] else None
        return record

    def delete_run(self, run_id: str) -> bool:
        with self._connect() as connection:
            cursor = connection.execute(
                "DELETE FROM runs WHERE run_id = ?", (run_id,)
            )
        return cursor.rowcount > 0

    def stats(self) -> dict[str, Any]:
        """Aggregates for the dashboard: totals, outcomes, supersteps."""
        with self._connect() as connection:
            row = connection.execute(
                "SELECT COUNT(*) AS total,"
                " SUM(status = 'manifested') AS manifested,"
                " SUM(status = 'failed') AS failed,"
                " COALESCE(SUM(supersteps), 0) AS supersteps,"
                " COALESCE(AVG(CASE WHEN finished IS NOT NULL"
                "   THEN finished - started END), 0) AS avg_duration"
                " FROM runs"
            ).fetchone()
        return {
            "total": row["total"],
            "manifested": row["manifested"] or 0,
            "failed": row["failed"] or 0,
            "supersteps": row["supersteps"],
            "avg_duration": round(row["avg_duration"], 3),
        }

    def mark_running(self, run_id: str) -> None:
        """Reopen a run's record when it is resumed."""
        with self._connect() as connection:
            connection.execute(
                "UPDATE runs SET status = 'running', finished = NULL,"
                " error = NULL WHERE run_id = ?",
                (run_id,),
            )
