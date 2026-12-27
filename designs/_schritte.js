/* Ablauf für das Format «Schritt für Schritt»: Der Server setzt dieses Skript in jede solche Seite ein.
   Die KI schreibt nur Aufgaben mit data-Angaben (siehe lib/format-schritte.ts), kein eigenes JavaScript. */
(() => {
"use strict";
const D = document, $$ = (s, w = D) => [...w.querySelectorAll(s)];
const el = (tag, klasse, text) => { const e = D.createElement(tag); if (klasse) e.className = klasse; if (text) e.textContent = text; if (tag === "button") e.type = "button"; return e; };
const norm = s => String(s).toLowerCase().replace(/[’`´‘]/g, "'").replace(/[«»"“”„?!.,;:…]/g, " ").replace(/\s*([+\-*/=()])\s*/g, "$1").replace(/\s+/g, " ").trim();
const falt = s => norm(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/* Zahl lesen: 1'200.50, 1 200,5, CHF 12.–, 45 %, −3 */
const zahl = s => {
  let t = String(s).replace(/[’'`´\u00a0\u202f\s]/g, "").replace(/[−–](?=\d)/g, "-").replace(/\.[–-]+$/, "");
  const m = t.match(/^[^\d+\-.,]*([+-]?\d*(?:[.,]\d+)?)[^\d]*$/); if (!m || !/\d/.test(m[1])) return NaN;
  return parseFloat(m[1].replace(",", "."));
};
const teile = s => String(s || "").split("|").map(x => x.trim()).filter(Boolean);
const felder = "input[data-ok],input[data-zahl],select[data-ok]";

/* Französische Satzzeichen nicht allein auf eine neue Zeile rutschen lassen */
const lauftext = D.createTreeWalker(D.body, NodeFilter.SHOW_TEXT);
while (lauftext.nextNode()) { const t = lauftext.currentNode; if (!t.parentElement.closest("script,style,math,option,textarea") && /« | [»?!:;]/.test(t.data)) t.data = t.data.replace(/« /g, "«\u00a0").replace(/ (?=[»?!:;])/g, "\u00a0"); }

/* Doppelte ids (die KI vergibt sie manchmal in zwei Zugängen): spätere umbenennen, samt Verweisen im selben Zugang */
const gesehen = new Map();
$$("[id]").forEach(e => {
  const id = e.id, p = e.closest(".panel"); if (!gesehen.has(id)) { gesehen.set(id, e); return; }
  let n = 2; while (gesehen.has(id + "-" + n)) n++; const neu = id + "-" + n, gleicher = gesehen.get(id).closest(".panel") === p; e.id = neu; gesehen.set(neu, e);
  $$("label", e.closest(".field,li") || D.createElement("i")).forEach(l => { if (l.htmlFor === id) l.htmlFor = neu; });
  if (!p || gleicher) return; const tausch = s => s.split(/[\s,]+/).map(x => x === id ? neu : x).join(" ");
  $$("[data-fuer],[data-zeigt]", p).forEach(x => { for (const k of ["fuer", "zeigt"]) if (x.dataset[k]) x.dataset[k] = tausch(x.dataset[k]); });
  $$('.diagramm script[type="application/json"]', p).forEach(q => { q.textContent = q.textContent.replace(/("zeigt"\s*:\s*")([^"]*)"/g, (_, a, w) => a + tausch(w) + '"'); });
});

/* ---------- Diagramme ---------- */
const NS = "http://www.w3.org/2000/svg", FARBE = ["#DB6400", "#2A78B8", "#1E3246"], STRICH = ["", "9 5", "2 5"];
const svg = (tag, a, text) => { const e = D.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; return e; };
const zeige = n => { const [g, k] = String(+(+n).toFixed(4)).split("."); return g.replace(/\B(?=(\d{3})+$)/g, "'") + (k ? "." + k : ""); };
const schrittweite = d => { const p = 10 ** Math.floor(Math.log10(d / 4)), q = d / 4 / p; return (q <= 1 ? 1 : q <= 2 ? 2 : q <= 2.5 ? 2.5 : q <= 5 ? 5 : 10) * p; };
function achse(a, werte) {
  const w = werte.filter(Number.isFinite), min = Number.isFinite(+a.min) && a.min != null ? +a.min : Math.min(0, ...w);
  let max = Number.isFinite(+a.max) && a.max != null ? +a.max : Math.max(...w); if (!(max > min)) max = min + 1;
  let s = +a.schritt > 0 ? +a.schritt : schrittweite(max - min); if ((max - min) / s > 10) s = schrittweite(max - min);
  if (a.max == null) max = min + Math.ceil((max - min) / s - 1e-9) * s;
  const t = []; for (let v = min; v <= max + s * 1e-6; v += s) t.push(+v.toFixed(8)); return { min, max, t };
}
function diagramm(fig) {
  const q = fig.querySelector('script[type="application/json"]'); if (!q) return;
  let d; try { d = JSON.parse(q.textContent); } catch { return; }
  const linien = Array.isArray(d.linien) ? d.linien.slice(0, 3) : [], balken = Array.isArray(d.balken) ? d.balken.slice(0, 10) : [];
  if (!linien.length && !balken.length) return;
  const marken = Array.isArray(d.marken) ? d.marken : [], X = d.x || {}, Y = d.y || {};
  const B = 460, H = 330, o = 34, u = 52, ya = achse(Y, balken.length ? balken.map(b => +b.wert) : [...linien.flatMap(l => l.punkte.map(p => +p[1])), ...marken.map(m => +m.y)]);
  const li = 22 + 8.2 * Math.max(...ya.t.map(t => zeige(t).length)), re = 20;
  const py = v => H - u - (v - ya.min) / (ya.max - ya.min) * (H - o - u);
  const s = svg("svg", { viewBox: `0 0 ${B} ${H}`, role: "img", "font-family": "Arial,Helvetica,sans-serif", "font-size": 13, fill: "#1E3246" });
  s.setAttribute("aria-label", (fig.querySelector("figcaption")?.textContent || "Diagramm") + ". " + (balken.length ? balken.map(b => b.zeigt ? b.name : `${b.name}: ${zeige(b.wert)}`).join(", ") : "Linien: " + linien.map(l => l.name).join(", ")));
  for (const t of ya.t) { s.append(svg("line", { x1: li, x2: B - re, y1: py(t), y2: py(t), stroke: t === 0 ? "#8B9AA8" : "#E3E9EE" }), svg("text", { x: li - 7, y: py(t) + 4.5, "text-anchor": "end", fill: "#55616E" }, zeige(t))); }
  if (Y.name) s.append(svg("text", { x: 8, y: 18, "font-weight": 700 }, Y.name));
  if (X.name) s.append(svg("text", { x: B - re, y: H - 10, "text-anchor": "end", "font-weight": 700 }, X.name));
  /* Beschriftungen: Platz suchen, der weder Linien noch andere Beschriftungen trifft */
  const belegt = [], strecken = [];
  const trifft = r => belegt.reduce((n, b) => n + (r[0] < b[2] && r[2] > b[0] && r[1] < b[3] && r[3] > b[1] ? 4 : 0), 0) + strecken.reduce((n, [a, b, c, e]) => { for (let i = 0; i <= 60; i++) { const x = a + (c - a) * i / 60, y = b + (e - b) * i / 60; if (x > r[0] - 2 && x < r[2] + 2 && y > r[1] - 2 && y < r[3] + 2) return n + 1; } return n; }, 0);
  /* nr: Linienmuster vor dem Namen, damit klar ist, zu welcher Linie er gehört */
  const schild = (orte, text, nr = -1) => {
    const [x, y] = orte[0];
    const m = nr < 0 ? 0 : 26, w = text.length * 7.3 + 6 + m, h = 17; let best = null;
    for (const [n, [x, y]] of orte.entries()) for (const r of [12, 24, 38, 54]) for (const [i, [dx, dy]] of [[1, -1], [-1, -1], [1, 1], [-1, 1], [0, -1], [0, 1]].entries()) {
      const cx = x + (dx ? dx * (r + w / 2) : 0), cy = y + dy * (r + (dx ? 0 : 4)), box = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
      if (box[0] < li + 2 || box[2] > B - 2 || box[1] < o - 14 || box[3] > H - u - 2) continue;
      const k = trifft(box) * 100 + r + i + n * 5; if (!best || k < best.k) best = { k, cx, cy, box };
    }
    if (!best) best = { cx: Math.min(Math.max(x, li + w / 2), B - w / 2), cy: Math.max(y - 14, o), box: [x, y, x, y] };
    belegt.push(best.box); const name = svg("text", { x: best.cx + m / 2, y: best.cy + 4.5, "text-anchor": "middle", "font-weight": 700, stroke: "#fff", "stroke-width": 4, "paint-order": "stroke" }, text);
    if (!m) return name;
    const g = svg("g", {}), a = best.cx - w / 2 + 2; g.append(svg("line", { x1: a, x2: a + 20, y1: best.cy, y2: best.cy, stroke: FARBE[nr], "stroke-width": 3, "stroke-dasharray": ["", "8 4", "2 4"][nr], "stroke-linecap": nr === 2 ? "round" : "butt" }), name); return g;
  };
  const gruppe = z => { const g = svg("g", {}); if (z) g.setAttribute("data-zeigt", z); s.append(g); return g; };
  if (balken.length) {
    const f = (B - re - li) / balken.length, b = Math.min(46, f * .62), lang = balken.some(x => String(x.name).length * 7.2 > f);
    balken.forEach((k, i) => {
      const m = li + f * (i + .5), n0 = py(Math.max(0, ya.min)), y = py(+k.wert), g = gruppe(k.zeigt), h = Math.abs(n0 - y);
      const r = svg("rect", { x: m - b / 2, y: Math.min(y, n0), width: b, height: h, rx: Math.min(4, h / 2), fill: k.betont ? "#DB6400" : "#1E3246" }); r.append(svg("title", {}, `${k.name}: ${zeige(k.wert)}`));
      g.append(r, svg("text", { x: m, y: Math.min(y, n0) - 7, "text-anchor": "middle", "font-weight": 700 }, zeige(k.wert)));
      s.append(svg("text", { x: m, y: H - u + 18 + (lang && i % 2 ? 14 : 0), "text-anchor": "middle", fill: "#55616E" }, k.name));
    });
  } else {
    const xa = achse(X, [...linien.flatMap(l => l.punkte.map(p => +p[0])), ...marken.map(m => +m.x)]), px = v => li + (v - xa.min) / (xa.max - xa.min) * (B - re - li);
    for (const t of xa.t) s.append(svg("text", { x: px(t), y: H - u + 18, "text-anchor": "middle", fill: "#55616E" }, zeige(t)));
    for (const l of linien) for (let i = 1; i < l.punkte.length; i++) strecken.push([px(l.punkte[i - 1][0]), py(l.punkte[i - 1][1]), px(l.punkte[i][0]), py(l.punkte[i][1])]);
    for (const m of marken) if (m.lot !== false) strecken.push([li, py(+m.y), px(+m.x), py(+m.y)], [px(+m.x), py(+m.y), px(+m.x), H - u]);
    for (const m of marken) belegt.push([px(+m.x) - 7, py(+m.y) - 7, px(+m.x) + 7, py(+m.y) + 7]);
    linien.forEach((l, i) => {
      const g = gruppe(l.zeigt), P = l.punkte.map(p => [px(+p[0]), py(+p[1])]);
      g.append(svg("path", { d: "M" + P.map(p => p.map(v => v.toFixed(1)).join(" ")).join("L"), fill: "none", stroke: FARBE[i], "stroke-width": 3, "stroke-linejoin": "round", "stroke-linecap": "round", "stroke-dasharray": STRICH[i] }));
      const e = P[P.length - 1], v = P[P.length - 2] || e; const orte = P.length > 2 ? [.9, .75, .6, .45].map(t => P[Math.round((P.length - 1) * t)]) : [.84, .95, .72, .6, .45, .3].map(t => [v[0] + (e[0] - v[0]) * t, v[1] + (e[1] - v[1]) * t]); g.append(schild(orte, String(l.name), i));
    });
    for (const m of marken) {
      const g = gruppe(m.zeigt), x = px(+m.x), y = py(+m.y);
      if (m.lot !== false) g.append(svg("path", { d: `M${li} ${y}H${x}V${H - u}`, fill: "none", stroke: "#8B9AA8", "stroke-width": 1.5, "stroke-dasharray": "4 4" }));
      const c = svg("circle", { cx: x, cy: y, r: 6, fill: "#B84816", stroke: "#fff", "stroke-width": 2 }); c.append(svg("title", {}, `${m.name || ""} (${zeige(m.x)} / ${zeige(m.y)})`));
      g.append(c); if (m.name) g.append(schild([[x, y]], String(m.name)));
    }
  }
  q.replaceWith(s);
}
$$(".diagramm").forEach(f => { try { diagramm(f); } catch (e) { console.error("Diagramm", e); } });

/* ---------- Aufgaben ---------- */
const richtig = new Map();           /* Element → true, sobald richtig gelöst */
const feedback = (nach, art, text) => {
  let f = nach.matches(".field") ? nach.querySelector(".feedback") : nach.nextElementSibling?.matches?.(".feedback") ? nach.nextElementSibling : null;
  if (!f) { f = el(nach.matches(".field") ? "span" : "p", "feedback"); f.setAttribute("aria-live", "polite"); nach.matches(".field") ? nach.append(f) : nach.after(f); }
  f.className = "feedback" + (art ? " " + art : ""); f.textContent = text;
};
const HINWEIS = "Noch nicht. Schau die Aufgabe nochmals genau an.";
function pruefeFeld(i) {
  const f = i.closest(".field") || i.parentElement, v = i.value.trim(); let ok = false, fast = "";
  if (i.dataset.zahl != null) { const z = zahl(v); ok = teile(i.dataset.zahl).some(s => Math.abs(z - zahl(s)) <= (Math.abs(+i.dataset.tol) || 0) + 1e-9); if (v && Number.isNaN(z)) fast = "Trage hier eine Zahl ein."; }
  else { const L = teile(i.dataset.ok); ok = L.some(s => norm(s) === norm(v)); if (!ok && v && L.some(s => falt(s) === falt(v))) fast = "Fast richtig: Prüfe Akzente und Umlaute."; }
  richtig.set(i, ok); f.classList.toggle("ok", ok); f.classList.toggle("err", !ok);
  feedback(f, ok ? "ok" : "err", ok ? "Richtig." : !v ? "Hier fehlt noch deine Antwort." : fast || i.dataset.tipp || HINWEIS);
}
function pruefeMehrere(c) {
  const k = $$(".choice", c), ok = k.every(b => ("ok" in b.dataset) === b.classList.contains("on"));
  richtig.set(c, ok); k.forEach(b => b.classList.toggle("ok", ok && "ok" in b.dataset));
  feedback(c, ok ? "ok" : "err", ok ? c.dataset.gut || "Richtig." : k.some(b => b.classList.contains("on")) ? c.dataset.tipp || "Noch nicht ganz. Prüfe jede Auswahl einzeln." : "Wähle zuerst aus.");
}
const gibtText = t => !!t.value.trim();
$$(felder).forEach(i => {
  const f = i.closest(".field") || i.parentElement; f.classList.add("field"); richtig.set(i, false);
  if (i.tagName === "INPUT") { i.type = "text"; i.autocomplete = "off"; i.spellcheck = false; if (i.dataset.zahl != null) i.inputMode = "decimal"; }
  if (i.tagName === "SELECT" && !$$("option", i).some(o => !o.value)) { const o = el("option", "", "Bitte wählen"); o.value = ""; i.prepend(o); i.value = ""; }
  if (!f.querySelector(".lw-status") && $$(felder, f).length === 1) { const s = el("span", "lw-status", "✓"); s.setAttribute("aria-hidden", "true"); (f.querySelector(".einheit") || i).after(s); }
  const neu = () => { if (f.matches(".ok,.err")) { richtig.set(i, false); f.classList.remove("ok", "err"); feedback(f, "", ""); stand(); } };
  i.addEventListener("input", neu); i.addEventListener("change", neu);
});
$$(".choices").forEach(c => {
  const k = $$(".choice", c), mehrere = "mehrere" in c.dataset; if (!k.some(b => "ok" in b.dataset)) return;
  richtig.set(c, false); c.setAttribute("role", "group");
  k.forEach(b => { b.type = "button"; b.setAttribute("aria-pressed", "false"); b.addEventListener("click", () => {
    if (mehrere) { b.classList.toggle("on"); b.setAttribute("aria-pressed", b.classList.contains("on")); richtig.set(c, false); k.forEach(x => x.classList.remove("ok")); feedback(c, "", ""); }
    else { k.forEach(x => { x.classList.remove("ok", "err"); x.setAttribute("aria-pressed", x === b); }); const ok = "ok" in b.dataset; b.classList.add(ok ? "ok" : "err"); richtig.set(c, ok); feedback(c, ok ? "ok" : "err", b.dataset.tipp || (ok ? "Richtig." : HINWEIS)); }
    stand(); }); });
});

/* ---------- Zugänge und Schritte ---------- */
const tabs = $$(".tab"), panels = $$(".panel"), lauf = [];
const waehle = (n, fokus) => { panels.forEach((p, i) => p.classList.toggle("show", i === n)); tabs.forEach((t, i) => { t.classList.toggle("active", i === n); t.setAttribute("aria-selected", i === n); t.tabIndex = i === n ? 0 : -1; }); if (fokus) tabs[n].focus(); };
tabs.forEach((t, i) => {
  t.type = "button"; const p = panels[i]; if (p) { p.id ||= "p-" + i; t.id ||= "t-" + i; t.setAttribute("aria-controls", p.id); p.setAttribute("aria-labelledby", t.id); }
  t.addEventListener("click", () => waehle(i));
  t.addEventListener("keydown", e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); waehle((i + d + tabs.length) % tabs.length, true); } });
});
const pruefbar = s => [...richtig.keys()].filter(e => s.contains(e));
const texte = s => $$("textarea", s).filter(t => !("frei" in t.dataset) || sicht(t).length);
const fertig = s => pruefbar(s).every(e => richtig.get(e)) && texte(s).every(gibtText);
const sicht = t => $$(".bausteine").filter(b => b.dataset.fuer === t.id);
function pruefeText(t) {
  for (const b of sicht(t)) $$("li", b).forEach(l => { const n = falt(t.value), ok = teile(l.dataset.wort).some(w => n.includes(falt(w))); l.classList.toggle("ok", ok); l.classList.toggle("err", !ok); });
}
panels.forEach(p => {
  let S = $$(".schritt", p); const begleit = p.querySelector(".begleit");
  const karte = el("div", "karte");
  if (!S.length) { const s = el("div", "schritt"); s.append(...[...p.childNodes].filter(n => n !== begleit)); S = [s]; }
  p.prepend(karte); karte.append(...S); if (begleit) p.classList.add("mit-begleit");
  const rahmen = el("div", begleit ? "zwei" : ""); karte.before(rahmen); rahmen.append(karte); if (begleit) rahmen.append(begleit);
  if (tabs.length > 1) p.prepend(el("h2", "lw-druckkopf", `Zugang ${String.fromCharCode(65 + panels.indexOf(p))} · ${tabs[panels.indexOf(p)]?.querySelector(".tname")?.textContent.trim() || ""}`));
  const L = { p, S, akt: 0, spur: null }; lauf.push(L);
  if (S.length > 1) {
    const ol = el("ol", "spur"); ol.setAttribute("aria-label", "Fortschritt");
    S.forEach((s, i) => { const l = el("li"), b = el("button", "", s.dataset.titel || "Schritt " + (i + 1)); b.setAttribute("aria-label", `Schritt ${i + 1}: ${b.textContent}`); b.addEventListener("click", () => gehe(i)); l.append(b); ol.append(l); });
    karte.prepend(ol); L.spur = $$("li", ol);
  }
  const gehe = n => { L.akt = n; stand(); const h = S[n].querySelector("h2,h3"); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } if (S.some((x, k) => k !== n && x.offsetParent)) S[n].scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }); else if (karte.getBoundingClientRect().top < 0) karte.scrollIntoView(); };
  S.forEach((s, i) => {
    const fuss = el("div", "lw-fuss"), m = el("p", "lw-meldung"), letzter = i === S.length - 1; m.setAttribute("aria-live", "polite");
    const zur = el("button", "btn", "Zurück"), haupt = el("button", "btn haupt"); zur.addEventListener("click", () => gehe(i - 1));
    fuss.append(i ? zur : el("span"), haupt); s.append(m, fuss);
    const offen = () => pruefbar(s).some(e => !richtig.get(e)) || texte(s).some(t => sicht(t).length && t.dataset.geprueft !== t.value);
    s.beschrifte = () => { haupt.textContent = offen() ? "Prüfen" : letzter ? "Abschliessen" : "Weiter"; };
    const melde = (art, t) => { m.className = "lw-meldung " + art; m.textContent = t; };
    s.leere = () => melde("", "");
    haupt.addEventListener("click", () => {
      if (offen()) {
        pruefbar(s).forEach(e => { if (e.matches(".choices")) { if ("mehrere" in e.dataset) pruefeMehrere(e); else if (!richtig.get(e) && !e.querySelector(".err")) feedback(e, "err", "Wähle zuerst aus."); } else pruefeFeld(e); });
        texte(s).forEach(t => { if (sicht(t).length) { pruefeText(t); t.dataset.geprueft = t.value; } });
        const falsch = pruefbar(s).filter(e => !richtig.get(e)).length, B = texte(s).flatMap(sicht).flatMap(b => $$("li", b)), z = B.filter(l => l.classList.contains("ok")).length;
        stand();
        if (falsch) melde("err", falsch === 1 ? "Eine Antwort stimmt noch nicht. Überarbeite sie und prüfe nochmals." : falsch + " Antworten stimmen noch nicht. Überarbeite sie und prüfe nochmals.");
        else if (B.length) melde(z === B.length ? "ok" : "err", z === B.length ? "Alle Bausteine sind da. Lies deinen Text nochmals durch: Satzbau, Rechtschreibung, Zahlen." : `${z} von ${B.length} Bausteinen erkannt. Ergänze, was fehlt.`);
        else melde("ok", "Alles richtig.");
        return;
      }
      if (texte(s).some(t => !gibtText(t))) { melde("err", "Schreibe zuerst deine Antwort."); texte(s).find(t => !gibtText(t)).focus(); return; }
      if (!letzter) return gehe(i + 1);
      const rest = S.map((x, n) => fertig(x) ? 0 : n + 1).filter(Boolean); L.zu = !rest.length; stand();
      if (rest.length) melde("err", (rest.length === 1 ? "Offen ist noch Schritt " : "Offen sind noch die Schritte ") + rest.join(", ").replace(/, (\d+)$/, " und $1") + ".");
      else melde("ok", p.dataset.geschafft || "Geschafft! Vergleiche deine Lösung mit jemandem aus der Klasse.");
    });
    $$("textarea", s).forEach(t => t.addEventListener("input", () => { L.zu = false; stand(); }));
    s.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.tagName === "INPUT" && e.target.type === "text") { e.preventDefault(); haupt.click(); if (!s.querySelector(".err")) haupt.focus(); } });
    s.addEventListener("input", () => s.leere());
    s.addEventListener("focusin", () => { if (L.akt !== i) { L.akt = i; stand(); } }); /* Designs, die alle Schritte zugleich zeigen */
  });
});

/* ---------- Lücken und verborgene Teile ---------- */
const von = id => { const e = D.getElementById(id); return e && !richtig.has(e) ? e.querySelector?.(".choices") || e : e; };
const geloest = id => { const e = von(id); return !!e && (richtig.has(e) ? richtig.get(e) : e.tagName === "TEXTAREA" ? gibtText(e) && (!sicht(e).length || (e.dataset.geprueft === e.value && sicht(e).every(b => $$("li", b).every(l => l.classList.contains("ok"))))) : false); };
const kennt = id => { const e = von(id); return !!e && (richtig.has(e) || e.tagName === "TEXTAREA"); };
const inhalt = l => { if (l.dataset.text) return l.dataset.text; const e = von(l.dataset.fuer); if (!e) return ""; if (e.tagName === "TEXTAREA") return e.value.trim().replace(/\s+/g, " "); if (e.tagName === "SELECT") return e.selectedOptions[0]?.textContent.trim() || ""; if (e.matches(".choices")) return $$(".choice[data-ok]", e).map(b => b.textContent.trim()).join(", "); if (e.dataset.zahl != null) return e.value.trim(); const L = teile(e.dataset.ok); return L.find(x => norm(x) === norm(e.value)) || L[0] || ""; };
const luecken = $$(".lu[data-fuer]"), verborgen = $$("[data-zeigt]").map(e => [e, (e.getAttribute("data-zeigt") || "").split(/[\s,]+/).filter(kennt)]);
function stand() {
  luecken.forEach(l => { const da = geloest(l.dataset.fuer); if (da !== l.classList.contains("da") || (da && l.textContent !== inhalt(l))) { l.classList.toggle("da", da); l.textContent = da ? inhalt(l) : ""; } });
  verborgen.forEach(([e, ids]) => e.classList.toggle("lw-zu", !ids.every(geloest)));
  lauf.forEach(L => { L.S.forEach((s, i) => { const leer = !pruefbar(s).length && !texte(s).length, erledigt = leer ? i < L.akt || !!L.zu : fertig(s); s.classList.toggle("an", i === L.akt); s.classList.toggle("fertig", erledigt); s.beschrifte?.(); if (L.spur) { const n = L.spur[i]; n.classList.toggle("jetzt", i === L.akt); n.classList.toggle("fertig", erledigt); i === L.akt ? n.firstChild.setAttribute("aria-current", "step") : n.firstChild.removeAttribute("aria-current"); } }); });
}

/* ---------- Aha, Sozialformen, PDF ---------- */
$$(".aha").forEach((a, i) => { $$("button", a).forEach(b => b.remove()); $$("[hidden]", a).forEach(x => { x.hidden = false; }); a.hidden = true; a.id ||= "aha-" + i; const b = el("button", "btn", "Aha-Moment zeigen"); b.setAttribute("aria-controls", a.id); b.setAttribute("aria-expanded", "false"); b.addEventListener("click", () => { a.hidden = !a.hidden; b.setAttribute("aria-expanded", !a.hidden); b.textContent = a.hidden ? "Aha-Moment zeigen" : "Aha-Moment ausblenden"; }); a.before(b); });
new Set($$(".version[data-name]").map(v => v.parentElement)).forEach(w => {
  const V = [...w.children].filter(c => c.matches(".version[data-name]")); if (V.length < 2) return; const leiste = el("div", "lw-versionen");
  const zeig = n => V.forEach((v, i) => { v.hidden = i !== n; leiste.children[i].classList.toggle("on", i === n); leiste.children[i].setAttribute("aria-pressed", i === n); });
  V.forEach((v, i) => { const b = el("button", "choice", v.dataset.name); b.addEventListener("click", () => zeig(i)); leiste.append(b); }); V[0].before(leiste); zeig(0);
});
const held = D.querySelector(".held");
if (held) { if (!held.querySelector(".held-bild,.held-ziel")) held.classList.add("nur-text"); const o = el("div", "lw-oben"), b = el("button", "btn", "Als PDF herunterladen"); b.addEventListener("click", () => print()); o.append(b); held.before(o); }
const tl = D.querySelector(".tabs"); if (tl && !D.querySelector(".wahl-kopf")) tl.before(el("p", "wahl-kopf", tabs.length > 1 ? "Wähle deinen Zugang" : "Dein Zugang"));
const klapp = $$("details"); let auf = [];
addEventListener("beforeprint", () => { auf = klapp.map(d => d.open); klapp.forEach(d => { d.open = true; }); });
addEventListener("afterprint", () => klapp.forEach((d, i) => { d.open = auf[i]; }));
if (panels.length) waehle(0);
stand();
})();
