// Battman House: custom:battman-house. The house picture with live numbers on it: prices, solar,
// home, grid, battery, PV strings, temperatures and up to three of your own devices, with flow
// lines that move when power flows. Drawn by itself
// (no button-card, mushroom or card-mod needed).
//
// The numbers sit in glass boxes laid out in three columns of the same width:
//
//   PV strings         SOLAR           devices
//   temperatures                       HOME
//   LEFT / FIT / BUY   SOC             GRID
//
// Every item has its own settings, all optional. The defaults are Sigen's and Amber's entities by
// name; the temperatures and the three devices have no default: they're drawn once you pick their
// entity.
//
//   type: custom:battman-house
//   buy:        { show: true, entity: sensor.amber_5min_current_general_price }
//   pc1:        { show: true, label: Study PC, entity: sensor.study_pc_power, suffix: W }
//   sigen_temp: { entity: sensor.a, entity2: sensor.b, mode: highest }
//   house:      { show: true, image: /battmanfiles/images/house.webp }
//   ...
//
// An item whose entity doesn't exist isn't drawn (nothing to show), and a box with nothing in it
// isn't drawn either; a picture that doesn't load isn't drawn. The card's editor lists every item.
// The pictures are Battman's (www/images/house*.webp); point house / battery_unit / gateway at your
// own to change them.
// ---------------------------------------------------------------------------------------------


import { battmanDefine, esc } from "./battman-card-base.js";
import { helpRegister } from "./battman-help-layer.js";

// The items, in the editor's order. ent: { field: default entity } ("" = none). need: the fields that must
// exist for the item to be drawn. noTap: tapping it does nothing. entLabels: the editor's names for this
// item's entity fields (instead of HOUSE_ENT_LABELS). Pictures have at: [top %, left %, width %] on the card;
// the numbers sit in HOUSE_BOXES instead.
const HOUSE_ITEMS = [
  { key: "house", title: "House picture", image: "/battmanfiles/images/house.webp", at: [1.1, 0, 100] },
  { key: "battery_unit", title: "Battery picture", image: "/battmanfiles/images/house-battery.webp", at: [1.1, -3.8, 100] },
  { key: "gateway", title: "Gateway picture", image: "/battmanfiles/images/house-gateway.webp", at: [-2.4, 2, 97.7] },
  { key: "temperature", title: "Outside temperature", label: "Outside", ent: { entity: "" }, need: ["entity"] },
  { key: "temp2", title: "Second temperature", label: "Inside", ent: { entity: "" }, need: ["entity"] },
  // one number from up to three sensors: the hottest, or their average
  { key: "sigen_temp", title: "Sigen temperature", label: "Sigen", mode: "highest", ent: { entity: "", entity2: "", entity3: "" }, need: ["entity"], entLabels: { entity: "Sensor (e.g. battery cell temperature)", entity2: "And this sensor (e.g. inverter temperature)", entity3: "And this sensor" } },
  { key: "battery_temp", title: "Battery temperature", ent: { entity: "" }, label: "Battery", need: ["entity"] },
  { key: "pv2", title: "PV string (top)", label: "PV2", ent: { entity: "sensor.sigen_inverter_pv2_power" }, need: ["entity"] },
  { key: "pv1", title: "PV string (middle)", label: "PV1", ent: { entity: "sensor.sigen_inverter_pv1_power" }, need: ["entity"] },
  { key: "pv3", title: "PV string (bottom)", label: "PV3", ent: { entity: "sensor.sigen_inverter_pv3_power" }, need: ["entity"] },
  { key: "solar", title: "Solar power", label: "SOLAR", ent: { entity: "sensor.sigen_plant_pv_power", entity2: "" }, need: ["entity"] },
  { key: "solar_today", title: "Solar today", ent: { entity: "sensor.sigen_plant_daily_pv_energy", entity2: "" }, need: ["entity"] },
  // the next sunset by day, the next sunrise after dark (HA's sun)
  { key: "sun", title: "Next sunset / sunrise", ent: { entity: "sun.sun" }, need: ["entity"] },
  { key: "countdown", title: "Price countdown", label: "LEFT", noTap: true },
  { key: "sell", title: "Sell price (feed-in)", label: "FIT", ent: { entity: "sensor.amber_5min_current_feed_in_price" }, need: ["entity"] },
  { key: "buy", title: "Buy price", label: "BUY", ent: { entity: "sensor.amber_5min_current_general_price" }, need: ["entity"] },
  { key: "home", title: "Home power", label: "HOME", ent: { entity: "sensor.sigen_plant_consumed_power" }, need: ["entity"] },
  { key: "home_today", title: "Home today", ent: { entity: "sensor.sigen_plant_daily_load_consumption" }, need: ["entity"] },
  { key: "pc1", title: "Device 1", label: "Device 1", suffix: "W", ent: { entity: "" }, need: ["entity"] },
  { key: "pc2", title: "Device 2", label: "Device 2", suffix: "W", ent: { entity: "" }, need: ["entity"] },
  { key: "pc3", title: "Device 3", label: "Device 3", suffix: "W", ent: { entity: "" }, need: ["entity"] },
  { key: "battery", title: "Battery charge", label: "SOC", ent: { entity: "sensor.sigen_plant_battery_state_of_charge", capacity: "sensor.sigen_plant_rated_energy_capacity" }, need: ["entity"] },
  { key: "battery_flow", title: "Battery charging / discharging", ent: { entity: "sensor.sigen_plant_battery_power", soc: "sensor.sigen_plant_battery_state_of_charge", capacity: "sensor.sigen_plant_rated_energy_capacity" }, need: ["entity"] },
  { key: "grid", title: "Grid power", label: "GRID", ent: { import: "sensor.sigen_plant_grid_import_power", export: "sensor.sigen_plant_grid_export_power" }, need: ["import", "export"] },
  { key: "grid_flow", title: "Grid import / export today", ent: { import: "sensor.sigen_plant_grid_import_power", export: "sensor.sigen_plant_grid_export_power", import_today: "sensor.sigen_plant_daily_grid_import_energy", export_today: "sensor.sigen_plant_daily_grid_export_energy" }, need: ["import", "export"], noTap: true },
  { key: "lines", title: "Flow lines", ent: { solar: "sensor.sigen_plant_pv_power", solar2: "", home: "sensor.sigen_plant_consumed_power", battery: "sensor.sigen_plant_battery_power", import: "sensor.sigen_plant_grid_import_power", export: "sensor.sigen_plant_grid_export_power" } },
];
const HOUSE_BY_KEY = Object.fromEntries(HOUSE_ITEMS.map((i) => [i.key, i]));
const HOUSE_MODES = ["highest", "average"];

// The glass boxes the numbers go in. Three columns, all one width (% of the card):
// 1.5 % at each edge of the card and 1.5 % between the boxes, so the boxes are as wide as they can be.
const HOUSE_BOX_W = 31.33;
const HOUSE_COL = { left: 1.5, mid: 34.33, right: 67.17 };
// kind: head = first item is a heading (label left, value right) and the rest are lines under it;
//       rows = one row per item (name left, value right; a long name wraps), spread down the box;
//       prices = LEFT over its time, beside FIT over BUY.
// at: top % or bottom % of the card. Every key sits in exactly one box.
// The top row's boxes are all three lines, so the row is short and even and the house shows under it.
const HOUSE_BOXES = [
  { id: "strings", kind: "rows", col: "left", top: 2.5, keys: ["pv2", "pv1", "pv3"] },
  { id: "solar", kind: "head", col: "mid", top: 2.5, keys: ["solar", "solar_today", "sun"] },
  { id: "pcs", kind: "rows", col: "right", top: 2.5, keys: ["pc1", "pc2", "pc3"] },
  { id: "temps", kind: "rows", col: "left", top: 27, keys: ["temperature", "temp2", "sigen_temp", "battery_temp"] },
  { id: "home", kind: "head", col: "right", top: 27, keys: ["home", "home_today"] },
  { id: "prices", kind: "prices", col: "left", bottom: 3.5, keys: ["countdown", "sell", "buy"] },
  { id: "soc", kind: "head", col: "mid", bottom: 3.5, keys: ["battery", "battery_flow"] },
  { id: "grid", kind: "head", col: "right", bottom: 3.5, keys: ["grid", "grid_flow"] },
];
// Boxes that share a height (the tallest wins), so rows of boxes line up: the top row, and the bottom row.
// The temperatures box and HOME are each their own height.
const HOUSE_SAME_HEIGHT = [["strings", "solar", "pcs"], ["prices", "soc", "grid"]];
// The key numbers (SOLAR, SOC, GRID, and FIT / BUY in the prices box): they grow first, as big as their box
// lets them, and every other number stays a step smaller (HOUSE_OTHER_STEP of the smallest key number).
const HOUSE_KEY_BOXES = ["solar", "soc", "grid", "prices"];
const HOUSE_GROW_MAX = 1.25;      // the most a number grows (1.25 = a quarter bigger than its normal size)
const HOUSE_OTHER_STEP = 0.85;
const HOUSE_ROW_GAP = 6;
// A row's name (PV2, Malachy PC, Outside) stays on one line: its number shrinks first, down to this much of
// its normal size; only a name that still doesn't fit wraps.
const HOUSE_ROW_MIN = 0.8;
// The devices' numbers keep room for this many digits ("555 W"), so the box doesn't change as the reading
// goes from 99 W to 124 W: the size is the same for any reading up to 999.
const HOUSE_DEVICE_DIGITS = 3;          // px kept clear between a growing box and the row of boxes above / below it

// The flow lines, as points on the picture: [left %, top %]. Where a line meets a box, the box's edge
// is used (the box moves with its text).
const HOUSE_PT = {
  gateway: [58.2, 61.6],          // where the battery, home and grid lines meet
  battery_top: [38.5, 49.8],      // the solar line goes into the battery's top
  solar_x: 44,                    // the solar line drops through the middle of the panels
  solar_knee: 45,                 // ...down to here, then bends into the battery's top
  battery_out: [39.2, 55.6],      // the battery's side, towards the gateway
  battery_foot: [33.3, 66.7],     // the SOC box's pin points here
  home_x: 79,                     // the home line ends on the HOME box's bottom, here
  grid_knee: [58.2, 67.1],        // the grid line goes down from the gateway, then across
  grid_x: 75.5,                   // ...to the GRID box's top, here
};

const HOUSE_BOX_OF = Object.fromEntries(HOUSE_BOXES.flatMap((b) => b.keys.map((k) => [k, b])));
const HOUSE_ENT_LABELS = {
  entity: "Entity", entity2: "Add this sensor too (e.g. a third-party inverter; same unit)", solar2: "Solar power: add this sensor too", capacity: "Battery capacity (kWh)", soc: "Battery charge (%)", import: "Grid import power",
  export: "Grid export power", import_today: "Grid import today", export_today: "Grid export today",
  solar: "Solar power", home: "Home power", battery: "Battery power",
};
const HOUSE_TOP_KEYS = ["type", "theme", "grid_options", "view_layout", "visibility", ...HOUSE_ITEMS.map((i) => i.key)];

// One item's defaults.
function houseDefaults(item) {
  const out = { show: true };
  if (item.image) out.image = item.image;
  if (item.label !== undefined) out.label = item.label;
  if (item.suffix !== undefined) out.suffix = item.suffix;
  if (item.mode !== undefined) out.mode = item.mode;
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
    if ("mode" in v && !HOUSE_MODES.includes(v.mode)) return `${item.key}: mode must be ${HOUSE_MODES.join(" or ")}.`;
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
// Cents an hour ("31c/h"); a dollar or more as dollars ("$5.42/h").
const houseMoney = (c) => (Math.abs(c) >= 100 ? `$${(c / 100).toFixed(2)}` : `${Math.round(c)}c`) + "/h";
// Hours as "9h 5m": round to whole minutes FIRST so 9.995h shows "10h 0m", not "9h 60m".
const houseHm = (h) => {
  const mins = Math.round(h * 60);
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
};

// Text sizes, set per box by _layout: --ls a heading's label, --hs the heading (label and value), --vs the
// numbers (grow to fill the box), --fs the coloured flow word, --ss the small lines.
const HOUSE_CSS = `
  :host { display: block; }
  ha-card { position: relative; border: none; aspect-ratio: 395 / 450; container-type: inline-size; overflow: hidden;
            --ls: 1; --hs: 1; --vs: 1; --fs: 1; --ss: 1; }
  img.pic { position: absolute; display: block; height: auto; pointer-events: none; }
  svg.flows { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: hidden; }
  /* a glass box: the card's own surface, see-through, with one outline in the box's flow colour (--bc) */
  /* (25 % of the card's colour: mostly see-through, so the house shows behind the numbers) */
  .box { position: absolute; box-sizing: border-box; width: ${HOUSE_BOX_W}%; padding: 6px; border-radius: 9px;
         display: flex; flex-direction: column; justify-content: space-between; gap: 1px; overflow: hidden;
         background: color-mix(in srgb, var(--battman-surface-card, var(--ha-card-background, var(--card-background-color, #1c1c1c))) 25%, transparent);
         border: 1.2px solid color-mix(in srgb, var(--bc, var(--battman-text-muted, #888)) var(--bo, 45%), transparent); }
  .box[hidden] { display: none !important; }
  /* every box: its first line at the top (level with the boxes beside it), its last line at the bottom, the
     lines between spread evenly. A heading box's items are laid out line by line for that (the heading
     itself stays one row: label left, value right). */
  .box.k-head > .it:not(.head) { display: contents; }
  /* SOC and GRID keep room for their longest content (heading, the coloured word, three small lines) plus a
     little, so the bottom row doesn't jump when a line comes or goes (full battery, grid idle) */
  [data-box="soc"], [data-box="grid"] {
    min-height: calc(clamp(13px, 4.1cqw, 17px) * 1.15 + clamp(11px, 3.8cqw, 15px) * 1.2 + 3 * clamp(10px, 3.1cqw, 13px) * 1.22 + 4px + 12px + 2.4px + 1px); }
  .box.k-prices { display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto auto; column-gap: 8px; row-gap: 4px; align-content: space-between; }
  .it { font-weight: bold; letter-spacing: -0.1px; cursor: pointer;
        font-family: var(--battman-font,var(--primary-font-family,var(--ha-font-family-body,Roboto,sans-serif))); }
  .it.noclick { cursor: default; }
  .it[hidden] { display: none !important; }
  .p { font-size: calc(clamp(13px, 4.1cqw, 17px) * var(--hs) * var(--vs)); line-height: 1.15; white-space: nowrap; }
  .s { font-size: calc(clamp(11px, 3.6cqw, 15px) * var(--hs) * var(--ls)); line-height: 1.1; white-space: nowrap; }
  /* a unit (kW, kWh, %/h, °C, W): smaller than its number. Every number's unit is one size (13px on a
     phone-size card), however big the number grew; in the small lines and the coloured word, 70 % of the line */
  .u { font-size: 0.7em; margin-left: 0.12em; }
  .p .u { font-size: clamp(10px, 3.33cqw, 13px); }
  .text { color: var(--primary-text-color); }
  .muted { color: var(--battman-text-muted, var(--secondary-text-color)); }
  /* while power flows through a box, its labels take the box's flow colour (SOLAR and the strings amber,
     HOME blue, SOC green / orange, GRID red / green): brighter than the grey, and tied to the box's line.
     The temperatures, devices and prices have no flow, so their labels stay grey. */
  .box[data-colour]:not([data-colour=""]) .head > .s, .box[data-colour]:not([data-colour=""]) .row .s { color: var(--bc); }
  /* a heading: its label on the left, its value on the right */
  .head { display: flex; justify-content: space-between; align-items: baseline; column-gap: 8px; }
  .head > div { flex: 0 0 auto; }
  /* the coloured word under a heading (Chg 2.1 kW, Import), and the small lines under that */
  .flow { font-size: calc(clamp(11px, 3.8cqw, 15px) * var(--fs)); line-height: 1.2; white-space: nowrap; }
  .sl { font-size: calc(clamp(10px, 3.1cqw, 13px) * var(--ss)); line-height: 1.22; white-space: nowrap; }
  /* a row: name left (on one line if the number can shrink enough; wraps only if not), value right */
  .row { display: flex; justify-content: space-between; align-items: baseline; column-gap: 4px; }
  .row .s { flex: 1 1 auto; min-width: min-content; white-space: normal; font-size: clamp(10px, 3.1cqw, 13px); line-height: 1.2; }
  .row .p { flex: 0 0 auto; margin-left: auto; font-size: calc(clamp(11px, 3.6cqw, 15px) * var(--vs)); }
  /* a number that keeps room for its widest reading: the number and an invisible "555 W" share one grid
     cell, so the cell is as wide as the wider of the two (right-aligned) */
  .p.worst { display: grid; justify-items: end; }
  .p.worst > span:not(.u) { grid-area: 1 / 1; }
  .p.worst > .ghost { visibility: hidden; }
  /* the prices box: LEFT over its time, beside FIT over BUY (right-aligned) */
  .k-prices .it { display: flex; flex-direction: column; gap: 1px; }
  .k-prices [data-item="countdown"] { grid-column: 1; grid-row: 1; }
  .k-prices [data-item="sell"] { grid-column: 2; grid-row: 1; align-items: flex-end; text-align: right; }
  .k-prices [data-item="buy"] { grid-column: 2; grid-row: 2; align-items: flex-end; text-align: right; }
  /* the dot where a line meets a box, pulsing */
  .dot { transform-box: fill-box; transform-origin: center; animation: house-pulse 2.4s ease-in-out infinite; }
  @keyframes house-pulse { 0%, 100% { transform: scale(0.5); opacity: 0.45; } 50% { transform: scale(1.4); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .dot { animation: none; opacity: 0.3; } }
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

  // the "?" help on the Power view (battman-help-layer.js); the boxes re-fit when the card changes size
  connectedCallback() {
    if (!this._unhelp) this._unhelp = helpRegister("power.house", () => this);
    if (this._card && this._resize) this._resize.observe(this._card);
  }

  disconnectedCallback() {
    if (this._unhelp) { this._unhelp(); this._unhelp = null; }
    if (this._resize) this._resize.disconnect();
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

  // The parts that don't change with states: pictures, the lines' layer, the boxes the numbers go in.
  _build() {
    const s = (this._s = this._settings());
    const pos = (a) => `top:${a[0]}%;left:${a[1]}%;width:${a[2]}%`;
    let html = `<style>${HOUSE_CSS}</style><ha-card>`;
    for (const k of ["house", "battery_unit", "gateway"]) {
      if (s[k].show && s[k].image) html += `<img class="pic" data-k="${k}" alt="" style="${pos(HOUSE_BY_KEY[k].at)}">`;
    }
    // the flow lines go under the boxes
    html += `<svg class="flows" xmlns="http://www.w3.org/2000/svg"></svg>`;
    for (const box of HOUSE_BOXES) {
      const place = `left:${HOUSE_COL[box.col]}%;${box.top !== undefined ? `top:${box.top}%` : `bottom:${box.bottom}%`}`;
      html += `<div class="box k-${box.kind}" data-box="${box.id}" style="${place}" hidden>`;
      box.keys.forEach((k, i) => {
        const cls = box.kind === "rows" ? " row" : box.kind === "head" && i === 0 ? " head" : "";
        html += `<div class="it${cls}${HOUSE_BY_KEY[k].noTap ? " noclick" : ""}" data-item="${k}" hidden></div>`;
      });
      html += `</div>`;
    }
    html += `</ha-card>`;
    this.shadowRoot.innerHTML = html;
    for (const img of this.shadowRoot.querySelectorAll("img.pic")) {
      img.addEventListener("error", () => { img.style.display = "none"; });   // no picture there: draw nothing
      img.src = s[img.dataset.k].image;
    }
    for (const el of this.shadowRoot.querySelectorAll(".it")) el.addEventListener("click", () => this._tap(el.dataset.item));
    this._card = this.shadowRoot.querySelector("ha-card");
    this._svg = this.shadowRoot.querySelector("svg.flows");
    this._els = Object.fromEntries([...this.shadowRoot.querySelectorAll(".it")].map((e) => [e.dataset.item, e]));
    this._boxes = Object.fromEntries([...this.shadowRoot.querySelectorAll(".box")].map((e) => [e.dataset.box, e]));
    this._last = {};
    this._lineKey = "";
    // a new card size: fit the text and redraw the lines (they follow the boxes)
    if (this._resize) this._resize.disconnect();
    this._resize = new ResizeObserver(() => this._layout());
    if (this.isConnected) this._resize.observe(this._card);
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
    let changed = false;
    for (const item of HOUSE_ITEMS) {
      const el = this._els[item.key];
      if (!el) continue;
      const st = s[item.key];
      const shown = st.show && (item.need || []).every((f) => has(st[f]));
      const html = shown ? this._html(item.key, st, num, has) : null;
      if (this._last[item.key] === html) continue;
      changed = true;
      this._last[item.key] = html;
      el.hidden = html === null;
      if (html !== null) el.innerHTML = html;
    }
    // a box shows when anything in it does; its outline takes the colour of what flows through it
    const f = this._flowNow(num);
    const colour = { solar: f.solarOn ? "amber" : "", strings: f.solarOn ? "amber" : "", home: f.home > 0 ? "blue" : "",
      soc: f.batt > 0 ? "green" : f.batt < 0 ? "orange" : "", grid: f.grid.dir === "import" ? "darkred" : f.grid.dir === "export" ? "green" : "" };
    for (const box of HOUSE_BOXES) {
      const el = this._boxes[box.id];
      const any = box.keys.some((k) => this._last[k] !== null && this._last[k] !== undefined);
      if (el.hidden === any) { el.hidden = !any; changed = true; }
      const c = colour[box.id] || "";
      if (el.dataset.colour !== c) {
        el.dataset.colour = c;
        el.style.setProperty("--bc", c ? `var(--battman-${c})` : "");
        el.style.setProperty("--bo", c ? "80%" : "45%");
      }
    }
    if (changed) this._layout();
    else this._drawLines();
  }

  // What flows right now (kW): solar, home, battery (+ charging), grid; null sensors count as 0.
  _flowNow(num) {
    const st = this._s.lines;
    const pvA = num(st.solar), pvB = st.solar2 ? num(st.solar2) : null;
    const pv = (pvA || 0) + (pvB || 0);
    return { pv, solarOn: pv > 0, home: num(st.home) || 0, batt: num(st.battery) || 0, grid: houseGrid(num(st.import), num(st.export)) };
  }

  // Fit the text to the boxes, line the boxes up, then draw the lines to the boxes' edges.
  // Every box fits its own text: a long value in one box never shrinks the others.
  _layout() {
    if (!this._card || !this._card.clientWidth) return;
    const H = this._card.clientHeight;
    const boxes = Object.entries(this._boxes);
    const step = (n, by) => Math.round((n + by) * 100) / 100;
    const shown = (box, sel) => [...box.querySelectorAll(sel)].filter((e) => e.offsetParent !== null);
    const tooWide = (els) => els.some((e) => e.scrollWidth > e.clientWidth + 0.5);

    // 1. every text at its normal size, every box its own height
    for (const [, box] of boxes) {
      for (const v of ["--ls", "--hs", "--vs", "--fs", "--ss"]) box.style.removeProperty(v);
      box.style.height = "";
    }

    // 2. too wide? shrink, in this order: a heading's label (to 60 %), then the heading's value (to 55 %);
    //    the coloured word and the small lines each on their own (to 55 %)
    const shrink = (box, v, els, min) => {
      let n = 1;
      while (tooWide(els) && n > min) { n = Math.max(min, step(n, -0.03)); box.style.setProperty(v, String(n)); }
    };
    // a row's name on more than one line
    const wraps = (box) => shown(box, ".row .s").some((e) => e.offsetHeight > parseFloat(getComputedStyle(e).lineHeight) * 1.5);
    for (const [, box] of boxes) {
      if (box.hidden) continue;
      // a row's name stays on one line: its number shrinks first (to HOUSE_ROW_MIN)
      let rowVs = 1;
      while (wraps(box) && rowVs > HOUSE_ROW_MIN) {
        rowVs = Math.max(HOUSE_ROW_MIN, step(rowVs, -0.03));
        box.style.setProperty("--vs", String(rowVs));
      }
      const heads = shown(box, ".head");
      shrink(box, "--ls", heads, 0.6);
      shrink(box, "--hs", heads, 0.55);
      shrink(box, "--fs", shown(box, ".flow"), 0.55);
      shrink(box, "--ss", shown(box, ".sl"), 0.55);
    }

    // 3. room to spare? grow the numbers (--vs), up to HOUSE_GROW_MAX. A box may grow until a line no longer
    //    fits across, a row's name would wrap, or it would come within HOUSE_ROW_GAP of the boxes above or below
    //    it. The key numbers go first and their label gives up room for them (to 60 %); every other number then
    //    stays a step smaller than the smallest key number.
    const def = Object.fromEntries(HOUSE_BOXES.map((b) => [b.id, b]));
    const middle = (col) => HOUSE_BOXES.find((b) => b.col === col && b.top !== undefined && b.top > 10);
    const limits = (id) => {
      const b = def[id], mid = middle(b.col), midEl = mid && this._boxes[mid.id];
      if (b.bottom !== undefined) {             // bottom row: below the middle box in its column (or half way down)
        const above = midEl && !midEl.hidden ? midEl.offsetTop + midEl.offsetHeight : H * 0.55;
        return { minTop: above + HOUSE_ROW_GAP };
      }
      if (b.top <= 10) return { maxBottom: H * 0.27 - HOUSE_ROW_GAP };    // top row: above the middle boxes (27 %)
      return { maxBottom: H * 0.6 };                                     // middle boxes: down to 60 %
    };
    const px = (el) => parseFloat(getComputedStyle(el).fontSize);
    const grow = (id, box, capPx) => {
      const lim = limits(id), key = HOUSE_KEY_BOXES.includes(id);
      const names = shown(box, ".row .s").map((e) => [e, e.offsetHeight]);
      const fits = () => !tooWide(shown(box, ".head, .row, .k-prices .it, .flow, .sl"))
        && box.scrollWidth <= box.clientWidth + 0.5
        && names.every(([e, h]) => e.offsetHeight <= h + 1)
        && (lim.maxBottom === undefined || box.offsetTop + box.offsetHeight <= lim.maxBottom)
        && (lim.minTop === undefined || box.offsetTop >= lim.minTop)
        && (!capPx || shown(box, ".p").every((p) => px(p) <= capPx));
      // start from the size step 2 left it at (a row box may have shrunk its numbers to keep names on one line)
      let vs = parseFloat(box.style.getPropertyValue("--vs")) || 1;
      let ls = parseFloat(box.style.getPropertyValue("--ls")) || 1;
      while (vs < HOUSE_GROW_MAX) {
        const next = Math.min(HOUSE_GROW_MAX, step(vs, 0.03));
        box.style.setProperty("--vs", String(next));
        // a key number too wide for its row takes the room from its label first
        while (key && !fits() && ls > 0.6) { ls = Math.max(0.6, step(ls, -0.03)); box.style.setProperty("--ls", String(ls)); }
        if (!fits()) { box.style.setProperty("--vs", String(vs)); break; }
        vs = next;
      }
      // then give the label back whatever the number doesn't need
      while (ls < 1) {
        const back = Math.min(1, step(ls, 0.03));
        box.style.setProperty("--ls", String(back));
        if (!fits()) { box.style.setProperty("--ls", String(ls)); break; }
        ls = back;
      }
    };
    for (const id of HOUSE_KEY_BOXES) if (!this._boxes[id].hidden) grow(id, this._boxes[id]);
    // the smallest key heading number (FIT / BUY sit under their label, so the heading ones set the step)
    const keyPx = HOUSE_KEY_BOXES.filter((id) => id !== "prices" && !this._boxes[id].hidden)
      .map((id) => this._boxes[id].querySelector(".head .p")).filter(Boolean).map(px);
    const otherCap = keyPx.length ? Math.min(...keyPx) * HOUSE_OTHER_STEP : 0;
    for (const [id, box] of boxes) if (!box.hidden && !HOUSE_KEY_BOXES.includes(id)) grow(id, box, otherCap);

    // 4. boxes that line up share a height
    const height = (id) => (this._boxes[id].hidden ? 0 : this._boxes[id].offsetHeight);
    for (const ids of HOUSE_SAME_HEIGHT) {
      const h = Math.max(...ids.map(height));
      for (const id of ids) if (!this._boxes[id].hidden) this._boxes[id].style.height = h + "px";
    }
    this._lineKey = "";
    this._drawLines();
  }

  // A box's edges on the card (px), or null when it isn't drawn.
  _edges(id) {
    const el = this._boxes[id];
    if (!el || el.hidden) return null;
    return { left: el.offsetLeft, top: el.offsetTop, right: el.offsetLeft + el.offsetWidth, bottom: el.offsetTop + el.offsetHeight };
  }

  // The flow lines: a faint line in the flow's colour, with a glowing streak running the way power flows
  // (still, for phones set to reduce motion). Redrawn only when what flows, or where the boxes are, changes.
  _drawLines() {
    const card = this._card;
    if (!card || !card.clientWidth) return;
    if (!this._s.lines.show) { if (this._svg.innerHTML) this._svg.innerHTML = ""; return; }
    const W = card.clientWidth, H = card.clientHeight;
    const P = (pt) => [(pt[0] / 100) * W, (pt[1] / 100) * H];
    const f = this._flowNow((id) => houseNum(this._hass, id));
    const C = (c) => `var(--battman-${c})`;
    const MUTED = "var(--battman-text-muted, #888)";
    const solarBox = this._edges("solar"), homeBox = this._edges("home"), gridBox = this._edges("grid"), socBox = this._edges("soc");
    const J = P(HOUSE_PT.gateway);
    const routes = [];
    // solar: from the SOLAR box (or the panels) down through the middle of the panels into the battery's top
    const sx = (HOUSE_PT.solar_x / 100) * W;
    routes.push({ id: "solar", pts: [[sx, solarBox ? solarBox.bottom : 0.14 * H], [sx, (HOUSE_PT.solar_knee / 100) * H], P(HOUSE_PT.battery_top)],
      on: f.solarOn, kw: f.pv, col: C("amber"), dot: !!solarBox });
    // battery to gateway: what leaves the battery stack (solar minus charging); into the battery when negative
    const net = f.pv - f.batt, into = net < -HOUSE_GRID_DEADBAND;
    routes.push({ id: "battery", pts: [P(HOUSE_PT.battery_out), J], on: Math.abs(net) > HOUSE_GRID_DEADBAND, kw: Math.abs(net), rev: into,
      col: into ? (f.grid.dir === "import" ? C("darkred") : C("amber")) : f.batt < 0 && !f.solarOn ? C("orange") : C("amber") });
    // gateway to the HOME box
    if (homeBox) routes.push({ id: "home", pts: [J, [(HOUSE_PT.home_x / 100) * W, homeBox.bottom]], on: f.home > 0, kw: f.home, col: C("blue"), dot: true, dotAtEnd: true });
    // gateway down and across to the GRID box (from the grid when importing)
    if (gridBox) routes.push({ id: "grid", pts: [J, P(HOUSE_PT.grid_knee), [(HOUSE_PT.grid_x / 100) * W, gridBox.top]], on: !!f.grid.dir, kw: f.grid.kw,
      rev: f.grid.dir === "import", col: f.grid.dir === "import" ? C("darkred") : C("green"), dot: true, dotAtEnd: true });
    // the SOC box's pin: a hairline from the box up to the battery's foot
    const pin = socBox ? { from: [Math.min(Math.max(P(HOUSE_PT.battery_foot)[0], socBox.left + 10), socBox.right - 10), socBox.top], to: P(HOUSE_PT.battery_foot),
      col: f.batt > 0 ? C("green") : f.batt < 0 ? C("orange") : MUTED } : null;
    const still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // redraw only when something here changed (kW to the nearest 0.5, so speed changes don't redraw every tick)
    const key = JSON.stringify([W, H, still, routes.map((r) => [r.pts.map((p) => p.map(Math.round)), r.on, r.rev, r.col, Math.round(r.kw * 2)]), pin && [pin.from.map(Math.round), pin.col]]);
    if (key === this._lineKey) return;
    this._lineKey = key;

    // a polyline with rounded corners
    const path = (pts, r = 10) => {
      let d = `M${pts[0][0]},${pts[0][1]}`;
      for (let i = 1; i < pts.length - 1; i++) {
        const [px, py] = pts[i - 1], [x, y] = pts[i], [nx, ny] = pts[i + 1];
        const l1 = Math.hypot(x - px, y - py), l2 = Math.hypot(nx - x, ny - y), rr = Math.min(r, l1 / 2, l2 / 2);
        d += ` L${x - ((x - px) / l1) * rr},${y - ((y - py) / l1) * rr} Q${x},${y} ${x + ((nx - x) / l2) * rr},${y + ((ny - y) / l2) * rr}`;
      }
      const e = pts[pts.length - 1];
      return d + ` L${e[0]},${e[1]}`;
    };
    const length = (pts) => pts.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
    const dot = ([x, y], col) => `<circle class="dot" cx="${x}" cy="${y}" r="7" style="fill:${col}"/>`
      + `<circle cx="${x}" cy="${y}" r="2.6" style="fill:${col};stroke:var(--battman-surface-card, #1c1c1c);stroke-width:0.8"/>`;
    let svg = `<defs><filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5" result="b"/>`
      + `<feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`
      + `<filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.5"/></filter></defs>`;
    // One pulse follows the power along its way, at one speed: from where it comes from (the panels, the
    // battery, or the grid) to the gateway, then on to where it goes (home, grid, battery). Each line's
    // streak starts when the pulse reaches that line's start, so it reads as one flow.
    const speed = W * 0.32;                                          // px a second
    const by = Object.fromEntries(routes.map((r) => [r.id, r]));
    for (const r of routes) r.len = length(r.pts);
    const go = (r, start) => { r.start = start; r.end = start + r.len / speed; return r.end; };
    const solar = by.solar, batt = by.battery, home = by.home, grid = by.grid;
    // first, what flows into the gateway: solar into the battery, then out of it; or the battery alone; or the grid
    const atGateway = [];
    if (solar.on) go(solar, 0);
    if (batt.on && !batt.rev) atGateway.push(go(batt, solar.on ? solar.end : 0));
    if (grid && grid.on && grid.rev) atGateway.push(go(grid, 0));
    const tJ = atGateway.length ? Math.min(...atGateway) : 0;
    // then what leaves the gateway: to home, out to the grid, or into the battery
    if (home && home.on) go(home, tJ);
    if (grid && grid.on && !grid.rev) go(grid, tJ);
    if (batt.on && batt.rev) go(batt, tJ);
    // one cycle: until the last streak has left its line, then a short pause
    const comet = (r) => Math.min(r.len * 0.45, 20 + r.kw * 7);
    const cycle = Math.max(1.5, ...routes.filter((r) => r.on).map((r) => r.start + (r.len + comet(r)) / speed)) + 0.6;
    for (const r of routes) {
      const pts = r.rev ? [...r.pts].reverse() : r.pts;
      const d = path(pts), len = r.len, col = r.on ? r.col : MUTED;
      svg += `<path d="${d}" fill="none" stroke-linecap="round" style="stroke:${col}" stroke-width="${r.on ? 1.5 : 1.1}" opacity="${r.on ? 0.75 : 0.5}"/>`;
      if (r.on) {
        svg += `<path d="${d}" fill="none" style="stroke:${col}" stroke-width="5" opacity="0.16" filter="url(#soft)"/>`;
        // the streak: longer with more power; three layers make its tail fade. Its head enters the line at
        // r.start and leaves at r.end; it waits (out of sight) for the rest of the cycle
        const c = comet(r);
        for (const [part, op, w] of [[1, 1, 2.4], [0.55, 0.5, 2], [0.25, 0.22, 1.6]]) {
          const l = c * part;
          const a = r.start / cycle, b = Math.min(1, (r.start + (len + l) / speed) / cycle);
          const run = still ? "" : `<animate attributeName="stroke-dashoffset" values="${l};${l};${-len};${-len}"`
            + ` keyTimes="0;${a.toFixed(4)};${b.toFixed(4)};1" dur="${cycle.toFixed(3)}s" repeatCount="indefinite"/>`;
          svg += `<path d="${d}" fill="none" stroke-linecap="round" style="stroke:${col}" stroke-width="${w}" opacity="${op}" stroke-dasharray="${l} ${len + c}"`
            + ` stroke-dashoffset="${still ? -len * 0.4 : l}" filter="url(#glow)">${run}</path>`;
        }
      }
      if (r.dot) svg += dot(r.dotAtEnd ? r.pts[r.pts.length - 1] : r.pts[0], col);
    }
    if (pin) {
      svg += `<path d="M${pin.from[0]},${pin.from[1]} L${pin.to[0]},${pin.to[1]}" fill="none" style="stroke:${pin.col}" stroke-width="0.9" opacity="0.6"/>`;
      svg += dot(pin.to, pin.col);
    }
    svg += `<circle cx="${J[0]}" cy="${J[1]}" r="2.8" style="fill:var(--primary-text-color)" opacity="0.85"/>`;
    this._svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    this._svg.innerHTML = svg;
  }

  // One item's contents (HTML), or null for nothing to show.
  _html(key, st, num, has) {
    // a label and its value (no label: just the value). Every label is the theme's muted text colour;
    // colour: the value's theme colour (instead of the text colour)
    // a number's unit (kW, kWh, %/h, °C, W) in its own smaller span, so the number keeps the room
    const unit = (t) => String(t).replace(/(\d)\s?(kWh|kW|%\/h|°C|°F|W)(?![A-Za-z])/g, '$1<span class="u">$2</span>');
    // worst: the widest text this value can have (e.g. "555 W"); the value keeps room for it
    const two = (p, sec, colour = "", worst = "") => {
      const name = sec ? `<div class="s muted">${esc(sec)}</div>` : "";
      const style = colour ? ` style="color:var(--battman-${colour})"` : "";
      const cls = `p ${colour ? "" : "text"}${worst ? " worst" : ""}`;
      const value = worst
        ? `<span>${unit(p)}</span><span class="ghost" aria-hidden="true">${unit(worst)}</span>`
        : unit(p);
      return `${name}<div class="${cls}"${style}>${value}</div>`;
    };
    // small lines, one per line of text
    const lines = (list) => list.map((t) => `<div class="sl muted">${unit(esc(t))}</div>`).join("");
    // Solar power / Solar today can add a second sensor (a third-party inverter) to the first
    const sum2 = () => { const a = num(st.entity), b = st.entity2 ? num(st.entity2) : null; return a === null && b === null ? null : (a || 0) + (b || 0); };
    const v = key === "solar" || key === "solar_today" ? sum2() : num(st.entity);
    const dash = "-";
    // a temperature, from a sensor or a weather entity, with its unit
    const temp = (id) => {
      const e = this._hass.states[id];
      if (!e) return null;
      const weather = id.startsWith("weather.");
      const n = parseFloat(weather ? e.attributes.temperature : e.state);
      if (!Number.isFinite(n)) return null;
      const unit = weather ? (e.attributes.temperature_unit || "°C") : (e.attributes.unit_of_measurement || "");
      return { n, unit };
    };
    switch (key) {
      case "buy": {
        const c = v === null ? "text-muted" : v < 0 ? "purple" : v <= 0.08 ? "green" : v <= 0.25 ? "yellow" : "darkred";
        return two(v === null ? dash : `${houseRound(v * 100, 1)}c`, st.label, c);
      }
      case "sell": {
        const c = v === null ? "text-muted" : v < 0 ? "darkred" : v < 0.05 ? "orange" : v < 0.15 ? "yellow" : v < 0.25 ? "green" : "purple";
        return two(v === null ? dash : `${houseRound(v * 100, 1)}c`, st.label, c);
      }
      case "countdown":
        // label over the time, like FIT over the sell price beside it, so both rows line up
        return `<div class="s muted" style="text-transform:uppercase">${esc(st.label)}</div>
          <div class="p" style="color:var(--battman-text-bright,var(--primary-text-color))"><battman-countdown></battman-countdown></div>`;
      case "solar":
        // from 10 kW up one decimal (12.3 kW), so the number fits beside its label at full size
        return two(`${v !== null && v > 0 ? houseRound(v, v >= 10 ? 1 : 2) : 0} kW`, st.label);
      case "home":
        return two(`${v === null ? dash : houseRound(v, 1)} kW`, st.label);
      case "solar_today":
      case "home_today":
        return lines([`Today ${v === null ? dash : houseRound(v, 2)} kWh`]);
      case "sun": {
        // by day the next sunset, after dark the next sunrise, in HA's time zone
        const e = this._hass.states[st.entity];
        const up = e.state === "above_horizon";
        const at = new Date(up ? e.attributes.next_setting : e.attributes.next_rising);
        if (Number.isNaN(at.getTime())) return null;
        const cfg = this._hass.config || {}, lang = (this._hass.locale && this._hass.locale.language) || undefined;
        let time;
        try { time = at.toLocaleTimeString(lang, { hour: "numeric", minute: "2-digit", timeZone: cfg.time_zone }); }
        catch (err) { time = at.toLocaleTimeString(lang, { hour: "numeric", minute: "2-digit" }); }
        return lines([`${up ? "Sunset" : "Sunrise"} ${time}`]);
      }
      case "temperature":
      case "temp2":
      case "battery_temp": {
        const t = temp(st.entity);
        return two(t ? `${houseRound(t.n, 1)}${t.unit}` : dash, st.label);          // no reading: a dash
      }
      case "sigen_temp": {
        // the hottest of the chosen sensors, or their average
        const ts = [st.entity, st.entity2, st.entity3].filter(Boolean).map(temp).filter(Boolean);
        if (!ts.length) return two(dash, st.label);
        const ns = ts.map((t) => t.n);
        const n = st.mode === "average" ? ns.reduce((a, b) => a + b, 0) / ns.length : Math.max(...ns);
        return two(`${houseRound(n, 1)}${ts[0].unit}`, st.label);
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
      {
        const suffix = st.suffix ? " " + esc(st.suffix) : "";
        // keep room for a reading of HOUSE_DEVICE_DIGITS digits ("555 W")
        const worst = "5".repeat(HOUSE_DEVICE_DIGITS) + suffix;
        return two(v === null ? dash : `${houseRound(v, 3)}${suffix}`, st.label, "", worst);
      }
      case "battery":
        // just the percentage here; the kWh in the battery is on the line under it
        return two(v === null ? dash : `${houseRound(v, 1)}%`, st.label);
      case "battery_flow": {
        if (v === null) return null;
        const soc = num(st.soc);
        const cap = num(st.capacity);
        const p = Number(v.toFixed(1));
        const top = p > 0 ? `Chg ${houseRound(p, 1)} kW` : p < 0 ? `Dischg ${houseRound(Math.abs(p), 1)} kW` : "Floating";
        const colour = v > 0.1 ? "green" : v < -0.1 ? "darkred" : "yellow";
        const out = [];
        // what's in the battery and how fast it's changing; then how long to full or empty; then how much
        // room is left ("Full" isn't shown: the percentage above says it)
        const stored = soc !== null && cap ? `${houseRound((soc / 100) * cap, 2)} kWh` : "";
        const rate = cap ? `${houseRound((Math.abs(p) / cap) * 100, 1)}%/h` : "";
        if (stored || rate) out.push([stored, rate].filter(Boolean).join(" · "));
        if (soc !== null && cap) {
          out.push(v > 0 ? `${houseHm((cap - (soc / 100) * cap) / v)} to full` : v < 0 ? `${houseHm(((soc / 100) * cap) / Math.abs(v))} to empty` : "—");
          if (soc < 100) out.push(`${houseRound(((100 - soc) / 100) * cap, 1)} kWh to full`);
        }
        return `<div class="flow" style="color:var(--battman-${colour})">${unit(top)}</div>` + lines(out);
      }
      case "grid": {
        const g = houseGrid(num(st.import), num(st.export));
        const dp = g.kw >= 10 ? 1 : 2;   // from 10 kW up one decimal (12.3 kW), like SOLAR
        const t = g.dir === "import" ? houseRound(g.kw, dp) : g.dir === "export" ? houseRound(-g.kw, dp) : "0";
        return two(`${t} kW`, st.label);
      }
      case "grid_flow": {
        const g = houseGrid(num(st.import), num(st.export));
        const word = g.dir === "import" ? "Import" : g.dir === "export" ? "Export" : "Idle";
        const colour = g.dir === "import" ? "var(--battman-darkred)" : g.dir === "export" ? "var(--battman-green)" : "var(--battman-text-muted)";
        const out = [];
        // what importing costs right now, at the buy price
        const buy = this._s.buy.show ? num(this._s.buy.entity) : null;
        if (g.dir === "import" && buy !== null) out.push(`Costing ${houseMoney(g.kw * buy * 100)}`);
        // today's bought and sold, both always
        const kwh = (id) => (id && has(id) && num(id) !== null ? `${houseRound(num(id), 2)} kWh` : dash);
        out.push(`In ${kwh(st.import_today)}`, `Out ${kwh(st.export_today)}`);
        return `<div class="flow" style="color:${colour}">${word}</div>` + lines(out);
      }
    }
    return null;
  }

  getCardSize() {
    return 9;
  }

  getGridOptions() {
    return { columns: 12, rows: "auto", min_columns: 6 };
  }
}
battmanDefine("battman-house", BattmanHouseCard);

// The editor: one fold-out per item (show, entity, and label / suffix / picture / mode where it has them).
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
    const temps = ["temperature", "temp2", "battery_temp"];
    return HOUSE_ITEMS.map((item) => {
      const fields = [{ name: "show", selector: { boolean: {} } }];
      if (item.image) fields.push({ name: "image", selector: { text: {} } });
      if (item.label !== undefined) fields.push({ name: "label", selector: { text: {} } });
      for (const f of Object.keys(item.ent || {})) {
        const selector = item.key === "temperature" ? { entity: { domain: ["weather", "sensor"] } }
          : temps.includes(item.key) || item.key === "sigen_temp" ? { entity: { domain: ["sensor"] } } : { entity: {} };
        fields.push({ name: f, selector, ...(item.entLabels && item.entLabels[f] ? { label: item.entLabels[f] } : {}) });
      }
      if (item.mode !== undefined) {
        fields.push({ name: "mode", selector: { select: { mode: "dropdown", options: [{ value: "highest", label: "The hottest" }, { value: "average", label: "The average" }] } } });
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
      this._form.computeLabel = (sch) => sch.label
        || ({ show: "Show", image: "Picture (e.g. /local/house.png)", label: "Text", suffix: "After the value (e.g. W)", mode: "Show" }[sch.name] || HOUSE_ENT_LABELS[sch.name] || sch.name);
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
    description: "The house picture with live prices, solar, home, grid and battery in glass boxes, and flow lines. Every item can be turned off or pointed at your own entity.",
  });
}
