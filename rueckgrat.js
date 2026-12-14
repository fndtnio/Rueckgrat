#!/usr/bin/env node
/* =====================================================================
 * RÜCKGRAT v0.1 — the spine of a disease (pure: parser + checker)
 *
 * A disease is a chain of STEPS from the first thing that goes wrong to the
 * thing that harms. Each step says what changes, at what LEVEL, how sure we
 * are, what would refute it, and where — in which Hamburg model — you can
 * watch it happen. Or that you cannot, which is the point: the steps with no
 * model and no mechanism are the list of things worth building.
 *
 * A HYPOTHESIS is a theory of a gap: a block of steps that would fill an
 * open step or a named hole, marked as a theory by the block itself. `active`
 * selects which theories the spine is read with; the rest stay dark. The base
 * steps are the shared evidence every theory must survive. Borrowed from
 * Schauplatz's `hypothesis … end` / `active`.
 *
 * No DOM, no dependencies. Runs in Node (module.exports, and as a CLI) and in
 * a browser (window.Rueckgrat) off one source, like its siblings.
 * ===================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Rueckgrat = api;
})(typeof self !== "undefined" ? self : this, function () {
"use strict";

/* ---------------------------------------------------------------------
 * Vocabulary — closed sets, extended only when a real disease forces it.
 * ------------------------------------------------------------------- */

// The levels are the Hamburg tools' levels, in order. A chain that goes from
// `sequence` to `body` with nothing in between is the sentence "bad gene →
// disease", and the checker refuses it (see check: chain).
const LEVELS = ["sequence", "molecule", "cell", "population", "body"];

// `established` would survive a refutation attempt. `partial` is real and its
// terms are not settled. `open` names a gap — it describes no finding, so it
// carries no evidence and nothing to refute.
const STATUSES = ["established", "partial", "open"];

// Where a step can be watched. The path is relative to the Hamburg root (the
// parent of this directory); the checker only asks whether the file exists.
const TOOLS = {
  strangschrift: { dir: "Strangschrift/examples", ext: ".strang",    level: "sequence" },
  schaltwerk:    { dir: "Schaltwerk/examples",    ext: ".schalt",    level: "molecule" },
  strombild:     { dir: "strombild/examples",     ext: ".strombild", level: null },  // cell · population · body
};

const FIELDS = ["change", "status", "evidence", "refuted_if", "hole", "watch"];

/* ---------------------------------------------------------------------
 * Parser. Line-oriented, like the siblings:
 *
 *   disease <slug> [: free text]
 *   step <name> : <level>
 *     <field> : <value>          # value may continue on following indented
 *     more of the value          # lines that are not themselves a field
 *
 * `#` starts a comment. Every error names its line.
 * ------------------------------------------------------------------- */
function parse(src) {
  const errors = [];
  const model = { disease: null, steps: [] };
  let step = null, lastField = null, block = null;   // block = the open hypothesis
  model.hypotheses = [];
  model.active = null;
  const lines = String(src).split("\n");

  lines.forEach((raw, i) => {
    const ln = i + 1;
    const line = raw.replace(/(^|\s)#.*$/, "").replace(/\s+$/, "");
    if (!line.trim()) return;
    const text = line.trim();
    // inside a hypothesis block the steps are conventionally indented one
    // stop; a `step` line is a step wherever it sits
    const indented = /^\s/.test(line) && !(block && /^step\s/.test(text));

    if (!indented) {
      lastField = null;
      let m;
      if ((m = text.match(/^disease\s+([A-Za-z0-9_-]+)\s*(?::\s*(.*))?$/))) {
        if (model.disease) errors.push(`line ${ln}: a second \`disease\` — one spine per file`);
        model.disease = { slug: m[1], note: m[2] || "", line: ln };
        step = null;
        return;
      }
      if ((m = text.match(/^step\s+([A-Za-z0-9_-]+)\s*:\s*([A-Za-z-]+)$/))) {
        step = { name: m[1], level: m[2], line: ln, fields: {}, hypothesis: block ? block.name : null };
        model.steps.push(step);
        return;
      }
      // hypothesis <name> : fills <step> … end — a theory of one gap
      if ((m = text.match(/^hypothesis\s+([A-Za-z0-9_-]+)\s*:\s*fills\s+([A-Za-z0-9_-]+)$/))) {
        if (block) errors.push(`line ${ln}: hypothesis blocks don't nest — \`${block.name}\` is still open (line ${block.line})`);
        block = { name: m[1], fills: m[2], line: ln };
        model.hypotheses.push(block);
        step = null;
        return;
      }
      if (/^hypothesis\b/.test(text)) {
        errors.push(`line ${ln}: expected \`hypothesis <name> : fills <step>\`, got: ${text}`);
        return;
      }
      if (text === "end") {
        if (!block) errors.push(`line ${ln}: \`end\` with no hypothesis open`);
        block = null; step = null;
        return;
      }
      if ((m = text.match(/^active\s+(.+)$/))) {
        if (model.active) errors.push(`line ${ln}: \`active\` is already set (line ${model.active.line}) — one active line per spine`);
        else model.active = { names: m[1].trim().split(/\s+/), line: ln };
        return;
      }
      errors.push(`line ${ln}: expected \`disease <slug>\`, \`step <name> : <level>\`, \`hypothesis <name> : fills <step>\`, \`end\` or \`active <name>…\`, got: ${text}`);
      step = null;
      return;
    }

    if (!step) { errors.push(`line ${ln}: indented text before any \`step\``); return; }
    const f = text.match(/^([a-z_]+)\s*:\s*(.*)$/);
    if (f && FIELDS.includes(f[1])) {
      if (f[1] in step.fields) errors.push(`line ${ln}: step ${step.name} repeats \`${f[1]}\``);
      step.fields[f[1]] = f[2].trim();
      lastField = f[1];
      return;
    }
    if (f && /^[a-z_]+$/.test(f[1]) && !lastField) {
      errors.push(`line ${ln}: step ${step.name} has unknown field \`${f[1]}\` — fields are ${FIELDS.join(", ")}`);
      return;
    }
    if (lastField) { step.fields[lastField] += " " + text; return; }
    errors.push(`line ${ln}: step ${step.name}: text that is not a field: ${text}`);
  });

  if (block) errors.push(`line ${block.line}: hypothesis \`${block.name}\` is missing its \`end\``);

  // `watch` is a comma-separated list of `<tool> <name>`; parsed once, here.
  for (const s of model.steps) {
    s.watch = [];
    if (!s.fields.watch) continue;
    for (const item of s.fields.watch.split(",")) {
      const m = item.trim().match(/^([a-z]+)\s+([A-Za-z0-9_.-]+)$/);
      if (!m) { errors.push(`line ${s.line}: step ${s.name}: watch entry \`${item.trim()}\` is not \`<tool> <name>\``); continue; }
      if (!TOOLS[m[1]]) { errors.push(`line ${s.line}: step ${s.name}: unknown tool \`${m[1]}\` — tools are ${Object.keys(TOOLS).join(", ")}`); continue; }
      s.watch.push({ tool: m[1], name: m[2], path: `${TOOLS[m[1]].dir}/${m[2]}${TOOLS[m[1]].ext}` });
    }
  }
  return { model, errors };
}

/* ---------------------------------------------------------------------
 * Checker. Each failure is a witness string naming the step; never a
 * boolean. `opts.exists(relPath)` lets the CLI resolve `watch` references;
 * without it those checks are reported as skipped, never as passed.
 * ------------------------------------------------------------------- */
function check(model, opts = {}) {
  const errors = [], warnings = [];
  const at = s => `step ${s.name} (line ${s.line})`;

  if (!model.disease) errors.push("no `disease <slug>` header");
  if (!model.steps.length) errors.push("no steps — a spine with no vertebrae");

  // HYPOTHESES. Declared theories need an explicit `active` — a spine with
  // theories and no selection is an error that lists the options, exactly
  // as in Schauplatz. Selecting several composes them into one reading.
  const hyps = model.hypotheses || [];
  const hypNames = new Set();
  for (const h of hyps) {
    if (hypNames.has(h.name)) errors.push(`hypothesis ${h.name} (line ${h.line}): declared twice`);
    hypNames.add(h.name);
  }
  const activeSet = new Set();
  if (hyps.length && !model.active)
    errors.push(`${hyps.length} ${hyps.length === 1 ? "hypothesis" : "hypotheses"} declared — pick one or more: active <name>… (${hyps.map(h => h.name).join(", ")})`);
  if (model.active && !hyps.length)
    errors.push(`line ${model.active.line}: \`active\` names a hypothesis, but none are declared`);
  if (model.active) {
    for (const n of model.active.names) {
      if (!hypNames.has(n)) errors.push(`line ${model.active.line}: active: no hypothesis named \`${n}\` (declared: ${hyps.map(h => h.name).join(", ") || "none"})`);
      if (activeSet.has(n)) errors.push(`line ${model.active.line}: active names \`${n}\` twice`);
      activeSet.add(n);
    }
  }
  const base = model.steps.filter(s => !s.hypothesis);
  const byName = new Map(base.map(s => [s.name, s]));
  for (const h of hyps) {
    const target = byName.get(h.fills);
    if (!target) errors.push(`hypothesis ${h.name} (line ${h.line}): fills \`${h.fills}\`, which is not a base step`);
    else if (target.fields.status !== "open" && !target.fields.hole)
      errors.push(`hypothesis ${h.name} (line ${h.line}): fills \`${h.fills}\`, which is ${target.fields.status || "unrated"} with no hole — nothing to fill`);
    if (!model.steps.some(s => s.hypothesis === h.name))
      errors.push(`hypothesis ${h.name} (line ${h.line}): has no steps — a theory has to say what happens`);
  }

  const seen = new Set();
  for (const s of model.steps) {
    if (seen.has(s.name)) errors.push(`${at(s)}: duplicate step name`);
    seen.add(s.name);
    const f = s.fields;
    if (!LEVELS.includes(s.level))
      errors.push(`${at(s)}: level \`${s.level}\` is not one of ${LEVELS.join(" · ")}`);
    if (!f.change) errors.push(`${at(s)}: no \`change\` — say what changes, or that we do not know what does`);

    if (s.hypothesis) {
      // A step inside a theory IS a theory: the block is its status. It must
      // still say what would kill it — a theory that cannot be wrong is not one.
      if (f.status) errors.push(`${at(s)}: a step inside hypothesis ${s.hypothesis} carries \`status\` — the block is the status`);
      if (!f.refuted_if) errors.push(`${at(s)}: a step inside hypothesis ${s.hypothesis} with no \`refuted_if\` — a theory that cannot be wrong is not a theory`);
      for (const w of s.watch)
        if (opts.exists && !opts.exists(w.path))
          errors.push(`${at(s)}: watch ${w.tool} ${w.name} — no file at ${w.path}`);
      continue;
    }
    if (!STATUSES.includes(f.status || ""))
      errors.push(`${at(s)}: status \`${f.status || ""}\` is not one of ${STATUSES.join(" · ")}`);

    if (f.status === "established" || f.status === "partial") {
      // A claim must say what it rests on and what would knock it down.
      if (!f.evidence)   errors.push(`${at(s)}: ${f.status} with no \`evidence\``);
      if (!f.refuted_if) errors.push(`${at(s)}: ${f.status} with no \`refuted_if\` — a step that cannot be wrong is not a claim`);
    }
    if (f.status === "open") {
      // An open step describes no finding, so there is nothing to refute.
      if (f.refuted_if) errors.push(`${at(s)}: open, yet carries \`refuted_if\` — either it is a claim (then rate it) or it is a gap`);
      if (f.evidence)   errors.push(`${at(s)}: open, yet carries \`evidence\` — put what is known in \`change\``);
      if (f.hole)       warnings.push(`${at(s)}: \`hole\` on an open step — the step IS the hole`);
    }
    if (f.status === "established" && !s.watch.length)
      warnings.push(`${at(s)}: established, and nowhere to watch it`);

    for (const w of s.watch) {
      const want = TOOLS[w.tool].level;
      if (want && want !== s.level)
        warnings.push(`${at(s)}: watches ${w.tool} ${w.name}, a ${want}-level tool, from a ${s.level} step`);
      if (opts.exists && !opts.exists(w.path))
        errors.push(`${at(s)}: watch ${w.tool} ${w.name} — no file at ${w.path}`);
    }
  }

  // THE CHAIN. Levels used must be contiguous from the lowest to the highest:
  // a spine that goes sequence → body with no molecule, cell or population
  // step is the sentence "bad gene, therefore disease", and it is refused.
  // The chain is read with the ACTIVE theories in it: a theory may be what
  // connects two levels, and swapping `active` is how you find out.
  const live = model.steps.filter(s => !s.hypothesis || activeSet.has(s.hypothesis));
  const used = new Set(live.map(s => s.level).filter(l => LEVELS.includes(l)));
  const idx = [...used].map(l => LEVELS.indexOf(l));
  const skipped = [];
  if (idx.length) {
    for (let i = Math.min(...idx); i <= Math.max(...idx); i++)
      if (!used.has(LEVELS[i])) skipped.push(LEVELS[i]);
  }
  if (skipped.length)
    errors.push(`chain: no step at the ${skipped.join(" or ")} level — the spine jumps over it`);

  const derived = {
    levels: LEVELS.filter(l => used.has(l)),
    skipped,
    byStatus: Object.fromEntries(STATUSES.map(st => [st, base.filter(s => s.fields.status === st).map(s => s.name)])),
    byLevel: Object.fromEntries(LEVELS.map(l => [l, live.filter(s => s.level === l).map(s => s.name)])),
    holes: base.filter(s => s.fields.hole && s.fields.status !== "open").map(s => s.name),
    unwatched: base.filter(s => !s.watch.length).map(s => s.name),
    watched: model.steps.flatMap(s => s.watch.map(w => ({ step: s.name, ...w }))),
    watchResolved: !!opts.exists,
    theories: hyps.map(h => ({
      name: h.name, fills: h.fills, active: activeSet.has(h.name),
      steps: model.steps.filter(s => s.hypothesis === h.name).map(s => s.name),
    })),
    active: [...activeSet],
  };
  return { errors, warnings, derived };
}

/* ---------------------------------------------------------------------
 * Report — the witness, formatted. What was checked sits beside what failed,
 * so a clean report says what "clean" covered.
 * ------------------------------------------------------------------- */
function report(model, result) {
  const { errors, warnings, derived: d } = result;
  const out = [];
  const name = model.disease ? model.disease.slug : "(no disease)";
  const nBase = model.steps.filter(s => !s.hypothesis).length;
  out.push(`${name} · ${nBase} steps${d.theories.length ? ` · ${d.theories.length} theories` : ""}`);
  if (model.disease && model.disease.note) out.push(`  ${model.disease.note}`);
  out.push("");
  out.push(`  ${d.skipped.length ? "✗" : "✓"} chain    ${d.levels.join(" → ")}${d.skipped.length ? `  — skips ${d.skipped.join(", ")}` : ", no level skipped"}`);
  const byTool = {};
  for (const w of d.watched) byTool[w.tool] = (byTool[w.tool] || 0) + 1;
  const toolStr = Object.entries(byTool).map(([t, n]) => `${n} ${t}`).join(" · ") || "none";
  out.push(`  ${d.watchResolved ? "✓" : "○"} watch    ${d.watched.length} references (${toolStr})${d.watchResolved ? "" : " — not resolved (no file access)"}`);
  for (const e of errors)   out.push(`  ✗ ${e}`);
  for (const w of warnings) out.push(`  ! ${w}`);
  out.push("");
  out.push(`  status   ${STATUSES.map(s => `${s} ${d.byStatus[s].length}`).join(" · ")}`);
  out.push(`  level    ${d.levels.map(l => `${l} ${d.byLevel[l].length}`).join(" · ")}`);
  if (d.holes.length) out.push(`  holes    named inside rated steps: ${d.holes.join(" · ")}`);
  if (d.unwatched.length) {
    out.push(`  nowhere to watch   ${d.unwatched.join(" · ")}`);
    out.push(`                     ← the list of things worth building`);
  }
  if (d.theories.length) {
    out.push("");
    for (const t of d.theories)
      out.push(`  ${t.active ? "● active" : "○ dark  "}  ${t.name} — fills ${t.fills} (${t.steps.length} step${t.steps.length === 1 ? "" : "s"})`);
    out.push(`           swap \`active\` and re-check: which chain survives is the analysis`);
  }
  out.push("");
  out.push(errors.length ? `  REFUSED  ${errors.length} error(s)` : `  OK  ${warnings.length} warning(s)`);
  return out.join("\n");
}

const api = { VERSION: "0.1", LEVELS, STATUSES, TOOLS, FIELDS, parse, check, report };

/* ---------------------------------------------------------------------
 * CLI:  node rueckgrat.js <file.rueckgrat> [--json]
 * Exit 0 clean, 1 refused, 2 could not read. Watch references resolve
 * against the parent of this directory (the Hamburg root).
 * ------------------------------------------------------------------- */
if (typeof require !== "undefined" && typeof module !== "undefined" && require.main === module) {
  const fs = require("fs"), path = require("path");
  const args = process.argv.slice(2);
  const file = args.find(a => !a.startsWith("--"));
  if (!file) { console.error("usage: rueckgrat.js <file.rueckgrat> [--json]"); process.exit(2); }
  let src;
  try { src = fs.readFileSync(file, "utf8"); } catch (e) { console.error(`cannot read ${file}: ${e.message}`); process.exit(2); }
  const root = path.resolve(__dirname, "..");
  const { model, errors: parseErrors } = parse(src);
  const result = check(model, { exists: p => fs.existsSync(path.join(root, p)) });
  result.errors = [...parseErrors, ...result.errors];
  if (args.includes("--json")) console.log(JSON.stringify({ model, ...result }, null, 2));
  else console.log(report(model, result));
  process.exit(result.errors.length ? 1 : 0);
}

return api;
});
