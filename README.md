# Rückgrat

*(Rueckgrat — spine, backbone. The name is provisional until something cites it.)*

**The spine of a disease, as text a checker can read.** A disease is a chain of
steps from the first thing that goes wrong to the thing that harms. Each step
says what changes, at what level, how sure we are, what would refute it, and
where — in which Hamburg model — you can watch it happen. Or that you cannot.
**The steps with no model and no mechanism are the list of things worth
building.**

```
disease polycythaemia-vera : Nordstern FND-D-0145

step mutation : sequence
  change     : one haematopoietic stem cell acquires JAK2 V617F. Somatic — one cell, during life.
  status     : established
  evidence   : knock-in mice get too many red cells; exon-12 mutations in the same gene give the same disease.
  refuted_if : a V617F knock-in animal kept a normal red cell mass.
  watch      : strangschrift jak2-sites

step why-that-cell : cell
  change : why that cell, that base, that person — the mutation is ~3000× commoner than the disease.
  status : open
```

```
$ node rueckgrat.js examples/polycythaemia-vera.rueckgrat
```

## Why

The other three languages each hold one level: [Strangschrift](../Strangschrift)
says what a molecule *is*, [Schaltwerk](../Schaltwerk) what one molecule *does*
to another, [Strombild](../strombild) how much accumulates. None of them holds a
*disease*, which runs through all three. The polycythaemia vera case file in
[Nordstern/Fallakte](../Nordstern/Fallakte) grew a twelve-row table for exactly
this — step, status, "where you can watch it" — and it did the job, but it was
a markdown table: nothing checked it, and the next disease would have drifted
from the form. This is that table made into a language, so the form is enforced
and a hole cannot hide inside a sentence.

It is deliberately **not** a fourth modelling level. It is the thing the levels
hang off. A case file points at a spine; a spine points at models.

## The form

```
disease <slug> [: free text]
step <name> : <level>
  <field> : <value>        # a value continues on following indented lines
```

**Levels**, in order — and they are the tools' levels:

| level | held by |
|---|---|
| `sequence` | Strangschrift |
| `molecule` | Schaltwerk |
| `cell` · `population` · `body` | Strombild (or nothing yet) |

Then, optionally, theories of the gaps:

```
hypothesis <name> : fills <step>
  step <name> : <level>
    <field> : <value>
end
active <name> [<name> …]
```

**Fields:**

| field | required when | meaning |
|---|---|---|
| `change` | always | what changes at this step — or, for an open step, what we do not know |
| `status` | always, outside a hypothesis | `established` · `partial` · `open` |
| `evidence` | established, partial | what the claim rests on |
| `refuted_if` | established, partial, and every theory step | the observation that would knock it down |
| `hole` | optional | the named unknown *inside* a rated step |
| `watch` | optional | `<tool> <name>[, …]` — the model where the step can be seen |

`established` would survive a refutation attempt. `partial` is real and its
terms are not settled. `open` names a gap: it makes no claim, so it may carry
no evidence and nothing to refute. The checker enforces that asymmetry both
ways.

## Theories of a gap

Borrowed from [Schauplatz](../../3d)'s `hypothesis … end` / `active`. A
`hypothesis` is a theory of **one** gap — it names the open step or the hole it
fills — and holds the steps that would fill it. Its steps carry no `status`,
because the block *is* the status: this is a theory. They must still say what
would kill them.

```
hypothesis immune-control : fills clonal-expansion
  step adaptive-surveillance : population
    change     : an adaptive immune response restrains or removes the clone …
    evidence   : clones that expand for years and then decline …
    refuted_if : shrinking clones were as common in immunosuppressed carriers.
end

active immune-control
```

`active <name>…` selects which theories the spine is read with; the rest stay
dark. Declared theories with no `active` is an error that lists the options.
Several may be active at once and they compose. **The base steps are the shared
evidence every theory must survive**, and the chain check runs with the active
theories in it — a theory may be the only thing connecting two levels. Swap
`active` and re-check: which chain survives is the analysis.

## What the checker refuses

- **"Bad gene."** A spine whose levels are not contiguous — `sequence` straight
  to `body` with no molecule, cell or population step — is refused, naming the
  levels it skipped. This is the whole reason the levels exist.
- A rated step with no `evidence` or no `refuted_if`. A step that cannot be
  wrong is not a claim.
- An open step that carries evidence or a falsifier. Either it is a claim — then
  rate it — or it is a gap.
- A theory with no `active` line; an `active` naming nothing declared; a theory
  that fills an established step with no hole (nothing to fill), or has no
  steps; a theory step with a `status`, or without a `refuted_if`.
- A `watch` that points at no file, an unknown tool, an unknown level, an
  unknown status, an unknown field, a duplicate step.

And it **warns** on an established step with nowhere to watch it, and on a
model from a tool whose level does not match the step's.

The output is a witness, never a boolean: every failure names its step and its
line, and a clean report says what "clean" covered — the levels spanned, the
references resolved, and the steps that have no model.

## The picture

`index.html` draws the spine: five lanes, one per level, left to right, and a
sixth for theories. Each step is a vertebra in the lane of its level, in file
order top to bottom, and the spine runs through them — so a chain that climbs
from sequence to body is visibly a staircase, and a gap is a dotted card you
can see. Established is solid, partial is dashed, open is dotted; a red corner
is a named hole; the badges at the foot of a card are its `watch` references
and open the sibling tool's player on the model. Theories hang off the step
they fill, the active ones lit, the dark ones faint — **double-click a theory
to toggle it**, which rewrites the `active` line in the source. The text stays
canonical; the drawing is a view of it. Click any card to read it in full.

`index.html?model=<name>` opens a spine from `examples/`; `&editor=0` hides
the source for embedding.

## Running

No dependencies.

```bash
node rueckgrat.js examples/polycythaemia-vera.rueckgrat   # the report; exit 1 if refused
node rueckgrat.js examples/polycythaemia-vera.rueckgrat --json
node --test                                                # the suite
./serve.sh                 # serves the HAMBURG ROOT on :8000 → http://localhost:8000/Rueckgrat/
```

`serve.sh` serves the parent directory on purpose: the examples menu needs
http://, and a `watch` badge opens `../strombild/player.html?model=…` and its
siblings by relative link.

`watch` references resolve against the parent directory (the Hamburg root), by
file existence only. Nothing here imports or runs the other tools.

## Status

Rung 1 (2026-10-20): the form, the checker, and one spine — polycythaemia vera,
fifteen steps. Rung 2 (same day): theories of a gap — `hypothesis`/`active`,
four theories of PV's clonal-expansion hole. Rung 3 (same day): the picture —
`index.html` + `rueckgrat-render.js`, SVG lanes, theories hanging off the gap,
double-click toggles `active` in the source. Not yet: sourcing the evidence (every line is from memory or the
case file), the Fallakte link, exporting a Strombild
skeleton from the `cell`/`population`/`body` steps, Sperrwerk's kernel on the
steps that carry chemistry, and the second disease that will break the form.

## License

MIT.
