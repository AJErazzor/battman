/**
 * battman-pie-card: custom:battman-pie-card
 * Battman's copy of power-pie-card v0.3.2 (https://github.com/stefanschaedeli/power-pie-card, MIT,
 * (c) its author), renamed so it can sit beside the original, with these changes:
 *   - `mw` / `MW` is megawatts (upstream reads `mw` as milliwatts), and display_unit can be MW
 *   - min_pct_label: show the % on the ring for slices of at least that many percent
 *   - hide_legend_value: legend shows the name and % only
 *   - a slice can group several sensors: { name: Gas, entities: [sensor.a, sensor.b] } is drawn as
 *     their sum (positive values only). If any member has no value the slice isn't drawn.
 *   - style: bar draws one horizontal stacked bar instead of the doughnut (v0.44.0, #63), with the
 *     same options: slice_gap is the gap between blocks (% of the bar), min_pct_label puts the %
 *     inside a block of at least that many percent (when it fits), and the legend sits under the
 *     bar (or above it with legend: top) as a wrapping row naming every block, small ones too. The total is shown above the bar.
 *   - density (v0.68.0): spaced (default, everything above unchanged),
 *     tight or compact. Tight and compact put the title and total on one line, use a thin bar
 *     or a thick edge-to-edge ring, and show each % exactly once: inside its block / slice
 *     when the text fits there (measured, not a fixed %), otherwise on that slice's legend
 *     entry. The label colour is picked per slice (dark text on light colours, light on dark).
 *     Tight pies: legend beside the ring. Compact pies: legend under the ring, `caption` in the
 *     hole. `bare: true` draws the chart with no card around it (used by battman-pie-pair).
 *   - battman-pie-pair (v0.68.0): one card holding two charts (the NEM mix's
 *     compact density): two rings side by side, or two labelled bars on the same scale with
 *     one shared legend.
 * Used by the NEM mix card, so Battman needs no extra Marketplace card for it.
 *
 * A dependency-free doughnut chart card for Home Assistant with built-in
 * entity filtering, a sorted value legend, and freeze-on-hover updates.
 *
 * https://github.com/stefanschaedeli/power-pie-card
 * MIT License
 */

import { battmanDefine } from "./battman-card-base.js";

const VERSION = "0.3.2";

// Validated categorical palette (8 slots, light + dark surface variants).
// Hue order is CVD-safety-optimized — do not reorder or cycle past 8;
// extra slices fold into "other".
const PALETTE_LIGHT = ["#2a78d6", "#1baf7a", "#eda100", "#008300", "#4a3aa7", "#e34948", "#e87ba4", "#eb6834"];
const PALETTE_DARK  = ["#3987e5", "#199e70", "#c98500", "#008300", "#9085e9", "#e66767", "#d55181", "#d95926"];
const OTHER_COLOR     = { light: "#898781", dark: "#6f6e67" }; // folded small slices
const REMAINDER_COLOR = { light: "#c3c2b7", dark: "#4a4a46" }; // unmeasured rest

const TOUCH_HOLD_MS = 10000; // freeze duration after last touch interaction

// --- helpers ---------------------------------------------------------------

function globToRegExp(pattern) {
  if (pattern.length > 2 && pattern.startsWith("/") && pattern.endsWith("/")) {
    return new RegExp(pattern.slice(1, -1));
  }
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
  return new RegExp(`^${escaped}$`);
}

function parseStateMatcher(spec) {
  const cmp = String(spec).match(/^\s*(<=|>=|<|>|=)\s*(-?[\d.]+)\s*$/);
  if (cmp) {
    const op = cmp[1];
    const ref = Number(cmp[2]);
    return (state) => {
      const v = Number(state);
      if (!isFinite(v)) return false;
      switch (op) {
        case "<": return v < ref;
        case ">": return v > ref;
        case "<=": return v <= ref;
        case ">=": return v >= ref;
        case "=": return v === ref;
      }
      return false;
    };
  }
  const literal = String(spec).toLowerCase();
  return (state) => String(state).toLowerCase() === literal;
}

function compileRule(rule) {
  const tests = [];
  if (rule.entity_id) {
    const re = globToRegExp(String(rule.entity_id));
    tests.push((id) => re.test(id));
  }
  if (rule.domain) {
    tests.push((id) => id.split(".")[0] === rule.domain);
  }
  if (rule.state !== undefined) {
    const match = parseStateMatcher(rule.state);
    tests.push((id, hass) => {
      const st = hass.states[id];
      return st !== undefined && match(st.state);
    });
  }
  if (rule.area) {
    const want = String(rule.area).toLowerCase();
    tests.push((id, hass) => {
      const reg = hass.entities && hass.entities[id];
      let areaId = reg && reg.area_id;
      if (!areaId && reg && reg.device_id && hass.devices) {
        const dev = hass.devices[reg.device_id];
        areaId = dev && dev.area_id;
      }
      if (!areaId) return false;
      if (areaId.toLowerCase() === want) return true;
      const area = hass.areas && hass.areas[areaId];
      return !!area && String(area.name).toLowerCase() === want;
    });
  }
  return (id, hass) => tests.every((t) => t(id, hass));
}

// Convert a state object's numeric value to watts using its unit.
function toWatts(value, unit) {
  const u = (unit || "").toLowerCase();
  if (u === "kw") return value * 1000;
  if (u === "mw") return value * 1000000; // megawatts
  return value; // W or unknown → assume W
}

// Text colour for a label drawn on a slice: dark on light colours, light on dark ones.
// `rgb` is a computed colour ("rgb(r, g, b)" / "rgba(...)"); unreadable input gets dark text.
function textOn(rgb) {
  const m = String(rgb).match(/[\d.]+/g);
  if (!m || m.length < 3) return "rgba(0,0,0,.78)";
  const [r, g, b] = m.map(Number);
  // perceived brightness, 0 (black) .. 1 (white)
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (lum > 0.5) return "rgba(0,0,0,.78)";
  return "rgba(255,255,255,.92)";
}

// --- card ------------------------------------------------------------------

class PowerPieCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._slots = new Map();       // entity_id → palette slot (stable colors)
    this._arcs = new Map();        // slice id → SVG circle element
    this._labels = new Map();      // slice id → SVG text element (on-ring %)
    this._frozen = false;
    this._pendingModel = null;
    this._modelKey = null;
    this._touchTimer = null;
  }

  static getStubConfig() {
    return {
      title: "Power",
      filter: { include: [{ entity_id: "sensor.*_pwr*" }], exclude: [{ state: "< 1" }] },
      display_unit: "W",
    };
  }

  static getConfigElement() {
    return document.createElement("battman-pie-card-editor");
  }

  setConfig(config) {
    if (!config.filter && !config.entities) {
      throw new Error("battman-pie-card: define `filter` and/or `entities`");
    }
    const c = { ...config };
    c.unknown_text = c.unknown_text || c.unknownText || "Unknown";
    c.display_unit = ["kW", "MW"].includes(c.display_unit) ? c.display_unit : "W";
    c.decimals = Number.isFinite(c.decimals) ? c.decimals : (c.display_unit === "kW" ? 2 : 0);
    c.sort = c.sort === "none" ? "none" : "max";
    c.max_slices = Math.min(Number.isFinite(c.max_slices) ? c.max_slices : 8, PALETTE_LIGHT.length);
    c.slice_gap = Number.isFinite(c.slice_gap) ? Math.min(Math.max(c.slice_gap, 0), 5) : 0.8;
    c.legend = ["auto", "top", "bottom", "left", "right", "none"].includes(c.legend)
      ? c.legend : "auto";
    c.other_text = c.other_text || "Other";
    c.style = c.style === "bar" ? "bar" : "pie";
    // density: spaced (today's look) / tight / compact; anything else is spaced
    c.density = ["tight", "compact"].includes(c.density) ? c.density : "spaced";
    c.bare = c.bare === true;
    this._include = (c.filter && c.filter.include ? c.filter.include : []).map(compileRule);
    this._exclude = (c.filter && c.filter.exclude ? c.filter.exclude : []).map(compileRule);
    this._groups = new Map();       // group slice id -> its member entity ids
    this._static = (c.entities || []).map((e) => {
      if (typeof e === "string") return { entity: e };
      if (Array.isArray(e.entities) && e.entities.length) {
        const id = `group:${e.name || e.entities.join("+")}`;
        this._groups.set(id, e.entities);
        return { ...e, entity: id };
      }
      return e;
    });
    this._config = c;
    this._modelKey = null;
    this._buildDom();
    if (this._hass) this.hass = this._hass;
  }

  _buildDom() {
    const root = this.shadowRoot;
    root.innerHTML = "";

    const style = document.createElement("style");
    style.textContent = `
      :host { height: 100%; }
      ha-card { height: 100%; display: flex; flex-direction: column; overflow: hidden; }
      .body {
        flex: 1; display: flex; flex-direction: column;
        gap: 8px; padding: 0 16px 12px; container-type: size;
        /* min-height doubles as the fallback height in masonry views, where
           the card gets no definite height and size containment would
           otherwise collapse the body to 0. cqh still resolves to 0 there,
           so chart heights floor the container height at the same 160px. */
        min-height: 160px;
      }
      ha-card.headless .body { padding-top: 12px; }
      .layout {
        flex: 1; min-height: 0; display: flex; flex-direction: column;
        align-items: center; gap: 4px 16px;
      }
      .chart {
        position: relative; flex: 0 1 auto; min-height: 0; min-width: 0;
        height: calc(max(100cqh, 160px) * .55); aspect-ratio: 1; max-width: 100%;
      }
      .legend {
        flex: 1 1 auto; min-height: 0; overflow-y: auto; width: 100%;
        display: flex; flex-direction: column; align-self: stretch;
        scrollbar-width: thin;
      }
      /* legend: auto — wide card flips to doughnut left, legend right */
      @container (min-aspect-ratio: 6/4) {
        .layout.p-auto { flex-direction: row; justify-content: center; }
        .layout.p-auto .chart { height: calc(max(100cqh, 160px) * .92); }
        .layout.p-auto .legend { flex: 0 1 auto; width: auto; max-width: 60cqw; justify-content: center; }
      }
      /* legend: explicit placements (top/bottom are the column layout,
         left/right the row layout, none hides it) */
      .layout.p-top { flex-direction: column-reverse; }
      .layout.p-left { flex-direction: row-reverse; }
      .layout.p-right { flex-direction: row; }
      .layout.p-left, .layout.p-right { justify-content: center; }
      .layout.p-left .chart, .layout.p-right .chart, .layout.p-none .chart { height: calc(max(100cqh, 160px) * .92); }
      .layout.p-left .legend, .layout.p-right .legend {
        flex: 0 1 auto; width: auto; max-width: 60cqw; justify-content: center;
      }
      .layout.p-none .legend { display: none; }
      /* top/bottom: shrink-wrap the legend to its content and center it,
         instead of stretching names and values to opposite card edges */
      .layout.p-top .legend, .layout.p-bottom .legend {
        width: auto; align-self: center; min-width: min(280px, 100%); max-width: 100%;
      }
      svg { width: 100%; height: 100%; display: block; }
      .arc {
        fill: none;
        stroke-width: 7;
        transition: stroke-dasharray .6s ease, stroke-dashoffset .6s ease,
                    stroke-width .15s ease, opacity .3s ease;
        cursor: pointer;
      }
      .arc.dim { opacity: 0.35; }
      .arc.hot { stroke-width: 8.6; }
      .center {
        position: absolute; inset: 0; display: flex; flex-direction: column;
        align-items: center; justify-content: center; pointer-events: none;
        text-align: center; line-height: 1.15;
      }
      .center .value {
        font-size: clamp(14px, 9cqh, 28px); font-weight: 600;
        color: var(--primary-text-color, #0b0b0b);
      }
      .center .unit {
        font-size: clamp(10px, 5cqh, 14px);
        color: var(--secondary-text-color, #52514e);
      }
      .row {
        display: grid; grid-template-columns: 12px 1fr auto auto;
        gap: 0 8px; align-items: center; padding: 2px 4px; border-radius: 6px;
        font-size: 13px; cursor: pointer; user-select: none;
      }
      .legend.hide-val .row { grid-template-columns: 12px 1fr auto; }
      .legend.hide-val .row .val { display: none; }
      .row.inert { cursor: default; }
      .row:hover, .row.hot { background: var(--secondary-background-color, rgba(127,127,127,.12)); }
      .row .dot { width: 10px; height: 10px; border-radius: 50%; }
      .row .name {
        color: var(--primary-text-color, #0b0b0b); overflow: hidden;
        text-overflow: ellipsis; white-space: nowrap;
      }
      .row .val, .row .pct {
        color: var(--secondary-text-color, #52514e);
        font-variant-numeric: tabular-nums; text-align: right;
      }
      .row .pct { min-width: 3.5em; }
      .tooltip {
        position: absolute; pointer-events: none; z-index: 2;
        background: var(--card-background-color, #fff);
        color: var(--primary-text-color, #0b0b0b);
        border: 1px solid var(--divider-color, rgba(127,127,127,.3));
        border-radius: 6px; padding: 4px 8px; font-size: 12px;
        box-shadow: 0 2px 8px rgba(0,0,0,.15);
        white-space: nowrap; display: none;
      }
      .paused {
        position: absolute; top: 2px; right: 2px; font-size: 11px;
        color: var(--secondary-text-color, #52514e); opacity: .7; display: none;
      }
      /* style: bar — one stacked bar, legend as a wrapping row under (or over) it */
      ha-card.bar .body { min-height: 0; container-type: inline-size; }
      ha-card.bar .layout { align-items: stretch; flex: 0 0 auto; gap: 6px; }
      ha-card.bar .chart { height: auto; aspect-ratio: auto; width: 100%; flex: 0 0 auto; }
      ha-card.bar .total { font-size: 13px; color: var(--secondary-text-color, #52514e); margin-bottom: 4px; }
      ha-card.bar .total b { font-size: 15px; font-weight: 600; color: var(--primary-text-color, #0b0b0b); }
      .bar-track { position: relative; height: 28px; border-radius: 6px; overflow: hidden; }
      .seg {
        position: absolute; top: 0; bottom: 0; cursor: pointer; overflow: hidden;
        display: flex; align-items: center; justify-content: center;
        transition: left .6s ease, width .6s ease, opacity .3s ease, filter .15s ease;
      }
      .seg.dim { opacity: 0.35; }
      .seg.hot { filter: brightness(1.15); }
      .seg .seg-label {
        font-size: 12px; font-weight: 600; color: rgba(0,0,0,.78);
        white-space: nowrap; pointer-events: none; padding: 0 3px;
      }
      ha-card.bar .legend, ha-card.bar .layout.p-top .legend, ha-card.bar .layout.p-bottom .legend {
        flex: 0 0 auto; flex-direction: row; flex-wrap: wrap; justify-content: center;
        gap: 0 10px; overflow: visible; width: 100%; min-width: 0; align-self: stretch;
      }
      ha-card.bar .row { grid-template-columns: 12px auto auto auto; }
      ha-card.bar .legend.hide-val .row { grid-template-columns: 12px auto auto; }
      ha-card.bar .row .pct { min-width: 0; }
      .empty {
        flex: 1; display: flex; align-items: center; justify-content: center;
        color: var(--secondary-text-color, #52514e); font-size: 13px;
      }

      /* --- density: tight / compact (v0.68.0) ---
         The card is as tall as its content (no fixed rows), so these rules come last
         and override the spaced sizes above. */
      .dense .body {
        min-height: 0; container-type: inline-size;
        padding: 10px 14px 10px; gap: 6px;
      }
      .dense.bare .body { padding: 0; }
      .dense .layout { flex: 0 0 auto; gap: 4px 14px; }

      /* one line: title left, total right */
      .hdr { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
      .hdr .t {
        font-size: 16px; font-weight: 500; color: var(--secondary-text-color, #52514e);
        overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      }
      .hdr .tot { font-size: 13px; color: var(--secondary-text-color, #52514e); white-space: nowrap; }
      .hdr .tot b { font-size: 15px; font-weight: 600; color: var(--primary-text-color, #0b0b0b); }

      /* pies: a fixed-size ring drawn edge to edge, thick enough for the % inside */
      .dense .layout .chart { height: auto; width: 124px; aspect-ratio: 1; flex: 0 0 auto; }
      .dense.compact .layout .chart { width: 118px; }
      .dense .arc { stroke-width: 9; }
      .dense .arc.hot { stroke-width: 9.8; }
      .dense .center .value {
        font-size: 13px; font-weight: 500; color: var(--secondary-text-color, #52514e);
      }

      /* bars: the full width, a thinner track */
      .dense.bar .layout .chart { width: 100%; aspect-ratio: auto; height: auto; }
      .dense .bar-track { height: 18px; border-radius: 5px; }
      .dense .seg .seg-label { font-size: 11px; }

      /* legends: name, then the % only when it isn't shown in the chart */
      .dense .row { padding: 1px 4px; font-size: 12.5px; gap: 0 6px; }
      .dense .row .dot { width: 8px; height: 8px; }
      .dense .legend .row, .dense .legend.hide-val .row { grid-template-columns: 8px auto auto; }
      .dense .row .pct { min-width: 0; text-align: left; }
      /* tight pie: the list sits beside the ring, centred in the space left */
      .dense .layout.p-right { justify-content: flex-start; }
      .dense .layout.p-right .legend {
        flex: 0 1 auto; width: auto; max-width: none; margin: 0 auto; justify-content: center;
      }
      /* compact pie and tight/compact bars: one wrapping row */
      .dense.wrap-leg .legend, .dense.wrap-leg .layout.p-bottom .legend {
        flex: 0 0 auto; flex-direction: row; flex-wrap: wrap; justify-content: center;
        gap: 0 8px; overflow: visible; width: 100%; min-width: 0; align-self: stretch;
      }
      .dense.wrap-leg .row { font-size: 12px; padding: 0 2px; gap: 0 5px; }
      .dense.compact.wrap-leg:not(.bar) .row { font-size: 11.5px; }
    `;

    const dense = this._config.density !== "spaced";
    const bar = this._config.style === "bar";

    // bare (inside battman-pie-pair): no card around the chart, the pair draws that
    this._card = document.createElement(this._config.bare ? "div" : "ha-card");
    if (dense) {
      // tight / compact: our own one-line header (title left, total right) replaces ha-card's
      this._card.classList.add("dense", this._config.density);
      if (this._config.bare) this._card.classList.add("bare");
      // compact pies and every dense bar: the legend is one wrapping row under the chart
      if (bar || this._config.density === "compact") this._card.classList.add("wrap-leg");
    } else if (this._config.title) {
      this._card.header = this._config.title;
      // Match apexcharts-card's #header__title styling (16px / 500 / secondary-text-color).
      this._card.style.setProperty("--ha-card-header-font-size", "16px");
      this._card.style.setProperty("--ha-card-header-color", "var(--secondary-text-color)");
    }
    else this._card.classList.add("headless");

    this._body = document.createElement("div");
    this._body.className = "body";

    // dense header line (not when bare, and not without a title)
    this._hdrEl = null;
    if (dense && !this._config.bare && this._config.title) {
      this._hdrEl = document.createElement("div");
      this._hdrEl.className = "hdr";
      this._hdrEl.innerHTML = `<span class="t"></span><span class="tot"></span>`;
      this._hdrEl.querySelector(".t").textContent = this._config.title;
      this._body.append(this._hdrEl);
    }

    if (bar) this._card.classList.add("bar");
    this._layoutEl = document.createElement("div");
    // Where the legend goes:
    //   spaced bar: under it (top: over it; none: hidden), never beside it
    //   spaced pie: as configured
    //   tight pie: beside the ring; compact pie: under it (none still hides it)
    let place;
    if (this._config.legend === "none") place = "none";
    else if (bar) place = this._config.legend === "top" ? "top" : "bottom";
    else if (dense) place = this._config.density === "tight" ? "right" : "bottom";
    else place = this._config.legend;
    this._layoutEl.className = `layout p-${place}`;

    this._chartEl = document.createElement("div");
    this._chartEl.className = "chart";

    this._svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    // spaced: room around the ring for the outside % labels; dense: the ring fills the box
    this._svg.setAttribute("viewBox", dense ? "0 0 42 42" : "-8 -8 58 58");
    // arcs first, labels after, so a label is never painted under a slice
    this._arcG = document.createElementNS("http://www.w3.org/2000/svg", "g");
    this._lblG = document.createElementNS("http://www.w3.org/2000/svg", "g");
    this._svg.append(this._arcG, this._lblG);

    this._centerEl = document.createElement("div");
    this._centerEl.className = "center";
    this._centerEl.innerHTML = `<div class="value"></div><div class="unit"></div>`;

    this._tooltipEl = document.createElement("div");
    this._tooltipEl.className = "tooltip";

    this._pausedEl = document.createElement("div");
    this._pausedEl.className = "paused";
    this._pausedEl.textContent = "⏸";
    this._pausedEl.title = "Updates paused while inspecting";

    this._legendEl = document.createElement("div");
    this._legendEl.className = "legend";

    this._emptyEl = document.createElement("div");
    this._emptyEl.className = "empty";
    this._emptyEl.style.display = "none";

    if (bar) {
      this._totalEl = document.createElement("div");
      this._totalEl.className = "total";
      this._trackEl = document.createElement("div");
      this._trackEl.className = "bar-track";
      // dense: the total is in the header line, not over the bar
      if (dense) this._chartEl.append(this._trackEl, this._tooltipEl);
      else this._chartEl.append(this._totalEl, this._trackEl, this._tooltipEl);
    } else {
      this._chartEl.append(this._svg, this._centerEl, this._tooltipEl);
    }

    // dense: which % labels fit depends on the drawn size, so measure again when it changes
    // (also covers a card first drawn while hidden, which measures 0 wide)
    if (this._resizeObs) this._resizeObs.disconnect();
    this._resizeObs = null;
    this._rest = new Set();
    if (dense) {
      this._resizeObs = new ResizeObserver(() => this._fit());
      this._resizeObs.observe(this._chartEl);
    }
    this._layoutEl.append(this._chartEl, this._legendEl);
    this._body.append(this._layoutEl, this._emptyEl, this._pausedEl);
    this._card.append(this._body);
    this.shadowRoot.append(style, this._card);
    this._arcs.clear();
    this._labels.clear();

    // Freeze while the pointer is over the card body (mouse) or for a hold
    // period after touch interaction.
    this._body.addEventListener("pointerenter", (ev) => {
      if (ev.pointerType === "mouse") this._setFrozen(true);
    });
    this._body.addEventListener("pointerleave", (ev) => {
      if (ev.pointerType === "mouse") this._setFrozen(false);
    });
    this._body.addEventListener("touchstart", () => {
      this._setFrozen(true);
      clearTimeout(this._touchTimer);
      this._touchTimer = setTimeout(() => this._setFrozen(false), TOUCH_HOLD_MS);
    }, { passive: true });
  }

  _setFrozen(frozen) {
    this._frozen = frozen;
    if (!frozen && this._pendingModel) {
      const m = this._pendingModel;
      this._pendingModel = null;
      this._render(m);
    }
    this._updatePausedBadge();
  }

  _updatePausedBadge() {
    this._pausedEl.style.display = this._frozen && this._pendingModel ? "block" : "none";
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._config) return;
    const model = this._computeModel(hass);
    if (model.key === this._modelKey) return;
    if (this._frozen) {
      this._pendingModel = model;
      this._updatePausedBadge();
      return;
    }
    this._render(model);
  }

  get hass() {
    return this._hass;
  }

  _computeModel(hass) {
    const c = this._config;
    const dark = !!(hass.themes && hass.themes.darkMode);
    const palette = dark ? PALETTE_DARK : PALETTE_LIGHT;

    // Collect candidate entity ids: static list + include-filter matches.
    const meta = new Map(); // id → {name?, color?}
    for (const e of this._static) meta.set(e.entity, e);
    const ids = new Set(this._static.map((e) => e.entity));
    if (this._include.length) {
      for (const id of Object.keys(hass.states)) {
        if (this._include.some((rule) => rule(id, hass))) ids.add(id);
      }
    }

    // Excludes + numeric parse (unavailable/unknown/non-numeric drop out here).
    let items = [];
    for (const id of ids) {
      if (this._exclude.some((rule) => rule(id, hass))) continue;
      const members = this._groups.get(id);
      let watts;
      let st;
      if (members) {
        // a group: the members' sum, only when every member has a value
        const parts = members.map((mid) => {
          const ms = hass.states[mid];
          const mraw = ms ? Number(ms.state) : NaN;
          return isFinite(mraw) && ms.state !== "" ? Math.max(0, toWatts(mraw, ms.attributes.unit_of_measurement)) : NaN;
        });
        if (parts.some((p) => !isFinite(p))) continue;
        watts = parts.reduce((a, b) => a + b, 0);
      } else {
        st = hass.states[id];
        if (!st) continue;
        const raw = Number(st.state);
        if (!isFinite(raw)) continue;
        watts = toWatts(raw, st.attributes.unit_of_measurement);
      }
      if (watts <= 0) continue;
      const m = meta.get(id) || {};
      items.push({
        id,
        name: m.name || (st && st.attributes.friendly_name) || id,
        color: m.color,
        watts,
      });
    }

    if (c.sort === "max") items.sort((a, b) => b.watts - a.watts);

    // Fold slices beyond the palette into "other" (never cycle hues).
    let folded = null;
    if (items.length > c.max_slices) {
      const rest = items.slice(c.max_slices);
      items = items.slice(0, c.max_slices);
      folded = {
        id: "__other__",
        name: `${c.other_text} (${rest.length})`,
        watts: rest.reduce((s, x) => s + x.watts, 0),
        color: dark ? OTHER_COLOR.dark : OTHER_COLOR.light,
        inert: true,
      };
    }

    // Stable color slots: an entity keeps its hue for the card's lifetime.
    const used = new Set(this._slots.values());
    for (const it of items) {
      if (it.color) continue;
      if (!this._slots.has(it.id)) {
        let slot = 0;
        while (used.has(slot)) slot++;
        this._slots.set(it.id, slot % palette.length);
        used.add(slot % palette.length);
      }
      it.color = palette[this._slots.get(it.id)];
    }
    // Release slots of entities that left the set (lets colors recycle cleanly).
    const present = new Set(items.map((i) => i.id));
    for (const key of [...this._slots.keys()]) {
      if (!present.has(key)) this._slots.delete(key);
    }

    const measured = items.reduce((s, x) => s + x.watts, 0) + (folded ? folded.watts : 0);

    // Total: entity, number, or fall back to the measured sum.
    let total = measured;
    let remainder = null;
    if (c.total_amount !== undefined) {
      const st = hass.states[c.total_amount];
      let t = NaN;
      if (st) t = toWatts(Number(st.state), st.attributes.unit_of_measurement);
      else if (isFinite(Number(c.total_amount))) t = Number(c.total_amount);
      if (isFinite(t) && t > 0) {
        total = Math.max(t, measured);
        const rest = t - measured;
        if (rest > 0) {
          remainder = {
            id: "__remainder__",
            name: c.unknown_text,
            watts: rest,
            color: dark ? REMAINDER_COLOR.dark : REMAINDER_COLOR.light,
            inert: true,
          };
        }
      }
    }

    const slices = [...items];
    if (folded) slices.push(folded);
    if (remainder) slices.push(remainder);

    const fmt = (watts) => {
      const v = c.display_unit === "kW" ? watts / 1000 : c.display_unit === "MW" ? watts / 1000000 : watts;
      return `${v.toLocaleString(undefined, {
        minimumFractionDigits: c.decimals,
        maximumFractionDigits: c.decimals,
      })}`;
    };

    for (const s of slices) {
      s.valueText = fmt(s.watts);
      s.pct = total > 0 ? (s.watts / total) * 100 : 0;
      s.pctText = s.pct >= 0.95 ? `${Math.round(s.pct)}%` : "<1%";
    }

    const model = {
      slices,
      totalText: fmt(total),
      unit: c.display_unit,
      dark,
    };
    // Diff key: only what is actually displayed. Sub-resolution jitter in the
    // source sensors therefore causes no re-render at all.
    model.key = JSON.stringify([
      dark,
      model.totalText,
      slices.map((s) => [s.id, s.name, s.valueText, s.pctText, s.color]),
    ]);
    return model;
  }

  _render(model) {
    this._modelKey = model.key;
    this._pendingModel = null;
    this._updatePausedBadge();

    const empty = model.slices.length === 0;
    this._layoutEl.style.display = empty ? "none" : "";
    this._emptyEl.style.display = empty ? "" : "none";
    if (empty) {
      this._emptyEl.textContent = "No matching entities";
      return;
    }

    if (this._config.style === "bar") this._renderBar(model);
    else this._renderPie(model);

    // dense header line: the total on the right
    if (this._hdrEl) {
      const tot = this._hdrEl.querySelector(".tot");
      tot.innerHTML = "";
      const b = document.createElement("b");
      b.textContent = model.totalText;
      tot.append(b, ` ${model.unit}`);
    }

    // --- legend (safe to rebuild: renders never happen while hovered) ---
    this._renderLegend(model);
    this._model = model;

    // dense: decide which % labels fit once the new sizes are laid out
    if (this._config.density !== "spaced") requestAnimationFrame(() => this._fit());
  }

  // Dense only. Each % is shown exactly once: inside its block / slice when the text fits
  // there, otherwise on that slice's legend entry. Labels get dark or light text to suit
  // their slice's colour. Tells a battman-pie-pair around us what ended up where.
  _fit() {
    const model = this._model;
    if (!model) return;
    // not laid out yet (hidden tab, collapsed section): keep what we had, the
    // ResizeObserver calls again once there's a size to measure
    if (this._chartEl.clientWidth === 0) return;

    const rest = new Set();
    if (this._config.style === "bar") {
      const trackW = this._trackEl.clientWidth;
      for (const s of model.slices) {
        const el = this._arcs.get(s.id);
        if (!el) continue;
        const lbl = el.firstElementChild;
        lbl.textContent = s.pctText;
        // the block's final width (it may still be animating towards it)
        const room = (trackW * parseFloat(el.style.width || "0")) / 100;
        const fits = lbl.scrollWidth + 4 <= room;
        lbl.style.visibility = fits ? "" : "hidden";
        if (fits) lbl.style.color = textOn(getComputedStyle(el).backgroundColor);
        else rest.add(s.id);
      }
    } else {
      for (const s of model.slices) {
        const lbl = this._labels.get(s.id);
        const arc = this._arcs.get(s.id);
        if (!lbl || !arc) continue;
        // the slice's length along the ring's centre line, in the same svg units as the
        // text (the ring's circumference is 100); a little padding at each end
        const arcLen = Math.max(s.pct - (model.slices.length > 1 ? this._config.slice_gap : 0), 0);
        // measured while shown-but-invisible: a display:none text measures 0 wide
        lbl.style.display = "";
        let fits = false;
        try {
          fits = lbl.getBBox().width + 1.2 <= arcLen * 0.97;
        } catch (e) {
          fits = false;   // not rendered: treat as not fitting, the legend shows it
        }
        lbl.style.visibility = fits ? "" : "hidden";
        if (fits) lbl.style.fill = textOn(getComputedStyle(arc).stroke);
        else rest.add(s.id);
      }
    }
    this._rest = rest;

    // the legend shows the % of exactly the slices that have none in the chart
    for (const row of this._legendEl.children) {
      const s = model.slices.find((x) => x.id === row.dataset.id);
      const pct = row.querySelector(".pct");
      if (s && pct) pct.textContent = rest.has(s.id) ? s.pctText : "";
    }

    // a battman-pie-pair builds its header total and shared legend from this
    this.dispatchEvent(new CustomEvent("battman-pie-fit", { detail: { model, rest } }));
  }

  // style: bar — blocks laid along one bar, the same slices and gaps as the doughnut's arcs
  _renderBar(model) {
    const GAP = model.slices.length > 1 ? this._config.slice_gap : 0;
    const minPctLabel = this._config.min_pct_label ?? 0;
    let start = 0;
    const seen = new Set();
    for (const s of model.slices) {
      seen.add(s.id);
      let el = this._arcs.get(s.id);
      const isNew = !el;
      if (isNew) {
        el = document.createElement("div");
        el.className = "seg";
        el.style.left = `${start}%`;
        el.style.width = "0%";
        el.innerHTML = `<span class="seg-label"></span>`;
        this._attachArcEvents(el, s.id);
        this._trackEl.appendChild(el);
        this._arcs.set(s.id, el);
      }
      const len = Math.max(s.pct - GAP, 0.15);
      const left = start + GAP / 2;
      const lbl = el.firstElementChild;
      lbl.textContent = s.pct >= minPctLabel ? s.pctText : "";
      const apply = () => {
        el.style.background = s.color;
        el.style.left = `${left}%`;
        el.style.width = `${len}%`;
        // the % only when it fits in the block (at its final width)
        const room = (this._trackEl.clientWidth * len) / 100;
        lbl.style.visibility = lbl.textContent && lbl.scrollWidth <= room ? "" : "hidden";
      };
      if (isNew) requestAnimationFrame(apply);
      else apply();
      start += s.pct;
    }
    for (const [id, el] of [...this._arcs.entries()].filter(([id]) => !seen.has(id))) {
      this._arcs.delete(id);
      el.style.width = "0%";
      setTimeout(() => el.remove(), 650);
    }
    this._totalEl.innerHTML = "";
    const b = document.createElement("b");
    b.textContent = model.totalText;
    this._totalEl.append(b, ` ${model.unit}`);
  }

  _renderPie(model) {
    // --- doughnut arcs (stroke-dasharray technique, C = 100) ---
    const R = 15.91549431;
    const GAP = model.slices.length > 1 ? this._config.slice_gap : 0;
    let start = 0;
    const seen = new Set();
    for (const s of model.slices) {
      seen.add(s.id);
      let el = this._arcs.get(s.id);
      const isNew = !el;
      if (isNew) {
        el = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        el.setAttribute("class", "arc");
        el.setAttribute("cx", "21");
        el.setAttribute("cy", "21");
        el.setAttribute("r", String(R));
        el.setAttribute("stroke-dasharray", "0 100");
        el.setAttribute("stroke-dashoffset", "125");
        this._attachArcEvents(el, s.id);
        this._arcG.appendChild(el);
        this._arcs.set(s.id, el);
      }
      const len = Math.max(s.pct - GAP, 0.15);
      const dashStart = start + GAP / 2;
      const apply = () => {
        el.style.stroke = s.color;
        el.setAttribute("stroke-dasharray", `${len} ${100 - len}`);
        el.setAttribute("stroke-dashoffset", String(125 - dashStart));
      };
      if (isNew) requestAnimationFrame(apply);
      else apply();

      // --- on-ring percentage label ---
      let lbl = this._labels.get(s.id);
      if (!lbl) {
        lbl = document.createElementNS("http://www.w3.org/2000/svg", "text");
        lbl.setAttribute("class", "pct-label");
        lbl.setAttribute("text-anchor", "middle");
        lbl.setAttribute("dominant-baseline", "middle");
        lbl.setAttribute("font-size", "4");
        lbl.setAttribute("font-weight", "600");
        lbl.style.pointerEvents = "none";
        // dense: stays invisible until _fit() has measured it
        if (this._config.density !== "spaced") lbl.style.visibility = "hidden";
        this._lblG.appendChild(lbl);
        this._labels.set(s.id, lbl);
      }
      const minPctLabel = this._config.min_pct_label ?? 0;
      if (this._config.density !== "spaced") {
        // dense: on the ring's centre line, inside the slice; _fit() shows it only if it
        // fits there and picks its colour (min_pct_label doesn't apply: fit decides)
        const midPct = start + s.pct / 2;
        const angleRad = (((midPct / 100) * 360 - 90) * Math.PI) / 180;
        lbl.setAttribute("x", (21 + R * Math.cos(angleRad)).toFixed(2));
        lbl.setAttribute("y", (21 + R * Math.sin(angleRad)).toFixed(2));
        lbl.setAttribute("font-size", "3.4");
        lbl.setAttribute("font-weight", "700");
        lbl.style.display = "";
        lbl.textContent = s.pctText;
      } else if (s.pct >= minPctLabel) {
        const midPct = start + s.pct / 2;
        const angleRad = (((midPct / 100) * 360 - 90) * Math.PI) / 180;
        const labelR = R + 9;
        lbl.setAttribute("x", (21 + labelR * Math.cos(angleRad)).toFixed(2));
        lbl.setAttribute("y", (21 + labelR * Math.sin(angleRad)).toFixed(2));
        lbl.style.fill = s.color;
        lbl.style.display = "";
        lbl.textContent = s.pctText;
      } else {
        lbl.style.display = "none";
      }

      start += s.pct;
    }
    // Remove arcs whose slice left the set (shrink out, then detach).
    for (const [id, el] of [...this._arcs.entries()].filter(([id]) => !seen.has(id))) {
      this._arcs.delete(id);
      el.setAttribute("stroke-dasharray", "0 100");
      setTimeout(() => el.remove(), 650);
    }
    // Remove labels whose slice left the set.
    for (const [id, el] of [...this._labels.entries()].filter(([id]) => !seen.has(id))) {
      this._labels.delete(id);
      el.remove();
    }

    // --- center label ---
    if (this._config.density === "spaced") {
      this._centerEl.querySelector(".value").textContent = model.totalText;
      this._centerEl.querySelector(".unit").textContent = model.unit;
    } else {
      // dense: the total is in the header line; the hole shows the caption (compact
      // pair: "Gen" / "Demand") or nothing
      const cap = this._config.density === "compact" ? this._config.caption || "" : "";
      this._centerEl.style.display = cap ? "" : "none";
      this._centerEl.querySelector(".value").textContent = cap;
      this._centerEl.querySelector(".unit").textContent = "";
    }
  }

  _renderLegend(model) {
    this._legendEl.classList.toggle("hide-val", !!this._config.hide_legend_value);
    this._legendEl.innerHTML = "";
    // a bar's legend names every block (the small ones have no label inside them)
    // dense: every slice is listed (its % is either in the chart or here)
    const dense = this._config.density !== "spaced";
    const minPctLegend = dense ? 0 : this._config.min_pct_legend ??
      (this._config.style === "bar" ? 0 : this._config.min_pct_label ?? 0);
    for (const s of model.slices) {
      if (s.pct < minPctLegend) continue;
      const row = document.createElement("div");
      row.className = "row" + (s.inert ? " inert" : "");
      row.dataset.id = s.id;
      row.innerHTML = `
        <span class="dot"></span>
        <span class="name"></span>
        <span class="val"></span>
        <span class="pct"></span>`;
      row.querySelector(".dot").style.background = s.color;
      row.querySelector(".name").textContent = s.name;
      row.querySelector(".val").textContent = `${s.valueText} ${model.unit}`;
      // dense: the % only for slices whose label didn't fit in the chart last time
      // (_fit() runs right after this and sets it for the new sizes)
      row.querySelector(".pct").textContent = !dense || this._rest.has(s.id) ? s.pctText : "";
      row.addEventListener("mouseenter", () => this._highlight(s.id, true));
      row.addEventListener("mouseleave", () => this._highlight(s.id, false));
      if (!s.inert) {
        row.addEventListener("click", () => this._moreInfo(s.id));
      }
      this._legendEl.appendChild(row);
    }
  }

  _attachArcEvents(el, id) {
    el.dataset.id = id;
    el.addEventListener("mouseenter", () => this._highlight(id, true));
    el.addEventListener("mouseleave", () => {
      this._highlight(id, false);
      this._tooltipEl.style.display = "none";
    });
    el.addEventListener("mousemove", (ev) => this._showTooltip(id, ev));
    el.addEventListener("click", () => {
      if (!id.startsWith("__")) this._moreInfo(id);
    });
  }

  _highlight(id, on) {
    for (const [aid, el] of this._arcs) {
      el.classList.toggle("hot", on && aid === id);
      el.classList.toggle("dim", on && aid !== id);
    }
    for (const row of this._legendEl.children) {
      row.classList.toggle("hot", on && row.dataset.id === id);
    }
  }

  _showTooltip(id, ev) {
    const s = this._model && this._model.slices.find((x) => x.id === id);
    if (!s) return;
    const tt = this._tooltipEl;
    tt.textContent = `${s.name}: ${s.valueText} ${this._model.unit} (${s.pctText})`;
    tt.style.display = "block";
    const rect = this._chartEl.getBoundingClientRect();
    let x = ev.clientX - rect.left + 12;
    let y = ev.clientY - rect.top - 10;
    tt.style.left = `${Math.min(x, rect.width - tt.offsetWidth - 4)}px`;
    tt.style.top = `${Math.max(y, 0)}px`;
  }

  _moreInfo(entityId) {
    const members = this._groups && this._groups.get(entityId);
    if (members) entityId = members[0];       // a group opens its first member
    this.dispatchEvent(new CustomEvent("hass-more-info", {
      detail: { entityId },
      bubbles: true,
      composed: true,
    }));
  }

  getCardSize() {
    if (this._config && this._config.density !== "spaced") return this._config.style === "bar" ? 2 : 3;
    return this._config && this._config.style === "bar" ? 2 : 4;
  }

  getGridOptions() {
    // dense cards are as tall as their content
    if (this._config && this._config.density !== "spaced") return { columns: 12, rows: "auto", min_columns: 6 };
    if (this._config && this._config.style === "bar") return { columns: 12, rows: "auto", min_columns: 6 };
    return { columns: 12, rows: 4, min_columns: 6, min_rows: 3 };
  }
}

battmanDefine("battman-pie-card", PowerPieCard);

// --- battman-pie-pair (v0.68.0) ------------------------------------------------
// One card with two charts: the NEM mix's compact density.
//   { type: custom:battman-pie-pair, title, style: pie|bar, cards: [ <pie card>, <pie card> ] }
// Each entry is a battman-pie-card config; its `caption` names it ("Gen", "Demand").
//   style: pie  the two rings side by side, each with its own legend under it
//   style: bar  two labelled bars, one per row, on the same scale, one shared legend under both
// The header total is the first chart's. The charts are drawn bare (no card of their own) at
// compact density; each tells us (battman-pie-fit) which of its %s didn't fit inside it, and
// the shared bar legend shows exactly those.

class BattmanPiePair extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._fits = [];   // per chart: { model, rest } from its last battman-pie-fit
  }

  setConfig(config) {
    if (!Array.isArray(config.cards) || config.cards.length !== 2) {
      throw new Error("battman-pie-pair: needs `cards:` with exactly two pie card configs");
    }
    this._config = { ...config, style: config.style === "bar" ? "bar" : "pie" };
    this._build();
    if (this._hass) this.hass = this._hass;
  }

  _build() {
    const bar = this._config.style === "bar";
    const style = document.createElement("style");
    style.textContent = `
      :host { display: block; height: 100%; }
      ha-card { height: 100%; padding: 10px 14px 10px; box-sizing: border-box; }
      .hdr { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; margin-bottom: 6px; }
      .hdr .t {
        font-size: 16px; font-weight: 500; color: var(--secondary-text-color, #52514e);
        overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      }
      .hdr .tot { font-size: 13px; color: var(--secondary-text-color, #52514e); white-space: nowrap; }
      .hdr .tot b { font-size: 15px; font-weight: 600; color: var(--primary-text-color, #0b0b0b); }
      /* the charts are custom elements (inline by default): make them blocks */
      battman-pie-card { display: block; min-width: 0; }
      /* pies: two halves side by side */
      .halves { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
      /* bars: label column + bar column, one row per chart */
      .rows { display: grid; grid-template-columns: auto 1fr; gap: 6px 8px; align-items: center; }
      .rows .rl { font-size: 12px; color: var(--secondary-text-color, #52514e); }
      /* the shared bar legend: one wrapping row */
      .legend {
        display: flex; flex-wrap: wrap; justify-content: center; gap: 0 8px; margin-top: 6px;
      }
      .row {
        display: grid; grid-template-columns: 8px auto auto; gap: 0 5px; align-items: center;
        padding: 0 2px; border-radius: 6px; font-size: 12px; cursor: pointer; user-select: none;
      }
      .row:hover { background: var(--secondary-background-color, rgba(127,127,127,.12)); }
      .row .dot { width: 8px; height: 8px; border-radius: 50%; }
      .row .name { color: var(--primary-text-color, #0b0b0b); white-space: nowrap; }
      .row .pct { color: var(--secondary-text-color, #52514e); font-variant-numeric: tabular-nums; }
    `;
    const card = document.createElement("ha-card");
    card.innerHTML = `<div class="hdr"><span class="t"></span><span class="tot"></span></div>`;
    card.querySelector(".t").textContent = this._config.title || "";
    this._totEl = card.querySelector(".tot");

    // the two charts, compact and bare
    this._charts = this._config.cards.map((c, i) => {
      const el = document.createElement("battman-pie-card");
      el.setConfig({
        ...c,
        style: this._config.style,
        density: "compact",
        bare: true,
        title: undefined,
        // bars: the pair draws one legend for both
        legend: bar ? "none" : c.legend,
      });
      el.addEventListener("battman-pie-fit", (ev) => {
        this._fits[i] = ev.detail;
        this._update();
      });
      return el;
    });

    let body;
    if (bar) {
      body = document.createElement("div");
      body.className = "rows";
      this._config.cards.forEach((c, i) => {
        const lab = document.createElement("span");
        lab.className = "rl";
        lab.textContent = c.caption || "";
        body.append(lab, this._charts[i]);
      });
      this._legendEl = document.createElement("div");
      this._legendEl.className = "legend";
      card.append(body, this._legendEl);
    } else {
      body = document.createElement("div");
      body.className = "halves";
      body.append(...this._charts);
      this._legendEl = null;
      card.append(body);
    }
    this.shadowRoot.replaceChildren(style, card);
    this._fits = [];
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._charts) return;
    for (const el of this._charts) el.hass = hass;
  }

  get hass() {
    return this._hass;
  }

  // Header total (first chart's) and, for bars, the shared legend
  _update() {
    const first = this._fits[0];
    if (first) {
      this._totEl.innerHTML = "";
      const b = document.createElement("b");
      b.textContent = first.model.totalText;
      this._totEl.append(b, ` ${first.model.unit}`);
    }
    if (!this._legendEl) return;

    // one entry per slice name, in the first chart's order then the second's new ones;
    // a name in both charts (e.g. rooftop solar) lists the %s that didn't fit, " / " between
    const entries = new Map();   // name -> { color, pcts: [], ids: [[chart, id]] }
    this._fits.forEach((fit, i) => {
      if (!fit) return;
      for (const s of fit.model.slices) {
        let e = entries.get(s.name);
        if (!e) {
          e = { color: s.color, pcts: [], ids: [] };
          entries.set(s.name, e);
        }
        e.ids.push([i, s.id]);
        if (fit.rest.has(s.id)) e.pcts.push(s.pctText);
      }
    });

    this._legendEl.innerHTML = "";
    for (const [name, e] of entries) {
      const row = document.createElement("div");
      row.className = "row";
      row.innerHTML = `<span class="dot"></span><span class="name"></span><span class="pct"></span>`;
      row.querySelector(".dot").style.background = e.color;
      row.querySelector(".name").textContent = name;
      row.querySelector(".pct").textContent = e.pcts.join(" / ");
      // hover lights the slice in every chart that has it; a tap opens the first one's sensor
      row.addEventListener("mouseenter", () => e.ids.forEach(([i, id]) => this._charts[i]._highlight(id, true)));
      row.addEventListener("mouseleave", () => e.ids.forEach(([i, id]) => this._charts[i]._highlight(id, false)));
      if (!e.ids[0][1].startsWith("__")) {
        row.addEventListener("click", () => this._charts[e.ids[0][0]]._moreInfo(e.ids[0][1]));
      }
      this._legendEl.append(row);
    }
  }

  getCardSize() {
    return 3;
  }

  getGridOptions() {
    return { columns: 12, rows: "auto", min_columns: 6 };
  }
}

battmanDefine("battman-pie-pair", BattmanPiePair);

// --- GUI editor ------------------------------------------------------------
//
// Uses HA's native ha-form + selectors. The common filter case (one include
// glob + one "hide below N W" exclude) gets first-class GUI fields; anything
// more complex falls back to an object (YAML) sub-editor for just the filter,
// while every other option stays GUI-editable.

const MANAGED_KEYS = ["style", "title", "total_amount", "display_unit", "decimals",
  "unknown_text", "other_text", "max_slices", "sort", "slice_gap", "legend"];

const EDITOR_LABELS = {
  style: "Chart style",
  title: "Title",
  total_amount: "Total sensor (derives the unmeasured slice)",
  display_unit: "Display unit",
  decimals: "Decimals",
  unknown_text: "Label for unmeasured remainder",
  other_text: "Label for folded small slices",
  max_slices: "Max colored slices",
  sort: "Sort order",
  slice_gap: "Gap between slices (% of circle)",
  legend: "Legend position",
  filter_pattern: "Include entities matching (glob, e.g. *_pwr*)",
  filter_min: "Hide entities below (W)",
  filter: "Filter (advanced — too complex for the simple fields)",
};

class PowerPieCardEditor extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._initialized = false;
  }

  setConfig(config) {
    this._config = { ...config };
    this._analyzeFilter();
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._form) this._form.hass = hass;
  }

  // Simple-filter detection: at most one include rule using only
  // entity_id (+ optional domain, kept as passthrough), and at most one
  // exclude rule of the form {state: "< N"}.
  _analyzeFilter() {
    const f = this._config.filter;
    this._simpleFilter = true;
    this._includeExtra = {};
    this._pattern = "";
    this._min = undefined;
    if (!f) return;
    const inc = f.include || [];
    const exc = f.exclude || [];
    if (inc.length > 1 || exc.length > 1) { this._simpleFilter = false; return; }
    if (inc.length === 1) {
      const rule = { ...inc[0] };
      delete rule.options;
      const { entity_id, domain, ...rest } = rule;
      if (Object.keys(rest).length || !entity_id) { this._simpleFilter = false; return; }
      this._pattern = entity_id;
      if (domain) this._includeExtra.domain = domain;
    }
    if (exc.length === 1) {
      const rule = { ...exc[0] };
      delete rule.options;
      const keys = Object.keys(rule);
      const m = keys.length === 1 && keys[0] === "state" &&
        String(rule.state).match(/^\s*<\s*(-?[\d.]+)\s*$/);
      if (!m) { this._simpleFilter = false; return; }
      this._min = Number(m[1]);
    }
  }

  async _ensureHaForm() {
    if (customElements.get("ha-form")) return;
    // Force HA to register ha-form + selectors by loading a built-in
    // card editor once (standard custom-card technique).
    const helpers = await window.loadCardHelpers?.();
    if (helpers) {
      const card = await helpers.createCardElement({ type: "entities", entities: [] });
      await card.constructor.getConfigElement?.();
    }
    await customElements.whenDefined("ha-form");
  }

  async _render() {
    if (!this._initialized) {
      this._initialized = true;
      const style = document.createElement("style");
      style.textContent = ":host { display: block; } ha-form { display: block; }";
      this._mount = document.createElement("div");
      this.shadowRoot.append(style, this._mount);
      await this._ensureHaForm();
      this._form = document.createElement("ha-form");
      this._form.computeLabel = (s) => EDITOR_LABELS[s.name] || s.name;
      this._form.addEventListener("value-changed", (ev) => this._valueChanged(ev));
      this._mount.append(this._form);
    }
    if (!this._form) return;

    const c = this._config;
    const schema = [
      {
        name: "style",
        selector: { select: { mode: "dropdown", options: [
          { value: "pie", label: "Pie (doughnut)" }, { value: "bar", label: "Bar" },
        ] } },
      },
      { name: "title", selector: { text: {} } },
      { name: "total_amount", selector: { entity: { domain: "sensor" } } },
      {
        name: "display_unit",
        selector: { select: { mode: "dropdown", options: [
          { value: "W", label: "W" }, { value: "kW", label: "kW" }, { value: "MW", label: "MW" },
        ] } },
      },
      { name: "decimals", selector: { number: { min: 0, max: 3, step: 1, mode: "box" } } },
    ];
    if (this._simpleFilter) {
      schema.push(
        { name: "filter_pattern", selector: { text: {} } },
        { name: "filter_min", selector: { number: { min: 0, step: 1, mode: "box", unit_of_measurement: "W" } } },
      );
    } else {
      schema.push({ name: "filter", selector: { object: {} } });
    }
    schema.push(
      { name: "unknown_text", selector: { text: {} } },
      { name: "other_text", selector: { text: {} } },
      { name: "max_slices", selector: { number: { min: 1, max: 8, step: 1, mode: "box" } } },
      { name: "slice_gap", selector: { number: { min: 0, max: 5, step: 0.1, mode: "box" } } },
      {
        name: "legend",
        selector: { select: { mode: "dropdown", options: [
          { value: "auto", label: "Auto (responsive)" },
          { value: "top", label: "Top" },
          { value: "bottom", label: "Bottom" },
          { value: "left", label: "Left" },
          { value: "right", label: "Right" },
          { value: "none", label: "Hidden" },
        ] } },
      },
      {
        name: "sort",
        selector: { select: { mode: "dropdown", options: [
          { value: "max", label: "Largest first" }, { value: "none", label: "Config order" },
        ] } },
      },
    );

    const data = {};
    for (const k of MANAGED_KEYS) if (c[k] !== undefined) data[k] = c[k];
    if (data.unknown_text === undefined && c.unknownText !== undefined) {
      data.unknown_text = c.unknownText;
    }
    if (this._simpleFilter) {
      if (this._pattern) data.filter_pattern = this._pattern;
      if (this._min !== undefined) data.filter_min = this._min;
    } else if (c.filter !== undefined) {
      data.filter = c.filter;
    }

    this._form.schema = schema;
    this._form.data = data;
    if (this._hass) this._form.hass = this._hass;
  }

  _valueChanged(ev) {
    ev.stopPropagation();
    const d = ev.detail.value || {};
    const cfg = { ...this._config };
    delete cfg.unknownText; // normalize legacy alias on save
    for (const k of MANAGED_KEYS) {
      if (d[k] === undefined || d[k] === "") delete cfg[k];
      else cfg[k] = d[k];
    }
    if (this._simpleFilter) {
      const include = [];
      if (d.filter_pattern) include.push({ ...this._includeExtra, entity_id: d.filter_pattern });
      const exclude = [];
      if (typeof d.filter_min === "number" && d.filter_min > 0) {
        exclude.push({ state: `< ${d.filter_min}` });
      }
      if (include.length || exclude.length) cfg.filter = { include, exclude };
      else delete cfg.filter;
    } else if (d.filter !== undefined) {
      cfg.filter = d.filter;
    }
    this._config = cfg;
    this._analyzeFilter();
    this.dispatchEvent(new CustomEvent("config-changed", {
      detail: { config: cfg },
      bubbles: true,
      composed: true,
    }));
  }
}

battmanDefine("battman-pie-card-editor", PowerPieCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "battman-pie-card",
  name: "Battman Pie",
  description:
    "Doughnut or stacked bar chart with built-in entity filtering, sorted value legend, and freeze-on-hover updates.",
  documentationURL: "https://github.com/AJErazzor/battman",
});

console.info(
  `%c BATTMAN-PIE-CARD %c v${VERSION} `,
  "color: #fff; background: #2a78d6; font-weight: 600;",
  "color: #2a78d6; background: #fff; font-weight: 600;"
);
