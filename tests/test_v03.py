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
