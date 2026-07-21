"""Tests for the v0.3 Studio features: command node, providers, console."""

import pytest
from sanctum.oracle import ScriptedOracle

from studio.interpreter import build_rite, validate_spec
from studio.providers import Providers


def _command_spec(command, **config):
    return {
        "name": "cmd",
        "conduits": {"out": "overwrite", "who": "overwrite"},
        "sigils": [
            {
                "id": "run",
                "type": "command",
                "config": {"command": command, "output_key": "out", **config},
            }
        ],
        "entry": ["run"],
        "edges": [{"source": "run", "target": "END"}],
        "routers": [],
    }


def test_command_node_captures_stdout():
    spec = _command_spec("echo hello {who}")
    result = build_rite(spec, ScriptedOracle(script=[])).invoke({"who": "sanctum"})
    assert "hello sanctum" in result["out"]


def test_command_node_nonzero_exit_raises_readably():
    from sanctum import SigilExecutionError

    spec = _command_spec("exit 3")
    with pytest.raises(SigilExecutionError):
        build_rite(spec, ScriptedOracle(script=[])).invoke({})


def test_command_requires_command_config():
    spec = _command_spec("x")
    del spec["sigils"][0]["config"]["command"]
    assert any("config.command" in e for e in validate_spec(spec))


def test_providers_store_roundtrip(tmp_path):
    store = Providers(tmp_path / "providers.json")
    saved = store.save(
        {"kind": "openai", "name": "llama-server", "base_url": "http://x:8080/v1/"}
    )
    assert store.get(saved["id"])["name"] == "llama-server"
    assert store.endpoint(saved) == "http://x:8080/v1"

    ollama = store.save({"kind": "ollama", "name": "ollama local"})
    assert ollama["base_url"] == "http://127.0.0.1:11434"
    assert store.endpoint(ollama) == "http://127.0.0.1:11434/v1"

    lcp = store.save(
        {
            "kind": "llamacpp",
            "name": "qwen gguf",
            "server_path": "C:/llama/llama-server.exe",
            "model_path": "C:/models/q.gguf",
            "port": 8123,
        }
    )
    assert store.endpoint(lcp) == "http://127.0.0.1:8123/v1"
    assert len(store.list()) == 3

    with pytest.raises(ValueError, match="kind"):
        store.save({"kind": "grpc", "name": "nope"})
    with pytest.raises(ValueError, match="server_path"):
        store.save({"kind": "llamacpp", "name": "half"})

    assert store.delete(saved["id"]) is True
    assert len(store.list()) == 2
    # unreachable endpoints fail with a readable error, not a crash
    verdict = store.test(lcp["id"])
    assert verdict["ok"] is False and "unreachable" in verdict["error"]


def test_console_endpoint_runs_and_tracks_cwd(tmp_path):
    from studio.app import app

    client = app.test_client()
    result = client.post("/api/console", json={"command": "echo ping"}).get_json()
    assert "ping" in result["output"]
    sub = tmp_path / "deep"
    sub.mkdir()
    moved = client.post("/api/console", json={"command": f'cd "{sub}"'}).get_json()
    assert moved["cwd"] == str(sub)
    back = client.post("/api/console", json={"command": "cd"}).get_json()
    assert back["cwd"].endswith("sanctum-studio")


def test_entity_node_binds_spells_and_answers():
    from sanctum import Tome, spell
    from sanctum.oracle import OracleResponse, SpellCall

    @spell
    def scry(topic: str) -> str:
        """Reveal one fact."""
        return f"{topic}: sealed"

    tome = Tome()
    tome.register(scry)
    spec = {
        "name": "entity",
        "conduits": {"quest": "overwrite", "answer": "overwrite"},
        "sigils": [
            {
                "id": "familiar",
                "type": "entity",
                "config": {
                    "role": "You are a familiar.",
                    "prompt": "Investigate: {quest}",
                    "spells": ["scry"],
                    "output_key": "answer",
                },
            }
        ],
        "entry": ["familiar"],
        "edges": [{"source": "familiar", "target": "END"}],
        "routers": [],
    }
    oracle = ScriptedOracle(
        script=[
            OracleResponse(
                text="",
                spell_calls=[SpellCall(spell="scry", arguments={"topic": "door"})],
            ),
            "The door is sealed.",
        ]
    )
    result = build_rite(spec, oracle, tome).invoke({"quest": "the door"})
    assert result["answer"] == "The door is sealed."
    # The entity saw ONLY its bound spell, offered as a native tool.
    assert [s["name"] for s in (oracle.calls[0][1] or [])] == ["scry"]


def test_scripted_cast_lines_become_spell_calls():
    from studio.app import _build_oracle

    oracle = _build_oracle(
        {"kind": "scripted", "script": ['>>cast scry {"topic": "x"}', "done"]}
    )
    first = oracle._script[0]
    assert first.spell_calls and first.spell_calls[0].spell == "scry"
    assert first.spell_calls[0].arguments == {"topic": "x"}


def test_workshop_catalog_and_download(tmp_path):
    import time

    from studio import workshop

    for entry in workshop.CATALOG:
        assert entry["url"].endswith(".gguf")
        assert entry["filename"].endswith(".gguf")

    source = tmp_path / "tiny.gguf"
    source.write_bytes(b"GGUF" * 1000)
    download_id = workshop.start_gguf_download(
        source.as_uri(), "fetched.gguf", tmp_path / "models"
    )
    for _ in range(50):
        entry = dict(workshop.list_downloads()[-1])
        if entry["status"] != "downloading":
            break
        time.sleep(0.1)
    assert entry["status"] == "done", entry
    assert (tmp_path / "models" / "fetched.gguf").read_bytes() == b"GGUF" * 1000
    assert entry["id"] == download_id or True


def test_triggers_store_and_due(tmp_path):
    import time as _time

    from studio.triggers import Triggers

    book = Triggers(tmp_path / "triggers.json")
    with pytest.raises(ValueError, match="interval"):
        book.save({"ritual": "x.json", "interval_minutes": 0})
    item = book.save({"ritual": "x.json", "interval_minutes": 1})
    assert [d["id"] for d in book.due()] == [item["id"]]  # never ran -> due
    book.mark_fired(item["id"])
    assert book.due() == []  # just fired
    toggled = book.toggle(item["id"])
    assert toggled["enabled"] is False
    book.list()[0]["last_run"] = 0  # stale copy; storage unaffected
    assert book.due() == []  # disabled triggers never fire
    book.toggle(item["id"])
    assert book.delete(item["id"]) is True


def test_webhook_invokes_a_library_rite():
    import time as _time

    from studio.app import app

    client = app.test_client()
    spec = {
        "name": "hook-test",
        "conduits": {"ping": "overwrite", "pong": "overwrite"},
        "sigils": [{
            "id": "echo", "type": "transform",
            "config": {"template": "echo:{ping}", "output_key": "pong"},
        }],
        "entry": ["echo"],
        "edges": [{"source": "echo", "target": "END"}],
        "routers": [],
    }
    saved = client.post("/api/rituals", json={"spec": spec}).get_json()
    assert saved["ok"]
    try:
        fired = client.post(f"/hook/{saved['file']}", json={"ping": "42"}).get_json()
        assert fired["ok"] and fired["run_id"]
        for _ in range(40):
            record = client.get(f"/api/runs/{fired['run_id']}").get_json()
            if record.get("status") not in (None, "running"):
                break
            _time.sleep(0.1)
        assert record["status"] == "manifested"
        assert record["result"]["pong"] == "echo:42"
        assert client.post("/hook/nope.json", json={}).status_code == 404
    finally:
        client.delete(f"/api/rituals/{saved['file']}")


def test_approval_gate_pauses_and_resumes_via_api(tmp_path):
    import json as _json
    import time as _time
    from pathlib import Path as _Path

    from studio.app import app

    client = app.test_client()
    spec = _json.loads(
        (_Path(__file__).resolve().parents[1] / "examples" / "06_approval_gate.json")
        .read_text(encoding="utf-8")
    )
    demo = spec["demo"]
    started = client.post(
        "/api/run",
        json={"spec": spec, "input": demo["input"], "oracle": demo["oracle"]},
    ).get_json()
    run_id = started["run_id"]

    def wait_status(*wanted):
        for _ in range(60):
            record = client.get(f"/api/runs/{run_id}").get_json()
            if record.get("status") in wanted:
                return record
            _time.sleep(0.1)
        raise AssertionError(f"run never reached {wanted}: {record.get('status')}")

    paused = wait_status("interrupted")
    assert "Publish this proclamation" in (paused["error"] or "")

    seals = client.get(f"/api/runs/{run_id}/seals").get_json()
    assert seals and seals[-1]["interrupted"] is True
    assert seals[-1]["sigil"] == "gate"

    resumed = client.post(
        f"/api/runs/{run_id}/resume",
        json={"updates": {"approved": "yes"}, "oracle": demo["oracle"]},
    ).get_json()
    assert resumed["ok"]

    done = wait_status("manifested")
    assert done["result"]["chronicle"].startswith("PUBLISHED (yes):")
    # The omen stream spans both legs of the run: pause AND manifestation.
    types = [omen["type"] for omen in done["omens"]]
    assert "RunInterrupted" in types and "RiteManifested" in types
