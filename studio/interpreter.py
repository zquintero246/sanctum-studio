"""The Studio interpreter — a JSON ritual spec becomes a real, executable Rite.

This is the piece that makes no-code construction possible: the canvas
serializes the graph to a small JSON document (the "ritual spec"), and
this module turns that document into a compiled sanctum Rite using only
the engine's public API. Nothing here reaches into sanctum internals.

Spec format (all keys optional unless noted)::

    {
      "name": "my-ritual",
      "recursion_limit": 25,
      "conduits": {"draft": "overwrite", "log": "append", "turns": "add"},
      "sigils": [
        {"id": "think", "type": "oracle", "x": 100, "y": 100,
         "join": "all",                            # optional wait-all barrier
         "policy": {"timeout": 30, "retries": 2,   # optional resilience
                    "on_error": "fallback_sigil"},
         "config": {"role": "system prompt", "prompt": "template with {keys}",
                    "output_key": "draft"}},
        {"id": "cast", "type": "spell",
         "config": {"spell": "calculate",
                    "arguments": {"expression": "{expr}"},
                    "output_key": "result"}},
        {"id": "note", "type": "transform",
         "config": {"output_key": "log", "template": "drafted: {draft}"}}
      ],
      "entry": ["think"],                       # required, non-empty
      "edges": [{"source": "think", "target": "cast"}],   # target may be "END"
      "routers": [
        {"source": "check",
         "rules": [{"key": "verdict", "op": "contains",
                    "value": "APPROVED", "target": "END"}],
         "default": "revise"}
      ],
      "wards": {"redact": ["sk-[A-Za-z0-9]+"]}    # optional delta masking
    }

Node types:

- ``oracle``    — renders ``prompt`` against the Aether, consults the run's
                  Oracle (optionally with a ``role`` system prompt) and
                  writes the response text to ``output_key``.
- ``spell``     — executes one Spell from the run's Tome. Each argument is
                  a template; after rendering, values that parse as JSON
                  (numbers, booleans, …) are passed typed.
- ``transform`` — pure state manipulation: writes a rendered ``template``
                  (or a literal ``value``) to ``output_key``. Combined
                  with an ``add`` conduit this is also the loop counter.
- ``command``   — runs a shell command (the n8n "Execute Command"
                  equivalent): ``command`` is a template rendered against
                  the Aether, stdout+stderr land in ``output_key``, a
                  non-zero exit code raises (so retries/on_error apply).
                  ``timeout`` (seconds, default 60) bounds the run.
- ``approval``  — human-in-the-loop gate: if the Aether key ``key`` is
                  still empty, the run pauses via the engine's
                  ``interrupt()`` with the rendered ``question``; resuming
                  with an update for that key lets the rite continue.
- ``entity``    — a summoned agent as ONE node (engine ``circle`` over
                  ``summon``): ``spells`` names the Spells bound to this
                  entity (a subset of the Grimoire — its claws), ``role``
                  is its nature, ``prompt`` the task template. The inner
                  ReAct loop runs to completion each activation; the last
                  assistant answer lands in ``output_key``. Inner Omens
                  are echoed as CircleEchoed.

Router rule ops: equals, not_equals, contains, gt, lt, exists, not_exists.
Rules are evaluated in order against the post-superstep Aether; the first
match wins, otherwise ``default`` applies.
"""

from __future__ import annotations

import asyncio
import json
import re
from typing import Any

from sanctum import (
    END,
    AetherSchema,
    Conduit,
    Ritual,
    SigilPolicy,
    Tome,
    circle,
    summon,
)
from sanctum.aether import add, append, merge_dict, overwrite
from sanctum.oracle import Oracle
from sanctum.wards import RedactWard, Ward

REDUCERS = {
    "overwrite": overwrite,
    "append": append,
    "add": add,
    "merge_dict": merge_dict,
}

NODE_TYPES = ("oracle", "spell", "transform", "command", "entity", "approval")

OPS = ("equals", "not_equals", "contains", "gt", "lt", "exists", "not_exists")

_TEMPLATE_KEY = re.compile(r"\{([a-zA-Z_][a-zA-Z0-9_]*)\}")


def render(template: str, aether: dict[str, Any]) -> str:
    """Substitute ``{key}`` placeholders with Aether values.

    Only bare identifiers are substituted, so JSON braces inside a prompt
    survive untouched. A missing key raises a readable ValueError naming
    the available keys — that message surfaces in the Studio run log.
    """

    def sub(match: re.Match[str]) -> str:
        key = match.group(1)
        if key not in aether:
            raise ValueError(
                f"template references '{{{key}}}' but the Aether only has: "
                f"{sorted(aether) or '(nothing yet)'}"
            )
        value = aether[key]
        return value if isinstance(value, str) else json.dumps(value, ensure_ascii=False)

    return _TEMPLATE_KEY.sub(sub, template)


def _coerce(rendered: str) -> Any:
    """Pass spell arguments typed when they parse as JSON, else as text."""
    try:
        return json.loads(rendered)
    except (ValueError, TypeError):
        return rendered


def _shaper(conduits: dict[str, str]):
    """Adapt single values to their conduit's reducer, no-code friendly.

    Writing a plain value to an ``append`` conduit would crash the reducer
    (it concatenates lists). Studio nodes produce single values, so the
    delta is wrapped in a one-element list automatically — the natural
    "add one entry to the log" intent.
    """

    def shape(output_key: str, value: Any) -> dict[str, Any]:
        if conduits.get(output_key) == "append" and not isinstance(value, list):
            return {output_key: [value]}
        return {output_key: value}

    return shape


def _make_oracle_sigil(config: dict[str, Any], oracle: Oracle, shape):
    role = config.get("role", "")
    prompt = config.get("prompt", "")
    output_key = config["output_key"]

    async def sigil(aether):
        messages: list[dict[str, Any]] = []
        if role:
            messages.append({"role": "system", "content": render(role, aether)})
        messages.append({"role": "user", "content": render(prompt, aether)})
        response = await oracle.generate(messages)
        return shape(output_key, response.text)

    return sigil


def _make_spell_sigil(config: dict[str, Any], tome: Tome, shape):
    spell_name = config["spell"]
    arguments = config.get("arguments", {})
    output_key = config["output_key"]

    async def sigil(aether):
        rendered = {
            key: _coerce(render(value, aether)) if isinstance(value, str) else value
            for key, value in arguments.items()
        }
        result = await tome.get(spell_name).execute(rendered)
        return shape(output_key, result)

    return sigil


def _make_transform_sigil(config: dict[str, Any], shape):
    output_key = config["output_key"]
    has_template = "template" in config
    template = config.get("template", "")
    value = config.get("value")

    def sigil(aether):
        if has_template:
            return shape(output_key, render(template, aether))
        return shape(output_key, value)

    return sigil


def _make_command_sigil(config: dict[str, Any], shape):
    command = config["command"]
    output_key = config["output_key"]
    timeout = float(config.get("timeout", 60) or 60)

    async def sigil(aether):
        rendered = render(command, aether)
        process = await asyncio.create_subprocess_shell(
            rendered,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.STDOUT,
        )
        try:
            out, _ = await asyncio.wait_for(process.communicate(), timeout)
        except TimeoutError:
            process.kill()
            raise RuntimeError(
                f"command exceeded its {timeout}s timeout: {rendered!r}"
            ) from None
        text = out.decode(errors="replace").strip()
        if process.returncode != 0:
            raise RuntimeError(
                f"command exited with code {process.returncode}: "
                f"{text[:400] or '(no output)'}"
            )
        return shape(output_key, text)

    return sigil


def _make_entity_sigil(config: dict[str, Any], oracle: Oracle, tome: Tome, shape):
    prompt = config.get("prompt", "")
    output_key = config["output_key"]
    names = [n for n in (config.get("spells") or []) if n]
    bound: Tome | None = None
    if names:
        bound = Tome()
        for spell_name in names:
            bound.register(tome.get(spell_name))
    entity = summon(
        oracle,
        bound,
        role=config.get("role") or "You are a summoned entity.",
        spell_calling=config.get("spell_calling", "native"),
        recursion_limit=int(config.get("recursion_limit", 15) or 15),
    )

    def input_map(aether):
        return {"messages": [{"role": "user", "content": render(prompt, aether)}]}

    def output_map(final):
        answer = ""
        for message in reversed(final.get("messages", [])):
            if message.get("role") == "assistant" and message.get("content"):
                answer = message["content"]
                break
        return shape(output_key, answer)

    return circle(
        entity,
        name=config.get("_id", "entity"),
        input_map=input_map,
        output_map=output_map,
    )


def _make_approval_sigil(config: dict[str, Any]):
    key = config.get("key") or "approved"
    question = config.get("question", "Approve?")

    def sigil(aether):
        from sanctum import interrupt

        if aether.get(key) not in (None, ""):
            return {}
        interrupt(render(question, aether))

    return sigil


def _check(rule: dict[str, Any], aether: dict[str, Any]) -> bool:
    key, op = rule.get("key", ""), rule.get("op", "exists")
    present = key in aether
    current = aether.get(key)
    expected = rule.get("value")
    if op == "exists":
        return present
    if op == "not_exists":
        return not present
    if not present:
        return False
    if op == "equals":
        return str(current) == str(expected)
    if op == "not_equals":
        return str(current) != str(expected)
    if op == "contains":
        return str(expected).lower() in str(current).lower()
    if op in ("gt", "lt"):
        try:
            left, right = float(current), float(expected)
        except (TypeError, ValueError):
            return False
        return left > right if op == "gt" else left < right
    raise ValueError(f"unknown router op '{op}'; use one of {', '.join(OPS)}")


def _make_router(rules: list[dict[str, Any]], default: str):
    def route(aether):
        for rule in rules:
            if _check(rule, aether):
                return rule["target"]
        return default

    return route


def validate_spec(spec: dict[str, Any]) -> list[str]:
    """Structural checks with Studio-friendly messages.

    Everything this misses is caught by ``Ritual.compile`` (and its
    messages are already actionable), so this focuses on spec-level
    mistakes compile() cannot see.
    """
    errors: list[str] = []
    sigils = spec.get("sigils", [])
    ids = [s.get("id") for s in sigils]
    known = set(ids) | {"END"}

    for duplicated in {i for i in ids if ids.count(i) > 1}:
        errors.append(f"duplicated sigil id '{duplicated}'")
    for sigil in sigils:
        sid, stype = sigil.get("id", "?"), sigil.get("type")
        if stype not in NODE_TYPES:
            errors.append(
                f"sigil '{sid}': unknown type '{stype}' (use {', '.join(NODE_TYPES)})"
            )
            continue
        config = sigil.get("config", {})
        if stype != "approval" and not config.get("output_key"):
            errors.append(f"sigil '{sid}': config.output_key is required")
        if stype == "spell" and not config.get("spell"):
            errors.append(f"sigil '{sid}': config.spell must name a Spell")
        if stype == "oracle" and not config.get("prompt"):
            errors.append(f"sigil '{sid}': config.prompt is required")
        if stype == "command" and not config.get("command"):
            errors.append(f"sigil '{sid}': config.command is required")
        if stype == "entity":
            if not config.get("prompt"):
                errors.append(f"sigil '{sid}': config.prompt is required")
            if not isinstance(config.get("spells", []), list):
                errors.append(f"sigil '{sid}': config.spells must be a list")
        if stype == "approval":
            gate_key = config.get("key") or "approved"
            conduits = spec.get("conduits", {})
            if conduits and gate_key not in conduits:
                errors.append(
                    f"sigil '{sid}': declare a conduit for '{gate_key}' so the "
                    "resume update can reach it"
                )

    known_ids = set(ids)
    for sigil in sigils:
        sid = sigil.get("id", "?")
        join = sigil.get("join", "any")
        if join not in ("any", "all"):
            errors.append(f"sigil '{sid}': join must be 'any' or 'all', got '{join}'")
        policy = sigil.get("policy") or {}
        timeout = policy.get("timeout")
        if timeout is not None:
            try:
                if float(timeout) <= 0:
                    errors.append(f"sigil '{sid}': policy.timeout must be > 0")
            except (TypeError, ValueError):
                errors.append(f"sigil '{sid}': policy.timeout must be a number")
        retries = policy.get("retries")
        if retries is not None:
            try:
                if int(retries) < 0:
                    errors.append(f"sigil '{sid}': policy.retries must be >= 0")
            except (TypeError, ValueError):
                errors.append(f"sigil '{sid}': policy.retries must be an integer")
        fallback = policy.get("on_error")
        if fallback and fallback not in known_ids:
            errors.append(
                f"sigil '{sid}': policy.on_error names unknown sigil '{fallback}'"
            )

    for pattern in (spec.get("wards", {}) or {}).get("redact", []):
        try:
            re.compile(pattern)
        except re.error as bad:
            errors.append(f"wards.redact: invalid pattern '{pattern}' ({bad})")

    for reducer_key, reducer in spec.get("conduits", {}).items():
        if reducer not in REDUCERS:
            errors.append(
                f"conduit '{reducer_key}': unknown reducer '{reducer}' "
                f"(use {', '.join(REDUCERS)})"
            )

    if not spec.get("entry"):
        errors.append("entry is empty: mark at least one sigil as the entry point")
    for edge in spec.get("edges", []):
        for side in ("source", "target"):
            name = edge.get(side)
            if side == "source" and name not in known - {"END"}:
                errors.append(f"edge from unknown sigil '{name}'")
            if side == "target" and name not in known:
                errors.append(f"edge to unknown sigil '{name}'")
    routed = set()
    for router in spec.get("routers", []):
        source = router.get("source")
        routed.add(source)
        if source not in known - {"END"}:
            errors.append(f"router on unknown sigil '{source}'")
        targets = [r.get("target") for r in router.get("rules", [])]
        targets.append(router.get("default"))
        for target in targets:
            if target not in known:
                errors.append(f"router on '{source}': unknown target '{target}'")
        for rule in router.get("rules", []):
            if rule.get("op", "exists") not in OPS:
                errors.append(
                    f"router on '{source}': unknown op '{rule.get('op')}'"
                )
    for edge in spec.get("edges", []):
        if edge.get("source") in routed:
            errors.append(
                f"sigil '{edge['source']}' has both static edges and a router; "
                "a sigil gets exactly one kind of outgoing transition"
            )
    return errors


def _make_policy(config: dict[str, Any]) -> SigilPolicy | None:
    """Translate a sigil's optional policy block into a SigilPolicy."""
    if not config:
        return None
    timeout = config.get("timeout")
    return SigilPolicy(
        timeout=float(timeout) if timeout is not None else None,
        retries=int(config.get("retries", 0) or 0),
        on_error=config.get("on_error") or None,
    )


def build_rite(
    spec: dict[str, Any],
    oracle: Oracle,
    tome: Tome | None = None,
    codex=None,
    extra_wards: list[Ward] | None = None,
):
    """Turn a validated spec into a compiled Rite (public API only)."""
    problems = validate_spec(spec)
    if problems:
        raise ValueError("invalid ritual spec: " + "; ".join(problems))

    conduits = spec.get("conduits", {})
    schema = (
        AetherSchema(
            {key: Conduit(reducer=REDUCERS[name]) for key, name in conduits.items()}
        )
        if conduits
        else None
    )

    ritual = Ritual(schema=schema)
    shape = _shaper(conduits)
    factories = {
        "oracle": lambda cfg: _make_oracle_sigil(cfg, oracle, shape),
        "spell": lambda cfg: _make_spell_sigil(cfg, tome or Tome(), shape),
        "transform": lambda cfg: _make_transform_sigil(cfg, shape),
        "command": lambda cfg: _make_command_sigil(cfg, shape),
        "entity": lambda cfg: _make_entity_sigil(cfg, oracle, tome or Tome(), shape),
        "approval": lambda cfg: _make_approval_sigil(cfg),
    }
    for sigil in spec.get("sigils", []):
        config = sigil.get("config", {})
        if sigil["type"] == "entity":
            config = {**config, "_id": sigil["id"]}
        ritual.add_sigil(
            sigil["id"],
            factories[sigil["type"]](config),
            policy=_make_policy(sigil.get("policy") or {}),
            join=sigil.get("join", "any"),
        )

    for entry in spec.get("entry", []):
        ritual.set_entry_point(entry)
    for edge in spec.get("edges", []):
        ritual.add_edge(edge["source"], END if edge["target"] == "END" else edge["target"])
    for router in spec.get("routers", []):
        targets = {rule["target"] for rule in router.get("rules", [])}
        targets.add(router["default"])
        path_map = {t: (END if t == "END" else t) for t in targets}
        ritual.add_conditional_edge(
            router["source"],
            _make_router(router.get("rules", []), router["default"]),
            path_map=path_map,
        )

    wards: list[Ward] = []
    redact_patterns = (spec.get("wards", {}) or {}).get("redact", [])
    if redact_patterns:
        wards.append(RedactWard(patterns=redact_patterns))
    wards.extend(extra_wards or [])

    return ritual.compile(
        recursion_limit=int(spec.get("recursion_limit", 25)),
        codex=codex,
        wards=wards or None,
    )
