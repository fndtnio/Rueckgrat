/* =====================================================================
 * RÜCKGRAT — the renderer and app shell (DOM layer)
 * Load AFTER rueckgrat.js; this augments window.Rueckgrat with createApp.
 *
 * The picture: five lanes, one per level, left to right — sequence,
 * molecule, cell, population, body — and a sixth for theories. Each step is
 * a vertebra in the lane of its level, in file order top to bottom, and the
 * spine runs through them. A rated step is drawn solid (established) or
 * dashed (partial); an open step is a dotted outline — a gap you can see.
 * Theories hang off the step they fill; the active ones are lit, the dark
 * ones are drawn faint. Clicking a theory rewrites the `active` line in the
 * source: the text stays canonical, the drawing is a view of it.
 * ===================================================================== */
(function () {
"use strict";
const R = window.Rueckgrat;
const NS = "http://www.w3.org/2000/svg";

const C = {
  ink: "#22304a", soft: "rgba(34,48,74,0.55)", faint: "rgba(34,48,74,0.18)",
  card: "#fbf8ef", deep: "#efe7d3", hot: "#c9a227", group: "#c8442a", plain: "#2a8a8c",
};
const TOOL_COLOR = { strangschrift: "#2a8a8c", schaltwerk: "#c8442a", strombild: "#3a6ea5" };

// where a `watch` opens, served from the Hamburg root (see serve.sh)
function watchHref(w) {
  if (w.tool === "strombild")     return `../strombild/player.html?model=${w.name}.strombild`;
  if (w.tool === "strangschrift") return `../Strangschrift/player.html?model=${w.name}.strang`;
  if (w.tool === "schaltwerk")    return `../Schaltwerk/index.html?model=${w.name}&editor=0`;
  return "#";
}

const LANE_W = 158, CARD_W = 142, ROW_H = 104, CARD_H = 84, TOP = 46, LEFT = 14;
const LANES = [...R.LEVELS, "theories"];

function el(name, attrs, parent) {
  const e = document.createElementNS(NS, name);
  for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}
function text(parent, x, y, str, attrs) {
  const t = el("text", { x, y, ...attrs }, parent);
  t.textContent = str;
  return t;
}
// wrap prose to n characters per line, at most `max` lines, last one elided
function wrap(str, n, max) {
  const words = String(str || "").split(/\s+/), lines = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > n && cur) { lines.push(cur); cur = w; }
    else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  if (lines.length > max) { lines.length = max; lines[max - 1] = lines[max - 1].replace(/\s*\S*$/, "") + " …"; }
  return lines;
}

/* ---------------------------------------------------------------------
 * Layout — rows in file order; a step's theories take the rows beside it.
 * ------------------------------------------------------------------- */
function layout(model) {
  const base = model.steps.filter(s => !s.hypothesis);
  const theoriesOf = name => (model.hypotheses || []).filter(h => h.fills === name);
  const pos = new Map();
  let row = 0;
  for (const s of base) {
    pos.set(s.name, { row, lane: LANES.indexOf(s.level), step: s });
    const ts = theoriesOf(s.name);
    ts.forEach((h, i) => pos.set("hyp:" + h.name, { row: row + i, lane: LANES.length - 1, hyp: h, fills: s.name }));
    row += Math.max(1, ts.length);
  }
  return { pos, rows: row };
}
const cx = p => LEFT + p.lane * LANE_W + CARD_W / 2;
const cy = p => TOP + p.row * ROW_H + CARD_H / 2;

/* ---------------------------------------------------------------------
 * Drawing
 * ------------------------------------------------------------------- */
function render(svg, model, result, selected, onSelect, onToggle) {
  while (svg.firstChild) svg.removeChild(svg.firstChild);
  const { pos, rows } = layout(model);
  const W = LEFT * 2 + LANES.length * LANE_W, H = TOP + Math.max(rows, 1) * ROW_H + 20;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("width", W); svg.setAttribute("height", H);
  const activeSet = new Set(result.derived.active || []);
  const errored = new Set(result.errors.map(e => (e.match(/^step ([A-Za-z0-9_-]+)/) || [])[1]).filter(Boolean));

  // lanes
  LANES.forEach((l, i) => {
    const x = LEFT + i * LANE_W;
    el("rect", { x: x - 8, y: TOP - 30, width: LANE_W, height: H, fill: i % 2 ? "rgba(34,48,74,0.025)" : "none" }, svg);
    text(svg, x, TOP - 14, l, { "font-size": 9, "letter-spacing": "0.18em", fill: C.soft, style: "text-transform:uppercase" });
    const tool = i === 0 ? "strangschrift" : i === 1 ? "schaltwerk" : i < 5 ? "strombild" : "hypothesis · active";
    text(svg, x, TOP - 4, tool, { "font-size": 8.5, fill: C.faint, "font-style": "italic", "font-family": "Fraunces, serif" });
  });

  // the spine: through the base steps, in order
  const base = model.steps.filter(s => !s.hypothesis);
  let d = "";
  base.forEach((s, i) => {
    const p = pos.get(s.name);
    d += (i ? " L" : "M") + `${cx(p)} ${cy(p)}`;
  });
  if (base.length > 1) el("path", { d, fill: "none", stroke: C.ink, "stroke-width": 2.5, "stroke-linejoin": "round", opacity: 0.35 }, svg);

  // theory connectors: from the filled step's right edge to the theory card
  for (const [k, p] of pos) {
    if (!p.hyp) continue;
    const s = pos.get(p.fills);
    const x0 = cx(s) + CARD_W / 2, y0 = cy(s), x1 = cx(p) - CARD_W / 2, y1 = cy(p);
    const lit = activeSet.has(p.hyp.name);
    el("path", { d: `M${x0} ${y0} C ${x0 + 40} ${y0}, ${x1 - 40} ${y1}, ${x1} ${y1}`, fill: "none",
                 stroke: lit ? C.hot : C.faint, "stroke-width": lit ? 2 : 1.5, "stroke-dasharray": lit ? null : "4 4" }, svg);
  }

  // cards
  for (const [k, p] of pos) {
    const g = el("g", { cursor: "pointer" }, svg);
    const x = cx(p) - CARD_W / 2, y = cy(p) - CARD_H / 2;
    const isHyp = !!p.hyp;
    const st = isHyp ? null : p.step.fields.status;
    const lit = isHyp ? activeSet.has(p.hyp.name) : true;
    const name = isHyp ? p.hyp.name : p.step.name;
    const sel = selected === name;
    const bad = !isHyp && errored.has(name);
    el("rect", {
      x, y, width: CARD_W, height: CARD_H, rx: 4,
      fill: st === "open" ? C.deep : C.card,
      stroke: bad ? C.group : isHyp ? (lit ? C.hot : C.faint) : st === "open" ? C.soft : C.ink,
      "stroke-width": sel ? 3 : 2,
      "stroke-dasharray": st === "partial" ? "7 4" : st === "open" ? "2 4" : null,
      opacity: isHyp && !lit ? 0.6 : 1,
    }, g);
    if (sel) el("rect", { x: x + 3, y: y + 3, width: CARD_W, height: CARD_H, rx: 4, fill: "none", stroke: C.ink, "stroke-width": 1, opacity: 0.35 }, g);

    // name — one line; a long name is elided here and given in full on hover
    const shown = name.length > 21 ? name.slice(0, 20) + "…" : name;
    const nm = text(g, x + 8, y + 15, shown, { "font-size": 11, "font-weight": 500, fill: isHyp && !lit ? C.soft : C.ink,
         "font-style": st === "open" ? "italic" : null });
    if (shown !== name) el("title", {}, nm).textContent = name;
    // status / theory tag, on its own line under the name
    const tag = isHyp ? (lit ? "● active" : "○ dark") : st;
    text(g, x + 8, y + 27, tag, { "font-size": 8, "letter-spacing": "0.12em",
         fill: isHyp ? (lit ? C.hot : C.soft) : st === "established" ? C.plain : st === "partial" ? C.hot : C.soft });
    // the change, two lines
    const body = isHyp ? p.hyp.name && (model.steps.find(s => s.hypothesis === p.hyp.name) || { fields: {} }).fields.change
                       : p.step.fields.change;
    wrap(body, 26, 2).forEach((ln, i) =>
      text(g, x + 8, y + 42 + i * 12, ln, { "font-size": 9.5, fill: isHyp && !lit ? C.soft : C.ink, "font-family": "Fraunces, serif", "font-style": "italic" }));
    // hole notch
    if (!isHyp && p.step.fields.hole && st !== "open") {
      const t = el("polygon", { points: `${x + CARD_W - 14},${y} ${x + CARD_W},${y} ${x + CARD_W},${y + 14}`, fill: C.group }, g);   // top-right corner, clear of the badges
      el("title", {}, t).textContent = "hole: " + p.step.fields.hole;
    }
    // watch badges (links)
    if (!isHyp) {
      let bx = x + 8;
      for (const w of p.step.watch) {
        const a = el("a", { href: watchHref(w), target: "_blank" }, g);
        el("title", {}, a).textContent = `${w.tool} ${w.name}`;
        const label = w.name.length > 14 ? w.name.slice(0, 13) + "…" : w.name;
        const wdt = label.length * 5.6 + 10;
        el("rect", { x: bx, y: y + CARD_H - 19, width: wdt, height: 13, rx: 2, fill: TOOL_COLOR[w.tool], opacity: 0.9 }, a);
        text(a, bx + 5, y + CARD_H - 9.5, label, { "font-size": 8, fill: "#fff" });
        bx += wdt + 4;
        if (bx > x + CARD_W - 20) break;
      }
      if (!p.step.watch.length && st !== "open")
        text(g, x + 8, y + CARD_H - 9, "nowhere to watch", { "font-size": 8, fill: C.soft, "font-style": "italic", "font-family": "Fraunces, serif" });
    } else {
      text(g, x + 8, y + CARD_H - 9, "fills " + p.fills, { "font-size": 8, fill: C.soft, "font-style": "italic", "font-family": "Fraunces, serif" });
    }
    g.addEventListener("click", ev => {
      if (ev.target.closest("a")) return;   // a watch badge is a link, not a selection
      onSelect(name, isHyp ? p.hyp : p.step);
    });
    if (isHyp) g.addEventListener("dblclick", () => onToggle(p.hyp.name));
  }
}

/* ---------------------------------------------------------------------
 * The vertebra, in full — the info pane for the selected card.
 * ------------------------------------------------------------------- */
function esc(s) { return String(s || "").replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c])); }
function describe(model, result, name) {
  const hyp = (model.hypotheses || []).find(h => h.name === name);
  if (hyp) {
    const steps = model.steps.filter(s => s.hypothesis === hyp.name);
    const lit = (result.derived.active || []).includes(hyp.name);
    return `<div class="who"><b>${esc(hyp.name)}</b> <span class="badge ${lit ? "lit" : ""}">${lit ? "active" : "dark"}</span> <span class="muted">a theory — fills <code>${esc(hyp.fills)}</code>. double-click the card to ${lit ? "darken" : "activate"} it</span></div>` +
      steps.map(s => fields(s, true)).join("");
  }
  const s = model.steps.find(x => x.name === name && !x.hypothesis);
  return s ? fields(s, false) : "";
}
function fields(s, inTheory) {
  const f = s.fields;
  const rows = [];
  rows.push(`<div class="who"><b>${esc(s.name)}</b> <span class="muted">${esc(s.level)}${inTheory ? "" : " · " + esc(f.status || "")}</span></div>`);
  for (const k of ["change", "evidence", "refuted_if", "hole"])
    if (f[k]) rows.push(`<div class="f"><span class="k">${k.replace("_", " ")}</span><span>${esc(f[k])}</span></div>`);
  if (s.watch.length)
    rows.push(`<div class="f"><span class="k">watch</span><span>${s.watch.map(w => `<a href="${watchHref(w)}" target="_blank">${esc(w.tool)} ${esc(w.name)}</a>`).join(" · ")}</span></div>`);
  else if (!inTheory && f.status !== "open") rows.push(`<div class="f"><span class="k">watch</span><span class="muted">nowhere — worth building</span></div>`);
  return rows.join("");
}

/* ---------------------------------------------------------------------
 * App
 * ------------------------------------------------------------------- */
function createApp(opts) {
  const { editor, svg, report, info } = opts;
  let model = null, result = null, selected = null, timer = null;

  function rebuild() {
    const parsed = R.parse(editor.value);
    model = parsed.model;
    result = R.check(model);                       // no file access in the browser: watch stays unresolved
    result.errors = [...parsed.errors, ...result.errors];
    if (report) {
      const txt = R.report(model, result);
      report.innerHTML = `<pre class="${result.errors.length ? "err" : "ok"}">${esc(txt)}</pre>`;
    }
    render(svg, model, result, selected, select, toggle);
    if (info && selected) info.innerHTML = describe(model, result, selected);
  }
  function select(name) {
    selected = name;
    render(svg, model, result, selected, select, toggle);
    if (info) info.innerHTML = describe(model, result, selected);
  }
  // rewrite the `active` line in the source — the text is canonical
  function toggle(name) {
    const lines = editor.value.split("\n");
    const i = lines.findIndex(l => /^active\s+/.test(l));
    let names = i >= 0 ? lines[i].replace(/^active\s+/, "").trim().split(/\s+/).filter(Boolean) : [];
    names = names.includes(name) ? names.filter(n => n !== name) : [...names, name];
    const line = names.length ? "active " + names.join(" ") : "";
    if (i >= 0) { if (line) lines[i] = line; else lines.splice(i, 1); }
    else if (line) lines.push(line);
    editor.value = lines.join("\n");
    rebuild();
  }
  editor.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(rebuild, 150); });
  rebuild();
  return { rebuild, load(src) { editor.value = src; selected = null; rebuild(); }, get model() { return model; }, get result() { return result; } };
}

R.createApp = createApp;
})();
