// Real-browser check of battman-pie-card's `density` (tight / compact) and battman-pie-pair (run by
// tests/test_pie_card.py). Prints one JSON line: for each card drawn, its header, where each slice's %
// ended up (inside the chart or in the legend) and the bits of layout the tests look at.
// usage: NODE_PATH=<node_modules with playwright> CHROME=<chromium> node pie_density_check.js <www dir>
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const http = require("http");
(async () => {
  const www = process.argv[2];
  const page = `<!doctype html><html><head><style>
ha-card{display:block}.w{width:420px;margin-bottom:12px}.narrow{width:230px}</style></head><body>
<div id="wide" class="w"></div><div id="narrow" class="w narrow"></div>
<script type="module">
await import("/battman-pie-card.js");
const S = (v, u = "MW") => ({ state: String(v), attributes: { unit_of_measurement: u } });
window.states = { "sensor.w": S(812.4), "sensor.sr": S(1120.7), "sensor.su": S(301.25), "sensor.b": S(41.9),
  "sensor.g1": S(55), "sensor.g2": S(12.5), "sensor.c": S(1900), "sensor.x": S(443.75) };
window.GEN = { type: "custom:battman-pie-card", title: "SA Generation Mix", caption: "Gen", display_unit: "MW", decimals: 1,
  min_pct_label: 4, sort: "max", hide_legend_value: true,
  entities: [{ name: "Wind", color: "#a6e3a1", entity: "sensor.w" }, { name: "Solar (S)", color: "#f9a066", entity: "sensor.sr" },
    { name: "Solar (L)", color: "#fab387", entity: "sensor.su" }, { name: "Battery", color: "#3b2a6b", entity: "sensor.b" },
    { name: "Gas", color: "#89b4fa", entities: ["sensor.g1", "sensor.g2"] }] };
window.DEM = { ...GEN, title: "SA Demand Mix", caption: "Demand",
  entities: [{ name: "Consumers", color: "#94e2d5", entity: "sensor.c" }, { name: "Exports", color: "#1e3a8a", entity: "sensor.x" }] };
window.mk = (where, type, cfg) => { const el = document.createElement(type); el.setConfig(cfg);
  document.getElementById(where).appendChild(el); el.hass = { states, themes: {} }; return el; };
window.ready = true;
</script></body></html>`;
  const server = http.createServer((req, res) => {
    const u = req.url.split("?")[0];
    if (u === "/index.html") { res.setHeader("content-type", "text/html"); return res.end(page); }
    const f = path.join(www, u);
    if (!fs.existsSync(f)) { res.statusCode = 404; return res.end(); }
    res.setHeader("content-type", "text/javascript");
    res.end(fs.readFileSync(f));
  }).listen(0);
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  const p = await browser.newPage({ viewport: { width: 520, height: 1400 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(`http://127.0.0.1:${server.address().port}/index.html`);
  await p.waitForFunction(() => window.ready);

  // One chart's state, read from its shadow root: header, the % shown inside the chart for each slice
  // (in slice order: biggest first) and the legend's rows (the same order).
  const chart = (r) => {
    const card = r.querySelector(".dense") || r.querySelector("ha-card");
    const bar = !!r.querySelector(".bar-track");
    const inside = bar
      ? [...r.querySelectorAll(".seg")].map((s) => ({
          text: s.firstElementChild.textContent,
          shown: s.firstElementChild.style.visibility !== "hidden",
          color: s.firstElementChild.style.color }))
      : [...r.querySelectorAll("text.pct-label")].map((t) => ({
          text: t.textContent,
          shown: t.style.visibility !== "hidden" && t.style.display !== "none",
          color: t.style.fill }));
    return {
      classes: card ? [...card.classList] : [],
      title: (r.querySelector(".hdr .t") || {}).textContent || null,
      total: (r.querySelector(".hdr .tot") || {}).textContent || null,
      totalOverBar: !!r.querySelector(".chart .total"),
      viewBox: (r.querySelector("svg") || { getAttribute: () => null }).getAttribute("viewBox"),
      center: (r.querySelector(".center .value") || {}).textContent || "",
      centerShown: !!r.querySelector(".center") && r.querySelector(".center").style.display !== "none",
      inside,
      legend: [...r.querySelectorAll(".legend .row")].map((row) => ({
        name: row.querySelector(".name").textContent, pct: row.querySelector(".pct").textContent })),
    };
  };
  const read = (id) => p.evaluate(`(${chart})(window[${JSON.stringify(id)}].shadowRoot)`);

  await p.evaluate(() => {
    window.tightBar = mk("wide", "battman-pie-card", { ...GEN, style: "bar", density: "tight" });
    window.tightPie = mk("wide", "battman-pie-card", { ...GEN, density: "tight" });
    window.narrowBar = mk("narrow", "battman-pie-card", { ...GEN, style: "bar", density: "tight" });
    window.pairBar = mk("wide", "battman-pie-pair", { title: "SA Mix", style: "bar", cards: [GEN, DEM] });
    window.pairPie = mk("wide", "battman-pie-pair", { title: "SA Mix", style: "pie", cards: [GEN, DEM] });
    window.spaced = mk("wide", "battman-pie-card", { ...GEN });
  });
  await p.waitForTimeout(1500);

  const out = {};
  for (const id of ["tightBar", "tightPie", "narrowBar", "spaced"]) out[id] = await read(id);
  // the pairs: their own header and shared legend, and each chart inside them
  for (const id of ["pairBar", "pairPie"]) {
    out[id] = await p.evaluate(`(() => {
      const r = window[${JSON.stringify(id)}].shadowRoot;
      return {
        title: r.querySelector(".hdr .t").textContent,
        total: r.querySelector(".hdr .tot").textContent,
        rowLabels: [...r.querySelectorAll(".rl")].map((l) => l.textContent),
        legend: [...r.querySelectorAll("ha-card > .legend .row")].map((row) => ({
          name: row.querySelector(".name").textContent, pct: row.querySelector(".pct").textContent })),
        charts: [...r.querySelectorAll("battman-pie-card")].map((c) => (${chart})(c.shadowRoot)),
      };
    })()`);
  }
  out.errors = errors;
  console.log(JSON.stringify(out));
  await browser.close();
  server.close();
})();
