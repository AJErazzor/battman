// Real-browser check of the Solar forecast chart card (run by tests/test_solar_forecast_chart.py): it draws
// the header from the Solcast / Sigen sensors and the chart from solar power's history, the range pills and legend
// taps are kept per device, options turn figures and lines off, and a missing sensor is said on the card.
// usage: NODE_PATH=<node_modules with playwright> CHROME=<chromium> node solar_forecast_check.js <www dir>
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const http = require("http");
(async () => {
  const www = process.argv[2];
  // the theme colours the card reads (a Battman theme's names)
  const themeVars = ["orange", "amber", "sky", "green", "text-muted", "pink-border-soft", "amber-border-light",
    "sky-border-light", "border-neutral", "text-dim", "red", "yellow", "amber-wash", "orange-soft-bg", "orange-border-strong",
    "green-border", "yellow-border", "red-border", "amber-border"]
    .map((n, i) => `--battman-${n}:#${(0x203040 + i * 0x101010).toString(16)}`).join(";");
  const page = `<!doctype html><html><head><style>
:root{${themeVars};--divider-color:#333;--secondary-text-color:#aaa;--primary-text-color:#eee;--card-background-color:#1e1e2e}
#wrap{width:420px}</style></head><body><div id="wrap"></div>
<script type="module">
// Today in Adelaide, from midnight: Solcast's half hours (a sunny bell from 6am to 8pm, peak 8 kW)
const TZ = "Australia/Adelaide";
const now = Date.now();
const p = {};
new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(now).forEach((x) => { p[x.type] = x.value; });
const off = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(now / 1000) * 1000;
const midnight = Math.floor((now + off) / 86400000) * 86400000 - off;
window.MIDNIGHT = midnight;
const bell = (h) => (h < 6 || h > 20 ? 0 : Math.round(8 * Math.sin(((h - 6) / 14) * Math.PI) * 100) / 100);
const day = (d) => Array.from({ length: 48 }, (_, i) => ({ period_start: new Date(midnight + d * 86400000 + i * 1800000).toISOString(),
  pv_estimate: bell(i / 2), pv_estimate10: bell(i / 2) * 0.6, pv_estimate90: bell(i / 2) * 1.1 }));
const st = (state, attributes) => ({ state: String(state), attributes: Object.assign({ unit_of_measurement: "kWh" }, attributes || {}) });
window.STATES = {
  "sensor.solcast_pv_forecast_forecast_today": st(70.0, { estimate10: 42.5, estimate90: 77.1, detailedForecast: day(0) }),
  "sensor.solcast_pv_forecast_forecast_tomorrow": st(61.7, { estimate10: 37.8, estimate90: 65.6, detailedForecast: day(1) }),
  "sensor.solcast_pv_forecast_forecast_day_3": st(50, { detailedForecast: day(2) }),
  "sensor.solcast_pv_forecast_forecast_remaining_today": st(12.3, { estimate10: 8.1, estimate90: 14.2 }),
  "sensor.sigen_plant_daily_pv_energy": st(26.8),
  "sensor.sigen_plant_pv_power": st(3200, { unit_of_measurement: "W" }),   // W: drawn as kW
  "sensor.sigen_plant_rated_energy_capacity": st(64),                     // the battery, for the Tomorrow colours
};
// history: solar (in W) follows the bell, except 12:00-13:00 when it's 0 (panels off)
const hist = (id, f) => Array.from({ length: 288 }, (_, i) => midnight + i * 300000).filter((t) => t <= now)
  .map((t) => ({ entity_id: id, state: String(f((t - midnight) / 3600000)), last_changed: new Date(t).toISOString() }));
window.HISTORY = [
  hist("sensor.sigen_plant_pv_power", (h) => (h >= 12 && h < 13 ? 0 : bell(h) * 1000)),
];
window.CALLS = [];
window.mk = (states, tz) => ({ config: { time_zone: tz === undefined ? TZ : tz }, themes: {}, states,
  callApi: async (method, url) => {
    window.CALLS.push(url);
    const ids = decodeURIComponent(url.split("filter_entity_id=")[1].split("&")[0]).split(",");
    return window.HISTORY.filter((l) => l.length && ids.includes(l[0].entity_id));
  } });
await import("/battmanfiles/battman-solar-forecast-chart.js");
window.make = (cfg) => {
  const el = document.createElement("battman-solar-forecast-chart");
  el.setConfig(Object.assign({ type: "custom:battman-solar-forecast-chart" }, cfg || {}));
  document.getElementById("wrap").replaceChildren(el);
  el.hass = mk(STATES);
  window.el = el;
};
make(JSON.parse(new URLSearchParams(location.search).get("cfg") || "{}"));
</script></body></html>`;
  const server = http.createServer((req, res) => {
    const u = req.url.split("?")[0];
    if (u === "/index.html") { res.setHeader("content-type", "text/html"); return res.end(page); }
    const f = path.join(www, u.replace(/^\/battmanfiles\//, ""));
    if (!fs.existsSync(f)) { res.statusCode = 404; return res.end(); }
    res.setHeader("content-type", "text/javascript");
    res.end(fs.readFileSync(f));
  }).listen(0);
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  const p = await browser.newPage({ viewport: { width: 440, height: 900 }, timezoneId: "Australia/Adelaide" });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  // the clock is pinned to an afternoon (Sun 6 Dec 2026, 14:07 in Adelaide), so the solar history up to
  // "now" includes the 12:00-13:00 panels-off hour whatever time of day the tests run
  await p.clock.setFixedTime(new Date("2026-12-06T03:37:00Z"));
  const url = `http://127.0.0.1:${server.address().port}/index.html`;
  const waitChart = () => p.waitForFunction(() => window.el && window.Chart && window.Chart.getChart(window.el.shadowRoot.getElementById("c")),
    null, { timeout: 10000 });
  await p.goto(url);
  await waitChart();
  const out = {};

  // what the card shows: header, pills, lines, axes, shading
  const info = () => p.evaluate(() => {
    const r = el.shadowRoot;
    const c = Chart.getChart(r.getElementById("c"));
    const stats = (id) => [...r.getElementById(id).querySelectorAll(".stat")]
      .map((s) => s.querySelector(".n").textContent + "=" + s.querySelector(".v").textContent);
    // each header number's colour: the theme variable it's drawn in
    const statColours = (id) => [...r.getElementById(id).querySelectorAll(".stat")]
      .map((s) => s.querySelector(".n").textContent + "=" + s.querySelector(".v").style.color.replace(/^var\((.*)\)$/, "$1"));
    const ds = c ? c.data.datasets : [];
    const at = (label, hour) => {
      const d = ds.find((x) => x.label === label);
      if (!d) return undefined;
      const pt = d.data.find((q) => q.x === MIDNIGHT + hour * 3600000);
      return pt ? pt.y : undefined;
    };
    return {
      title: r.getElementById("titleEl").textContent,
      today: stats("today"), tomorrow: stats("tomorrow"), todayColours: statColours("today"),
      tomorrowColours: statColours("tomorrow"),
      pills: [...r.querySelectorAll(".pill")].map((b) => b.textContent),
      tomorrowShown: r.getElementById("tmrwLabel").style.display !== "none",
      active: [...r.querySelectorAll(".pill.active")].map((b) => b.textContent),
      labels: ds.map((d) => d.label),
      hidden: c ? ds.filter((d, i) => !c.isDatasetVisible(i)).map((d) => d.label) : [],
      dashed: ds.filter((d) => d.borderDash && d.borderDash.length).map((d) => d.label),
      colours: Object.fromEntries(ds.map((d) => [d.label, d.borderColor])),
      forecastFill: (ds.find((d) => d.label === "Forecast") || {}).fill,
      shaded: ds.filter((d) => d.fill !== false && d.fill !== undefined && d.borderWidth === 0).map((d) => d.label),
      solarAt9: at("Solar", 9), solarAt1230: at("Solar", 12.5), forecastAt13: at("Forecast", 13),
      axes: c ? Object.keys(c.options.scales).sort() : [], kwMax: c ? c.scales.kw.max : null,
      kwStep: c ? c.options.scales.kw.ticks.stepSize : null,
      verticalGrid: c ? c.options.scales.x.grid.drawOnChartArea !== false : null,
      xMin: c ? c.scales.x.min : null, xMax: c ? c.scales.x.max : null, midnight: MIDNIGHT,
      saved: JSON.parse(localStorage.getItem("battman.solarForecastChart")),
      msg: r.getElementById("msg").style.display === "none" ? "" : r.getElementById("msg").textContent,
      height: r.getElementById("wrap").style.height,
    };
  });
  out.first = await info();
  out.firstCalls = await p.evaluate(() => CALLS.slice());

  // tap "Forecast 10%" in the legend, then the 48h pill
  await p.evaluate(() => {
    const c = Chart.getChart(el.shadowRoot.getElementById("c"));
    const i = c.legend.legendItems.findIndex((it) => it.text === "Forecast 10%");
    c.options.plugins.legend.onClick(null, c.legend.legendItems[i], c.legend);
  });
  await p.evaluate(() => [...el.shadowRoot.querySelectorAll(".pill")].find((b) => b.textContent === "48h").click());
  await p.waitForTimeout(200);
  out.afterTaps = await info();

  // the tooltip lists every shown line at that moment
  const box = await p.evaluate(() => { const b = el.shadowRoot.getElementById("c").getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; });
  await p.mouse.move(box.x + box.w * 0.2, box.y + box.h * 0.5);
  // Chart.js builds the tooltip on its next frame: wait for it
  await p.waitForFunction(() => Chart.getChart(el.shadowRoot.getElementById("c")).tooltip.body, null, { timeout: 5000 });
  out.tooltip = await p.evaluate(() => {
    const c = Chart.getChart(el.shadowRoot.getElementById("c"));
    const t = c.tooltip;
    // pinned to the top of the chart, beside the red scrub line
    return { title: t.title, lines: t.body.map((b) => b.lines.join(" ")), position: c.options.plugins.tooltip.position,
      nearTop: t.caretY === c.chartArea.top + 4, scrub: c.config.plugins.some((pl) => pl.id === "battmanScrub") };
  });

  // a new page on this device: the range and the hidden line come back
  await p.reload();
  await waitChart();
  out.reloaded = await info();

  // Tomorrow: Solcast's forecast for the next day's sun hours; no Solar line
  await p.evaluate(() => [...el.shadowRoot.querySelectorAll(".pill")].find((b) => b.textContent === "Tomorrow").click());
  await p.waitForTimeout(200);
  out.tomorrowPill = await info();

  // 7d: Solcast's later days too
  await p.evaluate(() => [...el.shadowRoot.querySelectorAll(".pill")].find((b) => b.textContent === "7d").click());
  await p.waitForTimeout(200);
  out.week = await info();

  // ---- Bars ----
  // what the bars show: each set's figures, colours (as the theme names they came from), the row under the header
  const barInfo = () => p.evaluate(() => {
    const r = el.shadowRoot;
    const c = Chart.getChart(r.getElementById("c"));
    const root = getComputedStyle(document.documentElement);
    const names = ["green", "yellow", "red", "sky", "orange", "green-border", "yellow-border", "red-border", "amber-border"];
    const nameOf = (col) => names.find((n) => root.getPropertyValue("--battman-" + n).trim() === col) || col;
    const ds = c.data.datasets;
    const nav = r.getElementById("pills");
    // the figures printed at the rows' ends (hours): catch each fillText on a redraw, joined per row (by y)
    const rowsText = {};
    const fill = c.ctx.fillText;
    c.ctx.fillText = function (t, x, y) {
      if (c.options.indexAxis === "y" && y > c.chartArea.top && y < c.chartArea.bottom && x > c.chartArea.left) {
        rowsText[Math.round(y)] = (rowsText[Math.round(y)] || "") + t;
      }
      return fill.apply(this, arguments);
    };
    c.update("none");
    c.ctx.fillText = fill;
    return {
      type: c.config.type,
      rows: c.options.indexAxis || "x",
      seg: [...r.querySelectorAll(".seg button.on")].map((b) => b.textContent),
      labels: c.data.labels,
      sets: ds.map((d) => d.label),
      legend: c.options.plugins.legend.display,
      forecast: ds[0].data, p10: ds[1].data, actual: ds[2].data,
      cap: [].concat(ds[0].backgroundColor).map(nameOf),
      solid: [].concat(ds[1].backgroundColor).map(nameOf),
      actualColour: nameOf(ds[2].backgroundColor),
      kwhMax: c.scales.kwh.max,
      figures: Object.keys(rowsText).map(Number).sort((a, b) => a - b).map((y) => rowsText[y]),
      nav: nav.style.display === "none" ? "" : nav.textContent.replace(/\s+/g, " ").trim(),
      saved: JSON.parse(localStorage.getItem("battman.solarForecastChart")),
    };
  });
  // tap a bar (by its index along the bottom)
  const tapBar = async (i) => {
    const at = await p.evaluate((i) => {
      const cv = el.shadowRoot.getElementById("c");
      const b = cv.getBoundingClientRect();
      const bar = Chart.getChart(cv).getDatasetMeta(0).data[i];
      return { x: b.x + bar.x, y: b.y + bar.y + 5 };
    }, i);
    await p.mouse.click(at.x, at.y);
    await p.waitForTimeout(300);
  };
  const clickIn = async (sel, text) => {
    await p.evaluate(([sel, text]) => [...el.shadowRoot.querySelectorAll(sel)].find((b) => b.textContent === text).click(), [sel, text]);
    await p.waitForTimeout(300);
  };
  // the switch: Bars, kept on this device
  await clickIn(".seg button", "Bars");
  out.bars = await barInfo();
  // tap tomorrow: its hours
  await tapBar(1);
  out.barTomorrow = await barInfo();
  // back, then tap today: its hours with what the panels made
  await clickIn("#back", "← 7 days");
  out.barBack = await barInfo();
  await tapBar(0);
  out.barToday = await barInfo();
  // a new page on this device: still Bars, on the 7 days
  await p.reload();
  await waitChart();
  out.barsReloaded = await barInfo();
  // with the switch turned off, always default_style (whatever was picked before)
  await p.evaluate(() => make({ show_style_toggle: false }));
  await waitChart();
  await p.waitForTimeout(200);
  out.noSwitch = await p.evaluate(() => ({ seg: el.shadowRoot.getElementById("seg").style.display,
    type: Chart.getChart(el.shadowRoot.getElementById("c")).config.type }));
  // default_style: bars
  await p.evaluate(() => { localStorage.removeItem("battman.solarForecastChart"); make({ default_style: "bars" }); });
  await waitChart();
  await p.waitForTimeout(200);
  out.barsFirst = await barInfo();

  // options: header figures off, the 90% figure, line and the Solar off shading on, the forecast as lines,
  // a taller chart
  await p.evaluate(() => localStorage.removeItem("battman.solarForecastChart"));
  await p.evaluate(() => make({ title: "Roof", show_actual: false, show_left10: false, show_forecast90: true, show_tomorrow: false,
    show_tomorrow10: false, show_tomorrow90: true, line_forecast90: true,
    show_solar_off: true, shade_forecast: false, chart_height: 360, default_range: "24h" }));
  await waitChart();
  await p.waitForTimeout(200);
  out.options = await info();
  // grey_forecast: the forecasts in greys, both areas from 0; the Actual number keeps solar's colour
  await p.evaluate(() => make({ grey_forecast: true }));
  await waitChart();
  await p.waitForTimeout(200);
  out.grey = await info();
  // rate_tomorrow: the forecasts against the battery (64 kWh, red under 60%: 38.4), Actual by pace
  await p.evaluate(() => make({ show_tomorrow: true, show_tomorrow10: true, show_tomorrow90: true,
    rate_tomorrow: true, tomorrow_red_below: 60 }));
  await waitChart();
  await p.waitForTimeout(200);
  out.rated = await info();
  // kw_wide_steps: the chart's peak is under 10 kW, so still a line every kW
  await p.evaluate(() => make({ kw_wide_steps: true, line_forecast90: true }));
  await waitChart();
  await p.waitForTimeout(200);
  out.wide = await info();
  // where the Solar off shading is drawn: over the forecast's areas, under the solar line
  await p.evaluate(() => make({ show_solar_off: true }));
  await waitChart();
  await p.waitForTimeout(200);
  out.offOrder = await p.evaluate(() => {
    const c = Chart.getChart(el.shadowRoot.getElementById("c"));
    const order = [];
    const ctx = c.ctx;
    const fillRect = ctx.fillRect.bind(ctx);
    ctx.fillRect = (...a) => { if (ctx.fillStyle && order[order.length - 1] !== "off") order.push("off"); return fillRect(...a); };
    const plug = { id: "probe", beforeDatasetDraw: (ch, args) => { order.push(ch.data.datasets[args.index].label); } };
    c.config.plugins.push(plug);
    c.update("none");
    ctx.fillRect = fillRect;
    return order.filter((x) => x === "off" || ["Solar", "Forecast", "Forecast 10%"].includes(x));
  });

  // a card added from the card picker: every option written in, as the defaults
  out.stub = await p.evaluate(() => customElements.get("battman-solar-forecast-chart").getStubConfig());

  // problems are said, not papered over
  await p.evaluate(() => { const s = Object.assign({}, STATES); delete s["sensor.sigen_plant_daily_pv_energy"]; make({}); el.hass = mk(s); });
  await p.waitForTimeout(300);
  out.missing = (await info()).msg;
  await p.evaluate(() => { el.hass = mk(STATES, ""); });
  await p.waitForTimeout(300);
  out.noTz = (await info()).msg;
  await p.evaluate(() => { el.hass = mk(STATES); });
  await p.waitForTimeout(2500);   // a problem is looked at again every 2 s
  await p.evaluate(() => { el.hass = mk(STATES); });
  await p.waitForTimeout(300);
  out.back = (await info()).msg;

  // a wrong option is refused
  out.badOption = await p.evaluate(() => { try { make({ colour: "red" }); return ""; } catch (e) { return e.message; } });
  out.goneOption = await p.evaluate(() => { try { make({ line_load: true }); return ""; } catch (e) { return e.message; } });
  out.badRange = await p.evaluate(() => { try { make({ default_range: "3d" }); return ""; } catch (e) { return e.message; } });
  out.badStyle = await p.evaluate(() => { try { make({ default_style: "pie" }); return ""; } catch (e) { return e.message; } });

  out.picker = await p.evaluate(() => window.customCards.filter((c) => c.type === "battman-solar-forecast-chart").map((c) => ({ name: c.name, preview: c.preview })));
  out.errors = errors;
  console.log(JSON.stringify(out));
  await browser.close();
  server.close();
})();
