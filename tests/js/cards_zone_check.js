// Real-browser check: each card that works in battery time, drawn on a device in a given time zone at a given moment.
// Home Assistant is always in Adelaide. Prints JSON: for each card what it shows (text, boxes, chart labels and data) and
// what it asked Home Assistant for, so every device zone can be compared with Adelaide. Run by tests/test_battery_time.py.
// The made-up data says which Adelaide hour or date it belongs to, so a value in the wrong place shows.
// usage: NODE_PATH=<node_modules with playwright> CHROME=<chromium> STATE_CARD=<GET battman/cards/state, JSON> node cards_zone_check.js <www dir> <device zone> <now, ISO>
const { chromium } = require("playwright");
const fs = require("fs"), http = require("http"), path = require("path");

const page = `<!doctype html><html><head><meta charset="utf-8"></head><body style="width:1100px"><home-assistant></home-assistant><script type="module">
const HA = "Australia/Adelaide", iso = (ms) => new Date(ms).toISOString();
const parts = (ms) => Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: HA, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(ms).map((p) => [p.type, p.value]));
const wall = (ms) => { const p = parts(ms); return p.year + "-" + p.month + "-" + p.day + " " + p.hour + ":" + p.minute + ":" + p.second; };
const NOW = Date.now(), MIN = 60000, asked = window.asked = [];
const ask = (what) => { asked.push(what); };
// a sensor's value at a moment: its Adelaide hour
const valueAt = (id, ms) => { const h = +parts(ms).hour;
  return /input_select/.test(id) ? (h % 2 ? "Charge" : "Discharge") : /price/.test(id) ? String(h / 100) : String(10 + h); };
const history = (id, from, to) => { const out = []; for (let t = Math.ceil(from / (10 * MIN)) * 10 * MIN; t < to; t += 10 * MIN) out.push([t, valueAt(id, t)]); return out; };
// Home Assistant's statistics: a row for each Adelaide day (or hour) starting in the range; a day's change is its date
const stats = (m) => { const rows = [], from = Date.parse(m.start_time), to = Date.parse(m.end_time);
  for (let t = Math.ceil(from / (30 * MIN)) * 30 * MIN; t < to; t += 30 * MIN) { const p = parts(t);
    if (p.minute === "00" && (m.period === "hour" || p.hour === "00")) rows.push({ start: t, change: m.period === "hour" ? 0.1 : +p.day, state: 1 }); }
  return Object.fromEntries(m.statistic_ids.map((id) => [id, rows])); };
const ws = async (m) => { ask(m);
  if (m.type === "recorder/statistics_during_period") return stats(m);
  if (m.type === "history/history_during_period") return Object.fromEntries(m.entity_ids.map((id) => [id, history(id, Date.parse(m.start_time), Date.parse(m.end_time)).map(([t, s]) => ({ s, lu: t / 1000 }))]));
  if (m.type === "frontend/get_themes") return hass.themes;
  if (m.type === "call_service") return { response: { slots: [] } };
  return {}; };
const names = "parameters run buy_total sell_total network_fee_total estimated_price override_timer enable no_export mode high_consumption debug_log control_script apply_scene_script soc_curves price_curves auto_curve buy_rules sell_rules power_provider_buy power_provider_sell soc_curves_factory price_curves_factory sigen_pv_max_power_limit sigen_ess_max_charging_limit sigen_grid_export_limit sigen_available_max_active_power".split(" ");
const events = "parameters_update_event totals_update_event soc_curves_update_event price_curves_update_event auto_curve_update_event auto_curve_check_event buy_rules_event sell_rules_event power_provider_event".split(" ");
const entities = { ...Object.fromEntries(names.map((n) => [n, "sensor." + n])), ...Object.fromEntries(events.map((n) => [n, "battman_" + n])), mode: "input_select.mode" };
const flat = Array(24).fill(50), curve = { sell: flat, sell_high: flat, buy: flat, buy_high: flat };
const curves = Object.fromEntries("jan feb mar apr may jun jul aug sep oct nov dec".split(" ").map((m, i) => [m, { ...curve, sell: Array(24).fill(i + 1), buy: Array(24).fill(i + 1) }]));
const p0 = parts(NOW), midnight = Array.from({ length: 200 }, (_, i) => Math.floor(NOW / (15 * MIN)) * 15 * MIN - i * 15 * MIN).find((t) => wall(t).endsWith("00:00:00"));
const solar = Array.from({ length: 48 }, (_, i) => ({ period_start: iso(midnight + i * 30 * MIN), pv_estimate: +parts(midnight + i * 30 * MIN).hour, pv_estimate10: 1 }));
const rules = Array.from({ length: 24 }, (_, i) => ({ isActive: i % 2 === 0, hours_ahead: 1 + (i % 6), grouping_minutes: 30, offset: i, roundTo: 0, roundtype: "common", hour: i }));
const st = (s, a = {}) => ({ state: String(s), attributes: a, last_changed: iso(NOW - MIN), last_updated: iso(NOW - MIN) });
const real = { "sensor.parameters": st("x", { billDayOfMonth: 19, dailyNetworkCharge: 1, watchdogResetOverridesAt: "2026-11-02T06:30:00", systemInstallDate: "2026-04-20T00:00:00", showhide: "show" }),
  "sensor.soc_curves": st("x", { curves, factory: curve }), "sensor.soc_curves_factory": st("x", { curves, factory: curve }),
  "sensor.buy_rules": st("True", { rules, enabled: true }), "sensor.sell_rules": st("True", { rules, enabled: true }),
  "sensor.power_provider_buy": st("x", { rates: flat }), "sensor.power_provider_sell": st("x", { rates: flat }),
  "sensor.buy_total": st(5, { day: 7 }), "sensor.sell_total": st(9, { day: 8 }), "input_select.mode": st("Self Consume", { options: ["Self Consume"] }),
  "sensor.solcast_pv_forecast_forecast_today": st(20, { detailedForecast: solar, estimate: 20, estimate10: 10 }), "sensor.inverter": st(2, { unit_of_measurement: "kW", friendly_name: "Inverter" }),
  "sun.sun": st("above_horizon", { next_setting: "2026-12-31T10:00:00Z", next_rising: "2026-12-31T19:30:00Z" }) };
const states = new Proxy(real, { get: (o, k) => (k in o ? o[k] : typeof k === "string" && /^[a-z_]+[.][a-z0-9_]+$/.test(k) ? st(1) : undefined), has: () => true });
const hass = { config: { time_zone: HA, latitude: -35, longitude: 138 }, themes: { darkMode: true, theme: "Battman Nord", themes: { "Battman Nord": window.THEME } }, user: { is_admin: true }, language: "en", locale: { language: "en" },
  services: {}, entities: {}, devices: {}, states, callWS: ws, callService: async (...a) => { ask(a); },
  callApi: async (method, url, body) => { ask([method, url, body]);
    if (/^battman.map/.test(url)) return { version: "x", entities };
    const u = new URL(url, "http://x/"), q = u.searchParams;
    if (url.startsWith("history/period/")) { const from = Date.parse(decodeURIComponent(u.pathname.split("/").pop())), to = Date.parse(q.get("end_time") || iso(NOW));
      return q.get("filter_entity_id").split(",").map((id) => history(id, from, to).map(([t, s]) => ({ entity_id: id, state: s, last_changed: iso(t) }))); }
    if (url.startsWith("battman/log")) { const lines = [];                      // as engine_log.py reads its file: by the text of the time
      for (let t = Math.floor(NOW / (5 * MIN)) * 5 * MIN - 4 * 86400000; t < NOW; t += 5 * MIN) { const w = wall(t);
        if (q.get("start") <= w && w <= q.get("end")) lines.push(w.replace(" ", "T") + offset(t) + "|Run: " + w + "\\\\nMode: Charge → Discharge\\\\nBattery: " + (10 + +w.slice(11, 13)) + "% (1 kWh)"); }
      return { lines }; }
    if (url === "battman/cards/state") return (await fetch("/state-card.json")).json();
    return { entities }; },
  connection: { sendMessagePromise: ws, sendMessage: (m) => ask(m), subscribeEvents: async () => () => {} } };
const offset = (ms) => { const p = parts(ms), o = (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - ms) / MIN; return "+" + String(Math.floor(o / 60)).padStart(2, "0") + ":" + String(o % 60).padStart(2, "0"); };
document.querySelector("home-assistant").hass = hass;
for (const [k, v] of Object.entries(window.THEME)) document.documentElement.style.setProperty("--" + k, v);
window.confirm = () => true;
customElements.define("ha-card", class extends HTMLElement { connectedCallback() { this.style.display = "block"; } });
customElements.define("ha-entity-picker", class extends HTMLElement {});   // (Settings waits for it)
await import("/battmanfiles/battman-lib.js"); await import("/battmanfiles/battman-enginelog.js");
window.mount = async (name, config = {}) => { asked.length = 0; document.querySelector("#card")?.remove();
  await import("/battmanfiles/battman-" + name + ".js");
  const el = document.createElement("battman-" + name); el.id = "card"; el.setConfig({ type: "custom:battman-" + name, ...config }); el.hass = hass; document.body.append(el); window.el = el; window.R = el.shadowRoot; };
window.digest = () => ({
  // (not the "Loaded" / "Saved" messages, which fade after a few seconds)
  text: [...R.querySelectorAll("*")].filter((n) => !/^(style|script|svg|path)$/.test(n.localName) && !/^status/.test(n.id)).flatMap((n) => [...n.childNodes].filter((c) => c.nodeType === 3 && c.textContent.trim()).map((c) => c.textContent.trim().replace(/\\s+/g, " "))),
  boxes: [...R.querySelectorAll("input,select")].map((i) => [i.id || i.dataset.param || i.dataset.date || i.dataset.time || i.className, i.type === "checkbox" ? i.checked : i.value, i.max || ""]),
  active: [...R.querySelectorAll(".active,.on,.sel,.now")].map((n) => n.className + ":" + (n.id || n.textContent.trim().slice(0, 30)) + ":" + [...(n.closest(".cell") || n).parentNode.children].indexOf(n.closest(".cell") || n)),
  charts: Object.values(window.Chart ? Chart.instances : {}).filter((c) => R.contains(c.canvas)).map((c) => ({ labels: c.data.labels, sets: c.data.datasets.map((d) => [d.label, d.data]) })),
  svg: [...R.querySelectorAll("svg.spark path")].map((p) => p.getAttribute("d")),
  asked: JSON.parse(JSON.stringify(asked)) });
window.hass = hass; window.hour = +p0.hour; window.ready = true;
</script></body></html>`;

(async () => {
  const [, , www, zone, now] = process.argv;
  // the cards need a Battman theme: Nord's colours, from the theme files beside www/
  const THEME = {}, themes = path.join(www, "../themes");
  let on = false;
  for (const f of fs.readdirSync(themes).filter((x) => x.endsWith(".yaml"))) for (const l of fs.readFileSync(path.join(themes, f), "utf8").split("\n")) {
    const name = l.match(/^"?([^" ][^"]*?)"?:\s*$/), entry = l.match(/^  ([a-z0-9-]+):\s*(.+?)\s*$/);
    if (name) on = name[1] === "Battman Nord"; else if (on && entry) THEME[entry[1]] = entry[2].replace(/^["'](.*)["']$/, "$1");
  }
  const server = http.createServer((req, res) => {
    const u = req.url.split("?")[0];
    if (u === "/") { res.setHeader("content-type", "text/html"); return res.end(page.replace("<script", `<script>window.THEME=${JSON.stringify(THEME)}</script><script`)); }
    if (u === "/state-card.json") { res.setHeader("content-type", "application/json"); return res.end(process.env.STATE_CARD || "{}"); }
    const f = path.join(www, u.replace(/^\/battmanfiles\//, ""));
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { res.statusCode = 404; return res.end(); }
    res.setHeader("content-type", f.endsWith(".js") ? "text/javascript" : "application/octet-stream");
    res.end(fs.readFileSync(f));
  }).listen(0);
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  const context = await browser.newContext({ timezoneId: zone, locale: "en-AU" });
  const p = await context.newPage(), errors = [], out = {};
  p.on("pageerror", (e) => errors.push(e.message)); p.on("dialog", (d) => d.accept());
  await p.clock.setFixedTime(new Date(now));
  await p.goto(`http://127.0.0.1:${server.address().port}/`);
  await p.waitForFunction("window.ready");
  // wait until the card has stopped asking for things and drawing
  const settle = async () => { let last = ""; for (let same = 0, i = 0; same < 4 && i < 80; i++) { await p.waitForTimeout(100); const n = await p.evaluate("JSON.stringify(digest())"); same = n === last ? same + 1 : 0; last = n; } return JSON.parse(last); };
  const step = async (name, act) => { await p.evaluate("asked.length = 0"); await act().catch((e) => { throw new Error(`${name}: ${e.message.split("\n")[0]} (last drawn: ${JSON.stringify(Object.values(out).pop().text || "").slice(-400)})`); }); out[name] = await settle(); };
  const pick = (id, value, ev = "change") => p.evaluate(([i, v, e]) => { const x = R.getElementById(i); x.value = v; x.dispatchEvent(new Event(e, { bubbles: true })); }, [id, value, ev]);
  const show = (name, card, config) => step(name, () => p.evaluate(([c, o]) => mount(c, o), [card, config]));
  out.device = await p.evaluate("Intl.DateTimeFormat().resolvedOptions().timeZone");
  out.hour = await p.evaluate("hour");

  await show("curvy", "curvy");
  for (const mode of ["yesterday", "average2", "average1"]) await step("curvy " + mode, () => pick("actual-mode", mode));
  await step("curvy range", async () => { await pick("actual-date-start", "2026-04-03"); await pick("actual-date-end", "2026-04-05"); await pick("actual-mode", "daterange"); });
  await step("curvy one day", async () => { await pick("actual-date-start", "2026-10-04"); await pick("actual-date-end", "2026-10-04"); });
  await show("log", "log");
  await step("log 24h", () => p.evaluate(`[...R.querySelectorAll("#rangeChips .chip")].find((c) => c.textContent === "24h").onclick()`));
  // a tap in the middle of the mode bar: its time, and the log cut to the run nearest it
  await step("log tap", async () => { const b = await p.locator("#card .mbar").boundingBox(); await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); });
  await step("log from", () => pick("fromDt", boxTime(now, -3)));
  await step("log to", () => pick("toDt", boxTime(now, -1)));
  await show("settings", "settings");
  await step("settings reset time", () => p.evaluate(`(() => { const t = R.querySelector("[data-time]"); t.value = "05:45"; t.dispatchEvent(new Event("change", { bubbles: true })); })()`));
  await p.evaluate("localStorage.clear()");
  await show("cost chart", "cost-chart");
  for (const key of ["cycle:0", "cycle:1", "days:5"]) await step("cost chart " + key, () => p.evaluate((k) => R.querySelector(`.pill[data-key="${k}"]`).click(), key));
  await step("cost chart dates", async () => { await pick("fromDt", "2026-04-02"); await pick("toDt", "2026-04-07"); });
  await show("cost compare", "cost-compare");
  await show("solar", "solar-card", { inverters: [{ power: "sensor.inverter" }], forecast_today: "sensor.solcast_pv_forecast_forecast_today", view: "both" });
  // Theme studio draws the State card with demo values: it needs battery time too
  await p.evaluate(() => mount("theme-studio")).then(() => p.waitForTimeout(3000));
  out.studio = await p.evaluate(() => { const t = (id) => { const n = R.getElementById(id); return n ? n.textContent.replace(/\s+/g, " ").trim() : null; }; return { state: t("pvChill"), hero: t("heroCard"), active: t("themeSel") }; });
  console.log(JSON.stringify({ ...out, errors }));
  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });

// a From / To box's value some hours from now, in Adelaide time ("2026-12-31T19:10")
function boxTime(now, hours) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Australia/Adelaide", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(Date.parse(now) + hours * 3600000).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
