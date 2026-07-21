# Sanctum Studio

*The ritual chamber, made visible.*

A local-first **visual builder and live run viewer** for
[sanctum-engine](https://github.com/zquintero246/sanctum-engine): drag
Sigils onto a canvas, bind edges and conditional routers without writing
code, then run the Ritual and watch every superstep animate in real time
— nodes light up as they execute, deltas stream into the log, and the
Aether updates live. Powered entirely by the engine's public API and its
Omen stream; no accounts, no telemetry, no external requests.

## Quickstart

```powershell
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\python -m studio.app
# -> http://127.0.0.1:7457
```

Open the **Examples…** menu and load `counter-loop`, press **▶ Run**, and
watch a cyclic graph execute superstep by superstep — no model needed.
`writer-critic` shows a two-oracle revision loop (scripted responses
included), and `grimoire-calculator` casts a real Spell from
[AgentGrimoire](https://github.com/zquintero246/AgentGrimoire).

## What you can build without code

| Piece | On the canvas |
|---|---|
| **Sigils** | three node types: **Oracle** (consult the LLM with a prompt template), **Spell** (cast a tool from the Grimoire), **Transform** (shape the Aether: templates, literals, loop counters) |
| **Edges** | drag from a node's right port onto another node; fan-out by drawing several |
| **Cycles** | switch a node to *conditional router* and add rules (`verdict contains APPROVED → END`, default → `write`) — first match wins |
| **State** | declare Conduits (channels) with their reducers: `overwrite`, `append`, `add`, `merge_dict` |
| **Entry** | drag from START; the engine's `recursion_limit` bounds every loop |

Templates use `{aether_keys}`; JSON braces in prompts survive untouched.
Writing a single value to an `append` conduit wraps it into a one-entry
list automatically ("add to the log" just works).

**Oracles**: run against a **Scripted** oracle (fixed responses, one per
line — deterministic, perfect for designing the flow) or any
**OpenAI-compatible** endpoint (llama-server, Ollama `/v1`, vLLM,
LM Studio) by pointing at its base URL.

**Spells**: the palette lists every Spell found in the Grimoire directory
(`SANCTUM_STUDIO_GRIMOIRE`, defaulting to a sibling `AgentGrimoire/`
checkout). One click adds a preconfigured node.

**Validate** compiles the graph without running it and surfaces the
engine's own actionable messages (unreachable Sigils, dead ends, unknown
targets…).

## How it works

- The canvas serializes to a small JSON **ritual spec** (save/open it
  from the toolbar; it also autosaves to localStorage).
- `studio/interpreter.py` turns a spec into a compiled `Rite` using only
  sanctum's public API (`Ritual`, `AetherSchema`, conduits/reducers,
  conditional edges). ~250 lines, fully tested.
- `studio/app.py` (Flask) runs invocations on a worker thread and bridges
  `Rite.astream(mode={"omens","values","tokens"})` to the browser over
  Server-Sent Events; the UI is vanilla JS, no build step.

Run the tests:

```powershell
.venv\Scripts\pip install pytest pytest-asyncio
.venv\Scripts\pytest
```

## Scope (v0.1) and roadmap

This is deliberately a v0.1: the three node types above, one oracle per
run, and live visualization. Not yet wired into the UI (the engine
already supports all of it): per-Sigil resilience policies, Wards,
Codex-backed pause/resume and time-travel from the canvas, full `summon`
entities as single nodes (pending the engine's Circle/subgraph feature),
and trace export. The spec format is the stable seam all of that will
grow through.
