"""The interpreter is the Studio's contract with the engine — test it hard."""

import json
from pathlib import Path

import pytest
from sanctum import SigilExecutionError, Tome, spell
from sanctum.oracle import ScriptedOracle

from studio.interpreter import build_rite, render, validate_spec

EXAMPLES = Path(__file__).resolve().parents[1] / "examples"


def no_oracle():
    return ScriptedOracle(script=[])


# ------------------------------------------------------------ rendering
def test_render_substitutes_and_preserves_json_braces():
    aether = {"name": "aether", "n": 3}
    out = render('{"literal": true} hello {name} x{n}', aether)
    assert out == '{"literal": true} hello aether x3'


def test_render_missing_key_is_readable():
    with pytest.raises(ValueError, match="template references '{who}'"):
        render("hi {who}", {"name": "x"})


# ------------------------------------------------------- transform/loop
def counter_spec():
    return json.loads((EXAMPLES / "01_counter_loop.json").read_text(encoding="utf-8"))


def test_counter_loop_runs_and_append_wraps():
    rite = build_rite(counter_spec(), no_oracle())
    result = rite.invoke({})
    assert result["n"] == 3
    # transform wrote plain strings into an append conduit: auto-wrapped
    assert result["history"] == [
        "after tick, n = 1",
        "after tick, n = 2",
        "after tick, n = 3",
    ]


# --------------------------------------------------------------- oracle
def test_oracle_node_consults_and_writes():
    spec = {
        "name": "t",
        "sigils": [
            {"id": "ask", "type": "oracle",
             "config": {"role": "be brief", "prompt": "topic: {topic}",
                        "output_key": "answer"}},
        ],
        "entry": ["ask"],
        "edges": [{"source": "ask", "target": "END"}],
    }
    oracle = ScriptedOracle(script=["forty-two"])
    result = build_rite(spec, oracle).invoke({"topic": "meaning"})
    assert result["answer"] == "forty-two"
    messages = oracle.calls[0][0]
    assert messages[0] == {"role": "system", "content": "be brief"}
    assert messages[1] == {"role": "user", "content": "topic: meaning"}


# ---------------------------------------------------------------- spell
def test_spell_node_renders_and_coerces_arguments():
    @spell
    def add(a: float, b: float) -> float:
        """Add two numbers."""
        return a + b

    spec = {
        "name": "t",
        "sigils": [
            {"id": "cast", "type": "spell",
             "config": {"spell": "add",
                        "arguments": {"a": "{x}", "b": "40"},
                        "output_key": "total"}},
        ],
        "entry": ["cast"],
        "edges": [{"source": "cast", "target": "END"}],
    }
    result = build_rite(spec, no_oracle(), Tome([add])).invoke({"x": 2})
    assert result["total"] == 42  # "{x}" -> "2" -> 2.0 typed, not text


def test_missing_template_key_surfaces_as_sigil_error():
    spec = {
        "name": "t",
        "sigils": [
            {"id": "note", "type": "transform",
             "config": {"template": "{missing}", "output_key": "out"}},
        ],
        "entry": ["note"],
        "edges": [{"source": "note", "target": "END"}],
    }
    with pytest.raises(SigilExecutionError, match="note"):
        build_rite(spec, no_oracle()).invoke({})


# ----------------------------------------------------------- validation
def test_validate_spec_catches_studio_level_mistakes():
    spec = {
        "name": "broken",
        "conduits": {"log": "concat"},
        "sigils": [
            {"id": "a", "type": "oracle", "config": {"output_key": "x"}},
            {"id": "a", "type": "mystery", "config": {}},
        ],
        "entry": [],
        "edges": [{"source": "a", "target": "ghost"}],
        "routers": [{"source": "a", "rules": [], "default": "END"}],
    }
    errors = " | ".join(validate_spec(spec))
    for expected in (
        "duplicated sigil id 'a'",
        "unknown type 'mystery'",
        "unknown reducer 'concat'",
        "entry is empty",
        "edge to unknown sigil 'ghost'",
        "both static edges and a router",
        "config.prompt is required",
    ):
        assert expected in errors


def test_all_bundled_examples_compile():
    for path in EXAMPLES.glob("*.json"):
        spec = json.loads(path.read_text(encoding="utf-8"))
        if any(
            sigil["type"] == "spell"
            or (sigil["type"] == "entity" and sigil["config"].get("spells"))
            for sigil in spec["sigils"]
        ):
            continue  # needs the Grimoire on disk; exercised via the API
        build_rite(spec, no_oracle())  # must not raise
