// Battman House: custom:battman-house. The house picture with live numbers on it: prices, solar,
// home, grid, battery, PV strings, temperature and up to three of your own devices, with flow
// lines that move when power flows. Drawn by itself
// (no button-card, mushroom or card-mod needed).
//
// Every item has its own settings, all optional. The defaults are Sigen's and Amber's entities by
// name; the outside temperature, the battery temperature and the three devices have no default:
// they're drawn once you pick their entity.
//
//   type: custom:battman-house
//   buy:     { show: true, entity: sensor.amber_5min_current_general_price }
//   pc1:     { show: true, label: Study PC, entity: sensor.study_pc_power, suffix: W }
//   house:   { show: true, image: /battmanfiles/images/house.webp }
//   ...
//
// An item whose entity doesn't exist isn't drawn (nothing to show); a picture that doesn't load
// isn't drawn either. The card's editor lists every item. The pictures are Battman's
// (www/images/house*.webp); point house / battery_unit / gateway at your own to change them.
// ---------------------------------------------------------------------------------------------


import { battmanDefine, esc } from "./battman-card-base.js";
import { helpRegister } from "./battman-help-layer.js";

// The items, in the editor's order. ent: { field: default entity } ("" = none). need: the fields that must
// exist for the item to be drawn. noTap: tapping it does nothing. Pictures have at: [top %, left %, width %]
// on the card; the numbers sit in HOUSE_COLUMNS instead.
const HOUSE_ITEMS = [
  { key: "house", title: "House picture", image: "/battmanfiles/images/house.webp", at: [1.1, 0, 100] },
  { key: "battery_unit", title: "Battery picture", image: "/battmanfiles/images/house-battery.webp", at: [1.1, -3.8, 100] },
  { key: "gateway", title: "Gateway picture", image: "/battmanfiles/images/house-gateway.webp", at: [-2.4, 2, 97.7] },
  { key: "temperature", title: "Outside temperature", ent: { entity: "" }, need: ["entity"] },
  { key: "pv2", title: "PV string (top)", label: "PV2", ent: { entity: "sensor.sigen_inverter_pv2_power" }, need: ["entity"] },
  { key: "pv1", title: "PV string (middle)", label: "PV1", ent: { entity: "sensor.sigen_inverter_pv1_power" }, need: ["entity"] },
  { key: "pv3", title: "PV string (bottom)", label: "PV3", ent: { entity: "sensor.sigen_inverter_pv3_power" }, need: ["entity"] },
  { key: "solar", title: "Solar power", label: "SOLAR", ent: { entity: "sensor.sigen_plant_pv_power", entity2: "" }, need: ["entity"] },
  { key: "solar_today", title: "Solar today", ent: { entity: "sensor.sigen_plant_daily_pv_energy", entity2: "" }, need: ["entity"] },
  { key: "countdown", title: "Price countdown", label: "LEFT", noTap: true },
  { key: "sell", title: "Sell price (feed-in)", label: "FIT", ent: { entity: "sensor.amber_5min_current_feed_in_price" }, need: ["entity"] },
  { key: "buy", title: "Buy price", label: "BUY", ent: { entity: "sensor.amber_5min_current_general_price" }, need: ["entity"] },
  { key: "home", title: "Home power", label: "HOME", ent: { entity: "sensor.sigen_plant_consumed_power" }, need: ["entity"] },
  { key: "home_today", title: "Home today", ent: { entity: "sensor.sigen_plant_daily_load_consumption" }, need: ["entity"] },
  { key: "pc1", title: "Device 1", label: "Device 1", suffix: "W", ent: { entity: "" }, need: ["entity"] },
  { key: "pc2", title: "Device 2", label: "Device 2", suffix: "W", ent: { entity: "" }, need: ["entity"] },
  { key: "pc3", title: "Device 3", label: "Device 3", suffix: "W", ent: { entity: "" }, need: ["entity"] },
  { key: "battery_temp", title: "Battery temperature", ent: { entity: "" }, need: ["entity"] },
  { key: "battery", title: "Battery charge", label: "SOC", ent: { entity: "sensor.sigen_plant_battery_state_of_charge", capacity: "sensor.sigen_plant_rated_energy_capacity" }, need: ["entity"] },
  { key: "battery_flow", title: "Battery charging / discharging", ent: { entity: "sensor.sigen_plant_battery_power", soc: "sensor.sigen_plant_battery_state_of_charge", capacity: "sensor.sigen_plant_rated_energy_capacity" }, need: ["entity"] },
  { key: "grid", title: "Grid power", label: "GRID", ent: { import: "sensor.sigen_plant_grid_import_power", export: "sensor.sigen_plant_grid_export_power" }, need: ["import", "export"] },
  { key: "grid_flow", title: "Grid import / export today", ent: { import: "sensor.sigen_plant_grid_import_power", export: "sensor.sigen_plant_grid_export_power", import_today: "sensor.sigen_plant_daily_grid_import_energy", export_today: "sensor.sigen_plant_daily_grid_export_energy" }, need: ["import", "export"], noTap: true },
  { key: "lines", title: "Flow lines", ent: { solar: "sensor.sigen_plant_pv_power", solar2: "", home: "sensor.sigen_plant_consumed_power", battery: "sensor.sigen_plant_battery_power", import: "sensor.sigen_plant_grid_import_power", export: "sensor.sigen_plant_grid_export_power" } },
];
// Where the numbers go. Every item except the pictures and lines sits in exactly one column.
// A column is placed at: [top %, left %, width %]; its items stack top to bottom with a real gap,
// so the spacing follows the text size and a hidden item just closes up.
// right: right-aligned. tight: a small gap, for a "Today:" line that belongs to the value above it.
const HOUSE_COLUMNS = [
  { keys: ["temperature"], at: [0, 2.5, 25.3] },
  { keys: ["pv2", "pv1", "pv3"], at: [9.0, 2.5, 25.3] },
  // at the very top, so SOLAR, LEFT and FIT share one label line (the temperature sits on it too)
  { keys: ["solar", "solar_today"], at: [0, 44.3, 35.4], tight: true },
  // its own column (not with the prices) so the time sits on the sell price's line
  { keys: ["countdown"], at: [0, 60, 20], right: true },
  { keys: ["sell", "buy"], at: [0, 74, 25], right: true },
  { keys: ["home", "home_today"], at: [32.2, 80.5, 19], tight: true },
  { keys: ["pc1", "pc2", "pc3"], at: [60, 2.5, 25.3] },
  { keys: ["battery_temp"], at: [58.9, 27.6, 25.3] },
  // battery and grid: their labels sit in the empty space above, so the value rows stay at 75.6 %
  // (a label is about 3.5 % of the card's height); the card's bottom edge is close below them
  { keys: ["battery", "battery_flow"], at: [72.1, 32, 46] },
  { keys: ["grid", "grid_flow"], at: [72.1, 79.8, 19.5] },
];
const HOUSE_BY_KEY = Object.fromEntries(HOUSE_ITEMS.map((i) => [i.key, i]));
const HOUSE_ENT_LABELS = {
  entity: "Entity", entity2: "Add this sensor too (e.g. a third-party inverter; same unit)", solar2: "Solar power: add this sensor too", capacity: "Battery capacity (kWh)", soc: "Battery charge (%)", import: "Grid import power",
  export: "Grid export power", import_today: "Grid import today", export_today: "Grid export today",
  solar: "Solar power", home: "Home power", battery: "Battery power",
};
const HOUSE_TOP_KEYS = ["type", "theme", "grid_options", "view_layout", "visibility", ...HOUSE_ITEMS.map((i) => i.key)];

// The static lines, and the moving ones: [top %, left %, width %, angle]. A static line with
// centred: true has its middle (not its left edge) at left %.
const HOUSE_STATIC = [
  { at: [35.6, 78.7], w: "1px", h: "17.8%", muted: true },
  // beside the solar numbers, down to the roof line at 22.9 % (moves with the solar column's top)
  { at: [3.3, 45.6], w: "1px", h: "19.6%", muted: true },
  { at: [66.7, 33], w: "2px", h: "26.7%", muted: true },
  // the grid line: down from where the gateway-to-grid line ends (58% + 21% x cos 20° = 77.73%)
  { at: [73.3, 77.73], w: "2px", h: "20.3%", muted: false, centred: true },
];
const HOUSE_FLOWS = {
  pv_sig_01: [22.2, 34.2, 30.9, 90],
  pv_sig_02: [22.4, 33.9, 11.9, 0],
  gw_home: [61.6, 58.2, 22.8, -25],
  sig_gw: [55.6, 39.2, 20.3, 20],
  gw_grid_01: [61.6, 58.2, 6.3, 90],
  gw_grid_02: [67.1, 58, 21, 20],
};

// One item's defaults.
function houseDefaults(item) {
  const out = { show: true };
  if (item.image) out.image = item.image;
  if (item.label !== undefined) out.label = item.label;
  if (item.suffix !== undefined) out.suffix = item.suffix;
  for (const [f, d] of Object.entries(item.ent || {})) out[f] = d;
  return out;
}

function houseConfigProblem(c) {
  const unknown = Object.keys(c).filter((k) => !HOUSE_TOP_KEYS.includes(k));
  if (unknown.length) return `Unknown setting${unknown.length > 1 ? "s" : ""}: ${unknown.join(", ")}.`;
  for (const item of HOUSE_ITEMS) {
    const v = c[item.key];
    if (v === undefined) continue;
    if (!v || typeof v !== "object" || Array.isArray(v)) return `${item.key} must be a set of settings (show, entity, ...).`;
    const allowed = Object.keys(houseDefaults(item));
    const bad = Object.keys(v).filter((k) => !allowed.includes(k));
    if (bad.length) return `${item.key}: unknown setting${bad.length > 1 ? "s" : ""} ${bad.join(", ")} (use ${allowed.join(", ")}).`;
    if ("show" in v && typeof v.show !== "boolean") return `${item.key}: show must be true or false.`;
    for (const [k, x] of Object.entries(v)) if (k !== "show" && typeof x !== "string") return `${item.key}: ${k} must be text.`;
  }
  return "";
}

// A state as a number, or null when it isn't one (unknown, unavailable, missing).
function houseNum(hass, id) {
  const st = id && hass.states[id];
  if (!st) return null;
  const n = parseFloat(st.state);
  return Number.isFinite(n) ? n : null;
}
// Like Jinja's round(): no trailing zeros forced.
const houseRound = (n, d) => String(Number(n.toFixed(d)));
// The grid, like Battman's grid power sensor and the gauges card: whichever side flows over 50 W wins, and
// anything smaller is 0 (so the import/export flicker around zero doesn't show, or flip the flow line).
const HOUSE_GRID_DEADBAND = 0.05;
const houseGrid = (imp, exp) => {
  const i = imp || 0, e = exp || 0;
  return i > HOUSE_GRID_DEADBAND && i >= e ? { dir: "import", kw: i } : e > HOUSE_GRID_DEADBAND && e > i ? { dir: "export", kw: e } : { dir: "", kw: 0 };
};

const HOUSE_CSS = `
  :host { display: block; }
  ha-card { position: relative; border: none; aspect-ratio: 395 / 450; container-type: inline-size; overflow: hidden; }
  /* a column (HOUSE_COLUMNS): placed on the card, its items stack inside it, each as wide as its text */
  .col { position: absolute; box-sizing: border-box; padding: 12px;
         display: flex; flex-direction: column; align-items: flex-start; gap: clamp(5px, 2cqw, 9px); }
  .col.tight { gap: clamp(2px, 1cqw, 4px); }
  .col.right { align-items: flex-end; text-align: right; }
  .it { font-weight: bold; letter-spacing: -0.1px; cursor: pointer;
        font-family: var(--battman-font,var(--primary-font-family,var(--ha-font-family-body,Roboto,sans-serif))); }
  .it.noclick { cursor: default; }
  /* a value and its label hug each other; the column's gap goes between items */
  .p { font-size: clamp(13px, 4.1cqw, 17px); line-height: 1.15; white-space: nowrap; }
  .s { font-size: clamp(11px, 3.6cqw, 15px); line-height: 1.1; white-space: nowrap; }
  .small { font-size: clamp(10px, 3.1cqw, 13px); line-height: 1.3; white-space: pre; }
  .blend { color: #fff; mix-blend-mode: difference; }
  .muted { color: var(--battman-text-muted, var(--secondary-text-color)); }
  img.pic { position: absolute; display: block; height: auto; pointer-events: none; }
  .bar { position: absolute; }
  .ln { position: absolute; height: 2px; background: #fff; opacity: .6; overflow: hidden; transform-origin: left center; pointer-events: none; }
  .ln::before { content: ""; position: absolute; top: 0; width: 60%; height: 2px; border-radius: 1px; opacity: 0;
                background: linear-gradient(to right, rgba(0,123,255,0) 0%, rgba(0,123,255,.4) 40%, rgba(0,123,255,1) 100%); }
  .ln.fwd::before { opacity: 1; animation: house-fwd 2s ease-in-out infinite var(--delay, 0s); }
  .ln.rev::before { opacity: 1; transform: scaleX(-1); animation: house-rev 2s ease-in-out infinite var(--delay, 0s); }
  @keyframes house-fwd { 0% { left: -50%; } 100% { left: 100%; } }
  @keyframes house-rev { 0% { left: 100%; } 100% { left: -50%; } }
`;

class BattmanHouseCard extends HTMLElement {
  static getStubConfig() {
    return {};
  }

  static getConfigElement() {
    return document.createElement("battman-house-editor");
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }

  // the "?" help on the Power view (battman-help-layer.js)
  connectedCallback() {
    if (!this._unhelp) this._unhelp = helpRegister("power.house", () => this);
  }

  disconnectedCallback() {
    if (this._unhelp) { this._unhelp(); this._unhelp = null; }
  }

  setConfig(config) {
    const problem = houseConfigProblem(config);
    if (problem) throw new Error(`Battman House: ${problem}`);
    this._config = config;
    this._built = false;
    this._draw();
  }

  set hass(hass) {
    this._hass = hass;
    this._draw();
  }

  // Each item's settings in force: its defaults, then the card's.
  _settings() {
    const out = {};
    for (const item of HOUSE_ITEMS) out[item.key] = { ...houseDefaults(item), ...(this._config[item.key] || {}) };
    return out;
  }

  _draw() {
    if (!this._config || !this._hass) return;
    if (!this._built) this._build();
    this._update();
  }

  // The parts that don't change with states: pictures, lines, the columns and boxes the numbers go in.
  _build() {
    const s = (this._s = this._settings());
    const pos = (a) => `top:${a[0]}%;left:${a[1]}%;width:${a[2]}%`;
    let html = `<style>${HOUSE_CSS}</style><ha-card>`;
    for (const k of ["house", "battery_unit", "gateway"]) {
      if (s[k].show && s[k].image) html += `<img class="pic" data-k="${k}" alt="" style="${pos(HOUSE_BY_KEY[k].at)}">`;
    }
    if (s.lines.show) {
      for (const b of HOUSE_STATIC) {
        html += `<div class="bar" style="top:${b.at[0]}%;left:${b.at[1]}%;${b.centred ? "transform:translateX(-50%);" : ""}width:${b.w};height:${b.h};background:${b.muted ? "var(--battman-text-muted, var(--secondary-text-color))" : "rgba(255,255,255,0.35)"}"></div>`;
      }
      for (const [k, f] of Object.entries(HOUSE_FLOWS)) {
        html += `<div class="ln" data-flow="${k}" style="top:${f[0]}%;left:${f[1]}%;width:${f[2]}%;transform:rotate(${f[3]}deg)"></div>`;
      }
    }
    // the number boxes, column by column (each hidden until _update fills it)
    for (const col of HOUSE_COLUMNS) {
      html += `<div class="col${col.right ? " right" : ""}${col.tight ? " tight" : ""}" style="${pos(col.at)}">`;
      for (const k of col.keys) {
        html += `<div class="it${HOUSE_BY_KEY[k].noTap ? " noclick" : ""}" data-item="${k}" style="display:none"></div>`;
      }
      html += `</div>`;
    }
    html += `</ha-card>`;
    this.shadowRoot.innerHTML = html;
    for (const img of this.shadowRoot.querySelectorAll("img.pic")) {
      img.addEventListener("error", () => { img.style.display = "none"; });   // no picture there: draw nothing
      img.src = s[img.dataset.k].image;
    }
    for (const el of this.shadowRoot.querySelectorAll(".it")) el.addEventListener("click", () => this._tap(el.dataset.item));
    this._els = Object.fromEntries([...this.shadowRoot.querySelectorAll(".it")].map((e) => [e.dataset.item, e]));
    this._flows = Object.fromEntries([...this.shadowRoot.querySelectorAll(".ln")].map((e) => [e.dataset.flow, e]));
    this._last = {};
    this._built = true;
  }

  _tap(key) {
    if (HOUSE_BY_KEY[key].noTap) return;
    if (key === "grid") {
      history.pushState(null, "", "/energy");
      window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
      return;
    }
    const st = this._s[key];
    const id = st && (st.entity || st.import);
    if (!id) return;
    this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: id }, bubbles: true, composed: true }));
  }

  _update() {
    const hass = this._hass;
    const s = this._s;
    const has = (id) => !!(id && hass.states[id]);
    const num = (id) => houseNum(hass, id);
    for (const item of HOUSE_ITEMS) {
      const el = this._els[item.key];
      if (!el) continue;
      const st = s[item.key];
      const shown = st.show && (item.need || []).every((f) => has(st[f]));
      const html = shown ? this._html(item.key, st, num, has) : null;
      if (html === null) {
        el.style.display = "none";
        this._last[item.key] = null;
        continue;
      }
      el.style.display = "";
      if (this._last[item.key] !== html) { el.innerHTML = html; this._last[item.key] = html; }
    }
    if (s.lines.show) this._lines(s.lines, num);
  }

  // One item's contents (HTML), or null for nothing to show.
  _html(key, st, num, has) {
    // a value with its label on top (no label: just the value). Every label is the theme's muted
    // text colour; pc: the value's class, colour: the value's theme colour (instead of pc)
    const two = (p, sec, pc = "blend", colour = "") =>
      `${sec ? `<div class="s muted">${esc(sec)}</div>` : ""}<div class="p ${pc}"${colour ? ` style="color:var(--battman-${colour})"` : ""}>${p}</div>`;
    // Solar power / Solar today can add a second sensor (a third-party inverter) to the first
    const sum2 = () => { const a = num(st.entity), b = st.entity2 ? num(st.entity2) : null; return a === null && b === null ? null : (a || 0) + (b || 0); };
    const v = key === "solar" || key === "solar_today" ? sum2() : num(st.entity);
    const dash = "-";
    switch (key) {
      case "buy": {
        const c = v === null ? "muted" : v < 0 ? "purple" : v <= 0.08 ? "green" : v <= 0.25 ? "yellow" : "darkred";
        return two(v === null ? dash : `${houseRound(v * 100, 1)}c`, st.label, "", c);
      }
      case "sell": {
        const c = v === null ? "muted" : v < 0 ? "darkred" : v < 0.05 ? "orange" : v < 0.15 ? "yellow" : v < 0.25 ? "green" : "purple";
        return two(v === null ? dash : `${houseRound(v * 100, 1)}c`, st.label, "", c);
      }
      case "countdown":
        // label over the time, like FIT over the sell price beside it, so both rows line up
        return `<div class="s muted" style="text-transform:uppercase">${esc(st.label)}</div>
          <div class="p" style="color:var(--battman-text-bright,var(--primary-text-color));text-shadow:0 1px 2px rgba(0,0,0,.6)"><battman-countdown></battman-countdown></div>`;
      case "solar":
        return two(`${v !== null && v > 0 ? houseRound(v, 2) : 0} kW`, st.label);
      case "home":
        return two(`${v === null ? dash : houseRound(v, 1)} kW`, st.label);
      case "solar_today":
      case "home_today":
        return `<div class="small blend">Today:\n${v === null ? dash : houseRound(v, 2)} kWh</div>`;
      case "temperature": {
        const e = this._hass.states[st.entity];
        const t = st.entity.startsWith("weather.") ? e.attributes.temperature : e.state;
        const n = parseFloat(t);
        const unit = st.entity.startsWith("weather.") ? (e.attributes.temperature_unit || "°C") : (e.attributes.unit_of_measurement || "");
        return two(Number.isFinite(n) ? `${t}${unit}` : "unavailable", "");
      }
      case "pv1":
      case "pv2":
      case "pv3": {
        if (v === null) return two(dash, st.label);
        // the plant's solar power, split by each string's share
        const plant = num(this._s.solar.entity) || 0;
        const tot = ["pv1", "pv2", "pv3"].reduce((a, k) => a + (num(this._s[k].entity) || 0), 0);
        return two(`${houseRound(tot > 0 ? (plant * v) / tot : 0, 2)} kW`, st.label);
      }
      case "pc1":
      case "pc2":
      case "pc3":
        return two(v === null ? dash : `${houseRound(v, 3)}${st.suffix ? " " + esc(st.suffix) : ""}`, st.label);
      case "battery_temp":
        return `<div class="s" style="color:var(--battman-green);transform:rotate(22deg);transform-origin:left center;white-space:nowrap">${v === null ? dash : houseRound(v, 1) + " °C"}</div>`;
      case "battery": {
        if (v === null) return two(dash, st.label);
        const cap = num(st.capacity);
        return two(`${houseRound(v, 1)}%${cap !== null ? ` | ${houseRound((v * cap) / 100, 2)} kWh` : ""}`, st.label);
      }
      case "battery_flow": {
        if (v === null) return null;
        const soc = num(st.soc);
        const cap = num(st.capacity);
        const p = Number(v.toFixed(1));
        const rate = cap ? ` | ${houseRound((Math.abs(p) / cap) * 100, 1)}%/h` : "";
        const top = p > 0 ? `Chg ${houseRound(p, 1)} kW${rate}` : p < 0 ? `Dischg ${houseRound(Math.abs(p), 1)} kW${rate}` : "Floating";
        const colour = v > 0.1 ? "green" : v < -0.1 ? "darkred" : "yellow";
        let lines = "";
        if (soc !== null && cap) {
          // hours -> "9h 5m"; round to whole minutes FIRST so 9.995h shows "10h 0m", not "9h 60m"
          const hm = (h) => {
            const mins = Math.round(h * 60);
            return `${Math.floor(mins / 60)}h ${mins % 60}m`;
          };
          const t = v > 0 ? `${hm((cap - (soc / 100) * cap) / v)} to full` : v < 0 ? `${hm(((soc / 100) * cap) / Math.abs(v))} to empty` : "—";
          lines = `${t}\n${soc >= 100 ? "Full" : `${houseRound(((100 - soc) / 100) * cap, 1)} kWh to full`}`;
        }
        return `<div class="p" style="font-size:clamp(11px,3.3cqw,14px);color:var(--battman-${colour});overflow:hidden;text-overflow:ellipsis">${top}</div>`
          + (lines ? `<div class="small muted">${lines}</div>` : "");
      }
      case "grid": {
        const g = houseGrid(num(st.import), num(st.export));
        const t = g.dir === "import" ? houseRound(g.kw, 2) : g.dir === "export" ? houseRound(-g.kw, 2) : "0";
        return two(`${t} kW`, st.label);
      }
      case "grid_flow": {
        const g = houseGrid(num(st.import), num(st.export));
        const word = g.dir === "import" ? "Import" : g.dir === "export" ? "Export" : "";
        const colour = g.dir === "import" ? "var(--battman-darkred)" : g.dir === "export" ? "var(--battman-green)" : "var(--battman-text-muted)";
        const todayId = g.dir === "import" ? st.import_today : g.dir === "export" ? st.export_today : "";
        const today = todayId && has(todayId) ? num(todayId) : null;
        const sec = word ? (today !== null ? `Today:\n${houseRound(today, 2)} kWh` : "") : "—";
        return `<div class="p" style="font-size:clamp(12px,3.8cqw,16px);color:${colour}">${word || " "}</div>`
          + (sec ? `<div class="small muted">${sec}</div>` : "");
      }
    }
    return null;
  }

  // The moving lines: which way power flows now (each line only when its entities exist).
  _lines(st, num) {
    const pvA = num(st.solar), pvB = st.solar2 ? num(st.solar2) : null;
    const pv = pvA === null && pvB === null ? null : (pvA || 0) + (pvB || 0);
    const home = num(st.home);
    const batt = num(st.battery);
    const imp = num(st.import);
    const exp = num(st.export);
    const set = (k, dir, delay) => {
      const el = this._flows[k];
      if (!el) return;
      const cls = `ln${dir ? " " + dir : ""}`;
      if (el.className !== cls) el.className = cls;
      el.style.setProperty("--delay", delay || "0s");
    };
    const solarOn = pv !== null && pv > 0;
    set("pv_sig_01", solarOn ? "fwd" : "", "1.6s");
    set("pv_sig_02", solarOn ? "rev" : "", "0s");
    set("gw_home", home !== null && home > 0 ? "fwd" : "", "2.6s");
    const fwd = (batt !== null && batt < 0) || solarOn;
    const flow = (batt !== null && batt !== 0) || (pv !== null && pv !== 0);
    set("sig_gw", flow ? (fwd ? "fwd" : "rev") : "", fwd ? "1.3s" : "0s");
    const g = houseGrid(imp, exp);
    const gridDir = g.dir === "export" ? "fwd" : g.dir === "import" ? "rev" : "";
    set("gw_grid_01", gridDir, gridDir === "rev" ? "1.3s" : "0s");
    set("gw_grid_02", gridDir, gridDir === "fwd" ? "1.3s" : "0s");
  }

  getCardSize() {
    return 9;
  }

  getGridOptions() {
    return { columns: 12, rows: "auto", min_columns: 6 };
  }
}
battmanDefine("battman-house", BattmanHouseCard);

// The editor: one fold-out per item (show, entity, and label / suffix / picture where it has them).
class BattmanHouseEditor extends HTMLElement {
  setConfig(config) {
    this._config = config;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._form) this._render();
    if (this._form) this._form.hass = hass;
  }

  _schema() {
    return HOUSE_ITEMS.map((item) => {
      const fields = [{ name: "show", selector: { boolean: {} } }];
      if (item.image) fields.push({ name: "image", selector: { text: {} } });
      if (item.label !== undefined) fields.push({ name: "label", selector: { text: {} } });
      for (const f of Object.keys(item.ent || {})) {
        fields.push({ name: f, selector: f === "entity" && item.key === "temperature" ? { entity: { domain: ["weather", "sensor"] } } : { entity: {} } });
      }
      if (item.suffix !== undefined) fields.push({ name: "suffix", selector: { text: {} } });
      return { type: "expandable", name: item.key, title: item.title, schema: fields };
    });
  }

  _render() {
    if (!this._hass || !this._config) return;
    if (!this._form) {
      this.innerHTML = `<p style="color:var(--secondary-text-color);font-size:13px;margin:0 0 12px">Each item can be
        turned off, or pointed at your own entity. An item whose entity doesn't exist isn't shown.</p><div class="form"></div>`;
      this._form = document.createElement("ha-form");
      this._form.computeLabel = (sch) => ({ show: "Show", image: "Picture (e.g. /local/house.png)", label: "Text", suffix: "After the value (e.g. W)" }[sch.name] || HOUSE_ENT_LABELS[sch.name] || sch.name);
      this._form.addEventListener("value-changed", (ev) => {
        ev.stopPropagation();
        const config = this._fromForm(ev.detail.value);
        this._config = config;
        this._form.data = this._toForm(config);
        this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
      });
      this.querySelector(".form").append(this._form);
      this._form.schema = this._schema();
    }
    this._form.hass = this._hass;
    this._form.data = this._toForm(this._config);
  }

  _toForm(config) {
    const data = {};
    for (const item of HOUSE_ITEMS) data[item.key] = { ...houseDefaults(item), ...(config[item.key] || {}) };
    return data;
  }

  // Only what differs from the defaults goes in the YAML (so new defaults in a release still follow through).
  _fromForm(data) {
    const out = {};
    for (const [k, v] of Object.entries(this._config)) if (!HOUSE_BY_KEY[k]) out[k] = v;
    out.type = "custom:battman-house";
    for (const item of HOUSE_ITEMS) {
      const d = houseDefaults(item);
      const diff = {};
      for (const [k, v] of Object.entries(data[item.key] || {})) {
        const val = v === undefined || v === null ? (k === "show" ? false : "") : v;
        if (val !== d[k]) diff[k] = val;
      }
      if (Object.keys(diff).length) out[item.key] = diff;
    }
    return out;
  }
}
battmanDefine("battman-house-editor", BattmanHouseEditor);

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === "battman-house")) {
  window.customCards.push({
    type: "battman-house", name: "Battman House", preview: true,
    documentationURL: "https://github.com/AJErazzor/battman/blob/main/docs/cards.md#battman-house",
    description: "The house picture with live prices, solar, home, grid and battery, and flow lines. Every item can be turned off or pointed at your own entity.",
  });
}
