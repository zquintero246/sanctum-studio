/* SANCTVM://STUDIO — canvas editor + live run viewer + chronicle dashboard.
   Vanilla JS on purpose: local-first, no build step, no external requests. */
"use strict";

/* ------------------------------------------------------------- i18n */

const STR = {
  en: {
    "nav.overview": "OVERVIEW", "nav.rituals": "RITES",
    "nav.invocations": "INVOCATIONS", "nav.triggers": "TRIGGERS",
    "nav.oracles": "ORACLES", "nav.workshop": "WORKSHOP",
    "nav.editor": "RITE EDITOR",
    "ov.recent": "RECENT INVOCATIONS", "ov.all": "see all →",
    "rit.note": "your saved flows — open one in the editor, delete it, or call it from outside via its web address",
    "inv.note": "every time a flow runs it lands here — open one to see what happened step by step, or wake up a paused one",
    "trg.add": "SCHEDULE A RITE",
    "help.title": "HOW THE CHAMBER WORKS — in plain words",
    "help.body": `
<h3>THE IDEA</h3>
<p>You draw a <b>flow of steps</b> on a canvas (here a flow is called a
<b>rite</b> and each step a <b>sigil</b>). All steps share one bag of
data — the <b>Aether</b> — each step reads it, does its thing, and
writes something back. Steps can loop, branch, run in parallel, call an
AI model or pause to ask <em>you</em>. Everything runs on this machine.</p>
<h3>FIRST STEPS</h3>
<ol>
<li><b>Get a brain</b> — in <b>Oracles</b>, connect a local model (or skip
this: the <b>scripted</b> oracle lets you test flows with fixed answers,
no model needed).</li>
<li><b>Open an example</b> — in the editor, pick one from EXAMPLES…
(<em>approval-gate</em> is a great first one).</li>
<li><b>Press ▶ INVOKE</b> — watch the nodes light up live, the log
narrate every step, and the data bag update in real time.</li>
<li><b>Look back</b> — every run is saved in <b>Invocations</b>: open it,
see each step's timing, resume it if it paused, or rewind it.</li>
</ol>
<h3>WHAT THE WORDS MEAN</h3>
<table>
<tr><td>Rite</td><td>a flow / workflow — what you draw</td></tr>
<tr><td>Sigil</td><td>one step / node of the flow</td></tr>
<tr><td>Aether</td><td>the shared data bag every step reads and writes</td></tr>
<tr><td>Conduit</td><td>one key of that bag, with a rule for how new values merge (overwrite, append to a list, sum…)</td></tr>
<tr><td>Oracle</td><td>the AI model that answers (llama.cpp, Ollama…)</td></tr>
<tr><td>Arcana</td><td>the model's name, e.g. qwen2.5-3b</td></tr>
<tr><td>Spell</td><td>a tool the model can use (calculator, read a file…)</td></tr>
<tr><td>Grimoire</td><td>your collection of tools</td></tr>
<tr><td>Entity</td><td>a full agent in ONE node: thinks, uses its tools, answers</td></tr>
<tr><td>Invocation</td><td>one run of a rite</td></tr>
<tr><td>Seal</td><td>a checkpoint — lets a run pause, resume and time-travel</td></tr>
<tr><td>Omen</td><td>a live event from a running rite (what the log shows)</td></tr>
<tr><td>Superstep</td><td>one tick: all active steps run, results merge, next steps wake</td></tr>
</table>
<h3>HANDY KEYS</h3>
<p><kbd>Shift</kbd>+drag select · <kbd>Ctrl</kbd>+click multi-select ·
<kbd>Del</kbd> delete · <kbd>Ctrl</kbd><kbd>C</kbd>/<kbd>V</kbd>/<kbd>D</kbd>
copy/paste/duplicate · <kbd>Ctrl</kbd><kbd>Z</kbd>/<kbd>Y</kbd> undo/redo ·
<kbd>Ctrl</kbd><kbd>A</kbd> all · right-click for menus · wheel zooms ·
drag empty canvas to pan · <kbd>Ctrl</kbd><kbd>\`</kbd> console</p>`,
    "tab.dashboard": "DASHBOARD", "tab.editor": "RITE EDITOR",
    "top.examples": "EXAMPLES…", "top.new": "NEW", "top.open": "OPEN",
    "top.export": "EXPORT", "top.inscribe": "INSCRIBE",
    "top.validate": "VALIDATE", "top.invoke": "▶ INVOKE",
    "hero.overline": "// local-first agent orchestration",
    "hero.title": "THE CHAMBER",
    "hero.blurb": "Draw the circle. Bind the sigils. Invoke — and watch every superstep of the rite unfold live. Nothing leaves this machine.",
    "hero.new": "+ DRAW A NEW RITE", "hero.refresh": "↻ REFRESH",
    "stat.rituals": "rites inscribed", "stat.runs": "invocations",
    "stat.manifested": "manifested", "stat.failed": "failed",
    "stat.supersteps": "supersteps run", "stat.spells": "spells in grimoire",
    "board.library": "RITUALS LIBRARY", "board.log": "INVOCATION LOG",
    "lib.empty": "// nothing inscribed yet — draw a rite and press INSCRIBE",
    "lib.sigils": (n) => `${n} sigil${n === 1 ? "" : "s"}`,
    "lib.inscribed": (ago) => `inscribed ${ago}`,
    "lib.open": "open", "lib.burn": "burn",
    "runs.empty": "// no invocations recorded",
    "runs.steps": (n) => `${n} steps`,
    "runs.inspect": "inspect", "runs.trace": "trace",
    "insp.trace": "OPEN TRACE", "insp.omens": "OMEN STREAM",
    "insp.aether": "FINAL AETHER", "insp.noomens": "// no omens recorded",
    "insp.more": (n) => `… ${n} more omens`,
    "grimoire.line": (path, n) => `$ grimoire bound :: ${path} :: ${n} spells`,
    "grimoire.none": "$ no grimoire found — set SANCTUM_STUDIO_GRIMOIRE",
    "grimoire.offline": "$ backend offline — start `python -m studio.app`",
    "pal.oracle": "consult the LLM", "pal.transform": "shape the Aether",
    "pal.spell": "cast a tool", "pal.grimoire": "GRIMOIRE", "pal.howto": "HOW TO",
    "pal.nogrimoire": "no grimoire found", "pal.offline": "backend offline",
    "help.text": "Drag nodes to place them. Drag from a node's <b>right port</b> onto another node to bind an edge; drag from <b>START</b> to choose the entry. Double-click an edge to sever it. <b>Drag empty canvas</b> to pan, <b>wheel</b> to zoom, <b>Ctrl+Z</b> to undo. Select a node to configure it — or click empty canvas for ritual settings.",
    "run.input": "INITIAL AETHER", "run.log": "RUN LOG",
    "run.scripted": "scripted — fixed responses, no model",
    "run.openai": "openai-compatible — llama-server, ollama /v1…",
    "run.scriptph": "one response per line, consumed in order by every oracle sigil",
    "live": "(live)",
    "sl.dashboard": "SANCTVM STUDIO — the chamber is open",
    "sl.editor": (name) => `RITE EDITOR — ${name}`,
    "sl.right": "⚑ local-only · no telemetry",
    "sl.invoking": (id) => `▶ invoking ${id}…`,
    "sl.done": "✦ rite manifested · ⚑ local-only",
    "sl.failed": "☠ invocation failed · ⚑ local-only",
    "st.startend": "START cannot bind directly to END.",
    "st.routed": (id) => `'${id}' routes conditionally — edit its rules in the panel instead.`,
    "st.routeredges": "Router edges are edited in the panel →",
    "st.taken": (id) => `'${id}' is taken.`,
    "st.badjson": (msg) => `Initial Aether is not valid JSON: ${msg}`,
    "st.valid": "The Ritual compiles: the graph is sound.",
    "st.inscribed": (f) => `Inscribed into the library as ${f}.`,
    "st.inscribefail": "Could not inscribe the ritual.",
    "st.loadfail": (msg) => `Could not load spec: ${msg}`,
    "st.undo": "Undone.", "st.nothingundo": "Nothing to undo.",
    "st.redo": "Redone.", "st.nothingredo": "Nothing to redo.",
    "st.copied": (n) => `${n} sigil${n === 1 ? "" : "s"} copied.`,
    "ctx.duplicate": "duplicate", "ctx.copy": "copy",
    "ctx.delete": "delete selection", "ctx.sever": "sever edge",
    "ctx.paste": "paste", "ctx.selectall": "select all", "ctx.fit": "fit view",
    "log.started": (id) => `invocation started (run ${id})`,
    "log.began": (id) => `rite began — invocation ${id}`,
    "log.superstep": (n, f) => `── superstep ${n}: {${f}}`,
    "log.sigilbegan": (s) => `   ${s} began`,
    "log.retry": (n, s, c) => `   retry #${n} of ${s} (${c})`,
    "log.veto": (s, w, r) => `   delta of ${s} VETOED by ${w}: ${r}`,
    "log.seal": (id) => `   seal ${id} written`,
    "log.manifested": "✦ rite manifested",
    "props.ritual": "RITUAL", "props.canvas": "canvas settings",
    "props.limit": "Recursion limit",
    "props.conduits": "Conduits", "props.conduits.hint": "(state channels & reducers)",
    "props.noconduits": "No conduits declared: every key defaults to overwrite. Declare one to append, add or merge instead.",
    "props.addconduit": "+ conduit",
    "props.conduitnote": "Sigils write partial deltas; each conduit's reducer decides how a delta merges into the Aether. <b>append</b> accumulates lists, <b>add</b> sums (loop counters!), <b>merge_dict</b> merges dicts.",
    "props.wards": "░ WARDS — REDACTION",
    "props.nowards": "No redaction patterns. Every delta that matches a pattern is masked to [REDACTED] before it touches the Aether, the Seals or the logs.",
    "props.addpattern": "+ pattern",
    "props.name": "Name", "props.sigil": (t) => `${t} sigil`,
    "props.role": "System role (optional)", "props.prompt": "Prompt — use {aether_keys}",
    "props.outresp": "Write response to key", "props.mode": "Mode",
    "props.modetpl": "template (render text)", "props.modeval": "literal value (JSON)",
    "props.template": "Template — use {aether_keys}", "props.value": "Value (JSON)",
    "props.outkey": "Write to key", "props.spell": "Spell",
    "props.args": "Arguments — values are templates", "props.addarg": "+ argument",
    "props.outresult": "Write result to key", "props.routing": "Routing",
    "props.static": "static edges (drag on canvas)", "props.router": "conditional router",
    "props.addrule": "+ rule", "props.default": "Default target",
    "props.rulenote": "Rules check the Aether after each superstep, first match wins. Targeting this sigil from itself (via another sigil) closes a loop.",
    "props.joinhead": "░ JOIN & RESILIENCE", "props.join": "Fan-in join",
    "props.joinany": "any — run on first activation",
    "props.joinall": "all — wait for every static predecessor",
    "props.joinnote": "join=all turns this sigil into a barrier: it runs once, after ALL incoming static edges have fired (uneven branches welcome).",
    "props.timeout": "timeout s", "props.retries": "retries",
    "props.onerror": "On definitive failure, run",
    "props.fail": "— fail the invocation —",
    "props.duplicate": "Duplicate sigil", "props.remove": "Remove sigil",
    "tab.oracles": "ORACLES",
    "orc.list": "BOUND ORACLES", "orc.add": "BIND A NEW ORACLE",
    "orc.kind": "Kind", "orc.name": "Name", "orc.optional": "(optional)",
    "orc.arcana": "Default model (arcana)", "orc.bind": "⚭ BIND",
    "orc.note": "llama.cpp oracles are launched and stopped by the Studio itself — no terminal needed. Everything is stored locally in data/providers.json; keys never leave this machine.",
    "orc.empty": "// no oracles bound — bind one on the right, then pick it in the run bar",
    "orc.test": "probe", "orc.start": "ignite", "orc.stop": "extinguish",
    "orc.models": (n, ms) => `⚡ reachable · ${ms}ms · ${n} model${n === 1 ? "" : "s"}:`,
    "orc.saved": "Oracle bound.",
    "orc.started": "llama-server ignited — probe it in a few seconds (first load is slow).",
    "orc.stopped": "llama-server extinguished.",
    "pal.command": "run a shell command",
    "props.command": "Command — use {aether_keys}",
    "props.cmdtimeout": "Timeout (seconds)",
    "props.outcmd": "Write output to key",
    "pal.entity": "summon an agent with bound spells",
    "props.entityrole": "Nature (system role)",
    "props.entityprompt": "Petition — use {aether_keys}",
    "props.bindspells": "Bound spells — the entity's claws",
    "props.nospells": "No spells in the grimoire to bind.",
    "props.entityloops": "Inner loop limit",
    "props.outanswer": "Write final answer to key",
    "props.entitynote": "The entity is a full agent in ONE node: it thinks, casts its bound spells and answers — the inner loop is echoed to the run log.",
    "run.bar": "INVOCATION BAR",
    "pal.approval": "pause for a human verdict",
    "props.question": "Question — use {aether_keys}",
    "props.gatekey": "Wait for Aether key",
    "props.approvalnote": "When the key is still empty, the rite PAUSES (engine interrupt) and a Seal is written. Answer from the amber strip — or later, from the chronicle — and the rite resumes exactly where it stopped.",
    "hitl.resume": "RESUME",
    "hitl.paused": (sigil, reason) => `⏸ paused at ${sigil}: ${reason}`,
    "hitl.resumed": "the rite stirs again…",
    "insp.seals": "SEALS — TIME-TRAVEL",
    "insp.noseals": "// no seals recorded",
    "insp.travel": "resume here",
    "runs.resume": "resume",
    "orc.chat": "commune",
    "trg.title": "TRIGGERS", "trg.min": "min",
    "trg.hooknote": "Cron fires from the Studio itself. Any library rite is also webhook-invokable: POST /hook/<file> with the initial Aether as JSON body.",
    "trg.empty": "// no schedules — pick a rite below",
    "trg.every": (n) => `every ${n}m`,
    "trg.fired": (n) => `fired ${n}×`,
    "wk.title": "WORKSHOP — MODELS", "wk.forge": "GGUF FORGE — llama.cpp",
    "wk.local": "ON DISK", "wk.fetch": "FETCH", "wk.pull": "PULL",
    "wk.bind": "bind", "wk.have": "✓ on disk", "wk.offline": "daemon offline",
    "wk.bound": (port) => `Oracle bound on port ${port} — ignite it from the list above.`,
    "wk.nodisk": "// nothing forged yet",
    "wk.noollama": "// no models in the daemon",
    "seance.send": "SPEAK", "seance.clear": "CLEAR",
    "seance.ph": "speak to the oracle…",
    "seance.you": "you", "seance.oracle": "the oracle",
    "boot.lines": ["> opening the sanctum…", "> binding the grimoire…",
      "> tracing the circle…", "> the chamber is ready."],
    "boot.skip": "[ click to skip ]",
    "ago.s": (n) => `${n}s ago`, "ago.m": (n) => `${n}m ago`,
    "ago.h": (n) => `${n}h ago`, "ago.d": (n) => `${n}d ago`,
  },
  es: {
    "nav.overview": "TABLERO", "nav.rituals": "RITOS",
    "nav.invocations": "INVOCACIONES", "nav.triggers": "TRIGGERS",
    "nav.oracles": "ORÁCULOS", "nav.workshop": "TALLER",
    "nav.editor": "EDITOR DEL RITO",
    "ov.recent": "INVOCACIONES RECIENTES", "ov.all": "ver todas →",
    "rit.note": "tus flujos guardados — abre uno en el editor, bórralo, o llámalo desde fuera con su dirección web",
    "inv.note": "cada vez que un flujo corre, aterriza aquí — ábrelo para ver qué pasó paso a paso, o despierta uno pausado",
    "trg.add": "PROGRAMAR UN RITO",
    "help.title": "CÓMO FUNCIONA LA CÁMARA — en cristiano",
    "help.body": `
<h3>LA IDEA</h3>
<p>Dibujas un <b>flujo de pasos</b> en un lienzo (aquí un flujo se llama
<b>rito</b> y cada paso <b>sigil</b>). Todos los pasos comparten una
bolsa de datos — el <b>Aether</b> — cada paso la lee, hace lo suyo, y
escribe algo de vuelta. Los pasos pueden hacer ciclos, ramificarse,
correr en paralelo, llamar a un modelo de IA o pausarse para
preguntarte <em>a ti</em>. Todo corre en esta máquina.</p>
<h3>PRIMEROS PASOS</h3>
<ol>
<li><b>Consigue un cerebro</b> — en <b>Oráculos</b>, conecta un modelo
local (o sáltatelo: el oráculo <b>guionado</b> te deja probar flujos con
respuestas fijas, sin modelo).</li>
<li><b>Abre un ejemplo</b> — en el editor, elige uno en EJEMPLOS…
(<em>approval-gate</em> es ideal para empezar).</li>
<li><b>Pulsa ▶ INVOCAR</b> — mira los nodos encenderse en vivo, el
registro narrar cada paso, y la bolsa de datos actualizarse en tiempo
real.</li>
<li><b>Mira atrás</b> — cada corrida queda en <b>Invocaciones</b>:
ábrela, ve el tiempo de cada paso, reanúdala si se pausó, o
rebobínala.</li>
</ol>
<h3>QUÉ SIGNIFICAN LAS PALABRAS</h3>
<table>
<tr><td>Rito</td><td>un flujo / workflow — lo que dibujas</td></tr>
<tr><td>Sigil</td><td>un paso / nodo del flujo</td></tr>
<tr><td>Aether</td><td>la bolsa de datos compartida que todo paso lee y escribe</td></tr>
<tr><td>Conduit</td><td>una clave de esa bolsa, con su regla de fusión (sobrescribir, añadir a una lista, sumar…)</td></tr>
<tr><td>Oracle</td><td>el modelo de IA que responde (llama.cpp, Ollama…)</td></tr>
<tr><td>Arcana</td><td>el nombre del modelo, p. ej. qwen2.5-3b</td></tr>
<tr><td>Spell</td><td>una herramienta que el modelo puede usar (calculadora, leer un archivo…)</td></tr>
<tr><td>Grimorio</td><td>tu colección de herramientas</td></tr>
<tr><td>Entity</td><td>un agente completo en UN nodo: piensa, usa sus herramientas, responde</td></tr>
<tr><td>Invocación</td><td>una corrida de un rito</td></tr>
<tr><td>Seal</td><td>un checkpoint — permite pausar, reanudar y viajar en el tiempo</td></tr>
<tr><td>Omen</td><td>un evento en vivo de un rito corriendo (lo que muestra el registro)</td></tr>
<tr><td>Superstep</td><td>un tic: corren todos los pasos activos, se fusionan resultados, despiertan los siguientes</td></tr>
</table>
<h3>TECLAS ÚTILES</h3>
<p><kbd>Shift</kbd>+arrastre selecciona · <kbd>Ctrl</kbd>+click multi ·
<kbd>Supr</kbd> elimina · <kbd>Ctrl</kbd><kbd>C</kbd>/<kbd>V</kbd>/<kbd>D</kbd>
copiar/pegar/duplicar · <kbd>Ctrl</kbd><kbd>Z</kbd>/<kbd>Y</kbd>
deshacer/rehacer · <kbd>Ctrl</kbd><kbd>A</kbd> todo · click derecho para
menús · la rueda hace zoom · arrastra el lienzo vacío para moverte ·
<kbd>Ctrl</kbd><kbd>\`</kbd> consola</p>`,
    "tab.dashboard": "TABLERO", "tab.editor": "EDITOR DEL RITO",
    "top.examples": "EJEMPLOS…", "top.new": "NUEVO", "top.open": "ABRIR",
    "top.export": "EXPORTAR", "top.inscribe": "INSCRIBIR",
    "top.validate": "VALIDAR", "top.invoke": "▶ INVOCAR",
    "hero.overline": "// orquestación de agentes, local-first",
    "hero.title": "LA CÁMARA",
    "hero.blurb": "Traza el círculo. Liga los sigils. Invoca — y mira cada superstep del rito desplegarse en vivo. Nada sale de esta máquina.",
    "hero.new": "+ TRAZAR UN RITO", "hero.refresh": "↻ REFRESCAR",
    "stat.rituals": "ritos inscritos", "stat.runs": "invocaciones",
    "stat.manifested": "manifestados", "stat.failed": "fallidos",
    "stat.supersteps": "supersteps", "stat.spells": "spells en el grimorio",
    "board.library": "BIBLIOTECA DE RITOS", "board.log": "CRÓNICA DE INVOCACIONES",
    "lib.empty": "// aún no hay nada inscrito — traza un rito y pulsa INSCRIBIR",
    "lib.sigils": (n) => `${n} sigil${n === 1 ? "" : "s"}`,
    "lib.inscribed": (ago) => `inscrito ${ago}`,
    "lib.open": "abrir", "lib.burn": "quemar",
    "runs.empty": "// no hay invocaciones registradas",
    "runs.steps": (n) => `${n} pasos`,
    "runs.inspect": "inspección", "runs.trace": "traza",
    "insp.trace": "VER TRAZA", "insp.omens": "FLUJO DE OMENS",
    "insp.aether": "AETHER FINAL", "insp.noomens": "// sin omens registrados",
    "insp.more": (n) => `… ${n} omens más`,
    "grimoire.line": (path, n) => `$ grimorio ligado :: ${path} :: ${n} spells`,
    "grimoire.none": "$ no hay grimorio — define SANCTUM_STUDIO_GRIMOIRE",
    "grimoire.offline": "$ backend caído — lanza `python -m studio.app`",
    "pal.oracle": "consulta al LLM", "pal.transform": "moldea el Aether",
    "pal.spell": "lanza una herramienta", "pal.grimoire": "GRIMORIO", "pal.howto": "CÓMO SE USA",
    "pal.nogrimoire": "no hay grimorio", "pal.offline": "backend caído",
    "help.text": "Arrastra los nodos para colocarlos. Arrastra desde el <b>puerto derecho</b> de un nodo hasta otro para ligar un edge; arrastra desde <b>START</b> para elegir la entrada. Doble clic sobre un edge lo corta. <b>Arrastra el lienzo vacío</b> para desplazarte, <b>rueda</b> para zoom, <b>Ctrl+Z</b> deshace. Selecciona un nodo para configurarlo — o clic en el lienzo vacío para los ajustes del ritual.",
    "run.input": "AETHER INICIAL", "run.log": "REGISTRO",
    "run.scripted": "guionado — respuestas fijas, sin modelo",
    "run.openai": "openai-compatible — llama-server, ollama /v1…",
    "run.scriptph": "una respuesta por línea, consumidas en orden por cada sigil oracle",
    "live": "(en vivo)",
    "sl.dashboard": "SANCTVM STUDIO — la cámara está abierta",
    "sl.editor": (name) => `EDITOR DEL RITO — ${name}`,
    "sl.right": "⚑ solo local · sin telemetría",
    "sl.invoking": (id) => `▶ invocando ${id}…`,
    "sl.done": "✦ rito manifestado · ⚑ solo local",
    "sl.failed": "☠ invocación fallida · ⚑ solo local",
    "st.startend": "START no puede ligarse directo a END.",
    "st.routed": (id) => `'${id}' enruta condicionalmente — edita sus reglas en el panel.`,
    "st.routeredges": "Los edges del router se editan en el panel →",
    "st.taken": (id) => `'${id}' ya está ocupado.`,
    "st.badjson": (msg) => `El Aether inicial no es JSON válido: ${msg}`,
    "st.valid": "El Ritual compila: el grafo es sólido.",
    "st.inscribed": (f) => `Inscrito en la biblioteca como ${f}.`,
    "st.inscribefail": "No se pudo inscribir el ritual.",
    "st.loadfail": (msg) => `No se pudo cargar el spec: ${msg}`,
    "st.undo": "Deshecho.", "st.nothingundo": "Nada que deshacer.",
    "st.redo": "Rehecho.", "st.nothingredo": "Nada que rehacer.",
    "st.copied": (n) => `${n} sigil${n === 1 ? "" : "s"} copiado${n === 1 ? "" : "s"}.`,
    "ctx.duplicate": "duplicar", "ctx.copy": "copiar",
    "ctx.delete": "eliminar selección", "ctx.sever": "cortar edge",
    "ctx.paste": "pegar", "ctx.selectall": "seleccionar todo", "ctx.fit": "encuadrar",
    "log.started": (id) => `invocación iniciada (run ${id})`,
    "log.began": (id) => `el rito comenzó — invocación ${id}`,
    "log.superstep": (n, f) => `── superstep ${n}: {${f}}`,
    "log.sigilbegan": (s) => `   ${s} comenzó`,
    "log.retry": (n, s, c) => `   reintento #${n} de ${s} (${c})`,
    "log.veto": (s, w, r) => `   delta de ${s} VETADO por ${w}: ${r}`,
    "log.seal": (id) => `   seal ${id} escrito`,
    "log.manifested": "✦ el rito se manifestó",
    "props.ritual": "RITUAL", "props.canvas": "ajustes del lienzo",
    "props.limit": "Límite de recursión",
    "props.conduits": "Conduits", "props.conduits.hint": "(canales de estado y reducers)",
    "props.noconduits": "Sin conduits declarados: toda clave usa overwrite por defecto. Declara uno para append, add o merge.",
    "props.addconduit": "+ conduit",
    "props.conduitnote": "Los sigils escriben deltas parciales; el reducer de cada conduit decide cómo se funde el delta en el Aether. <b>append</b> acumula listas, <b>add</b> suma (¡contadores de ciclo!), <b>merge_dict</b> funde dicts.",
    "props.wards": "░ WARDS — REDACCIÓN",
    "props.nowards": "Sin patrones de redacción. Todo delta que calce con un patrón se enmascara a [REDACTED] antes de tocar el Aether, los Seals o los logs.",
    "props.addpattern": "+ patrón",
    "props.name": "Nombre", "props.sigil": (t) => `sigil ${t}`,
    "props.role": "Rol de sistema (opcional)", "props.prompt": "Prompt — usa {claves_del_aether}",
    "props.outresp": "Escribir respuesta en la clave", "props.mode": "Modo",
    "props.modetpl": "plantilla (renderiza texto)", "props.modeval": "valor literal (JSON)",
    "props.template": "Plantilla — usa {claves_del_aether}", "props.value": "Valor (JSON)",
    "props.outkey": "Escribir en la clave", "props.spell": "Spell",
    "props.args": "Argumentos — los valores son plantillas", "props.addarg": "+ argumento",
    "props.outresult": "Escribir resultado en la clave", "props.routing": "Enrutado",
    "props.static": "edges estáticos (arrastra en el lienzo)", "props.router": "router condicional",
    "props.addrule": "+ regla", "props.default": "Destino por defecto",
    "props.rulenote": "Las reglas revisan el Aether tras cada superstep; gana la primera que calce. Apuntar de vuelta a este sigil (vía otro) cierra un ciclo.",
    "props.joinhead": "░ JOIN Y RESILIENCIA", "props.join": "Join de entrada (fan-in)",
    "props.joinany": "any — corre a la primera activación",
    "props.joinall": "all — espera a todos los predecesores estáticos",
    "props.joinnote": "join=all vuelve este sigil una barrera: corre una sola vez, cuando TODOS sus edges estáticos entrantes han disparado (ramas desiguales bienvenidas).",
    "props.timeout": "timeout s", "props.retries": "reintentos",
    "props.onerror": "Si falla en definitiva, ejecutar",
    "props.fail": "— fallar la invocación —",
    "props.duplicate": "Duplicar sigil", "props.remove": "Eliminar sigil",
    "tab.oracles": "ORÁCULOS",
    "orc.list": "ORÁCULOS LIGADOS", "orc.add": "LIGAR UN ORÁCULO NUEVO",
    "orc.kind": "Tipo", "orc.name": "Nombre", "orc.optional": "(opcional)",
    "orc.arcana": "Modelo por defecto (arcana)", "orc.bind": "⚭ LIGAR",
    "orc.note": "Los oráculos llama.cpp los enciende y apaga el propio Studio — sin terminal. Todo se guarda localmente en data/providers.json; las claves nunca salen de esta máquina.",
    "orc.empty": "// no hay oráculos ligados — liga uno a la derecha y elígelo en la barra de invocación",
    "orc.test": "sondear", "orc.start": "encender", "orc.stop": "apagar",
    "orc.models": (n, ms) => `⚡ alcanzable · ${ms}ms · ${n} modelo${n === 1 ? "" : "s"}:`,
    "orc.saved": "Oráculo ligado.",
    "orc.started": "llama-server encendido — sondéalo en unos segundos (la primera carga es lenta).",
    "orc.stopped": "llama-server apagado.",
    "pal.command": "ejecuta un comando de shell",
    "props.command": "Comando — usa {claves_del_aether}",
    "props.cmdtimeout": "Timeout (segundos)",
    "props.outcmd": "Escribir salida en la clave",
    "pal.entity": "invoca un agente con spells ligados",
    "props.entityrole": "Naturaleza (rol de sistema)",
    "props.entityprompt": "Petición — usa {claves_del_aether}",
    "props.bindspells": "Spells ligados — las garras de la entidad",
    "props.nospells": "No hay spells en el grimorio para ligar.",
    "props.entityloops": "Límite del loop interno",
    "props.outanswer": "Escribir respuesta final en la clave",
    "props.entitynote": "La entidad es un agente completo en UN nodo: piensa, lanza sus spells ligados y responde — el loop interno se refleja en el registro.",
    "run.bar": "BARRA DE INVOCACIÓN",
    "pal.approval": "pausa para un veredicto humano",
    "props.question": "Pregunta — usa {claves_del_aether}",
    "props.gatekey": "Esperar la clave del Aether",
    "props.approvalnote": "Mientras la clave esté vacía, el rito se PAUSA (interrupt del motor) y se escribe un Seal. Responde desde la franja ámbar — o después, desde la crónica — y el rito reanuda exactamente donde quedó.",
    "hitl.resume": "REANUDAR",
    "hitl.paused": (sigil, reason) => `⏸ pausado en ${sigil}: ${reason}`,
    "hitl.resumed": "el rito despierta de nuevo…",
    "insp.seals": "SEALS — TIME-TRAVEL",
    "insp.noseals": "// sin seals registrados",
    "insp.travel": "reanudar aquí",
    "runs.resume": "reanudar",
    "orc.chat": "comulgar",
    "trg.title": "TRIGGERS", "trg.min": "min",
    "trg.hooknote": "El cron dispara desde el propio Studio. Todo rito de la biblioteca también es invocable por webhook: POST /hook/<archivo> con el Aether inicial como body JSON.",
    "trg.empty": "// sin horarios — elige un rito abajo",
    "trg.every": (n) => `cada ${n}m`,
    "trg.fired": (n) => `disparó ${n}×`,
    "wk.title": "TALLER — MODELOS", "wk.forge": "FORJA GGUF — llama.cpp",
    "wk.local": "EN DISCO", "wk.fetch": "TRAER", "wk.pull": "TRAER",
    "wk.bind": "ligar", "wk.have": "✓ en disco", "wk.offline": "daemon caído",
    "wk.bound": (port) => `Oráculo ligado en el puerto ${port} — enciéndelo en la lista de arriba.`,
    "wk.nodisk": "// aún no hay nada forjado",
    "wk.noollama": "// el daemon no tiene modelos",
    "seance.send": "HABLAR", "seance.clear": "LIMPIAR",
    "seance.ph": "háblale al oráculo…",
    "seance.you": "tú", "seance.oracle": "el oráculo",
    "boot.lines": ["> abriendo el sanctum…", "> ligando el grimorio…",
      "> trazando el círculo…", "> la cámara está lista."],
    "boot.skip": "[ clic para saltar ]",
    "ago.s": (n) => `hace ${n}s`, "ago.m": (n) => `hace ${n}m`,
    "ago.h": (n) => `hace ${n}h`, "ago.d": (n) => `hace ${n}d`,
  },
};

const urlLang = new URLSearchParams(location.search).get("lang");
let lang = urlLang || localStorage.getItem("studio-lang")
  || ((navigator.language || "en").toLowerCase().startsWith("es") ? "es" : "en");
if (!STR[lang]) lang = "en";
if (urlLang && STR[urlLang]) localStorage.setItem("studio-lang", urlLang);

function t(key, ...args) {
  const value = STR[lang][key] ?? STR.en[key] ?? key;
  return typeof value === "function" ? value(...args) : value;
}

function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  $("btn-lang").textContent = lang === "es" ? "EN" : "ES";
  $("hero-title").textContent = t("hero.title");
  $("hero-title").dataset.text = t("hero.title");
  $("help-text").innerHTML = t("help.text");
  $("oracle-script").placeholder = t("run.scriptph");
  $("live-hint").textContent = t("live");
  $("sl-right").textContent = t("sl.right");
}

/* ------------------------------------------------------------ state */

const NODE_W = 150, NODE_H = 56, GRID = 13;
const GLYPHS = { oracle: "◆", spell: "✦", transform: "≡", command: "$", entity: "☩", approval: "✋" };

let spec = null;            // the ritual spec being edited
let selected = null;        // node id | "__META__" | null (primary)
let selection = new Set();  // multi-selection of node ids
let selectedEdge = null;    // data-ekey of the selected edge, if any
let clipboard = null;       // copied sub-graph {sigils, edges, routers}
let grimoire = [];          // spell schemas from /api/spells
let drag = null;            // {kind:"node"|"edge"|"pan", ...}
let eventSource = null;     // active run stream
let noiseGlyphs = null;     // static decorative canvas glyphs
let sigilTimer = null;      // ascii sigil animation
let sigilT = 0;
let spinTimer = null;       // statusline spinner during runs
const undoStack = [];

const view = { x: 0, y: 0, scale: 1 };

const $ = (id) => document.getElementById(id);
const svg = $("canvas");

function esc(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

function freshSpec() {
  return {
    name: "untitled-ritual",
    recursion_limit: 25,
    conduits: {},
    wards: {},
    sigils: [],
    entry: [],
    edges: [],
    routers: [],
    meta: { start: { x: 60, y: 240 }, end: { x: 760, y: 240 } },
  };
}

function persist() {
  localStorage.setItem("sanctum-studio-spec", JSON.stringify(spec));
}

function snapshot() {
  undoStack.push(JSON.stringify(spec));
  if (undoStack.length > 60) undoStack.shift();
}

const redoStack = [];

function undo() {
  const previous = undoStack.pop();
  if (!previous) return status(t("st.nothingundo"), "");
  redoStack.push(JSON.stringify(spec));
  spec = JSON.parse(previous);
  selected = null;
  selection.clear();
  persist();
  render();
  status(t("st.undo"), "ok");
}

function redo() {
  const next = redoStack.pop();
  if (!next) return status(t("st.nothingredo"), "");
  undoStack.push(JSON.stringify(spec));
  spec = JSON.parse(next);
  selected = null;
  selection.clear();
  persist();
  render();
  status(t("st.redo"), "ok");
}

function mutate(fn) {
  snapshot();
  redoStack.length = 0;
  fn();
  persist();
  render();
}

function setSelection(ids, primary) {
  selection = new Set(ids);
  selected = primary !== undefined ? primary
    : selection.size === 1 ? [...selection][0]
    : selection.size > 1 ? "__META__" : null;
}

function nodeById(id) {
  return spec.sigils.find((s) => s.id === id) || null;
}

function routerOf(id) {
  return spec.routers.find((r) => r.source === id) || null;
}

function uniqueId(base) {
  let name = base, n = 2;
  while (nodeById(name)) name = `${base}_${n++}`;
  return name;
}

function fmtAgo(ts) {
  const s = Math.max(0, (Date.now() / 1000) - ts);
  if (s < 60) return t("ago.s", Math.round(s));
  if (s < 3600) return t("ago.m", Math.round(s / 60));
  if (s < 86400) return t("ago.h", Math.round(s / 3600));
  return t("ago.d", Math.round(s / 86400));
}

function fmtDur(s) {
  if (s == null) return "—";
  return s < 10 ? `${s.toFixed(2)}s` : `${Math.round(s)}s`;
}

/* ------------------------------------------------------------- boot */

const BOOT_SKULL = String.raw`
     ______
  .-"      "-.
 /            \
|              |
|,  .-.  .-.  ,|
| )(_o/  \o_)( |
|/     /\     \|
(_     ^^     _)
 \__|IIIIII|__/
  | \IIIIII/ |
  \          /
   '--------'`;

function bootSequence() {
  if (sessionStorage.getItem("studio-booted")) return;
  sessionStorage.setItem("studio-booted", "1");
  const boot = $("boot");
  boot.classList.remove("hidden");
  $("boot-skull").textContent = BOOT_SKULL;
  $("boot-hint").textContent = t("boot.skip");
  const lines = t("boot.lines");
  const target = $("boot-lines");
  let li = 0, ci = 0, done = false;
  const finish = () => {
    if (done) return;
    done = true;
    clearInterval(typer);
    boot.classList.add("fade");
    setTimeout(() => boot.classList.add("hidden"), 380);
  };
  const typer = setInterval(() => {
    if (li >= lines.length) { setTimeout(finish, 420); clearInterval(typer); return; }
    ci++;
    if (ci >= lines[li].length) { li++; ci = 0; }
    target.textContent = lines.slice(0, li).join("\n")
      + (li < lines.length ? (li ? "\n" : "") + lines[li].slice(0, ci) : "");
  }, 14);
  boot.addEventListener("click", finish);
}

/* ------------------------------------------------------------ views */

const VIEWS = ["overview", "rituals", "invocations", "triggers", "oracles", "workshop", "editor"];

function showView(which) {
  if (which === "dashboard") which = "overview"; // legacy alias
  if (!VIEWS.includes(which)) which = "overview";
  for (const key of VIEWS) $(`view-${key}`).classList.toggle("hidden", key !== which);
  document.querySelectorAll("#sidenav [data-nav]").forEach((btn) =>
    btn.classList.toggle("active", btn.dataset.nav === which));
  localStorage.setItem("studio-view", which);
  $("sl-left").textContent =
    which === "editor" ? t("sl.editor", spec.name) : t("sl.dashboard");
  if (which === "overview") { loadOverview(); startSigil(); } else stopSigil();
  if (which === "rituals") loadRituals();
  if (which === "invocations") loadInvocations();
  if (which === "triggers") loadTriggersView();
  if (which === "oracles") loadOracles();
  if (which === "workshop") loadWorkshop();
  if (which === "editor") { render(); requestAnimationFrame(updateView); }
}

function refreshCurrentView() {
  showView(localStorage.getItem("studio-view") || "overview");
}
const loadDashboard = refreshCurrentView; // legacy call sites

document.querySelectorAll("[data-nav]").forEach((btn) =>
  btn.addEventListener("click", () => showView(btn.dataset.nav)));
$("btn-open-editor").addEventListener("click", () => showView("editor"));
$("btn-refresh").addEventListener("click", () => refreshCurrentView());

/* ----------------------------------------------- collapsible sidebars */

function applyPanelStates() {
  $("sidebar").classList.toggle("collapsed",
    localStorage.getItem("studio-side-collapsed") === "1");
  $("side-collapse").textContent =
    $("sidebar").classList.contains("collapsed") ? "»" : "«";
  $("palette").classList.toggle("hidden",
    localStorage.getItem("studio-palette-hidden") === "1");
  $("props").classList.toggle("hidden",
    localStorage.getItem("studio-props-hidden") === "1");
  $("toggle-palette").textContent =
    $("palette").classList.contains("hidden") ? "▸" : "◂";
  $("toggle-props").textContent =
    $("props").classList.contains("hidden") ? "◂" : "▸";
}

function bindPanelToggle(buttonId, storageKey) {
  $(buttonId).addEventListener("click", () => {
    const active = localStorage.getItem(storageKey) === "1";
    localStorage.setItem(storageKey, active ? "" : "1");
    applyPanelStates();
    requestAnimationFrame(updateView);
  });
}
bindPanelToggle("side-collapse", "studio-side-collapsed");
bindPanelToggle("toggle-palette", "studio-palette-hidden");
bindPanelToggle("toggle-props", "studio-props-hidden");

/* ------------------------------------------------- resizable panels */

const RESIZE_TARGETS = {
  sidebar: { id: "sidebar", min: 140, max: 320, fromRight: false },
  palette: { id: "palette", min: 160, max: 460, fromRight: false },
  props: { id: "props", min: 220, max: 560, fromRight: true },
};

function applyPanelWidths() {
  for (const [key, cfg] of Object.entries(RESIZE_TARGETS)) {
    const saved = localStorage.getItem(`studio-w-${key}`);
    if (saved) $(cfg.id).style.width = `${saved}px`;
  }
}

document.querySelectorAll(".vsplit").forEach((split) => {
  const cfg = RESIZE_TARGETS[split.dataset.resize];
  if (!cfg) return;
  split.addEventListener("mousedown", (event) => {
    event.preventDefault();
    split.classList.add("dragging");
    const panel = $(cfg.id);
    const move = (e) => {
      const box = panel.getBoundingClientRect();
      const width = cfg.fromRight ? box.right - e.clientX : e.clientX - box.left;
      panel.style.width = `${Math.min(cfg.max, Math.max(cfg.min, width))}px`;
    };
    const up = () => {
      split.classList.remove("dragging");
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      localStorage.setItem(`studio-w-${split.dataset.resize}`,
        String(Math.round(panel.getBoundingClientRect().width)));
      requestAnimationFrame(updateView);
    };
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  });
});

/* ------------------------------------------------------- help modal */

function openHelp() {
  $("helpmodal-title").textContent = t("help.title");
  $("helpmodal-body").innerHTML = t("help.body");
  $("helpmodal").classList.remove("hidden");
}
$("btn-help").addEventListener("click", openHelp);
$("helpmodal-close").addEventListener("click", () => $("helpmodal").classList.add("hidden"));
$("helpmodal").addEventListener("click", (e) => {
  if (e.target === $("helpmodal")) $("helpmodal").classList.add("hidden");
});

$("btn-lang").addEventListener("click", () => {
  lang = lang === "es" ? "en" : "es";
  localStorage.setItem("studio-lang", lang);
  applyLang();
  const dashboard = !$("view-dashboard").classList.contains("hidden");
  $("sl-left").textContent = dashboard ? t("sl.dashboard") : t("sl.editor", spec.name);
  if (dashboard) loadDashboard(); else render();
});

/* ----------------------------------------------------- ascii sigil */

function sigilFrame(tt) {
  const W = 37, H = 19, cx = (W - 1) / 2, cy = (H - 1) / 2, rx = 16, ry = 8.4;
  const grid = Array.from({ length: H }, () => Array(W).fill(" "));
  const put = (x, y, ch) => {
    x = Math.round(x); y = Math.round(y);
    if (x >= 0 && x < W && y >= 0 && y < H) grid[y][x] = ch;
  };
  // three rotating spokes, drawn first so the rings write over them
  for (let s = 0; s < 3; s++) {
    const a = tt * 0.9 + (s * 2 * Math.PI) / 3;
    for (let r = 3; r <= 12; r++)
      put(cx + Math.cos(a) * (r / 13) * rx, cy + Math.sin(a) * (r / 13) * ry, "·");
  }
  // inner ring, counter-rotating
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * 2 * Math.PI - tt * 0.55;
    put(cx + Math.cos(a) * rx * 0.62, cy + Math.sin(a) * ry * 0.66, i % 2 ? "∘" : "+");
  }
  // outer ring: the litany, crawling around the circle
  const litany = "SANCTVM·RITVS·AETHER·OMEN·MORS·VITA·";
  for (let i = 0; i < litany.length; i++) {
    const a = (i / litany.length) * 2 * Math.PI + tt * 0.3;
    put(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, litany[i]);
  }
  put(cx, cy, "✦");
  // dirt: a stray glitch block now and then
  if (Math.random() < 0.3)
    put(Math.random() * W, Math.random() * H, "▓▒░"[Math.floor(Math.random() * 3)]);
  return grid.map((row) => row.join("")).join("\n");
}

function startSigil() {
  if (sigilTimer) return;
  const el = $("ascii-sigil");
  el.textContent = sigilFrame(sigilT);
  sigilTimer = setInterval(() => {
    sigilT += 0.13;
    el.textContent = sigilFrame(sigilT);
  }, 130);
}

function stopSigil() {
  clearInterval(sigilTimer);
  sigilTimer = null;
}

/* -------------------------------------------------------- dashboard */

async function loadOverview() {
  let stats, runs;
  try {
    [stats, runs] = await Promise.all([
      fetch("/api/stats").then((r) => r.json()),
      fetch("/api/runs").then((r) => r.json()),
    ]);
  } catch {
    $("grimoire-line").textContent = t("grimoire.offline");
    return;
  }
  $("stat-rituals").textContent = stats.rituals;
  $("stat-runs").textContent = stats.total;
  $("stat-manifested").textContent = stats.manifested;
  $("stat-failed").textContent = stats.failed;
  $("stat-supersteps").textContent = stats.supersteps;
  $("stat-spells").textContent = stats.spells;
  $("grimoire-line").textContent = stats.grimoire
    ? t("grimoire.line", stats.grimoire, stats.spells)
    : t("grimoire.none");
  renderRuns(runs.slice(0, 8), $("recent-runs"));
}

async function loadRituals() {
  try {
    renderLibrary(await (await fetch("/api/rituals")).json());
  } catch { /* backend offline */ }
}

async function loadInvocations() {
  try {
    renderRuns(await (await fetch("/api/runs")).json(), $("run-history"));
  } catch { /* backend offline */ }
}

async function loadTriggersView() {
  try {
    loadTriggers(await (await fetch("/api/rituals")).json());
  } catch { /* backend offline */ }
}

async function loadTriggers(rituals) {
  let triggers;
  try {
    triggers = await (await fetch("/api/triggers")).json();
  } catch {
    return;
  }
  const box = $("trigger-list");
  box.innerHTML = triggers.length ? triggers.map((tr) => `
    <div class="trg-row">
      <span class="tname" title="${esc(tr.ritual)}">⏱ ${esc(tr.ritual.replace(".json", ""))}</span>
      <span class="tmeta">${t("trg.every", tr.interval_minutes)} · ${t("trg.fired", tr.fired || 0)}</span>
      <button data-ttog="${tr.id}" class="${tr.enabled ? "on" : "off"}">${tr.enabled ? "on" : "off"}</button>
      <button data-tdel="${tr.id}">✕</button>
    </div>`).join("") : `<div class="empty">${esc(t("trg.empty"))}</div>`;
  box.querySelectorAll("[data-ttog]").forEach((btn) => btn.onclick = async () => {
    await fetch(`/api/triggers/${btn.dataset.ttog}/toggle`, { method: "POST" });
    loadTriggers(rituals);
  });
  box.querySelectorAll("[data-tdel]").forEach((btn) => btn.onclick = async () => {
    await fetch(`/api/triggers/${btn.dataset.tdel}`, { method: "DELETE" });
    loadTriggers(rituals);
  });
  const select = $("trg-ritual");
  select.innerHTML = rituals.map((r) =>
    `<option value="${esc(r.file)}">${esc(r.name)}</option>`).join("");
  $("trg-add").onclick = async () => {
    const file = select.value;
    if (!file) return;
    const ritual = rituals.find((r) => r.file === file);
    const demo = (ritual && ritual.spec.demo) || {};
    const result = await (await fetch("/api/triggers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ritual: file,
        interval_minutes: parseInt($("trg-interval").value, 10) || 60,
        input: demo.input || {},
        oracle: demo.oracle || { kind: "scripted", script: [] },
      }),
    })).json();
    if (!result.ok) return status(`✖ ${result.error}`, "err");
    loadTriggers(rituals);
  };
}

function renderLibrary(rituals) {
  const box = $("library");
  if (!rituals.length) {
    box.innerHTML = `<div class="empty">${esc(t("lib.empty"))}</div>`;
    return;
  }
  box.innerHTML = rituals.map((r) => `
    <div class="rit-row">
      <span class="rglyph">◈</span>
      <div class="rmain">
        <span class="name">${esc(r.name)}</span>
        <span class="meta">${t("lib.sigils", r.sigils)} · ${t("lib.inscribed", fmtAgo(r.saved))} · POST /hook/${esc(r.file)}</span>
      </div>
      <div class="actions">
        <button data-open="${esc(r.file)}">${t("lib.open")}</button>
        <button data-burn="${esc(r.file)}">${t("lib.burn")}</button>
      </div>
    </div>`).join("");
  box.querySelectorAll("[data-open]").forEach((btn) => btn.onclick = () => {
    const found = rituals.find((r) => r.file === btn.dataset.open);
    if (found) { loadSpec(found.spec, found.spec.demo); showView("editor"); }
  });
  box.querySelectorAll("[data-burn]").forEach((btn) => btn.onclick = async () => {
    await fetch(`/api/rituals/${encodeURIComponent(btn.dataset.burn)}`, { method: "DELETE" });
    loadDashboard();
  });
}

function renderRuns(runs, box) {
  box = box || $("run-history");
  if (!runs.length) {
    box.innerHTML = `<div class="empty">${esc(t("runs.empty"))}</div>`;
    return;
  }
  const glyph = (s) => s === "manifested" ? ["✔", "ok"]
    : s === "failed" ? ["☠", "bad"]
    : s === "interrupted" ? ["⏸", "paused"] : ["▶", "live"];
  box.innerHTML = runs.map((r) => {
    const [g, cls] = glyph(r.status);
    const dur = r.finished ? fmtDur(r.finished - r.started) : "…";
    return `
    <div class="run-row">
      <span class="st ${cls}">${g}</span>
      <span class="rname" title="${esc(r.name)} · ${r.run_id}">${esc(r.name)}</span>
      <span class="rid">${r.run_id}</span>
      <span class="rmeta">${t("runs.steps", r.supersteps)} · ${dur} · ${fmtAgo(r.started)}</span>
      <span class="actions">
        ${r.status === "interrupted" ? `<button data-inspect="${r.run_id}">${t("runs.resume")}</button>` : `<button data-inspect="${r.run_id}">${t("runs.inspect")}</button>`}
        ${r.has_trace ? `<button data-trace="${r.run_id}">${t("runs.trace")}</button>` : ""}
        <button data-rm="${r.run_id}">✕</button>
      </span>
    </div>`;
  }).join("");
  box.querySelectorAll("[data-inspect]").forEach((btn) =>
    btn.onclick = () => openInspector(btn.dataset.inspect));
  box.querySelectorAll("[data-trace]").forEach((btn) =>
    btn.onclick = () => window.open(`/api/trace/${btn.dataset.trace}`, "_blank"));
  box.querySelectorAll("[data-rm]").forEach((btn) => btn.onclick = async () => {
    await fetch(`/api/runs/${btn.dataset.rm}`, { method: "DELETE" });
    loadDashboard();
  });
}

/* ---------------------------------------------------------- oracles */

let providersCache = [];

function providerLine(item) {
  if (item.kind === "llamacpp") return item.model_path;
  return item.base_url;
}

async function loadOracles() {
  try {
    providersCache = await (await fetch("/api/providers")).json();
  } catch {
    return;
  }
  const box = $("provider-list");
  if (!providersCache.length) {
    box.innerHTML = `<div class="empty">${esc(t("orc.empty"))}</div>`;
  } else {
    box.innerHTML = providersCache.map((p) => `
      <div class="prov-card" id="prov-${p.id}">
        <div class="head">
          <span class="pdot ${p.kind === "llamacpp" ? (p.running ? "on" : "off") : ""}"></span>
          <span class="pname">◆ ${esc(p.name)}</span>
          <span class="pkind">${p.kind}</span>
          ${p.arcana ? `<span class="pkind">${esc(p.arcana)}</span>` : ""}
        </div>
        <div class="purl">${esc(providerLine(p))}</div>
        <div class="actions">
          <button data-ptest="${p.id}">${t("orc.test")}</button>
          <button data-pchat="${p.id}">${t("orc.chat")}</button>
          ${p.kind === "llamacpp" ? (p.running
            ? `<button data-pstop="${p.id}">${t("orc.stop")}</button>`
            : `<button data-pstart="${p.id}">${t("orc.start")}</button>`) : ""}
          <button data-pdel="${p.id}">✕</button>
        </div>
        <div class="verdict" id="prov-verdict-${p.id}"></div>
      </div>`).join("");
  }
  box.querySelectorAll("[data-ptest]").forEach((btn) => btn.onclick = async () => {
    const id = btn.dataset.ptest;
    const verdict = $(`prov-verdict-${id}`);
    verdict.className = "verdict";
    verdict.textContent = "…";
    const result = await (await fetch(`/api/providers/${id}/test`, { method: "POST" })).json();
    if (result.ok) {
      verdict.className = "verdict ok";
      verdict.textContent = `${t("orc.models", (result.models || []).length, result.latency_ms)}\n${(result.models || []).slice(0, 8).join("\n")}`;
    } else {
      verdict.className = "verdict err";
      verdict.textContent = `✖ ${result.error}`;
    }
  });
  box.querySelectorAll("[data-pstart]").forEach((btn) => btn.onclick = async () => {
    const result = await (await fetch(`/api/providers/${btn.dataset.pstart}/start`, { method: "POST" })).json();
    status(result.ok ? t("orc.started") : `✖ ${result.error}`, result.ok ? "ok" : "err");
    loadOracles();
  });
  box.querySelectorAll("[data-pstop]").forEach((btn) => btn.onclick = async () => {
    await fetch(`/api/providers/${btn.dataset.pstop}/stop`, { method: "POST" });
    status(t("orc.stopped"), "ok");
    loadOracles();
  });
  box.querySelectorAll("[data-pdel]").forEach((btn) => btn.onclick = async () => {
    await fetch(`/api/providers/${btn.dataset.pdel}`, { method: "DELETE" });
    loadOracles();
  });
  box.querySelectorAll("[data-pchat]").forEach((btn) =>
    btn.onclick = () => openSeance(btn.dataset.pchat));
  refreshOracleSelect();
}

/* --------------------------------------------------------- workshop */

let workshopTimer = null;

async function loadWorkshop() {
  let state;
  try {
    state = await (await fetch("/api/workshop")).json();
  } catch {
    return;
  }
  if (document.activeElement !== $("wk-dir")) $("wk-dir").value = state.models_dir;
  const have = new Set(state.ggufs.map((g) => g.filename));
  $("wk-catalog").innerHTML = state.catalog.map((m) => `
    <div class="wk-row">
      <span class="wname">◆ ${esc(m.label)}</span>
      <span class="wmeta">${m.size_gb}GB · ${esc(m.notes)}</span>
      <span class="spacer"></span>
      ${have.has(m.filename)
        ? `<span class="have">${t("wk.have")}</span>`
        : `<button data-wget="${esc(m.url)}" data-wfile="${esc(m.filename)}">${t("wk.fetch")}</button>`}
    </div>`).join("");
  $("wk-ggufs").innerHTML = state.ggufs.length ? state.ggufs.map((g) => `
    <div class="wk-row">
      <span class="wname">${esc(g.filename)}</span>
      <span class="wmeta">${g.size_gb}GB</span>
      <span class="spacer"></span>
      <button data-wbind="${esc(g.filename)}">${t("wk.bind")}</button>
      <button data-wdel="${esc(g.filename)}">✕</button>
    </div>`).join("") : `<div class="empty">${esc(t("wk.nodisk"))}</div>`;
  const ollama = state.ollama || {};
  $("wk-ollama-state").textContent = ollama.models
    ? ollama.base_url
    : `${ollama.base_url} — ${t("wk.offline")}`;
  $("wk-ollama-models").innerHTML = ollama.models
    ? (ollama.models.length ? ollama.models.map((m) => `
        <div class="wk-row"><span class="wname">◆ ${esc(m)}</span>
          <span class="spacer"></span>
          <button data-wodel="${esc(m)}">✕</button></div>`).join("")
      : `<div class="empty">${esc(t("wk.noollama"))}</div>`)
    : `<div class="empty">// ${esc(t("wk.offline"))}</div>`;
  renderDownloads(state.downloads);

  $("wk-catalog").querySelectorAll("[data-wget]").forEach((btn) => btn.onclick = async () => {
    await fetch("/api/workshop/gguf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: btn.dataset.wget, filename: btn.dataset.wfile }),
    });
    pollWorkshop();
  });
  $("wk-ggufs").querySelectorAll("[data-wbind]").forEach((btn) => btn.onclick = async () => {
    const result = await (await fetch("/api/workshop/bind", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename: btn.dataset.wbind }),
    })).json();
    status(result.ok ? t("wk.bound", result.port) : `✖ ${result.error}`, result.ok ? "ok" : "err");
    if (result.ok) loadOracles();
  });
  $("wk-ggufs").querySelectorAll("[data-wdel]").forEach((btn) => btn.onclick = async () => {
    await fetch(`/api/workshop/gguf/${encodeURIComponent(btn.dataset.wdel)}`, { method: "DELETE" });
    loadWorkshop();
  });
  $("wk-ollama-models").querySelectorAll("[data-wodel]").forEach((btn) => btn.onclick = async () => {
    await fetch("/api/workshop/ollama/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: btn.dataset.wodel }),
    });
    loadWorkshop();
  });
}

$("wk-dir").addEventListener("change", async () => {
  const target = $("wk-dir").value.trim();
  if (!target) return;
  await fetch("/api/workshop/dir", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ models_dir: target }),
  });
  loadWorkshop();
});

let workshopWasActive = false;

function renderDownloads(downloads) {
  $("wk-downloads").innerHTML = (downloads || []).map((d) => {
    const pct = d.total ? Math.round((d.done / d.total) * 100) : 0;
    const label = d.status === "failed" ? `☠ ${d.error}` :
      d.status === "done" ? "✓" : `${pct}% · ${(d.done / 1e9).toFixed(2)}GB`;
    const dismiss = d.status !== "downloading"
      ? `<button class="dl-dismiss" data-wdis="${d.id}">✕</button>` : "";
    return `<div class="dl-row ${d.status}">
      <span>${d.kind === "ollama" ? "◈" : "◆"} ${esc(d.label)} — ${esc(label)} ${dismiss}</span>
      <div class="dlbar ${d.status}"><b style="width:${d.status === "done" ? 100 : pct}%"></b></div>
    </div>`;
  }).join("");
  $("wk-downloads").querySelectorAll("[data-wdis]").forEach((btn) => btn.onclick = async () => {
    await fetch("/api/workshop/dismiss", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: btn.dataset.wdis }),
    });
    loadWorkshop();
  });
  const active = (downloads || []).some((d) => d.status === "downloading");
  if (workshopWasActive && !active) {
    // a transfer just finished: refresh the disk/daemon lists too
    workshopWasActive = false;
    loadWorkshop();
    return;
  }
  workshopWasActive = active;
  if (active && !workshopTimer) workshopTimer = setInterval(pollWorkshop, 1500);
  if (!active && workshopTimer) { clearInterval(workshopTimer); workshopTimer = null; }
}

async function pollWorkshop() {
  try {
    const state = await (await fetch("/api/workshop")).json();
    renderDownloads(state.downloads);
  } catch { /* backend gone; the poller will stop on next tick */ }
}

$("wk-fetch").addEventListener("click", async () => {
  const url = $("wk-url").value.trim();
  if (!url) return;
  const result = await (await fetch("/api/workshop/gguf", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  })).json();
  if (!result.ok) return status(`✖ ${result.error}`, "err");
  $("wk-url").value = "";
  pollWorkshop();
});

$("wk-pull-btn").addEventListener("click", async () => {
  const model = $("wk-pull").value.trim();
  if (!model) return;
  const result = await (await fetch("/api/workshop/ollama/pull", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model }),
  })).json();
  if (!result.ok) return status(`✖ ${result.error}`, "err");
  $("wk-pull").value = "";
  pollWorkshop();
});

/* ----------------------------------------------------------- séance */

let seanceProvider = null;
let seanceMessages = [];

function seanceBubble(cls, who, text) {
  const log = $("seance-log");
  const bubble = document.createElement("div");
  bubble.className = `msg ${cls}`;
  const label = document.createElement("span");
  label.className = "who";
  label.textContent = who;
  bubble.appendChild(label);
  bubble.appendChild(document.createTextNode(text));
  log.appendChild(bubble);
  log.scrollTop = log.scrollHeight;
  return bubble;
}

function openSeance(providerId) {
  const p = providersCache.find((x) => x.id === providerId);
  if (!p) return;
  seanceProvider = p;
  seanceMessages = [];
  $("seance-log").innerHTML = "";
  $("seance-title").textContent = `SÉANCE — ${p.name}`;
  $("seance-arcana").value = p.arcana || "";
  $("seance-in").placeholder = t("seance.ph");
  $("seance").classList.remove("hidden");
  $("seance-in").focus();
}

async function seanceSend() {
  const input = $("seance-in");
  const text = input.value.trim();
  if (!text || !seanceProvider) return;
  input.value = "";
  seanceMessages.push({ role: "user", content: text });
  seanceBubble("user", t("seance.you"), text);
  const bubble = seanceBubble("oracle", `${t("seance.oracle")} · ${seanceProvider.name}`, "…");
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      oracle: {
        kind: "provider",
        id: seanceProvider.id,
        arcana: $("seance-arcana").value.trim(),
      },
      messages: seanceMessages,
    }),
  });
  const { chat_id } = await response.json();
  let answer = "";
  const source = new EventSource(`/api/stream/${chat_id}`);
  source.onmessage = (message) => {
    const event = JSON.parse(message.data);
    if (event.type === "TokenEmitted") {
      answer += event.token;
      bubble.childNodes[1].textContent = answer;
    } else if (event.type === "RunFailed") {
      bubble.className = "msg err";
      bubble.childNodes[1].textContent = `☠ ${event.error}: ${event.message}`;
    }
    $("seance-log").scrollTop = $("seance-log").scrollHeight;
  };
  source.addEventListener("done", () => {
    source.close();
    if (answer) seanceMessages.push({ role: "assistant", content: answer });
  });
  source.onerror = () => source.close();
}

$("seance-send").addEventListener("click", seanceSend);
$("seance-in").addEventListener("keydown", (e) => { if (e.key === "Enter") seanceSend(); });
$("seance-close").addEventListener("click", () => $("seance").classList.add("hidden"));
$("seance-clear").addEventListener("click", () => {
  seanceMessages = [];
  $("seance-log").innerHTML = "";
});
$("seance").addEventListener("click", (e) => {
  if (e.target === $("seance")) $("seance").classList.add("hidden");
});

$("orc-kind").addEventListener("change", () => {
  const kind = $("orc-kind").value;
  $("orc-f-url").classList.toggle("hidden", kind === "llamacpp");
  $("orc-f-key").classList.toggle("hidden", kind !== "openai");
  $("orc-f-llamacpp").classList.toggle("hidden", kind !== "llamacpp");
  if (kind === "ollama") $("orc-url").value = "http://127.0.0.1:11434";
  if (kind === "openai") $("orc-url").value = "http://127.0.0.1:8080/v1";
});

$("orc-save").addEventListener("click", async () => {
  const kind = $("orc-kind").value;
  const payload = {
    kind,
    name: $("orc-name").value,
    base_url: $("orc-url").value,
    api_key: $("orc-key").value,
    arcana: $("orc-arcana").value,
    server_path: $("orc-server").value,
    model_path: $("orc-model").value,
    port: $("orc-port").value,
    ngl: $("orc-ngl").value,
    ctx: $("orc-ctx").value,
  };
  const result = await (await fetch("/api/providers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })).json();
  if (result.ok) {
    status(t("orc.saved"), "ok");
    $("orc-name").value = ""; $("orc-key").value = "";
    loadOracles();
  } else {
    status(`✖ ${result.error}`, "err");
  }
});

function refreshOracleSelect() {
  const select = $("oracle-kind");
  const current = select.value;
  select.querySelectorAll("option[value^='prov:']").forEach((option) => option.remove());
  for (const p of providersCache) {
    const option = document.createElement("option");
    option.value = `prov:${p.id}`;
    option.textContent = `☩ ${p.name} (${p.kind})`;
    select.appendChild(option);
  }
  if ([...select.options].some((o) => o.value === current)) select.value = current;
  syncOracleSections();
}

function syncOracleSections() {
  const value = $("oracle-kind").value;
  const isProv = value.startsWith("prov:");
  $("oracle-scripted").classList.toggle("hidden", value !== "scripted");
  $("oracle-openai").classList.toggle("hidden", value !== "openai");
  $("oracle-provider").classList.toggle("hidden", !isProv);
  if (isProv) {
    const p = providersCache.find((x) => x.id === value.slice(5));
    if (p) {
      if (!$("oracle-prov-arcana").value) $("oracle-prov-arcana").value = p.arcana || "";
      $("oracle-prov-info").textContent = providerLine(p);
    }
  }
}

/* ---------------------------------------------------------- console */

const consoleHistory = [];
let consoleIdx = -1;

function toggleConsole() {
  const drawer = $("console-drawer");
  drawer.classList.toggle("hidden");
  if (!drawer.classList.contains("hidden")) $("console-in").focus();
}

$("runbar-grip").addEventListener("click", () => {
  const hidden = $("runbar").classList.toggle("hidden");
  $("runbar-grip-arrow").textContent = hidden ? "▴" : "▾";
  localStorage.setItem("studio-runbar-hidden", hidden ? "1" : "");
  requestAnimationFrame(updateView);
});

$("btn-console").addEventListener("click", toggleConsole);
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey && e.key === "`") { e.preventDefault(); toggleConsole(); }
});

function consolePrint(text, cls) {
  const out = $("console-out");
  const line = document.createElement("div");
  if (cls) line.className = cls;
  line.textContent = text;
  out.appendChild(line);
  out.scrollTop = out.scrollHeight;
}

$("console-in").addEventListener("keydown", async (e) => {
  const input = $("console-in");
  if (e.key === "ArrowUp") {
    if (consoleIdx < consoleHistory.length - 1) consoleIdx++;
    input.value = consoleHistory[consoleHistory.length - 1 - consoleIdx] || "";
    e.preventDefault();
    return;
  }
  if (e.key === "ArrowDown") {
    if (consoleIdx > -1) consoleIdx--;
    input.value = consoleIdx === -1 ? "" : consoleHistory[consoleHistory.length - 1 - consoleIdx];
    e.preventDefault();
    return;
  }
  if (e.key !== "Enter") return;
  const command = input.value.trim();
  if (!command) return;
  consoleHistory.push(command);
  consoleIdx = -1;
  input.value = "";
  consolePrint(`${$("console-prompt").textContent} ${command}`, "c-cmd");
  try {
    const result = await (await fetch("/api/console", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ command }),
    })).json();
    if (result.output) consolePrint(result.output, result.output.includes("[exit") ? "c-err" : "");
    $("console-prompt").textContent = `☠ ${result.cwd} $`;
  } catch {
    consolePrint("[backend offline]", "c-err");
  }
});

/* -------------------------------------------------------- inspector */

function omenLine(omen) {
  switch (omen.type) {
    case "RiteBegan": return [t("log.began", omen.invocation_id), "info"];
    case "SuperstepBegan":
      return [t("log.superstep", omen.superstep, (omen.frontier || []).join(", ")), "SuperstepBegan"];
    case "SigilBegan": return [t("log.sigilbegan", omen.sigil), "SigilBegan"];
    case "SigilCompleted": return [`   ${omen.sigil} → ${short(omen.delta)}`, "SigilCompleted"];
    case "SigilRetried":
      return [t("log.retry", omen.attempt, omen.sigil, short(omen.cause, 90)), "SigilRetried"];
    case "DeltaRejected":
      return [t("log.veto", omen.sigil, omen.ward, omen.reason), "DeltaRejected"];
    case "TokenEmitted": return [omen.token, "TokenEmitted"];
    case "SealWritten": return [t("log.seal", String(omen.seal_id).slice(0, 8)), "info"];
    case "RiteManifested": return [t("log.manifested"), "RiteManifested"];
    case "RunFailed": return [`☠ ${omen.error}: ${omen.message}`, "RunFailed"];
    case "RunInterrupted": return [t("hitl.paused", omen.sigil, omen.reason), "SigilRetried"];
    case "SuperstepCompleted": return null;
    case "CircleEchoed": {
      const line = omenLine(omen.omen || {});
      return line ? [`   ⟁${omen.circle}› ${String(line[0]).trim()}`, line[1]] : null;
    }
    default: return [omen.type, "info"];
  }
}

async function openInspector(runId) {
  const record = await (await fetch(`/api/runs/${runId}`)).json();
  if (record.error) return;
  $("inspector-title").textContent =
    `RUN ${record.run_id} — ${record.name} [${record.status.toUpperCase()}]`;
  const omens = record.omens || [];
  const lines = [];
  for (const omen of omens.slice(0, 1200)) {
    const line = omenLine(omen);
    if (line) lines.push(`<div class="t-${line[1]}">${esc(line[0])}</div>`);
  }
  if (omens.length > 1200) lines.push(`<div class="t-info">${esc(t("insp.more", omens.length - 1200))}</div>`);
  $("inspector-omens").innerHTML = lines.join("") || `<div class="t-info">${esc(t("insp.noomens"))}</div>`;
  $("inspector-aether").textContent = record.error
    ? `${record.error}\n\n${JSON.stringify(record.result, null, 2) || ""}`.trim()
    : JSON.stringify(record.result, null, 2) || "—";
  const traceBtn = $("inspector-trace");
  traceBtn.classList.toggle("hidden", !record.trace_path);
  traceBtn.onclick = () => window.open(`/api/trace/${record.run_id}`, "_blank");
  loadInspectorSeals(record);
  $("inspector").classList.remove("hidden");
}

async function loadInspectorSeals(record) {
  const runId = record.run_id;
  const box = $("inspector-seals");
  box.innerHTML = "…";
  let seals = [];
  try {
    seals = await (await fetch(`/api/runs/${runId}/seals`)).json();
  } catch { /* codex unavailable */ }
  if (!Array.isArray(seals) || !seals.length) {
    box.innerHTML = `<div class="t-info">${esc(t("insp.noseals"))}</div>`;
  } else {
    box.innerHTML = seals.map((seal, index) => `
      <div class="seal-row" data-seal="${index}">
        <span class="sn">#${seal.superstep}</span>
        ${seal.interrupted ? `<span class="si">⏸ ${esc(short(seal.reason || "", 26))}</span>` : ""}
        <span class="sm">${new Date(seal.timestamp * 1000).toLocaleTimeString()}</span>
        <button data-travel="${esc(seal.seal_id)}">${t("insp.travel")}</button>
      </div>`).join("");
    box.querySelectorAll(".seal-row").forEach((row) => row.onclick = (event) => {
      if (event.target.closest("[data-travel]")) return;
      const seal = seals[Number(row.dataset.seal)];
      $("inspector-aether").textContent = JSON.stringify(seal.aether, null, 2);
    });
    box.querySelectorAll("[data-travel]").forEach((btn) => btn.onclick = async () => {
      const updates = parseInspectorUpdates();
      if (updates === undefined) return;
      const result = await resumeRun(runId, updates, btn.dataset.travel);
      if (result.error) return status(`✖ ${result.error}`, "err");
      $("inspector").classList.add("hidden");
      status(t("hitl.resumed"), "ok");
      loadDashboard();
    });
  }
  $("inspector-resume-btn").onclick = async () => {
    const updates = parseInspectorUpdates();
    if (updates === undefined) return;
    const result = await resumeRun(runId, updates);
    if (result.error) return status(`✖ ${result.error}`, "err");
    $("inspector").classList.add("hidden");
    status(t("hitl.resumed"), "ok");
    loadDashboard();
  };
}

function parseInspectorUpdates() {
  try {
    return JSON.parse($("inspector-updates").value.trim() || "{}");
  } catch (error) {
    status(t("st.badjson", error.message), "err");
    return undefined;
  }
}

$("inspector-close").addEventListener("click", () => $("inspector").classList.add("hidden"));
$("inspector").addEventListener("click", (e) => {
  if (e.target === $("inspector")) $("inspector").classList.add("hidden");
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    $("inspector").classList.add("hidden");
    $("helpmodal").classList.add("hidden");
  }
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
    const tag = (document.activeElement || {}).tagName;
    const editing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    if (!editing && !$("view-editor").classList.contains("hidden")) {
      e.preventDefault();
      undo();
    }
  }
});

/* ----------------------------------------------------- canvas view */

function updateView() {
  const box = svg.getBoundingClientRect();
  if (!box.width) return;
  svg.setAttribute("viewBox",
    `${view.x} ${view.y} ${box.width / view.scale} ${box.height / view.scale}`);
}
window.addEventListener("resize", updateView);

function svgPoint(event) {
  const box = svg.getBoundingClientRect();
  return {
    x: view.x + (event.clientX - box.left) / view.scale,
    y: view.y + (event.clientY - box.top) / view.scale,
  };
}

function zoomAt(mx, my, factor) {
  const wx = view.x + mx / view.scale, wy = view.y + my / view.scale;
  view.scale = Math.min(2.5, Math.max(0.3, view.scale * factor));
  view.x = wx - mx / view.scale;
  view.y = wy - my / view.scale;
  updateView();
}

svg.addEventListener("wheel", (event) => {
  event.preventDefault();
  const box = svg.getBoundingClientRect();
  zoomAt(event.clientX - box.left, event.clientY - box.top,
    event.deltaY < 0 ? 1.12 : 1 / 1.12);
}, { passive: false });

$("zoom-in").addEventListener("click", () => {
  const box = svg.getBoundingClientRect();
  zoomAt(box.width / 2, box.height / 2, 1.25);
});
$("zoom-out").addEventListener("click", () => {
  const box = svg.getBoundingClientRect();
  zoomAt(box.width / 2, box.height / 2, 1 / 1.25);
});
$("zoom-fit").addEventListener("click", fitView);

function fitView() {
  const pts = [spec.meta.start, spec.meta.end,
    ...spec.sigils.map((n) => ({ x: n.x + NODE_W / 2, y: n.y + NODE_H / 2 }))];
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const minX = Math.min(...xs) - 130, maxX = Math.max(...xs) + 130;
  const minY = Math.min(...ys) - 100, maxY = Math.max(...ys) + 100;
  const box = svg.getBoundingClientRect();
  if (!box.width) return;
  view.scale = Math.min(1.6, Math.max(0.3,
    Math.min(box.width / (maxX - minX), box.height / (maxY - minY))));
  view.x = (minX + maxX) / 2 - box.width / view.scale / 2;
  view.y = (minY + maxY) / 2 - box.height / view.scale / 2;
  updateView();
}

/* ------------------------------------------------------------ canvas */

function portXY(id, side) {
  if (id === "__START__") return { x: spec.meta.start.x + 34, y: spec.meta.start.y };
  if (id === "END") return { x: spec.meta.end.x - 30, y: spec.meta.end.y };
  const node = nodeById(id);
  if (!node) return { x: 0, y: 0 };
  return side === "out"
    ? { x: node.x + NODE_W, y: node.y + NODE_H / 2 }
    : { x: node.x, y: node.y + NODE_H / 2 };
}

function edgePath(a, b) {
  const dx = Math.max(46, Math.abs(b.x - a.x) / 2);
  return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`;
}

function edgeSVG(source, target, cls, key, label) {
  const a = portXY(source, "out");
  const b = portXY(target, "in");
  const path = edgePath(a, b);
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 7 };
  const text = label
    ? `<text class="edge-label" x="${mid.x}" y="${mid.y}" text-anchor="middle">${esc(label)}</text>`
    : "";
  return `<path class="edge ${cls}" data-ekey="${esc(key)}" d="${path}"/>
          <path class="edge-hit" data-ekey="${esc(key)}" d="${path}"/>${text}`;
}

function cornerTicks() {
  const tk = 7;
  return `<path class="corners" d="M 0 ${tk} L 0 0 L ${tk} 0
    M ${NODE_W - tk} 0 L ${NODE_W} 0 L ${NODE_W} ${tk}
    M ${NODE_W} ${NODE_H - tk} L ${NODE_W} ${NODE_H} L ${NODE_W - tk} ${NODE_H}
    M ${tk} ${NODE_H} L 0 ${NODE_H} L 0 ${NODE_H - tk}"/>`;
}

function canvasNoise() {
  if (!noiseGlyphs) {
    const chars = "▓▒░·†✦◆∴☠";
    noiseGlyphs = Array.from({ length: 28 }, () => ({
      x: Math.round(Math.random() * 1500 + 20),
      y: Math.round(Math.random() * 820 + 20),
      c: chars[Math.floor(Math.random() * chars.length)],
    }));
  }
  return noiseGlyphs.map((g) =>
    `<text class="canvas-noise" x="${g.x}" y="${g.y}">${g.c}</text>`).join("");
}

function policyBadge(node) {
  const bits = [];
  if (node.type === "entity") bits.push(`✦${(node.config.spells || []).length}`);
  if (node.join === "all") bits.push("⋈ALL");
  const policy = node.policy || {};
  if (policy.timeout) bits.push(`⏱${policy.timeout}`);
  if (policy.retries) bits.push(`⟳${policy.retries}`);
  if (policy.on_error) bits.push("↯");
  return bits.join(" ");
}

function render() {
  $("ritual-name").value = spec.name;
  let out = `<defs>
    <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7"
            markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="#403a30"/>
    </marker></defs>`;
  out += canvasNoise();

  for (const entry of spec.entry)
    out += edgeSVG("__START__", entry, "", `entry|${entry}`, "");
  for (let i = 0; i < spec.edges.length; i++) {
    const e = spec.edges[i];
    out += edgeSVG(e.source, e.target, "", `edge|${i}`, "");
  }
  for (const router of spec.routers) {
    const seen = new Set();
    router.rules.forEach((rule, i) => {
      const label = `${rule.key || ""} ${rule.op}${"value" in rule && rule.value !== "" ? " " + rule.value : ""}`;
      if (!seen.has(rule.target)) {
        out += edgeSVG(router.source, rule.target, "router", `router|${router.source}|${i}`, label);
        seen.add(rule.target);
      }
    });
    if (!seen.has(router.default))
      out += edgeSVG(router.source, router.default, "router", `router|${router.source}|default`, "default");
  }

  const s = spec.meta.start, e = spec.meta.end;
  out += `<g class="endpoint" data-node="__START__" id="ep-START" transform="translate(${s.x},${s.y})">
      <circle r="26"/><text text-anchor="middle" dy="4">START</text>
      <circle class="port" data-port="out" data-node="__START__" cx="34" cy="0" r="6"/></g>`;
  out += `<g class="endpoint" data-node="END" id="ep-END" transform="translate(${e.x},${e.y})">
      <circle r="24"/><text text-anchor="middle" dy="4">END</text></g>`;

  if (selectedEdge) {
    // re-mark the selected edge after innerHTML rebuilds
    requestAnimationFrame(() => {
      svg.querySelectorAll(`[data-ekey="${CSS.escape(selectedEdge)}"]`).forEach(
        (el) => el.classList.contains("edge") && el.classList.add("sel"));
    });
  }
  if (drag && drag.kind === "marquee") {
    const x = Math.min(drag.x0, drag.x1), y = Math.min(drag.y0, drag.y1);
    const w = Math.abs(drag.x1 - drag.x0), h = Math.abs(drag.y1 - drag.y0);
    out += `<rect class="marquee" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
  }
  for (const node of spec.sigils) {
    const inSelection = selection.has(node.id) || node.id === selected;
    const cls = `node k-${node.type}${inSelection ? " selected" : ""}`;
    const badge = policyBadge(node);
    out += `<g class="${cls}" data-node="${esc(node.id)}" id="node-${esc(node.id)}"
              transform="translate(${node.x},${node.y})">
      <rect class="body" width="${NODE_W}" height="${NODE_H}"/>
      ${cornerTicks()}
      <text class="glyph" x="12" y="24">${GLYPHS[node.type] || "?"}</text>
      <text x="30" y="24">${esc(node.id.length > 15 ? node.id.slice(0, 14) + "…" : node.id)}</text>
      <text class="ntype" x="30" y="42">${node.type.toUpperCase()}</text>
      ${badge ? `<text class="join-tag" x="${NODE_W - 8}" y="42" text-anchor="end">${esc(badge)}</text>` : ""}
      <circle class="port" data-port="out" data-node="${esc(node.id)}"
              cx="${NODE_W}" cy="${NODE_H / 2}" r="6"/>
      <circle class="port" data-port="in" data-node="${esc(node.id)}"
              cx="0" cy="${NODE_H / 2}" r="6"/></g>`;
  }
  svg.innerHTML = out;
  renderProps();
}

/* --------------------------------------------------- pointer handling */

svg.addEventListener("mousedown", (event) => {
  hideContextMenu();
  if (event.button === 1) {
    drag = { kind: "pan", sx: event.clientX, sy: event.clientY,
      ox: view.x, oy: view.y, moved: false, meta: false };
    event.preventDefault();
    return;
  }
  if (event.button !== 0) return;
  const port = event.target.closest("[data-port]");
  const nodeEl = event.target.closest("[data-node]");
  const edgeEl = event.target.closest("[data-ekey]");
  if (port && port.dataset.port === "out") {
    drag = { kind: "edge", from: port.dataset.node };
    event.preventDefault();
    return;
  }
  if (nodeEl) {
    const id = nodeEl.dataset.node;
    const point = svgPoint(event);
    selectedEdge = null;
    if (id === "__START__" || id === "END") {
      const pos = id === "__START__" ? spec.meta.start : spec.meta.end;
      snapshot();
      drag = { kind: "node", id, dx: point.x - pos.x, dy: point.y - pos.y, moved: false };
      event.preventDefault();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.shiftKey) {
      // toggle membership, no drag
      if (selection.has(id)) selection.delete(id); else selection.add(id);
      setSelection(selection);
      render();
      event.preventDefault();
      return;
    }
    if (!selection.has(id)) setSelection([id]);
    // drag the whole selection together
    const starts = {};
    for (const sid of selection) {
      const n = nodeById(sid);
      if (n) starts[sid] = { x: n.x, y: n.y };
    }
    snapshot();
    drag = {
      kind: "group", anchor: id, starts,
      px: point.x, py: point.y, moved: false,
    };
    render();
    event.preventDefault();
    return;
  }
  if (edgeEl) {
    // click selects the edge (Delete severs it)
    selectedEdge = edgeEl.dataset.ekey;
    setSelection([]);
    render();
    event.preventDefault();
    return;
  }
  selectedEdge = null;
  if (event.shiftKey) {
    const point = svgPoint(event);
    drag = { kind: "marquee", x0: point.x, y0: point.y, x1: point.x, y1: point.y };
    event.preventDefault();
    return;
  }
  // empty canvas: pan on drag, meta-select on plain click
  drag = { kind: "pan", sx: event.clientX, sy: event.clientY,
    ox: view.x, oy: view.y, moved: false, meta: true };
  event.preventDefault();
});

svg.addEventListener("mousemove", (event) => {
  if (!drag) return;
  if (drag.kind === "pan") {
    const dx = (event.clientX - drag.sx) / view.scale;
    const dy = (event.clientY - drag.sy) / view.scale;
    if (Math.abs(event.clientX - drag.sx) + Math.abs(event.clientY - drag.sy) > 3)
      drag.moved = true;
    view.x = drag.ox - dx;
    view.y = drag.oy - dy;
    updateView();
    return;
  }
  const point = svgPoint(event);
  if (drag.kind === "node") {
    drag.moved = true;
    const x = Math.round((point.x - drag.dx) / GRID) * GRID;
    const y = Math.round((point.y - drag.dy) / GRID) * GRID;
    if (drag.id === "__START__") { spec.meta.start = { x, y }; }
    else { spec.meta.end = { x, y }; }
    render();
  } else if (drag.kind === "group") {
    drag.moved = true;
    const dx = point.x - drag.px, dy = point.y - drag.py;
    for (const [sid, start] of Object.entries(drag.starts)) {
      const n = nodeById(sid);
      if (!n) continue;
      n.x = Math.round((start.x + dx) / GRID) * GRID;
      n.y = Math.round((start.y + dy) / GRID) * GRID;
    }
    render();
  } else if (drag.kind === "marquee") {
    drag.x1 = point.x;
    drag.y1 = point.y;
    render();
  } else if (drag.kind === "edge") {
    render();
    const from = portXY(drag.from, "out");
    const ghost = document.createElementNS("http://www.w3.org/2000/svg", "path");
    ghost.setAttribute("class", "draft-edge");
    ghost.setAttribute("d", edgePath(from, point));
    svg.appendChild(ghost);
  }
});

svg.addEventListener("mouseup", (event) => {
  if (!drag) return;
  const current = drag;
  drag = null;
  if (current.kind === "pan") {
    if (!current.moved && current.meta) {
      setSelection([]);
      selected = "__META__";
      render();
    }
    return;
  }
  if (current.kind === "node" || current.kind === "group") {
    if (!current.moved) undoStack.pop(); // no movement: drop the snapshot
    persist();
    render();
    return;
  }
  if (current.kind === "marquee") {
    const x0 = Math.min(current.x0, current.x1), x1 = Math.max(current.x0, current.x1);
    const y0 = Math.min(current.y0, current.y1), y1 = Math.max(current.y0, current.y1);
    const caught = spec.sigils.filter((n) =>
      n.x < x1 && n.x + NODE_W > x0 && n.y < y1 && n.y + NODE_H > y0
    ).map((n) => n.id);
    setSelection(caught);
    render();
    return;
  }

  const targetEl = document.elementFromPoint(event.clientX, event.clientY);
  const nodeEl = targetEl && targetEl.closest("[data-node]");
  render();
  if (!nodeEl) return;
  const target = nodeEl.dataset.node === "__START__" ? null : nodeEl.dataset.node;
  const source = current.from;
  if (!target || target === source) return;

  if (source === "__START__") {
    if (target === "END") return status(t("st.startend"), "err");
    if (!spec.entry.includes(target)) mutate(() => spec.entry.push(target));
    return;
  }
  if (routerOf(source))
    return status(t("st.routed", source), "err");
  if (spec.edges.some((e) => e.source === source && e.target === target)) return;
  mutate(() => spec.edges.push({ source, target }));
});

svg.addEventListener("dblclick", (event) => {
  const hit = event.target.closest("[data-ekey]");
  if (!hit) return;
  const [kind, a] = hit.dataset.ekey.split("|");
  if (kind === "entry") mutate(() => { spec.entry = spec.entry.filter((x) => x !== a); });
  else if (kind === "edge") mutate(() => spec.edges.splice(Number(a), 1));
  else if (kind === "router") { selected = a; render(); status(t("st.routeredges"), ""); }
});

/* ------------------------------------------------- editor shortcuts */

function editorHotkeysActive() {
  const tag = (document.activeElement || {}).tagName;
  const editing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  return !editing && !$("view-editor").classList.contains("hidden");
}

document.addEventListener("keydown", (event) => {
  if (!editorHotkeysActive()) return;
  const combo = (event.ctrlKey || event.metaKey);
  if (event.key === "Delete" || event.key === "Backspace") {
    if (selectedEdge) { removeEdgeByKey(selectedEdge); event.preventDefault(); return; }
    if (selection.size) { deleteNodes(selection); event.preventDefault(); }
    return;
  }
  if (event.key === "Escape") {
    setSelection([]);
    selectedEdge = null;
    hideContextMenu();
    render();
    return;
  }
  if (!combo) return;
  const key = event.key.toLowerCase();
  if (key === "y" || (key === "z" && event.shiftKey)) { event.preventDefault(); redo(); }
  else if (key === "c") { if (copySelection()) event.preventDefault(); }
  else if (key === "v") { event.preventDefault(); pasteClipboard(); }
  else if (key === "d") { event.preventDefault(); duplicateSelection(); }
  else if (key === "a") {
    event.preventDefault();
    setSelection(spec.sigils.map((n) => n.id));
    render();
  }
});

/* ------------------------------------------------------ context menu */

function hideContextMenu() {
  const menu = document.getElementById("ctx-menu");
  if (menu) menu.remove();
}

function showContextMenu(event, items) {
  hideContextMenu();
  const menu = document.createElement("div");
  menu.id = "ctx-menu";
  for (const item of items) {
    if (item === "-") {
      menu.appendChild(Object.assign(document.createElement("div"), { className: "ctx-sep" }));
      continue;
    }
    const row = document.createElement("button");
    row.textContent = item.label;
    row.onclick = () => { hideContextMenu(); item.run(); };
    menu.appendChild(row);
  }
  document.body.appendChild(menu);
  const w = menu.offsetWidth, h = menu.offsetHeight;
  menu.style.left = `${Math.min(event.clientX, window.innerWidth - w - 8)}px`;
  menu.style.top = `${Math.min(event.clientY, window.innerHeight - h - 8)}px`;
}

document.addEventListener("click", (event) => {
  if (!event.target.closest("#ctx-menu")) hideContextMenu();
});

svg.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  const nodeEl = event.target.closest("[data-node]");
  const edgeEl = event.target.closest("[data-ekey]");
  const point = svgPoint(event);
  if (nodeEl && nodeEl.dataset.node !== "__START__" && nodeEl.dataset.node !== "END") {
    const id = nodeEl.dataset.node;
    if (!selection.has(id)) setSelection([id]);
    render();
    showContextMenu(event, [
      { label: t("ctx.duplicate"), run: duplicateSelection },
      { label: t("ctx.copy"), run: copySelection },
      "-",
      { label: t("ctx.delete"), run: () => deleteNodes(selection) },
    ]);
    return;
  }
  if (edgeEl) {
    selectedEdge = edgeEl.dataset.ekey;
    render();
    showContextMenu(event, [
      { label: t("ctx.sever"), run: () => removeEdgeByKey(selectedEdge) },
    ]);
    return;
  }
  const addHere = (type) => () => {
    addNode(type);
    const node = spec.sigils[spec.sigils.length - 1];
    mutate(() => {
      node.x = Math.round(point.x / GRID) * GRID;
      node.y = Math.round(point.y / GRID) * GRID;
    });
  };
  showContextMenu(event, [
    { label: "◆ ORACLE", run: addHere("oracle") },
    { label: "≡ TRANSFORM", run: addHere("transform") },
    { label: "✦ SPELL", run: addHere("spell") },
    { label: "$ COMMAND", run: addHere("command") },
    { label: "☩ ENTITY", run: addHere("entity") },
    { label: "✋ APPROVAL", run: addHere("approval") },
    "-",
    { label: t("ctx.paste"), run: pasteClipboard },
    { label: t("ctx.selectall"), run: () => { setSelection(spec.sigils.map((n) => n.id)); render(); } },
    { label: t("ctx.fit"), run: fitView },
  ]);
});

/* -------------------------------------------------------- properties */

function propInput(label, id, value, kind = "input") {
  const field = kind === "textarea"
    ? `<textarea id="${id}" spellcheck="false">${esc(value ?? "")}</textarea>`
    : `<input type="text" id="${id}" value="${esc(value ?? "")}" spellcheck="false">`;
  return `<label>${label}</label>${field}`;
}

function targetOptions(chosen, excludeId) {
  let out = "";
  for (const node of spec.sigils)
    if (node.id !== excludeId)
      out += `<option ${node.id === chosen ? "selected" : ""}>${esc(node.id)}</option>`;
  out += `<option ${chosen === "END" ? "selected" : ""}>END</option>`;
  return out;
}

function renderProps() {
  const panel = $("props");
  if (selected && selected !== "__META__" && nodeById(selected)) {
    renderNodeProps(panel, nodeById(selected));
  } else {
    renderMetaProps(panel);
  }
}

function renderMetaProps(panel) {
  const rows = Object.entries(spec.conduits).map(([key, reducer], i) => `
    <div class="row">
      <input type="text" value="${esc(key)}" data-ckey="${i}" spellcheck="false">
      <select data-cred="${i}">
        ${["overwrite", "append", "add", "merge_dict"].map((r) =>
          `<option ${r === reducer ? "selected" : ""}>${r}</option>`).join("")}
      </select>
      <button data-cdel="${i}">×</button>
    </div>`).join("");
  const patterns = (spec.wards && spec.wards.redact) || [];
  const wardRows = patterns.map((pattern, i) => `
    <div class="row">
      <input type="text" value="${esc(pattern)}" data-wpat="${i}" spellcheck="false" placeholder="regex">
      <button data-wdel="${i}">×</button>
    </div>`).join("");
  panel.innerHTML = `
    <h2>${t("props.ritual")}</h2><span class="type-tag">${t("props.canvas")}</span>
    ${propInput(t("props.limit"), "p-limit", spec.recursion_limit)}
    <label>${t("props.conduits")} <span style="text-transform:none">${t("props.conduits.hint")}</span></label>
    ${rows || `<div class="note">${t("props.noconduits")}</div>`}
    <button class="add-row" id="p-conduit-add">${t("props.addconduit")}</button>
    <div class="note">${t("props.conduitnote")}</div>
    <div class="subhead">${t("props.wards")}</div>
    ${wardRows || `<div class="note">${t("props.nowards")}</div>`}
    <button class="add-row" id="p-ward-add">${t("props.addpattern")}</button>`;
  $("p-limit").onchange = (e) => mutate(() => {
    spec.recursion_limit = Math.max(1, parseInt(e.target.value, 10) || 25);
  });
  $("p-conduit-add").onclick = () => mutate(() => {
    let key = "channel", n = 2;
    while (key in spec.conduits) key = `channel_${n++}`;
    spec.conduits[key] = "overwrite";
  });
  $("p-ward-add").onclick = () => mutate(() => {
    spec.wards = spec.wards || {};
    spec.wards.redact = [...(spec.wards.redact || []), ""];
  });
  panel.querySelectorAll("[data-wpat]").forEach((el) => el.onchange = () => mutate(() => {
    spec.wards.redact[Number(el.dataset.wpat)] = el.value;
  }));
  panel.querySelectorAll("[data-wdel]").forEach((el) => el.onclick = () => mutate(() => {
    spec.wards.redact.splice(Number(el.dataset.wdel), 1);
    if (!spec.wards.redact.length) delete spec.wards.redact;
  }));
  panel.querySelectorAll("[data-ckey]").forEach((el) => el.onchange = () => {
    const entries = Object.entries(spec.conduits);
    entries[Number(el.dataset.ckey)][0] = el.value.trim() || "channel";
    mutate(() => { spec.conduits = Object.fromEntries(entries); });
  });
  panel.querySelectorAll("[data-cred]").forEach((el) => el.onchange = () => {
    const entries = Object.entries(spec.conduits);
    entries[Number(el.dataset.cred)][1] = el.value;
    mutate(() => { spec.conduits = Object.fromEntries(entries); });
  });
  panel.querySelectorAll("[data-cdel]").forEach((el) => el.onclick = () => {
    const entries = Object.entries(spec.conduits);
    entries.splice(Number(el.dataset.cdel), 1);
    mutate(() => { spec.conduits = Object.fromEntries(entries); });
  });
}

function renderNodeProps(panel, node) {
  const config = node.config;
  let body = `<h2>${esc(node.id)}</h2><span class="type-tag">${t("props.sigil", node.type)}</span>
    ${propInput(t("props.name"), "p-id", node.id)}`;

  if (node.type === "oracle") {
    body += propInput(t("props.role"), "p-role", config.role, "textarea");
    body += propInput(t("props.prompt"), "p-prompt", config.prompt, "textarea");
    body += propInput(t("props.outresp"), "p-out", config.output_key);
  } else if (node.type === "transform") {
    const mode = "template" in config ? "template" : "value";
    body += `<label>${t("props.mode")}</label><select id="p-mode">
      <option value="template" ${mode === "template" ? "selected" : ""}>${t("props.modetpl")}</option>
      <option value="value" ${mode === "value" ? "selected" : ""}>${t("props.modeval")}</option></select>`;
    body += mode === "template"
      ? propInput(t("props.template"), "p-template", config.template, "textarea")
      : propInput(t("props.value"), "p-value", JSON.stringify(config.value ?? 1));
    body += propInput(t("props.outkey"), "p-out", config.output_key);
  } else if (node.type === "command") {
    body += propInput(t("props.command"), "p-command", config.command, "textarea");
    body += propInput(t("props.cmdtimeout"), "p-cmdtimeout", config.timeout ?? 60);
    body += propInput(t("props.outcmd"), "p-out", config.output_key);
  } else if (node.type === "approval") {
    body += propInput(t("props.question"), "p-question", config.question, "textarea");
    body += propInput(t("props.gatekey"), "p-gatekey", config.key || "approved");
    body += `<div class="note">${t("props.approvalnote")}</div>`;
  } else if (node.type === "entity") {
    body += propInput(t("props.entityrole"), "p-role", config.role, "textarea");
    body += propInput(t("props.entityprompt"), "p-prompt", config.prompt, "textarea");
    body += `<label>${t("props.bindspells")}</label><div class="spellbind">`;
    body += grimoire.length
      ? grimoire.map((s) => `<label class="chk" title="${esc(s.description || "")}">
          <input type="checkbox" data-sbind="${esc(s.name)}"
            ${(config.spells || []).includes(s.name) ? "checked" : ""}> ✦ ${esc(s.name)}</label>`).join("")
      : `<div class="note">${t("props.nospells")}</div>`;
    body += `</div>`;
    body += propInput(t("props.entityloops"), "p-entloops", config.recursion_limit ?? 15);
    body += propInput(t("props.outanswer"), "p-out", config.output_key);
    body += `<div class="note">${t("props.entitynote")}</div>`;
  } else if (node.type === "spell") {
    body += `<label>${t("props.spell")}</label><select id="p-spell">
      ${grimoire.map((s) => `<option ${s.name === config.spell ? "selected" : ""}>${esc(s.name)}</option>`).join("")}
      ${grimoire.some((s) => s.name === config.spell) || !config.spell ? "" : `<option selected>${esc(config.spell)}</option>`}
    </select>`;
    const args = Object.entries(config.arguments || {});
    body += `<label>${t("props.args")}</label>`;
    body += args.map(([key, value], i) => `
      <div class="row">
        <input type="text" value="${esc(key)}" data-akey="${i}" spellcheck="false">
        <input type="text" value="${esc(value)}" data-aval="${i}" spellcheck="false">
        <button data-adel="${i}">×</button>
      </div>`).join("");
    body += `<button class="add-row" id="p-arg-add">${t("props.addarg")}</button>`;
    body += propInput(t("props.outresult"), "p-out", config.output_key);
  }

  const router = routerOf(node.id);
  body += `<label>${t("props.routing")}</label>
    <div class="row"><select id="p-routing">
      <option value="static" ${router ? "" : "selected"}>${t("props.static")}</option>
      <option value="router" ${router ? "selected" : ""}>${t("props.router")}</option>
    </select></div>`;
  if (router) {
    body += router.rules.map((rule, i) => `
      <div class="row">
        <input type="text" value="${esc(rule.key || "")}" data-rkey="${i}" placeholder="key" spellcheck="false">
        <select data-rop="${i}">
          ${["equals", "not_equals", "contains", "gt", "lt", "exists", "not_exists"].map((op) =>
            `<option ${op === rule.op ? "selected" : ""}>${op}</option>`).join("")}
        </select>
      </div>
      <div class="row">
        <input type="text" value="${esc(rule.value ?? "")}" data-rval="${i}" placeholder="value" spellcheck="false">
        <select data-rtarget="${i}">${targetOptions(rule.target, node.id)}</select>
        <button data-rdel="${i}">×</button>
      </div>`).join("");
    body += `<button class="add-row" id="p-rule-add">${t("props.addrule")}</button>
      <label>${t("props.default")}</label>
      <select id="p-rdefault">${targetOptions(router.default, node.id)}</select>
      <div class="note">${t("props.rulenote")}</div>`;
  }

  const policy = node.policy || {};
  body += `<div class="subhead">${t("props.joinhead")}</div>
    <label>${t("props.join")}</label>
    <select id="p-join">
      <option value="any" ${node.join !== "all" ? "selected" : ""}>${t("props.joinany")}</option>
      <option value="all" ${node.join === "all" ? "selected" : ""}>${t("props.joinall")}</option>
    </select>
    <div class="note">${t("props.joinnote")}</div>
    <div class="row">
      <input type="text" id="p-timeout" value="${esc(policy.timeout ?? "")}" placeholder="${t("props.timeout")}">
      <input type="text" id="p-retries" value="${esc(policy.retries ?? "")}" placeholder="${t("props.retries")}">
    </div>
    <label>${t("props.onerror")}</label>
    <select id="p-onerror">
      <option value="">${t("props.fail")}</option>
      ${spec.sigils.filter((s) => s.id !== node.id).map((s) =>
        `<option ${policy.on_error === s.id ? "selected" : ""}>${esc(s.id)}</option>`).join("")}
    </select>`;

  body += `<button class="add-row" id="p-duplicate">${t("props.duplicate")}</button>`;
  body += `<button class="danger" id="p-delete">${t("props.remove")}</button>`;
  panel.innerHTML = body;

  $("p-id").onchange = (e) => renameNode(node.id, e.target.value.trim());
  $("p-delete").onclick = () => deleteNode(node.id);
  $("p-duplicate").onclick = () => mutate(() => {
    const copy = JSON.parse(JSON.stringify(node));
    copy.id = uniqueId(node.id);
    copy.x += 30; copy.y += 30;
    spec.sigils.push(copy);
    selected = copy.id;
  });
  const bind = (id, fn) => { const el = $(id); if (el) el.onchange = (e) => mutate(() => fn(e.target.value)); };
  bind("p-role", (v) => (config.role = v));
  bind("p-prompt", (v) => (config.prompt = v));
  bind("p-command", (v) => (config.command = v));
  bind("p-cmdtimeout", (v) => (config.timeout = Number(v) || 60));
  bind("p-entloops", (v) => (config.recursion_limit = parseInt(v, 10) || 15));
  bind("p-question", (v) => (config.question = v));
  bind("p-gatekey", (v) => (config.key = v.trim() || "approved"));
  panel.querySelectorAll("[data-sbind]").forEach((el) => el.onchange = () => mutate(() => {
    const chosen = new Set(config.spells || []);
    if (el.checked) chosen.add(el.dataset.sbind); else chosen.delete(el.dataset.sbind);
    config.spells = [...chosen];
  }));
  bind("p-template", (v) => (config.template = v));
  bind("p-out", (v) => (config.output_key = v.trim()));
  bind("p-spell", (v) => (config.spell = v));
  bind("p-value", (v) => {
    try { config.value = JSON.parse(v); } catch { config.value = v; }
  });
  bind("p-join", (v) => { if (v === "all") node.join = "all"; else delete node.join; });
  const setPolicy = (key, value) => {
    node.policy = node.policy || {};
    if (value === "" || value == null) delete node.policy[key];
    else node.policy[key] = value;
    if (!Object.keys(node.policy).length) delete node.policy;
  };
  bind("p-timeout", (v) => setPolicy("timeout", v === "" ? "" : Number(v) || ""));
  bind("p-retries", (v) => setPolicy("retries", v === "" ? "" : parseInt(v, 10) || 0));
  bind("p-onerror", (v) => setPolicy("on_error", v));
  const modeEl = $("p-mode");
  if (modeEl) modeEl.onchange = (e) => mutate(() => {
    if (e.target.value === "template") { delete config.value; config.template = config.template || ""; }
    else { delete config.template; config.value = config.value ?? 1; }
  });
  const argAdd = $("p-arg-add");
  if (argAdd) argAdd.onclick = () => mutate(() => {
    config.arguments = config.arguments || {};
    let key = "arg", n = 2;
    while (key in config.arguments) key = `arg_${n++}`;
    config.arguments[key] = "";
  });
  panel.querySelectorAll("[data-akey],[data-aval],[data-adel]").forEach((el) => {
    const apply = () => {
      const entries = Object.entries(config.arguments || {});
      if (el.dataset.adel !== undefined) entries.splice(Number(el.dataset.adel), 1);
      else if (el.dataset.akey !== undefined) entries[Number(el.dataset.akey)][0] = el.value.trim();
      else entries[Number(el.dataset.aval)][1] = el.value;
      mutate(() => { config.arguments = Object.fromEntries(entries); });
    };
    if (el.dataset.adel !== undefined) el.onclick = apply; else el.onchange = apply;
  });

  $("p-routing").onchange = (e) => mutate(() => {
    if (e.target.value === "router") {
      spec.edges = spec.edges.filter((edge) => edge.source !== node.id);
      spec.routers.push({ source: node.id, rules: [], default: "END" });
    } else {
      spec.routers = spec.routers.filter((r) => r.source !== node.id);
    }
  });
  const ruleAdd = $("p-rule-add");
  if (ruleAdd) ruleAdd.onclick = () => mutate(() =>
    routerOf(node.id).rules.push({ key: "", op: "contains", value: "", target: "END" }));
  const rdefault = $("p-rdefault");
  if (rdefault) rdefault.onchange = (e) => mutate(() => (routerOf(node.id).default = e.target.value));
  panel.querySelectorAll("[data-rkey],[data-rop],[data-rval],[data-rtarget],[data-rdel]").forEach((el) => {
    const rules = routerOf(node.id).rules;
    const apply = () => {
      if (el.dataset.rdel !== undefined) rules.splice(Number(el.dataset.rdel), 1);
      else if (el.dataset.rkey !== undefined) rules[Number(el.dataset.rkey)].key = el.value.trim();
      else if (el.dataset.rop !== undefined) rules[Number(el.dataset.rop)].op = el.value;
      else if (el.dataset.rval !== undefined) rules[Number(el.dataset.rval)].value = el.value;
      else rules[Number(el.dataset.rtarget)].target = el.value;
      mutate(() => {});
    };
    if (el.dataset.rdel !== undefined) el.onclick = apply; else el.onchange = apply;
  });
}

function renameNode(oldId, newId) {
  if (!newId || newId === oldId) return render();
  if (newId === "END" || newId === "__START__" || nodeById(newId))
    return status(t("st.taken", newId), "err");
  mutate(() => {
    nodeById(oldId).id = newId;
    spec.entry = spec.entry.map((x) => (x === oldId ? newId : x));
    for (const edge of spec.edges) {
      if (edge.source === oldId) edge.source = newId;
      if (edge.target === oldId) edge.target = newId;
    }
    for (const router of spec.routers) {
      if (router.source === oldId) router.source = newId;
      if (router.default === oldId) router.default = newId;
      for (const rule of router.rules) if (rule.target === oldId) rule.target = newId;
    }
    for (const sigil of spec.sigils) {
      if (sigil.policy && sigil.policy.on_error === oldId) sigil.policy.on_error = newId;
    }
    selected = newId;
  });
}

function deleteNodes(ids) {
  const doomed = new Set(ids);
  if (!doomed.size) return;
  mutate(() => {
    spec.sigils = spec.sigils.filter((s) => !doomed.has(s.id));
    spec.entry = spec.entry.filter((x) => !doomed.has(x));
    spec.edges = spec.edges.filter((e) => !doomed.has(e.source) && !doomed.has(e.target));
    spec.routers = spec.routers.filter((r) => !doomed.has(r.source));
    for (const router of spec.routers) {
      router.rules = router.rules.filter((rule) => !doomed.has(rule.target));
      if (doomed.has(router.default)) router.default = "END";
    }
    for (const sigil of spec.sigils) {
      if (sigil.policy && doomed.has(sigil.policy.on_error)) delete sigil.policy.on_error;
    }
    setSelection([]);
    selected = null;
  });
}

function deleteNode(id) {
  deleteNodes([id]);
}

function removeEdgeByKey(key) {
  const [kind, a] = key.split("|");
  selectedEdge = null;
  if (kind === "entry") mutate(() => { spec.entry = spec.entry.filter((x) => x !== a); });
  else if (kind === "edge") mutate(() => spec.edges.splice(Number(a), 1));
  else if (kind === "router") { selected = a; render(); status(t("st.routeredges"), ""); }
}

function copySelection() {
  if (!selection.size) return false;
  const chosen = new Set(selection);
  clipboard = {
    sigils: spec.sigils.filter((n) => chosen.has(n.id)).map((n) => JSON.parse(JSON.stringify(n))),
    edges: spec.edges.filter((e) => chosen.has(e.source) && chosen.has(e.target))
      .map((e) => ({ ...e })),
    routers: spec.routers.filter((r) => chosen.has(r.source))
      .map((r) => JSON.parse(JSON.stringify(r))),
  };
  status(t("st.copied", clipboard.sigils.length), "ok");
  return true;
}

function pasteClipboard() {
  if (!clipboard || !clipboard.sigils.length) return;
  mutate(() => {
    const idMap = {};
    for (const node of clipboard.sigils) {
      const clone = JSON.parse(JSON.stringify(node));
      clone.id = uniqueId(node.id);
      clone.x += 40;
      clone.y += 40;
      idMap[node.id] = clone.id;
      spec.sigils.push(clone);
    }
    for (const edge of clipboard.edges)
      spec.edges.push({ source: idMap[edge.source], target: idMap[edge.target] });
    for (const router of clipboard.routers) {
      const clone = JSON.parse(JSON.stringify(router));
      clone.source = idMap[router.source];
      const remap = (target) => idMap[target]
        || (target === "END" || nodeById(target) ? target : "END");
      clone.rules = clone.rules.map((rule) => ({ ...rule, target: remap(rule.target) }));
      clone.default = remap(clone.default);
      spec.routers.push(clone);
    }
    setSelection(Object.values(idMap));
  });
}

function duplicateSelection() {
  const kept = clipboard;
  if (copySelection()) pasteClipboard();
  clipboard = kept;
}

/* ------------------------------------------------------------ palette */

function addNode(type, extra = {}) {
  const id = uniqueId(extra.id || type);
  const defaults = {
    oracle: { role: "", prompt: "", output_key: "response" },
    transform: { template: "", output_key: "note" },
    spell: { spell: extra.spell || (grimoire[0] && grimoire[0].name) || "", arguments: {}, output_key: "result" },
    command: { command: "", timeout: 60, output_key: "output" },
    entity: { role: "", prompt: "", spells: [], output_key: "answer", recursion_limit: 15 },
    approval: { question: "", key: "approved" },
  };
  const box = svg.getBoundingClientRect();
  const cxv = view.x + (box.width || 900) / view.scale / 2;
  const cyv = view.y + (box.height || 500) / view.scale / 2;
  const drift = (spec.sigils.length % 4) * 26;
  mutate(() => {
    spec.sigils.push({
      id, type,
      x: Math.round((cxv - NODE_W / 2 + drift) / GRID) * GRID,
      y: Math.round((cyv - NODE_H / 2 + drift) / GRID) * GRID,
      config: { ...defaults[type], ...(extra.config || {}) },
    });
    selected = id;
  });
}

document.querySelectorAll(".add-node").forEach((btn) =>
  btn.addEventListener("click", () => addNode(btn.dataset.type)));

async function loadGrimoire() {
  try {
    const data = await (await fetch("/api/spells")).json();
    grimoire = data.spells || [];
    const list = $("spell-list");
    if (!grimoire.length) {
      list.innerHTML = `<em style="color:var(--faint)">${esc(t("pal.nogrimoire"))}</em>`;
      return;
    }
    list.innerHTML = grimoire.map((s) =>
      `<button title="${esc(s.description || "")}" data-spell="${esc(s.name)}">✦ ${esc(s.name)}</button>`).join("");
    list.querySelectorAll("[data-spell]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const schema = grimoire.find((s) => s.name === btn.dataset.spell);
        const params = (schema.parameters && schema.parameters.properties) || {};
        const args = {};
        for (const key of Object.keys(params)) args[key] = "";
        addNode("spell", { id: schema.name, spell: schema.name, config: { spell: schema.name, arguments: args } });
      }));
  } catch {
    $("spell-list").innerHTML = `<em style="color:var(--faint)">${esc(t("pal.offline"))}</em>`;
  }
}

/* ------------------------------------------------------------ status */

let statusTimer = null;
function status(message, kind) {
  const el = $("status");
  el.textContent = message;
  el.className = `show ${kind || ""}`;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => (el.className = ""), 6000);
}

/* ----------------------------------------------------------- spinner */

const SPIN = "⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏";
function startSpinner() {
  stopSpinner();
  let i = 0;
  spinTimer = setInterval(() => {
    $("sl-spin").textContent = SPIN[i++ % SPIN.length];
  }, 90);
}
function stopSpinner() {
  clearInterval(spinTimer);
  spinTimer = null;
  $("sl-spin").textContent = "";
}

/* ----------------------------------------------------------- run bar */

$("oracle-kind").addEventListener("change", syncOracleSections);

function oracleConfig() {
  const value = $("oracle-kind").value;
  if (value.startsWith("prov:"))
    return { kind: "provider", id: value.slice(5), arcana: $("oracle-prov-arcana").value.trim() };
  if (value === "openai")
    return { kind: "openai", base_url: $("oracle-url").value.trim(), arcana: $("oracle-arcana").value.trim() };
  return { kind: "scripted", script: $("oracle-script").value.split("\n").filter((l) => l.trim()) };
}

function log(message, type) {
  const el = $("log");
  const line = document.createElement("div");
  line.className = `t-${type || "info"}`;
  line.textContent = message;
  el.appendChild(line);
  el.scrollTop = el.scrollHeight;
}

function markNode(id, cls) {
  const el = document.getElementById(id === "__START__" ? "ep-START" : `node-${id}`);
  if (el) el.classList.add(cls);
}

function clearRunMarks() {
  svg.querySelectorAll(".running,.done,.failed").forEach((el) =>
    el.classList.remove("running", "done", "failed"));
  svg.querySelectorAll(".edge.active").forEach((el) => el.classList.remove("active"));
}

function markActiveEdges(frontier) {
  svg.querySelectorAll(".edge.active").forEach((el) => el.classList.remove("active"));
  const active = new Set(frontier || []);
  for (let i = 0; i < spec.edges.length; i++)
    if (active.has(spec.edges[i].target))
      svg.querySelectorAll(`[data-ekey="edge|${i}"]`).forEach((el) =>
        el.classList.contains("edge") && el.classList.add("active"));
  for (const entry of spec.entry)
    if (active.has(entry))
      svg.querySelectorAll(`[data-ekey="entry|${entry}"]`).forEach((el) =>
        el.classList.contains("edge") && el.classList.add("active"));
}

function short(value, max = 160) {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > max ? text.slice(0, max) + "…" : text;
}

async function runRitual() {
  if (eventSource) { eventSource.close(); eventSource = null; }
  let input;
  try {
    input = JSON.parse($("run-input").value || "{}");
  } catch (error) {
    return status(t("st.badjson", error.message), "err");
  }
  $("log").innerHTML = "";
  $("aether-view").textContent = "—";
  $("superstep-badge").textContent = "";
  $("approval-strip").classList.add("hidden");
  pendingApproval = null;
  clearRunMarks();
  render();

  const response = await fetch("/api/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spec, input, oracle: oracleConfig() }),
  });
  const { run_id } = await response.json();
  log(t("log.started", run_id), "info");
  attachStream(run_id);
}

let pendingApproval = null;

function showApprovalStrip(runId, sigil, reason) {
  const node = nodeById(String(sigil || ""));
  const key = node && node.type === "approval" ? (node.config.key || "approved") : null;
  pendingApproval = { runId, key };
  $("approval-question").textContent = reason || sigil;
  $("approval-value").value = "";
  $("approval-value").placeholder = key || '{"key": "value"}';
  $("approval-strip").classList.remove("hidden");
  $("approval-value").focus();
}

async function resumeRun(runId, updates, sealId) {
  const response = await fetch(`/api/runs/${runId}/resume`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ updates, seal_id: sealId || null, oracle: oracleConfig() }),
  });
  return response.json();
}

$("approval-resume").addEventListener("click", async () => {
  if (!pendingApproval) return;
  const raw = $("approval-value").value.trim();
  let updates;
  if (pendingApproval.key) {
    let value;
    try { value = raw === "" ? true : JSON.parse(raw); } catch { value = raw; }
    updates = { [pendingApproval.key]: value };
  } else {
    try { updates = JSON.parse(raw || "{}"); } catch (error) {
      return status(t("st.badjson", error.message), "err");
    }
  }
  const runId = pendingApproval.runId;
  $("approval-strip").classList.add("hidden");
  pendingApproval = null;
  const result = await resumeRun(runId, updates);
  if (result.error) return status(`✖ ${result.error}`, "err");
  log(t("hitl.resumed"), "info");
  attachStream(runId);
});
$("approval-value").addEventListener("keydown", (e) => {
  if (e.key === "Enter") $("approval-resume").click();
});

function attachStream(run_id) {
  if (eventSource) { eventSource.close(); eventSource = null; }
  $("sl-right").textContent = t("sl.invoking", run_id);
  startSpinner();

  let tokenLine = null;
  eventSource = new EventSource(`/api/stream/${run_id}`);
  eventSource.onmessage = (message) => {
    const omen = JSON.parse(message.data);
    tokenLine = omen.type === "TokenEmitted" ? tokenLine : null;
    switch (omen.type) {
      case "RiteBegan":
        log(t("log.began", omen.invocation_id), "info");
        break;
      case "SuperstepBegan":
        $("superstep-badge").textContent = `superstep ${omen.superstep}`;
        log(t("log.superstep", omen.superstep, (omen.frontier || []).join(", ")), "SuperstepBegan");
        svg.querySelectorAll(".running").forEach((el) => el.classList.remove("running"));
        (omen.frontier || []).forEach((id) => markNode(id, "running"));
        markActiveEdges(omen.frontier);
        break;
      case "SigilBegan":
        markNode(omen.sigil, "running");
        log(t("log.sigilbegan", omen.sigil), "SigilBegan");
        break;
      case "SigilCompleted": {
        const el = document.getElementById(`node-${omen.sigil}`);
        if (el) { el.classList.remove("running"); el.classList.add("done"); }
        log(`   ${omen.sigil} → ${short(omen.delta)}`, "SigilCompleted");
        break;
      }
      case "SigilRetried":
        log(t("log.retry", omen.attempt, omen.sigil, short(omen.cause, 90)), "SigilRetried");
        break;
      case "DeltaRejected":
        log(t("log.veto", omen.sigil, omen.ward, omen.reason), "DeltaRejected");
        break;
      case "TokenEmitted":
        if (!tokenLine) {
          tokenLine = document.createElement("div");
          tokenLine.className = "t-TokenEmitted";
          $("log").appendChild(tokenLine);
        }
        tokenLine.textContent += omen.token;
        $("log").scrollTop = $("log").scrollHeight;
        break;
      case "SuperstepCompleted":
        $("aether-view").textContent = JSON.stringify(omen.aether, null, 2);
        break;
      case "SealWritten":
        break;
      case "CircleEchoed": {
        const line = omenLine(omen);
        if (line) log(line[0], line[1]);
        break;
      }
      case "RiteManifested":
        $("aether-view").textContent = JSON.stringify(omen.aether, null, 2);
        log(t("log.manifested"), "RiteManifested");
        $("sl-right").textContent = t("sl.done");
        stopSpinner();
        clearRunMarksKeepDone();
        break;
      case "RunInterrupted":
        log(t("hitl.paused", omen.sigil, omen.reason), "SigilRetried");
        svg.querySelectorAll(".running").forEach((el) => el.classList.remove("running"));
        $("sl-right").textContent = t("hitl.paused", omen.sigil, short(omen.reason, 60));
        stopSpinner();
        showApprovalStrip(run_id, omen.sigil, omen.reason);
        break;
      case "RunFailed":
        log(`☠ ${omen.error}: ${omen.message}`, "RunFailed");
        svg.querySelectorAll(".running").forEach((el) => {
          el.classList.remove("running"); el.classList.add("failed");
        });
        $("sl-right").textContent = t("sl.failed");
        stopSpinner();
        status(`${omen.error}: ${short(omen.message, 220)}`, "err");
        break;
      default:
        log(`${omen.type}`, "info");
    }
  };
  eventSource.addEventListener("done", () => {
    stopSpinner();
    if (eventSource) { eventSource.close(); eventSource = null; }
  });
  eventSource.onerror = () => {
    stopSpinner();
    if (eventSource) { eventSource.close(); eventSource = null; }
  };
}

function clearRunMarksKeepDone() {
  svg.querySelectorAll(".running").forEach((el) => el.classList.remove("running"));
  svg.querySelectorAll(".edge.active").forEach((el) => el.classList.remove("active"));
}

async function validateRitual() {
  const response = await fetch("/api/validate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spec }),
  });
  const result = await response.json();
  if (result.ok) status(t("st.valid"), "ok");
  else status(result.errors.join(" · "), "err");
}

async function inscribeRitual() {
  const response = await fetch("/api/rituals", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spec }),
  });
  const result = await response.json();
  if (result.ok) status(t("st.inscribed", result.file), "ok");
  else status(t("st.inscribefail"), "err");
}

/* ----------------------------------------------------- top bar wiring */

$("ritual-name").addEventListener("change", (e) =>
  mutate(() => (spec.name = e.target.value.trim() || "untitled-ritual")));
$("btn-run").addEventListener("click", runRitual);
$("btn-validate").addEventListener("click", validateRitual);
$("btn-inscribe").addEventListener("click", inscribeRitual);
$("btn-new").addEventListener("click", () => {
  snapshot();
  spec = freshSpec();
  selected = null;
  persist();
  render();
});

$("btn-save").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(spec, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${spec.name}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
});

$("btn-load").addEventListener("click", () => {
  const picker = document.createElement("input");
  picker.type = "file";
  picker.accept = "application/json";
  picker.onchange = async () => {
    if (!picker.files[0]) return;
    try {
      loadSpec(JSON.parse(await picker.files[0].text()));
    } catch (error) {
      status(t("st.loadfail", error.message), "err");
    }
  };
  picker.click();
});

function loadSpec(loaded, demo) {
  snapshot();
  spec = { ...freshSpec(), ...loaded };
  spec.meta = { ...freshSpec().meta, ...(loaded.meta || {}) };
  selected = null;
  if (demo) {
    if (demo.input) $("run-input").value = JSON.stringify(demo.input, null, 2);
    if (demo.oracle) {
      $("oracle-kind").value = demo.oracle.kind || "scripted";
      $("oracle-kind").dispatchEvent(new Event("change"));
      if (demo.oracle.script) $("oracle-script").value = demo.oracle.script.join("\n");
    }
  }
  persist();
  render();
  requestAnimationFrame(fitView);
}

let bootExample = null;

async function loadExamples() {
  try {
    const examples = await (await fetch("/api/examples")).json();
    const wanted = bootExample;
    const preload = examples.find((x) => x.file === wanted || x.name === wanted);
    if (preload) { loadSpec(preload.spec, preload.spec.demo); showView("editor"); }
    const select = $("examples");
    for (const example of examples) {
      const option = document.createElement("option");
      option.value = example.file;
      option.textContent = example.name;
      select.appendChild(option);
    }
    select.addEventListener("change", () => {
      const example = examples.find((x) => x.file === select.value);
      if (example) loadSpec(example.spec, example.spec.demo);
      select.value = "";
    });
  } catch { /* backend offline; canvas still works */ }
}

/* -------------------------------------------------------------- boot */

let bootView = "dashboard";

(function boot() {
  // Restore where the user was: explicit ?view= wins, then the saved
  // view, then the dashboard. Transient params (?example=, ?view=) are
  // stripped so a reload doesn't drag you back to the editor forever.
  const params = new URLSearchParams(location.search);
  bootExample = params.get("example");
  const aliases = { dashboard: "overview" };
  const wantedView = aliases[params.get("view")] || params.get("view");
  const savedView = aliases[localStorage.getItem("studio-view")] || localStorage.getItem("studio-view");
  bootView = VIEWS.includes(wantedView) ? wantedView
    : VIEWS.includes(savedView) ? savedView : "overview";
  if (bootExample || wantedView) history.replaceState(null, "", location.pathname);

  const saved = localStorage.getItem("sanctum-studio-spec");
  spec = saved ? { ...freshSpec(), ...JSON.parse(saved) } : freshSpec();
  applyLang();
  applyPanelStates();
  applyPanelWidths();
  bootSequence();
  if (!localStorage.getItem("studio-helped")) {
    localStorage.setItem("studio-helped", "1");
    setTimeout(openHelp, 2200); // after the boot litany, the primer
  }
  if (localStorage.getItem("studio-runbar-hidden")) {
    $("runbar").classList.add("hidden");
    $("runbar-grip-arrow").textContent = "▴";
  }
  render();
  loadGrimoire();
  loadExamples();
  loadOracles();
  showView(bootView);
})();
