# Roadmap — absorbing the power of n8n and LangGraph

The goal of this document: map every capability that makes **LangGraph**
(the agent-orchestration standard) and **n8n** (the automation standard)
powerful, mark what Sanctum already has, and plan the rest — so the
Sanctum ecosystem (engine + Studio + Grimoire) can fully replace both
for local-first agent work. Ordered by leverage, not alphabet.

Legend: ✅ shipped · 🟡 partial · 🔴 planned

## Where we already stand

| Capability | Theirs | Sanctum today |
|---|---|---|
| Cyclic state graph, conditional edges | LangGraph | ✅ Ritual/Rite, routers, `recursion_limit` |
| Deterministic parallelism (supersteps) | LangGraph (Pregel) | ✅ BSP scheduler, insertion-order reducers |
| Checkpointing / resume / time-travel | LangGraph | ✅ Codex/Seals (`seal_id` + `updates`) |
| Human-in-the-loop interrupts | LangGraph | ✅ `interrupt()` + resume with `updates` |
| Streaming (updates/values/tokens/custom) | LangGraph | ✅ Omens + `astream` modes + writer |
| Wait-all joins (merge node) | both | ✅ `join="all"` (v0.3 engine) |
| Retries / timeouts / error routing | n8n error workflow | ✅ SigilPolicy + `on_error` + `__errors__` |
| Middleware / guardrails | LangChain | ✅ Wards (audit, usage, redact, veto) |
| Tool registry by convention | LangChain hub | ✅ Tome / AgentGrimoire folders |
| Robust tool-calling for small models | — (neither!) | ✅ PromptedSpellCalling + repair layer |
| Visual builder + live execution | n8n | ✅ Studio canvas + SSE |
| Run history + inspector | n8n executions view | ✅ Studio chronicle (SQLite) |
| Execution traces | LangSmith (paid, cloud) | ✅ TraceRecorder + self-contained HTML viewer |
| Credentials/providers manager in the UI | n8n credentials | ✅ Studio oracles tab (incl. llama-server lifecycle) |
| Execute Command node + console | n8n | ✅ Studio v0.3 |
| Containerized deploy | n8n docker | ✅ Dockerfile + compose (+ Ollama profile) |

## Phase next (engine) — the two structural gaps

1. **Circle — subgraphs** (LangGraph: subgraphs; n8n: sub-workflows) ✅ shipped in engine 0.3.0 (`circle()`, `CircleEchoed`; Studio entity node)
   A compiled Rite mountable as a single Sigil: `add_sigil("triage",
   circle(rite, input_map=..., output_map=...))`. Isolated Aether with
   explicit mapping in/out; nested Omens re-emitted with a `circle`
   prefix; Seals nest under the parent Invocation. This unlocks
   `summon(...)` as a *node* (an Entity inside a larger pipeline) — the
   single most requested composition pattern.

2. **Dynamic fan-out — map-reduce** (LangGraph: `Send` API) ✅ shipped in engine 0.3.0 as `scatter(fn, over=..., into=...)` — a Sigil factory (bounded concurrency, item-order results) rather than a scheduler extension: same capability, BSP frontier untouched
   Today the frontier is static per edge. Add `scatter(target, items)`:
   a Sigil returns N dynamic activations of the same target, each with
   its own payload slice; `join="all"` (already shipped) is the reduce
   barrier. Design constraint: activation payloads must be recorded in
   Seals so resume/time-travel replay identically.

## Phase after (triggers — n8n's soul)

3. **Triggers as first-class invocations** ✅ webhook (`POST /hook/<ritual>`, optional token) + cron (daemon thread over data/triggers.json, dashboard board) — Studio v0.4; watch trigger still 🔴
   n8n's core value is "something happened → run the workflow". Studio
   server-side schedulers, all writing to the same chronicle:
   - **Webhook trigger**: `POST /hook/<ritual>` invokes a library rite
     with the request body as initial Aether (auth token per hook).
   - **Cron trigger**: schedule stored with the rite (`stdlib` sched or
     APScheduler-free loop thread).
   - **Watch trigger**: filesystem glob polling (local-first spirit).
   Engine stays pure — triggers are a Studio concern.

3.5. **Human-in-the-loop + time-travel from the UI** ✅ Studio v0.5 —
   approval node (engine `interrupt()` + per-run SqliteCodex), amber
   resume strip, interrupted runs resumable from the chronicle, Seal
   list per run with resume-from-here (time-travel). Engine 0.4.0 adds
   interrupt/resume *through Circles* (stable inner invocation ids).

4. **Error rituals** (n8n error workflow) 🟡 (per-sigil `on_error` exists)
   A library-level hook: "when any run of rite X fails, invoke rite Y
   with `{error, aether, run_id}`". Pure Studio feature over the
   existing chronicle.

## Phase after that (scale & ergonomics)

5. **Oracle tokens inside `summon`** ✅ engine 0.4.0 — `stream_response()` streams content deltas live while accumulating tool calls; the ReAct loop forwards them through the Sigil writer.
6. **Seal write-behind** 🔴 — background queue, opt-in
   (`codex_mode="write_behind"`), flushed on interrupt/finish.
7. **Multi-oracle rituals** 🔴 (Studio) — per-node provider override
   (spec: `config.provider`), so a cheap local 0.5B routes and a 14B
   writes.
8. **Template gallery** 🔴 (n8n templates) — `examples/` grows into a
   browsable gallery in the dashboard with one-click "open in editor".
9. **Expression language** 🟡 — `{key}` templates exist; add filters
   (`{key|upper}`, `{key|json}`, `{key[0]}`) with a tiny stdlib-only
   parser. No JS eval, no sandbox risk.
10. **Queue mode / concurrent runs** 🟡 — runs are already threaded;
    add a max-concurrency gate + per-run cancel button in the UI.

## Explicit non-goals (positioning guardrails)

- **No cloud, no accounts, no telemetry** — ever. That is the moat.
- **No JS-in-node execution** (n8n's Code node): Spells are Python by
  convention; the command node covers the shell.
- **No feature-parity chase with LangGraph's cloud platform**
  (deployments, threads API): local-first means the Studio *is* the
  platform.
- **Node/npm build steps**: the Studio stays vanilla JS on purpose —
  zero build, view-source friendly, hackable.

## Sequencing

| Sprint | Deliverable |
|---|---|
| next | Circle (engine) + summon-as-node (Studio) |
| +1 | scatter/map-reduce (engine) + dynamic fan-out in canvas |
| +2 | webhook + cron triggers (Studio) + error rituals |
| +3 | expression filters, template gallery, multi-oracle, cancel/queue |
| then | engine 0.4: write-behind Seals, summon token streaming |
