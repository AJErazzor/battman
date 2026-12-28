// Real-browser check: Pricy on a device in another time zone shows this hour, this month and Amber's prices by the
// battery's clock (Home Assistant's zone, Adelaide). Run by tests/test_battery_time.py; prints JSON.
// usage: NODE_PATH=<node_modules with playwright> CHROME=<chromium> node pricy_zone_check.js <www dir> <device zone>
const { chromium } = require("playwright");
const fs = require("fs"), http = require("http"), path = require("path");
(async () => {
  const www = process.argv[2];
  const page = `<!doctype html><html><body><home-assistant></home-assistant><script type="module">
const NOW = Date.parse("2026-12-31T22:10:00+10:30");          // 10:10pm on 31 December: already January in Auckland
const P = "sensor.amber_", iso = (ms) => new Date(ms).toISOString();
// the price at any moment is its Adelaide hour, in cents, so a price in the wrong hour shows
const hourOf = (ms) => +new Intl.DateTimeFormat("en-GB", { timeZone: "Australia/Adelaide", hour: "2-digit", hourCycle: "h23" }).format(ms);
const past = [], ahead = [], midnight = Date.parse("2026-12-31T00:00:00+10:30");
for (let t = midnight; t < NOW; t += 1800e3) past.push({ s: String(hourOf(t) / 100), lu: t / 1000 });
for (let t = NOW - 600e3; t < NOW + 6e6; t += 1800e3) ahead.push({ start_time: iso(t), start_time_time: "00:00:00", per_kwh: hourOf(t) / 100, duration: 30 });
const curve = { low: Array(24).fill(10), high: Array(24).fill(20) }, month = { sell: curve, sell_high: curve, buy: curve, buy_high: curve };
const curves = Object.fromEntries("jan feb mar apr may jun jul aug sep oct nov dec".split(" ").map((m) => [m, month]));
const st = (s, a = {}) => ({ state: s, attributes: a });
const hass = { config: { time_zone: "Australia/Adelaide" }, themes: { darkMode: true, themes: {} }, user: { is_admin: true },
  states: { "sensor.pc": st("x", { curves, factory: month }), "sensor.pp": st("x"), "sensor.x": st("1"), "sensor.battman_load_30m_avg": st("1"),
    [P + "5min_current_general_price"]: st("0.2"), [P + "5min_current_feed_in_price"]: st("0.1"),
    [P + "billing_interval_forecasts_general_price"]: st("x", { Forecasts: ahead }),
    [P + "billing_interval_forecasts_feed_in_price"]: st("x", { Forecasts: ahead.map((f) => ({ ...f, per_kwh: -f.per_kwh })) }) },
  callApi: async () => ({ entities: { price_curves: "sensor.pc", price_curves_factory: "sensor.pc", price_curves_update_event: "battman_x", parameters: "sensor.pp", control_script: "sensor.x", high_consumption: "sensor.x" } }),
  callWS: async (m) => { window.asked = m.start_time || window.asked; return { [P + "5min_current_general_price"]: past, [P + "5min_current_feed_in_price"]: past }; },
  callService: async () => {}, connection: { sendMessagePromise: async () => ({}), subscribeEvents: async () => () => {} } };
document.querySelector("home-assistant").hass = hass;
// the card needs a Battman theme: any colour will do here
for (const f of ["battman-pricy.js", "battman-curve-editor.js"])
  for (const v of (await (await fetch("/battmanfiles/" + f)).text()).match(/--battman-[a-z0-9-]+/g) || []) document.documentElement.style.setProperty(v, "#888888");
await import("/battmanfiles/battman-pricy.js");
const el = document.createElement("battman-pricy"); el.setConfig({ type: "custom:battman-pricy" }); el.hass = hass; document.body.append(el); window.el = el;
</script></body></html>`;
  const server = http.createServer((req, res) => {
    const u = req.url.split("?")[0];
    if (u === "/") { res.setHeader("content-type", "text/html"); return res.end(page); }
    const f = path.join(www, u.replace(/^\/battmanfiles\//, ""));
    if (!fs.existsSync(f)) { res.statusCode = 404; return res.end(); }
    res.setHeader("content-type", f.endsWith(".js") ? "text/javascript" : "application/octet-stream");
    res.end(fs.readFileSync(f));
  }).listen(0);
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  const context = await browser.newContext({ timezoneId: process.argv[3] });
  const p = await context.newPage();
  await p.clock.setFixedTime(new Date("2026-12-31T22:10:00+10:30"));
  const errors = []; p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(`http://127.0.0.1:${server.address().port}/`);
  const chart = "Object.values(window.Chart ? Chart.instances : {})[0]";
  let failed = "";
  await p.waitForFunction(`${chart} && ${chart}.data.datasets.some((d) => /^Amber/.test(d.label) && d.data.some((v) => v !== null))`, null, { timeout: 20000 })
    .catch(async () => { failed = await p.evaluate(() => el.shadowRoot.textContent.replace(/\s+/g, " ").slice(-600)); });
  const out = failed ? { failed } : await p.evaluate(`({ device: Intl.DateTimeFormat().resolvedOptions().timeZone, asked: window.asked,
    amber: ${chart}.data.datasets.filter((d) => /^Amber/.test(d.label)).map((d) => d.data),
    month: [...el.shadowRoot.querySelectorAll(".month-tabs .tab.active")].map((x) => x.textContent.trim()) })`);
  console.log(JSON.stringify({ ...out, errors }));
  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
