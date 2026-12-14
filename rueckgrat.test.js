"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = require("./rueckgrat.js");

const ROOT = path.resolve(__dirname, "..");               // the Hamburg root
const exists = p => fs.existsSync(path.join(ROOT, p));
const run = (src, opts) => { const { model, errors } = R.parse(src); const r = R.check(model, opts); return { model, errors: [...errors, ...r.errors], warnings: r.warnings, derived: r.derived }; };

// a minimal, legal spine: one step per level, nothing skipped
const OK = `
disease demo
step a : sequence
  change : a
  status : established
  evidence : e
  refuted_if : r
step b : molecule
  change : b
  status : open
step c : cell
  change : c
  status : open
step d : population
  change : d
  status : open
step e : body
  change : e
  status : partial
  evidence : e
  refuted_if : r
`;

test("a legal spine checks clean", () => {
  const r = run(OK);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.derived.levels, R.LEVELS);
});

test("parse: fields continue on indented lines that are not fields", () => {
  const { model } = R.parse(`disease d\nstep s : cell\n  change : first line\n    second line\n  status : open\n`);
  assert.equal(model.steps[0].fields.change, "first line second line");
  assert.equal(model.steps[0].fields.status, "open");
});

test("parse: unknown field, unknown tool, malformed watch each name the step", () => {
  const r1 = run(`disease d\nstep s : cell\n  colour : red\n  change : c\n  status : open\n`);
  assert.ok(r1.errors.some(e => /unknown field `colour`/.test(e)), r1.errors.join("\n"));
  const r2 = run(`disease d\nstep s : cell\n  change : c\n  status : open\n  watch : excel sheet1\n`);
  assert.ok(r2.errors.some(e => /unknown tool `excel`/.test(e)));
  const r3 = run(`disease d\nstep s : cell\n  change : c\n  status : open\n  watch : strombild\n`);
  assert.ok(r3.errors.some(e => /not `<tool> <name>`/.test(e)));
});

test("a rated step must carry evidence and a falsifier", () => {
  const r = run(`disease d\nstep s : cell\n  change : c\n  status : established\n`);
  assert.ok(r.errors.some(e => /no `evidence`/.test(e)));
  assert.ok(r.errors.some(e => /no `refuted_if`/.test(e)));
});

test("an open step may not carry evidence or a falsifier", () => {
  const r = run(`disease d\nstep s : cell\n  change : c\n  status : open\n  evidence : e\n  refuted_if : r\n`);
  assert.ok(r.errors.some(e => /open, yet carries `refuted_if`/.test(e)));
  assert.ok(r.errors.some(e => /open, yet carries `evidence`/.test(e)));
});

test("bad gene: a spine that jumps from sequence to body is refused, naming the missing levels", () => {
  const r = run(`disease d
step gene : sequence
  change : a bad gene
  status : established
  evidence : e
  refuted_if : r
step sick : body
  change : the disease
  status : established
  evidence : e
  refuted_if : r
`);
  assert.ok(r.errors.some(e => /chain: no step at the molecule or cell or population level/.test(e)), r.errors.join("\n"));
  assert.deepEqual(r.derived.skipped, ["molecule", "cell", "population"]);
});

test("vocabulary is closed: level and status", () => {
  const r = run(`disease d\nstep s : organ\n  change : c\n  status : likely\n`);
  assert.ok(r.errors.some(e => /level `organ` is not one of/.test(e)));
  assert.ok(r.errors.some(e => /status `likely` is not one of/.test(e)));
});

test("duplicate step names and a second disease header are errors", () => {
  const r = run(`disease d\ndisease e\nstep s : cell\n  change : c\n  status : open\nstep s : cell\n  change : c\n  status : open\n`);
  assert.ok(r.errors.some(e => /second `disease`/.test(e)));
  assert.ok(r.errors.some(e => /duplicate step name/.test(e)));
});

test("watch: a missing file is an error when the checker can look, and reported as unresolved when it cannot", () => {
  const src = `disease d\nstep s : cell\n  change : c\n  status : open\n  watch : strombild no-such-model\n`;
  const looked = run(src, { exists: () => false });
  assert.ok(looked.errors.some(e => /no file at strombild\/examples\/no-such-model\.strombild/.test(e)));
  const blind = run(src);
  assert.deepEqual(blind.errors, []);
  assert.equal(blind.derived.watchResolved, false);
});

test("established with nowhere to watch it is a warning, not an error", () => {
  const r = run(`disease d\nstep s : cell\n  change : c\n  status : established\n  evidence : e\n  refuted_if : r\n`);
  assert.deepEqual(r.errors, []);
  assert.ok(r.warnings.some(w => /nowhere to watch it/.test(w)));
});

/* ---------------- hypotheses: theories of a gap ---------------- */

// a base spine with a hole at `cell`, and theories that would fill it
const GAP = `
disease demo
step a : sequence
  change : a
  status : established
  evidence : e
  refuted_if : r
step c : cell
  change : what happens here is not known
  status : open
step d : population
  change : d
  status : open
step e : body
  change : e
  status : established
  evidence : e
  refuted_if : r
`;
const THEORIES = `
hypothesis t1 : fills c
  step t1-step : cell
    change     : one theory
    refuted_if : r
end
hypothesis t2 : fills c
  step t2-step : molecule
    change     : another, at the molecule level
    refuted_if : r
end
`;

test("declared theories with no `active` are refused, listing the options", () => {
  const r = run(GAP + THEORIES);
  assert.ok(r.errors.some(e => /2 hypotheses declared — pick one or more: active <name>… \(t1, t2\)/.test(e)), r.errors.join("\n"));
});

test("active names an unknown theory, or names one twice, or has none to name", () => {
  assert.ok(run(GAP + THEORIES + "active zzz\n").errors.some(e => /no hypothesis named `zzz`/.test(e)));
  assert.ok(run(GAP + THEORIES + "active t1 t1\n").errors.some(e => /names `t1` twice/.test(e)));
  assert.ok(run(GAP + "active t1\n").errors.some(e => /none are declared/.test(e)));
});

test("a theory step is a theory: no status allowed, a falsifier required", () => {
  const r = run(GAP + "hypothesis t : fills c\n  step s : cell\n    change : x\n    status : established\n  end\nend\nactive t\n".replace("  end\n", ""));
  assert.ok(r.errors.some(e => /carries `status` — the block is the status/.test(e)), r.errors.join("\n"));
  assert.ok(r.errors.some(e => /no `refuted_if` — a theory that cannot be wrong/.test(e)));
});

test("a theory must fill a gap: an open step or a hole, not an established step", () => {
  const r = run(GAP + "hypothesis t : fills a\n  step s : cell\n    change : x\n    refuted_if : r\nend\nactive t\n");
  assert.ok(r.errors.some(e => /fills `a`, which is established with no hole — nothing to fill/.test(e)), r.errors.join("\n"));
  const r2 = run(GAP + "hypothesis t : fills nope\n  step s : cell\n    change : x\n    refuted_if : r\nend\nactive t\n");
  assert.ok(r2.errors.some(e => /fills `nope`, which is not a base step/.test(e)));
  const r3 = run(GAP + "hypothesis t : fills c\nend\nactive t\n");
  assert.ok(r3.errors.some(e => /has no steps/.test(e)));
});

test("only the active theories are read into the chain", () => {
  // base skips `molecule`; t2 supplies a molecule step, t1 does not
  const base = GAP.replace("step c : cell\n  change : what happens here is not known\n  status : open\n",
                           "step c : cell\n  change : c\n  status : open\n");
  const withT1 = run(base + THEORIES + "active t1\n");
  assert.ok(withT1.errors.some(e => /chain: no step at the molecule level/.test(e)), withT1.errors.join("\n"));
  const withT2 = run(base + THEORIES + "active t2\n");
  assert.deepEqual(withT2.errors, [], withT2.errors.join("\n"));
  assert.deepEqual(withT2.derived.levels, R.LEVELS);
  const both = run(base + THEORIES + "active t1 t2\n");
  assert.deepEqual(both.errors, []);
  assert.deepEqual(both.derived.active, ["t1", "t2"]);
  assert.deepEqual(both.derived.theories.map(t => t.active), [true, true]);
});

test("theory steps and base steps share one namespace; blocks need their end and do not nest", () => {
  assert.ok(run(GAP + "hypothesis t : fills c\n  step a : cell\n    change : x\n    refuted_if : r\nend\nactive t\n").errors.some(e => /duplicate step name/.test(e)));
  assert.ok(run(GAP + "hypothesis t : fills c\n  step s : cell\n    change : x\n    refuted_if : r\nactive t\n").errors.some(e => /missing its `end`/.test(e)));
  assert.ok(run(GAP + "hypothesis t : fills c\nhypothesis u : fills c\nend\nactive t\n").errors.some(e => /don't nest/.test(e)));
});

/* ---------------- the on-disk spines ---------------- */

const DIR = path.join(__dirname, "examples");
const EXAMPLES = fs.readdirSync(DIR).filter(f => f.endsWith(".rueckgrat")).sort();

for (const file of EXAMPLES) {
  test(`example checks clean against the real model files: ${file}`, () => {
    const r = run(fs.readFileSync(path.join(DIR, file), "utf8"), { exists });
    assert.deepEqual(r.errors, [], r.errors.join("\n"));
  });
}

test("polycythaemia vera: the spine spans every level, and names its unbuilt steps", () => {
  const r = run(fs.readFileSync(path.join(DIR, "polycythaemia-vera.rueckgrat"), "utf8"), { exists });
  assert.deepEqual(r.derived.levels, R.LEVELS);
  // the steps with no model are the list of things worth building — and the
  // case file names the same four (1b, 2, 11, 12).
  assert.deepEqual(r.derived.unwatched, ["first-event", "why-that-cell", "thrombosis", "transformation"]);
  assert.deepEqual(r.derived.byStatus.open, ["first-event", "why-that-cell", "transformation"]);
  // four theories of the clonal-expansion hole, one read as active
  assert.deepEqual(r.derived.theories.map(t => t.fills), ["clonal-expansion", "clonal-expansion", "clonal-expansion", "clonal-expansion"]);
  assert.deepEqual(r.derived.active, ["immune-control"]);
});
