# CLAUDE.md

Guidance for Claude Code when working in this directory.

## What this is

Rückgrat (`Rueckgrat` — spine) is **a disease written as a chain of steps that a
checker can read**: one step per vertebra, each with a level, a status, evidence,
a falsifier and a pointer to the Hamburg model where it can be watched. It is not
a fourth modelling level; it is the thing the three levels — Strangschrift
(`sequence`), Schaltwerk (`molecule`), Strombild (`cell` · `population` · `body`)
— hang off. A Fallakte case file points at a spine; a spine points at models.

Read `README.md` first; it is the spec. One file is the whole core.

## Commands

```bash
node --test                                              # the suite (core only; the renderer has no tests, like its siblings)
node rueckgrat.js examples/polycythaemia-vera.rueckgrat  # the report
./serve.sh                                               # serves the Hamburg ROOT → http://localhost:8000/Rueckgrat/
```

`rueckgrat.js` is the pure core (parser, checker, report, CLI) and stays
DOM-free. `rueckgrat-render.js` is the SVG view and app shell; `index.html`
the playground. The renderer's only write-back to the source is the `active`
line (double-click a theory) — the text is canonical.

## Rules that hold here

- **Add a field or a level only when a real disease forces it.** The first spine
  (polycythaemia vera) forced exactly what is there. The second disease is
  expected to break the form; let it, and record what broke.
- **Closed vocabularies.** Levels, statuses, tools and fields are closed sets in
  `rueckgrat.js`; a violation is an error that names the line, never a silent
  default.
- **`open` makes no claim.** It carries no evidence and no falsifier, and the
  checker refuses both. Do not soften this to let a half-claim through.
- **The witness, never the boolean.** Every refusal names the step. A clean
  report says what it covered.
- **Never fill a hole with a plausible guess.** Evidence and falsifiers written
  from memory say so in the file header. A step whose evidence you cannot state
  is `partial` with a `hole`, or `open`.
- **Jeremy rates.** New spines and status changes are his call; propose, mark
  what changed from the source (`[CHANGED]` in the PV file), and wait.
- **The checker only looks.** `watch` resolves by file existence against the
  Hamburg root; nothing here imports or runs Strangschrift, Schaltwerk or
  Strombild.
