"""Tests for the v0.2 Studio features: join, policies, wards, history."""

import json
from pathlib import Path

import pytest
from sanctum.oracle import ScriptedOracle

from studio.history import History
from studio.interpreter import build_rite, validate_spec

EXAMPLES = Path(__file__).resolve().parents[1] / "examples"


def _spec(**overrides):
    base = {
        "name": "t",
        "conduits": {"a": "overwrite", "b": "overwrite"},
        "sigils": [
            {
                "id": "one",
                "type": "transform",
                "config": {"template": "x", "output_key": "a"},
            },
            {
                "id": "two",
                "type": "transform",
                "config": {"template": "y", "output_key": "b"},
            },
        ],
        "entry": ["one"],
        "edges": [
            {"source": "one", "target": "two"},
            {"source": "two", "target": "END"},
        ],
        "routers": [],
    }
    base.update(overrides)
    return base


def test_scouts_join_example_runs_and_waits_for_both_branches():
    spec = json.loads((EXAMPLES / "04_scouts_join.json").read_text("utf-8"))
    demo = spec["demo"]
    oracle = ScriptedOracle(script=list(demo["oracle"]["script"]))
    rite = build_rite(spec, oracle)
    result = rite.invoke(demo["input"])
    # synthesize ran once, after the longer branch delivered "checked".
    assert result["report"].startswith("REPORT")
    assert "VERIFIED" in result["checked"]
    assert len(oracle.calls) == 2
    # The synthesis prompt saw both branches' data (the barrier held).
    fused = oracle.calls[-1][0][-1]["content"]
    assert "predates the citadel" in fused and "VERIFIED" in fused


def test_validate_spec_checks_join_policy_and_redact():
    spec = _spec()
    spec["sigils"][0]["join"] = "most"
    spec["sigils"][1]["policy"] = {"timeout": -1, "retries": -2, "on_error": "ghost"}
    spec["wards"] = {"redact": ["(unclosed"]}
    errors = " | ".join(validate_spec(spec))
    assert "join must be 'any' or 'all'" in errors
    assert "policy.timeout must be > 0" in errors
    assert "policy.retries must be >= 0" in errors
    assert "unknown sigil 'ghost'" in errors
    assert "invalid pattern" in errors


def test_policy_on_error_reroutes_to_fallback():
    spec = _spec(
        conduits={"a": "overwrite", "b": "overwrite", "note": "overwrite"},
        sigils=[
            {
                "id": "risky",
                "type": "spell",
                "policy": {"on_error": "rescue"},
                "config": {
                    "spell": "does_not_exist",
                    "arguments": {},
                    "output_key": "a",
                },
            },
            {
                "id": "rescue",
                "type": "transform",
                "config": {"template": "rescued", "output_key": "note"},
            },
        ],
        entry=["risky"],
        edges=[
            {"source": "risky", "target": "END"},
            {"source": "rescue", "target": "END"},
        ],
    )
    result = build_rite(spec, ScriptedOracle(script=[])).invoke({})
    assert result["note"] == "rescued"
    assert result["__errors__"][0]["sigil"] == "risky"


def test_redact_ward_masks_deltas():
    spec = _spec()
    spec["sigils"][0]["config"]["template"] = "the key is sk-abc123 ok"
    spec["wards"] = {"redact": [r"sk-[a-z0-9]+"]}
    result = build_rite(spec, ScriptedOracle(script=[])).invoke({})
    assert result["a"] == "the key is [REDACTED] ok"


def test_history_records_lists_and_aggregates(tmp_path):
    history = History(tmp_path / "h.sqlite3")
    history.record_start("r1", "loop", {"name": "loop"}, "scripted")
    history.record_end(
        "r1",
        status="manifested",
        supersteps=4,
        omens=[{"type": "RiteManifested"}],
        result={"n": 3},
        trace_path=str(tmp_path / "t.json"),
    )
    history.record_start("r2", "boom", {"name": "boom"}, "scripted")
    history.record_end(
        "r2", status="failed", supersteps=1, omens=[], error="SigilExecutionError: x"
    )

    runs = history.list_runs()
    assert [run["run_id"] for run in runs] == ["r2", "r1"]
    assert runs[1]["has_trace"] == 1 and runs[0]["has_trace"] == 0

    record = history.get_run("r1")
    assert record["result"] == {"n": 3}
    assert record["omens"] == [{"type": "RiteManifested"}]

    stats = history.stats()
    assert stats["total"] == 2
    assert stats["manifested"] == 1 and stats["failed"] == 1
    assert stats["supersteps"] == 5

    assert history.delete_run("r2") is True
    assert history.get_run("r2") is None
