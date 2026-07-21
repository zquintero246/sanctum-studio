# Sanctum Studio

*The ritual chamber, made visible.*

A local-first **visual builder, live run viewer and dashboard** for
[sanctum-engine](https://github.com/zquintero246/sanctum-engine): drag
Sigils onto a canvas, bind edges and conditional routers without writing
code, then invoke the Ritual and watch every superstep animate in real
time — nodes light up as they execute, deltas stream into the log, and
the Aether updates live. Every invocation is chronicled locally (SQLite)
with its full Omen stream and an engine-rendered execution trace. Powered
entirely by the engine's public API; no accounts, no telemetry, no
external requests.

## Quickstart

```powershell
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\python -m studio.app
# -> http://127.0.0.1:7457
```

You land on the **dashboard**: rites inscribed in the library, the
invocation log (inspect any past run — full omen stream, final Aether,
one-click execution trace), and the chamber's stats. The UI is
**bilingual** — English/Spanish, auto-detected from the browser and
switchable from the top bar (`?lang=es` forces it). Switch to the
**rite editor**, open the **EXAMPLES…** menu, load `scouts-join`, press
**▶ INVOKE**, and watch a fan-out converge through a wait-all barrier —
no model needed. `counter-loop` is the minimal cycle, `writer-critic` a
two-oracle revision loop, and `grimoire-calculator` casts a real Spell
from [AgentGrimoire](https://github.com/zquintero246/AgentGrimoire).

## What you can build without code

| Piece | On the canvas |
|---|---|
| **Sigils** | three node types: **Oracle** (consult the LLM with a prompt template), **Spell** (cast a tool from the Grimoire), **Transform** (shape the Aether: templates, literals, loop counters) |
| **Edges** | drag from a node's right port onto another node; fan-out by drawing several |
| **Cycles** | switch a node to *conditional router* and add rules (`verdict contains APPROVED → END`, default → `write`) — first match wins |
| **Joins** | set a node's fan-in to `all`: it becomes a barrier that waits for every static predecessor, even across uneven branches |
| **Resilience** | per-node timeout, retries with backoff, and an on-error fallback node — failures land in `__errors__`, visible live |
| **Wards** | regex redaction patterns: matching content is masked to `[REDACTED]` before it touches state, seals or logs |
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
targets…). **Inscribe** saves the rite into the Studio's library, on
disk, next to its run history.

## The chronicle

Every invocation is recorded to a local SQLite database
(`data/history.sqlite3`, override the location with
`SANCTUM_STUDIO_DATA`): spec snapshot, full Omen stream, outcome, final
Aether. From the dashboard you can **inspect** any run or open its
**trace** — the engine's own self-contained HTML viewer
(`sanctum.omens.tracing.render_trace`): graph layout, superstep timeline,
per-Sigil deltas and durations. One file, zero external requests.

## How it works

- The canvas serializes to a small JSON **ritual spec** (export/open it
  from the toolbar; it also autosaves to localStorage).
- `studio/interpreter.py` turns a spec into a compiled `Rite` using only
  sanctum's public API (`Ritual`, `AetherSchema`, conduits/reducers,
  conditional edges, `SigilPolicy`, `join="all"`, `RedactWard`). Fully
  tested.
- `studio/app.py` (Flask) runs invocations on a worker thread, attaches a
  `TraceRecorder`, chronicles the run (`studio/history.py`), and bridges
  `Rite.astream(mode={"omens","values","tokens"})` to the browser over
  Server-Sent Events; the UI is vanilla JS, no build step.

Run the tests:

```powershell
.venv\Scripts\pip install pytest pytest-asyncio
.venv\Scripts\pytest
```

> **Engine version**: wait-all joins (`join="all"`) need a sanctum-engine
> newer than 0.2.0 — until 0.3 ships to PyPI, install the engine from
> source (`pip install -e ../sanctum`). Everything else runs on 0.2.0.

## Scope (v0.2) and roadmap

v0.2 adds the dashboard + chronicle (run history, inspector, traces), the
rituals library, wait-all joins, per-node policies and redaction wards —
and the studio's own necro-terminal identity (boot sequence, animated
ASCII sigil, ES/EN interface, canvas pan/zoom/fit, undo, grid snap). Still ahead (the engine already
supports most of it): Codex-backed pause/resume and time-travel from the
canvas, `summon` entities as single nodes (pending the engine's
Circle/subgraph feature), and multi-oracle runs. The spec format is the
stable seam all of that grows through.
