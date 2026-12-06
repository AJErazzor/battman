// Battman Solar forecast chart: custom:battman-solar-forecast-chart.
// Today's solar against Solcast's forecast, as a chart:
//   - a header of big numbers: today's actual, forecast (estimate, 10%, 90%) and what's left, and a
//     Tomorrow row (estimate, 10%, 90%), each one an option
//   - lines: solar power, Solcast's forecast (a faint fill) and its 10% / 90%
//   - shading where the panels made nothing while Solcast expected sun ("Solar off")
//   - a dotted Now marker, and Today / 24h / 48h / 7d pills
// Tap a name under the chart to hide or show that line; the range and the hidden lines are kept per
// device. Every colour is a Battman theme colour. The figures are worked out in battman-solar-forecast-data.js.

import { BattmanCardBase, SIGEN, battmanDefine, battmanPicker, cssVar, esc, loadChartJs, missingThemeVars } from "./battman-card-base.js";
import {
  DEFAULT_RANGE, RANGES, SERIES, STEP_MS,
  dayStart, forecastOnGrid, forecastPoints, grid, historyOnGrid, kwAxisMax, kwAxisStep, num, rangeWindow, solarOffBlocks,
  sunHours, tomorrowRating, tzOffsetMs,
} from "./battman-solar-forecast-data.js";

const SAVE_KEY = "battman.solarForecastChart";
const HISTORY_EVERY_MS = 5 * 60 * 1000;   // history is fetched again this often (the chart redraws every minute)

// ---- the card's options, and what each starts as ----
// To start: the header's Actual, Forecast, Forecast 10%, Left and Left 10%; solar, the forecast and
// its 10%, shaded like areas; the Now marker. The extras (the 90% figures, the Tomorrow row, the Solar off shading) are
// there to turn on.
const DEFAULTS = {
  title: "Solar forecast",
  default_range: DEFAULT_RANGE,
  chart_height: 300,
  // header: today
  show_actual: true,
  show_forecast: true,
  show_forecast10: true,
  show_forecast90: false,
  show_left: true,
  show_left10: true,
  show_left90: false,
  // header: tomorrow
  show_tomorrow: false,
  show_tomorrow10: false,
  show_tomorrow90: false,
  // the Tomorrow numbers coloured against the battery: green (fills it), yellow (nearly),
  // red (under tomorrow_red_below % of it). Off: each in its line's colour, like today's.
  rate_tomorrow: false,
  tomorrow_red_below: 50,
  // the chart
  line_solar: true,
  line_forecast: true,
  line_forecast10: true,
  line_forecast90: false,
  shade_forecast: true,        // the forecast and its 10% as shaded areas (no outline); off: as lines
  grey_forecast: false,        // the forecasts in greys (header and chart); off: each in its own colour
  kw_wide_steps: false,        // the kW axis in 2 kW steps past 10 kW (5 past 20); off: a line at every kW
  show_solar_off: false,
  show_now: true,
  // entities (Sigen's and Solcast's own names; change them for other hardware)
  solar_power: SIGEN.pv_power,
  solar_today: SIGEN.solar_today,
  forecast_today: "sensor.solcast_pv_forecast_forecast_today",
  forecast_tomorrow: "sensor.solcast_pv_forecast_forecast_tomorrow",
  forecast_remaining: "sensor.solcast_pv_forecast_forecast_remaining_today",
  battery_capacity: SIGEN.rated_energy_capacity,   // kWh (or Wh); only read with rate_tomorrow on
};
const CONFIG_KEYS = ["type", "grid_options", "view_layout", "visibility", ...Object.keys(DEFAULTS)];

// ---- the header numbers ----
// option: its show_ key; entity: the option naming its sensor; attr: an attribute instead of the state.
// line: the chart line it goes with, whose colour it takes (so a number and its line or area match).
const TODAY_STATS = [
  { option: "show_actual", label: "Actual", entity: "solar_today", line: "solar" },
  { option: "show_forecast", label: "Forecast", entity: "forecast_today", line: "forecast" },
  { option: "show_forecast10", label: "Forecast 10%", entity: "forecast_today", attr: "estimate10", line: "forecast10" },
  { option: "show_forecast90", label: "Forecast 90%", entity: "forecast_today", attr: "estimate90", line: "forecast90" },
  { option: "show_left", label: "Left", entity: "forecast_remaining", line: "forecast" },
  { option: "show_left10", label: "Left 10%", entity: "forecast_remaining", attr: "estimate10", line: "forecast10" },
  { option: "show_left90", label: "Left 90%", entity: "forecast_remaining", attr: "estimate90", line: "forecast90" },
];
const TOMORROW_STATS = [
  { option: "show_tomorrow", label: "Forecast", entity: "forecast_tomorrow", line: "forecast" },
  { option: "show_tomorrow10", label: "10%", entity: "forecast_tomorrow", attr: "estimate10", line: "forecast10" },
  { option: "show_tomorrow90", label: "90%", entity: "forecast_tomorrow", attr: "estimate90", line: "forecast90" },
];
// grey_forecast: the forecast numbers in this grey (Actual keeps solar's colour)
const GREY_TEXT = "--battman-text-muted";
// rate_tomorrow: the Tomorrow numbers' colours, by how they compare with the battery's capacity
const RATING_COLOUR = { full: "--battman-green", nearly: "--battman-yellow", bad: "--battman-red" };

// ---- the lines: their option, sensor and theme colour ----
const LINE = {
  solar: { option: "line_solar", entity: "solar_power", colour: "--battman-orange", width: 2 },
  // colour: the line, and its header numbers. fill: the faint wash under the forecast when it's a line.
  // shade: its area when shade_forecast is on. The 10% area runs from 0 up to the 10% line in sky; the
  // forecast's area is the band above it, from the 10% line up to the forecast, in amber (no overlap, so
  // no muddy mix). greyShade: the area with grey_forecast on; both from 0, the 10%'s lighter grey drawn over the forecast's.
  forecast: { option: "line_forecast", colour: "--battman-amber", fill: "--battman-amber-wash",
    shade: "--battman-amber-border-light", greyShade: "--battman-border-neutral", width: 1.5 },
  forecast10: { option: "line_forecast10", colour: "--battman-sky",
    shade: "--battman-sky-border-light", greyShade: "--battman-text-dim", width: 1.5 },
  // the theme's green, so 10% and 90% are easy to tell apart (teal is too close to sky)
  forecast90: { option: "line_forecast90", colour: "--battman-green", width: 1.5 },
};
const GRID_LINE = "--battman-text-dim";         // the dotted kW lines across the chart
const SCRUB_LINE = "--battman-red";             // the finger / mouse scrub line, as on the log's charts
const OFF_ID = "solar_off";                     // the shading's legend entry
const OFF_COLOUR = "--battman-pink-border-soft";
const THEME_VARS = [...new Set([
  ...Object.values(LINE).flatMap((l) => [l.colour, l.fill, l.shade, l.greyShade].filter(Boolean)),
  OFF_COLOUR, GREY_TEXT, GRID_LINE, SCRUB_LINE, "--battman-text-muted", ...Object.values(RATING_COLOUR),
])];

// hours between time labels, per range (7d: one a day, at midnight). Today and Tomorrow are just the
// sun hours, so 2.
const TICK_H = { today: 2, tomorrow: 2, "24h": 3, "48h": 6, "7d": 24 };
// the ranges cut down to their sun hours (a single day each)
const SUN_RANGES = ["today", "tomorrow"];

class BattmanSolarForecastChartCard extends BattmanCardBase {
  static cardName = "Battman Solar forecast chart";
  static preview = "solar-forecast-chart.webp";
  static gridOptions = { columns: "full", rows: "auto" };

  // A card added from the card picker comes with every option written in, so its options editor
  // shows each one as it really is (the editor shows an option that isn't written in as off).
  static getStubConfig() {
    return { ...DEFAULTS };
  }

  static getConfigForm() {
    const bool = (name, label) => ({ name, label, selector: { boolean: {} } });
    const ent = (name, label) => ({ name, label, selector: { entity: { domain: "sensor" } } });
    return { schema: [
      { name: "title", label: "Title", selector: { text: {} } },
      { name: "default_range", label: "Range shown first", selector: { select: { mode: "dropdown",
        options: RANGES.map((r) => ({ value: r.id, label: r.label })) } } },
      { name: "", type: "expandable", title: "Header: today", schema: [{ name: "", type: "grid", schema: [
        bool("show_actual", "Actual"), bool("show_forecast", "Forecast"), bool("show_forecast10", "Forecast 10%"),
        bool("show_forecast90", "Forecast 90%"), bool("show_left", "Left"), bool("show_left10", "Left 10%"),
        bool("show_left90", "Left 90%")] }] },
      { name: "", type: "expandable", title: "Header: tomorrow", schema: [{ name: "", type: "grid", schema: [
        bool("show_tomorrow", "Forecast"), bool("show_tomorrow10", "10%"), bool("show_tomorrow90", "90%"),
        bool("rate_tomorrow", "Colour against the battery")] },
        { name: "tomorrow_red_below", label: "Red below (% of the battery)",
          selector: { number: { min: 0, max: 100, step: 5, mode: "box", unit_of_measurement: "%" } } }] },
      { name: "", type: "expandable", title: "Chart", schema: [
        { name: "", type: "grid", schema: [
          bool("line_solar", "Solar power"),
          bool("line_forecast", "Forecast"), bool("line_forecast10", "Forecast 10%"), bool("line_forecast90", "Forecast 90%"),
          bool("shade_forecast", "Shade the forecast and 10%"),
          bool("grey_forecast", "Forecasts in grey"),
          bool("kw_wide_steps", "Wider kW steps above 10 kW"),
          bool("show_solar_off", "Solar off shading"), bool("show_now", "Now marker")] },
        { name: "chart_height", label: "Chart height (px)", selector: { number: { min: 150, max: 800, step: 10, mode: "box" } } }] },
      { name: "", type: "expandable", title: "Entities", schema: [
        ent("solar_power", "Solar power (live)"), ent("solar_today", "Solar energy today"),
        ent("forecast_today", "Solcast forecast today"), ent("forecast_tomorrow", "Solcast forecast tomorrow"),
        ent("forecast_remaining", "Solcast forecast remaining today"),
        ent("battery_capacity", "Battery capacity (for the Tomorrow colours)")] },
    ] };
  }

  setConfig(config) {
    const extra = Object.keys(config || {}).filter((k) => !CONFIG_KEYS.includes(k));
    if (extra.length) throw new Error(`${this.constructor.cardName} has no option ${extra.join(", ")}.`);
    if (config.default_range && !RANGES.some((r) => r.id === config.default_range)) {
      throw new Error(`${this.constructor.cardName}: default_range must be one of ${RANGES.map((r) => r.id).join(", ")}.`);
    }
    this._config = config;
    this.opts = { ...DEFAULTS, ...config };
  }

  static css = `
    :host { display: block; }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    button { font-family: inherit; }
    ha-card { display: flex; flex-direction: column; overflow: hidden;
      background: var(--card-background-color); border: 1px solid var(--divider-color); border-radius: 12px;
      color: var(--primary-text-color); box-shadow: none; font-size: 16px; line-height: normal; padding: 12px 12px 8px;
      font-family: var(--battman-font,var(--primary-font-family,var(--ha-font-family-body,Roboto,sans-serif))); }
    .title { font-size: 18px; margin: 0 4px 8px; }
    .title small { font-size: 12px; color: var(--battman-text-muted); }
    /* header rows: big coloured numbers, a small name under each */
    .stats { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; margin: 0 4px 6px; }
    .stats.tomorrow { justify-content: flex-start; gap: 4px 34px; }
    .stat .v { font-size: 22px; font-weight: 600; line-height: 1.1; font-variant-numeric: tabular-nums; }
    .stat .n { font-size: 11px; color: var(--battman-text-muted); white-space: nowrap; }
    .rowlabel { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: var(--battman-text-muted);
      margin: 8px 4px 2px; padding-top: 6px; border-top: 1px solid var(--divider-color); }
    /* range pills */
    .pills { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 4px 8px; }
    .pill { padding: 5px 10px; border: 1px solid var(--divider-color); border-radius: 999px; background: transparent;
      color: var(--secondary-text-color); font: inherit; font-size: 12px; font-weight: 600; line-height: 1; cursor: pointer;
      -webkit-tap-highlight-color: transparent; transition: background .12s ease, border-color .12s ease, color .12s ease; }
    .pill:hover { color: var(--primary-text-color); }
    .pill.active { background: var(--battman-orange-soft-bg); border-color: var(--battman-orange-border-strong); color: var(--battman-orange); }
    /* pan-y: a sideways finger drag scrubs the chart (the red line and the tooltip follow it); up and
       down still scrolls the page */
    .chartWrap { position: relative; touch-action: pan-y; }
    .msg { padding: 24px; text-align: center; color: var(--secondary-text-color); font-size: 14px; }
  `;
  static html = `
    <ha-card>
      <div class="title" id="titleEl"></div>
      <div class="stats" id="today"></div>
      <div class="rowlabel" id="tmrwLabel">Tomorrow</div>
      <div class="stats tomorrow" id="tomorrow"></div>
      <div class="pills" id="pills"></div>
      <div class="chartWrap" id="wrap"><canvas id="c"></canvas></div>
      <div class="msg" id="msg" style="display:none"></div>
    </ha-card>`;

  run(root) {
    const card = this;
    const O = card.opts || { ...DEFAULTS };
    const $ = (id) => root.getElementById(id);
    let Chart = null, chart = null, chartProblem = "", FATAL = null, started = false, timer = null;
    let COL = {}, rangeId = O.default_range, hidden = new Set();
    let history = null;          // { from, fetchedAt, rows: { entity: [...] } }
    let inflight = null;         // the history fetch under way (a Promise), so two never overlap

    // the lines this card draws (an option turned off = not drawn at all, not even in the legend)
    const shownLines = SERIES.filter((sd) => O[LINE[sd.id].option]);
    // the sensors the history is fetched for
    const historyEntities = () => shownLines.filter((sd) => LINE[sd.id].entity).map((sd) => O[LINE[sd.id].entity]);

    // ---- kept per device: the range and the hidden lines ----
    function load() {
      try {
        const s = JSON.parse(localStorage.getItem(SAVE_KEY));
        if (s && RANGES.some((r) => r.id === s.range)) rangeId = s.range;
        if (s && Array.isArray(s.hidden)) hidden = new Set(s.hidden.filter((id) => id === OFF_ID || SERIES.some((sd) => sd.id === id)));
      } catch (e) { /* nothing kept yet, or storage blocked: the defaults */ }
    }
    function save() {
      try { localStorage.setItem(SAVE_KEY, JSON.stringify({ range: rangeId, hidden: [...hidden] })); } catch (e) { /* no storage */ }
    }

    // ---- colours, all from the theme ----
    function readColors() {
      const c = (v) => cssVar(card, v);
      COL = { grid: c("--divider-color"), scrub: c(SCRUB_LINE), cardBg: c("--card-background-color"), gridLine: c(GRID_LINE), muted: c("--battman-text-muted"), text: c("--primary-text-color"), off: c(OFF_COLOUR) };
      for (const id in LINE) {
        COL[id] = c(LINE[id].colour);
        if (LINE[id].fill) COL[id + "_fill"] = c(LINE[id].fill);
        if (LINE[id].shade) COL[id + "_shade"] = c(LINE[id].shade);
        if (LINE[id].greyShade) COL[id + "_grey"] = c(LINE[id].greyShade);
      }
      const ff = c("--primary-font-family");
      if (ff && Chart) Chart.defaults.font.family = ff;
    }

    // ---- a sensor's value: kW / kWh (W and Wh are converted), or null ----
    function reading(entityId, attr) {
      const st = card.hass.states[entityId];
      if (!st) return null;
      const v = num(attr ? st.attributes[attr] : st.state);
      if (v === null) return null;
      const unit = (st.attributes.unit_of_measurement || "").trim();
      return unit === "W" || unit === "Wh" ? v / 1000 : v;
    }
    const scaleOf = (entityId) => {
      const st = card.hass.states[entityId];
      const unit = st ? (st.attributes.unit_of_measurement || "").trim() : "";
      return unit === "W" || unit === "Wh" ? 0.001 : 1;
    };

    // ---- the header ----
    // rated: colour each number by how it compares with the battery (the Tomorrow row, with rate_tomorrow)
    function statsHtml(list, rated = false) {
      const capacity = rated ? reading(O.battery_capacity) : null;
      return list
        .filter((s) => O[s.option])
        .map((s) => {
          const v = reading(O[s.entity], s.attr);
          // the colour of its line; in grey_forecast, the forecasts in grey
          let colour = O.grey_forecast && s.line !== "solar" ? GREY_TEXT : LINE[s.line].colour;
          // rated: green / yellow / red against the battery instead (no number or no capacity: as above)
          const rating = rated ? tomorrowRating(v, capacity, O.tomorrow_red_below) : null;
          if (rating) colour = RATING_COLOUR[rating];
          return `<div class="stat">
              <div class="v" style="color:var(${colour})">${v === null ? "–" : v.toFixed(1)}</div>
              <div class="n">${esc(s.label)}</div>
            </div>`;
        })
        .join("");
    }
    function drawHeader() {
      $("titleEl").innerHTML = `${esc(O.title)} <small>· kWh today</small>`;
      $("today").innerHTML = statsHtml(TODAY_STATS);
      $("today").style.display = $("today").innerHTML ? "" : "none";
      const tmrw = statsHtml(TOMORROW_STATS, O.rate_tomorrow);
      $("tomorrow").innerHTML = tmrw;
      $("tomorrow").style.display = tmrw ? "" : "none";
      $("tmrwLabel").style.display = tmrw ? "" : "none";
    }

    // ---- range pills ----
    function buildPills() {
      $("pills").innerHTML = RANGES.map((r) => `<button class="pill" data-r="${r.id}">${esc(r.label)}</button>`).join("");
      root.querySelectorAll(".pill").forEach((b) => {
        b.onclick = () => {
          rangeId = b.dataset.r;
          save();
          syncPills();
          refresh(true);
        };
      });
      syncPills();
    }
    function syncPills() {
      root.querySelectorAll(".pill").forEach((b) => b.classList.toggle("active", b.dataset.r === rangeId));
    }

    function showMsg(m) {
      const e = $("msg");
      e.style.display = "";
      e.textContent = m;
      $("wrap").style.display = "none";
      if (chart) { chart.destroy(); chart = null; }
    }
    function hideMsg() {
      $("msg").style.display = "none";
      $("wrap").style.display = "";
    }

    // ---- what the card needs: a Battman theme, a time zone and every sensor it's set to show ----
    function check() {
      FATAL = missingThemeVars(card, THEME_VARS);
      if (FATAL) return FATAL;
      if (!(card.hass.config && card.hass.config.time_zone)) {
        return (FATAL = "Home Assistant has no time zone set (Settings → System → General).");
      }
      const needed = new Set();
      for (const s of TODAY_STATS.concat(TOMORROW_STATS)) if (O[s.option]) needed.add(s.entity);
      if (O.rate_tomorrow && TOMORROW_STATS.some((s) => O[s.option])) needed.add("battery_capacity");
      for (const sd of shownLines) needed.add(LINE[sd.id].entity || "forecast_today");
      const bad = [...needed].filter((k) => !card.hass.states[O[k]]).map((k) => k + " → " + O[k]);
      FATAL = bad.length ? "Entity not found: " + bad.join(", ") + " (set it in the card's options, or turn that figure off)." : null;
      return FATAL;
    }

    // ---- history: every shown sensor from the window's start to now, at most every 5 minutes ----
    async function fetchHistory(from) {
      const ids = historyEntities();
      if (!ids.length) { history = { from, fetchedAt: Date.now(), rows: {} }; return; }
      try {
        const url = `history/period/${new Date(from).toISOString()}?filter_entity_id=${ids.join(",")}`
          + `&end_time=${new Date().toISOString()}&minimal_response&no_attributes`;
        const r = await card.hass.callApi("GET", url);
        const rows = {};
        for (const list of r || []) {
          if (list && list.length) rows[list[0].entity_id] = list;
        }
        history = { from, fetchedAt: Date.now(), rows };
      } catch (e) {
        history = { from, fetchedAt: Date.now(), rows: {}, problem: (e && e.message) || String(e) };
      }
    }

    // Solcast's half-hour forecasts for the days in the window: today, tomorrow, then day_3 .. day_7
    function forecastLists() {
      const today = O.forecast_today;
      const ids = [today, O.forecast_tomorrow];
      for (let n = 3; n <= 7; n += 1) ids.push(today.replace(/forecast_today$/, `forecast_day_${n}`));
      return ids
        .filter((id, i) => i === 0 || id !== today)
        .map((id) => card.hass.states[id])
        .filter(Boolean)
        .map((st) => st.attributes.detailedForecast);
    }

    // ---- times, in HA's time zone ----
    let fmtHM = null, fmtDay = null, fmtDayHM = null;
    function makeFormats(tz) {
      fmtHM = new Intl.DateTimeFormat([], { timeZone: tz, hour: "numeric", hour12: true });
      fmtDay = new Intl.DateTimeFormat([], { timeZone: tz, weekday: "short" });
      fmtDayHM = new Intl.DateTimeFormat([], { timeZone: tz, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    }
    const tickLabel = (ms) => (rangeId === "7d" ? fmtDay.format(ms) : fmtHM.format(ms).replace(/\s/g, " ").toLowerCase());

    // ---- the chart's own drawing: the kW lines, the solar-off shading and the Now marker ----
    let offBlocks = [];
    // drawn over the forecast's shading but under the solar line: just before solar is drawn (or after
    // everything, when the solar line is hidden or off)
    let offDrawn = false;
    function drawOff(ch) {
      if (offDrawn || !O.show_solar_off || hidden.has(OFF_ID) || !offBlocks.length) return;
      offDrawn = true;
      const xs = ch.scales.x;
      const { top, bottom, left, right } = ch.chartArea;
      const ctx = ch.ctx;
      ctx.save();
      ctx.fillStyle = COL.off;
      for (const [a, b] of offBlocks) {
        const x1 = Math.max(left, xs.getPixelForValue(a));
        const x2 = Math.min(right, xs.getPixelForValue(b));
        if (x2 > x1) ctx.fillRect(x1, top, x2 - x1, bottom - top);
      }
      ctx.restore();
    }
    // A dotted line across the chart at each kW number. Like the solar-off shading: over the forecast's
    // shading (so they show through it), under the solar line.
    let gridDrawn = false;
    function drawGrid(ch) {
      if (gridDrawn) return;
      gridDrawn = true;
      const ys = ch.scales.kw;
      const { left, right } = ch.chartArea;
      const ctx = ch.ctx;
      ctx.save();
      ctx.strokeStyle = COL.gridLine;
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 3]);   // dotted
      for (const tick of ys.ticks) {
        const y = Math.round(ys.getPixelForValue(tick.value)) + 0.5;   // on a whole pixel: crisp
        ctx.beginPath();
        ctx.moveTo(left, y);
        ctx.lineTo(right, y);
        ctx.stroke();
      }
      ctx.restore();
    }
    const solarOffPlugin = {
      id: "battmanSolarOff",
      beforeDatasetsDraw() { offDrawn = false; gridDrawn = false; },
      beforeDatasetDraw(ch, args) {
        if (ch.data.datasets[args.index].sid !== "solar") return;
        drawOff(ch);
        drawGrid(ch);
      },
      afterDatasetsDraw(ch) {
        drawOff(ch);
        drawGrid(ch);
      },
    };
    const nowPlugin = {
      id: "battmanNow",
      afterDatasetsDraw(ch) {
        if (!O.show_now) return;
        const now = Date.now();
        const xs = ch.scales.x;
        if (now < xs.min || now > xs.max) return;
        const x = xs.getPixelForValue(now);
        const { top, bottom } = ch.chartArea;
        const ctx = ch.ctx;
        ctx.save();
        // in solar's colour (the Actual number's), so it reads as "solar so far ends here"
        ctx.strokeStyle = COL.solar;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([2, 3]);   // dotted
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x, bottom);
        ctx.stroke();
        ctx.setLineDash([]);
        // the "Now" label: a box in solar's colour near the line's top, the word in the card's background
        // colour, reading normally. It sits against the left of the line (the right, early in the morning).
        // If a line or shaded area reaches up into that spot, the box slides sideways at the same height to
        // the nearest clear sky, and a solid line joins it back to the Now line.
        ctx.font = `600 11px ${Chart.defaults.font.family}`;
        const w = ctx.measureText("Now").width + 12;
        const h = 17;
        const by = top + 6;
        const { left: aL, right: aR } = ch.chartArea;
        const ys = ch.scales.kw;
        // is the box clear of every line and area showing, if its left edge is at bx?
        const clear = (bx) => {
          const t0 = xs.getValueForPixel(bx) - STEP_MS;
          const t1 = xs.getValueForPixel(bx + w) + STEP_MS;
          return ch.data.datasets.every((d, k) => !ch.isDatasetVisible(k) || d.data.every((pt) =>
            pt.y === null || pt.x < t0 || pt.x > t1 || ys.getPixelForValue(pt.y) > by + h + 2));
        };
        const fits = (bx) => bx >= aL + 2 && bx + w <= aR - 2;
        const home = fits(x - w) ? x - w : x;          // against the line: its left, or its right
        let bx = home;
        if (!clear(home)) {
          // look outwards, a few pixels at a time, both ways; the nearest clear spot wins
          for (let step = 4; step < aR - aL; step += 4) {
            const l = x - w - step;
            const r = x + step;
            if (fits(l) && clear(l)) { bx = l; break; }
            if (fits(r) && clear(r)) { bx = r; break; }
          }
        }
        const flush = bx === home;
        ctx.fillStyle = COL.solar;
        if (!flush) {
          // the solid line from the box's near side to the Now line
          ctx.strokeStyle = COL.solar;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(bx < x ? bx + w : bx, by + h / 2);
          ctx.lineTo(x, by + h / 2);
          ctx.stroke();
        }
        ctx.beginPath();
        // square on the side touching the Now line; rounded elsewhere
        ctx.roundRect(bx, by, w, h, !flush ? 4 : bx < x ? [4, 0, 0, 4] : [0, 4, 4, 0]);
        ctx.fill();
        ctx.fillStyle = COL.cardBg;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("Now", bx + w / 2, by + h / 2 + 0.5);
        ctx.restore();

        ctx.restore();
      },
    };

    // The scrub line: a red line at the moment the tooltip is showing (where a finger or the mouse is),
    // like the log's charts. Drawn last, over everything; a thin ring in the card's colour keeps it clear
    // of the lines it crosses.
    const scrubPlugin = {
      id: "battmanScrub",
      afterDatasetsDraw(ch) {
        const tip = ch.tooltip;
        const act = tip && tip.opacity > 0 ? tip.getActiveElements() : [];
        if (!act.length) return;
        const x = Math.round(act[0].element.x) + 0.5;
        const { top, bottom } = ch.chartArea;
        const ctx = ch.ctx;
        ctx.save();
        ctx.strokeStyle = COL.cardBg;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x, bottom);
        ctx.stroke();
        ctx.strokeStyle = COL.scrub;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      },
    };

    // The tooltip's place: at the top of the chart, beside the scrub line: on its right, or on its left
    // when there isn't room on the right.
    function registerTooltipPlace() {
      if (Chart.Tooltip.positioners.battmanTop) return;
      Chart.Tooltip.positioners.battmanTop = function (items) {
        if (!items.length) return false;
        const x = items[0].element.x;
        const { top, right } = this.chart.chartArea;
        const onRight = x + 8 + (this.width || 160) <= right;
        return { x: onRight ? x + 8 : x - 8, y: top + 4, xAlign: onRight ? "left" : "right", yAlign: "top" };
      };
    }

    // ---- the lines' data on the 5-minute grid ----
    function buildSeries(win, now) {
      const times = grid(win.from, win.to);
      const pts = forecastPoints(forecastLists());
      const rows = (history && history.rows) || {};
      const hist = (key) => {
        const id = O[key];
        return historyOnGrid(rows[id], times, now, scaleOf(id));
      };
      const data = {
        solar: hist("solar_power"),
        forecast: forecastOnGrid(pts, times, "est"),
        forecast10: forecastOnGrid(pts, times, "p10"),
        forecast90: forecastOnGrid(pts, times, "p90"),
      };
      return { times, data };
    }

    // The lines cut down to [from, to] (the Today pill's sun hours)
    function trimSeries(S, { from, to }) {
      const keep = S.times.map((t) => t >= from && t <= to);
      const cut = (list) => list.filter((v, i) => keep[i]);
      const data = {};
      for (const id of Object.keys(S.data)) data[id] = cut(S.data[id]);
      return { times: cut(S.times), data };
    }

    function datasets(S) {
      // Tomorrow: no Solar line (nothing has happened yet), so not in the legend either
      const lines = rangeId === "tomorrow" ? shownLines.filter((sd) => sd.id !== "solar") : shownLines;
      const out = lines.map((sd) => {
        const L = LINE[sd.id];
        const ds = {
          label: sd.label, sid: sd.id, hidden: hidden.has(sd.id), yAxisID: sd.axis,
          data: S.times.map((t, i) => ({ x: t, y: S.data[sd.id][i] })),
          borderColor: COL[sd.id], backgroundColor: COL[sd.id], borderWidth: L.width,
          pointRadius: 0, pointHoverRadius: 3, spanGaps: false,
          tension: 0.3, cubicInterpolationMode: "monotone",
        };
        if (O.shade_forecast && L.shade) {
          // a shaded area with no outline (its legend box is the area's colour); where it fills down to
          // is set by setFills
          const shade = O.grey_forecast ? COL[sd.id + "_grey"] : COL[sd.id + "_shade"];
          ds.fill = "origin";
          ds.backgroundColor = shade;
          ds.borderColor = shade;
          ds.borderWidth = 0;
        } else if (L.fill) {
          ds.fill = "origin";                      // the forecast as a line: a faint area under it
          ds.backgroundColor = COL[sd.id + "_fill"];
        }
        if (O.grey_forecast && !(O.shade_forecast && L.shade) && sd.id !== "solar") {
          ds.borderColor = COL.muted;              // grey_forecast, drawn as lines: grey lines
          ds.backgroundColor = ds.fill ? ds.backgroundColor : COL.muted;
        }
        // solar on top; the forecasts behind it, the forecast's area behind its 10%
        ds.order = sd.id === "forecast" ? 6 : sd.id.startsWith("forecast") ? 5 : 1;
        return ds;
      });
      setFills(out);
      if (O.show_solar_off && rangeId !== "tomorrow") {
        // the shading's legend entry: no points, a thick bar in the shading's colour
        out.push({ label: "Solar off", sid: OFF_ID, hidden: hidden.has(OFF_ID), yAxisID: "kw", data: [],
          borderColor: COL.off, backgroundColor: COL.off, borderWidth: 8, pointRadius: 0 });
      }
      return out;
    }

    // Where the forecast's shaded area fills down to: the 10% line when its area is showing (a band
    // between the two, in colour), otherwise 0. In grey, both fill from 0 and layer.
    function setFills(list) {
      const f = list.find((d) => d.sid === "forecast");
      if (!f || !O.shade_forecast) return;
      const i10 = list.findIndex((d) => d.sid === "forecast10");
      const banded = !O.grey_forecast && i10 >= 0 && !hidden.has("forecast10");
      f.fill = banded ? i10 : "origin";
    }

    // ---- draw: the header, then the chart ----
    function render() {
      if (!started) return;
      if (check()) return showMsg(FATAL);
      drawHeader();
      if (!Chart) return showMsg("Chart library unavailable: " + chartProblem);
      if (!history) return showMsg("Loading today's history…");
      if (history.problem) return showMsg("Couldn't read the history: " + history.problem);
      readColors();
      const tz = card.hass.config.time_zone;
      makeFormats(tz);
      const now = Date.now();
      let win = rangeWindow(rangeId, now, tz);
      let S = buildSeries(win, now);
      // Today and Tomorrow: just the sun hours (no flat night either side). The Now line is off the
      // chart at night, and always on Tomorrow.
      if (SUN_RANGES.includes(rangeId)) {
        const sun = sunHours(S.times, S.data, tz);
        if (sun) {
          win = sun;
          S = trimSeries(S, sun);
        }
      }
      offBlocks = solarOffBlocks(S.times, S.data.solar, S.data.forecast);
      hideMsg();
      $("wrap").style.height = `${Number(O.chart_height) || DEFAULTS.chart_height}px`;

      const stepMs = TICK_H[rangeId] * 3600 * 1000;
      // the kW axis is fitted to the lines that can be seen (switched on, not tapped off)
      const visibleIds = () => shownLines.map((sd) => sd.id).filter((id) => !hidden.has(id));
      const kwTop = kwAxisMax(S.data, visibleIds(), O.kw_wide_steps);
      registerTooltipPlace();
      const cfg = {
        type: "line",
        data: { datasets: datasets(S) },
        options: {
          responsive: true, maintainAspectRatio: false, animation: false, parsing: false, normalized: true,
          layout: { padding: { top: 4, bottom: 0 } },
          interaction: { mode: "index", intersect: false },   // one tooltip for every line at that moment
          plugins: {
            legend: {
              display: true, position: "bottom",
              labels: { color: COL.muted, boxWidth: 14, boxHeight: 4, padding: 9, sort: (a, b) => a.datasetIndex - b.datasetIndex },
              // tap a name: hide / show that line, and keep it that way on this device
              onClick: (e, item, legend) => {
                const ds = legend.chart.data.datasets[item.datasetIndex];
                if (hidden.has(ds.sid)) hidden.delete(ds.sid); else hidden.add(ds.sid);
                ds.hidden = hidden.has(ds.sid);
                save();
                // refit the kW axis to what is still showing, and the forecast's area to the 10%'s
                const top = kwAxisMax(S.data, visibleIds(), O.kw_wide_steps);
                legend.chart.options.scales.kw.max = top;
                legend.chart.options.scales.kw.ticks.stepSize = kwAxisStep(top, O.kw_wide_steps);
                setFills(legend.chart.data.datasets);
                legend.chart.update("none");
              },
            },
            tooltip: {
              // pinned to the top of the chart beside the red scrub line, clear of the finger
              position: "battmanTop",
              backgroundColor: COL.cardBg,
              borderColor: COL.grid,
              borderWidth: 1,
              titleColor: COL.text,
              bodyColor: COL.text,
              padding: 8,
              boxPadding: 4,
              caretSize: 0,
              filter: (it) => it.dataset.sid !== OFF_ID && it.parsed.y !== null && it.parsed.y !== undefined,
              callbacks: {
                title: (items) => (items.length ? fmtDayHM.format(items[0].parsed.x) : ""),
                label: (c) => " " + c.dataset.label + ": " + c.parsed.y.toFixed(2) + " kW",
                // each line's own colour (not its faint shading)
                labelColor: (c) => ({ borderColor: COL[c.dataset.sid], backgroundColor: COL[c.dataset.sid], borderRadius: 2 }),
              },
            },
          },
          scales: {
            x: {
              type: "linear", min: win.from, max: win.to,
              afterBuildTicks: (axis) => {
                // on whole hours of HA's clock (Adelaide is +10:30), and midnights for 7d
                const ticks = [];
                if (rangeId === "7d") {
                  for (let d = dayStart(win.from, tz); d <= win.to; d = dayStart(d + 26 * 3600 * 1000, tz)) ticks.push({ value: d });
                } else {
                  const off = tzOffsetMs(win.from, tz);
                  const first = Math.ceil((win.from + off) / stepMs) * stepMs - off;
                  for (let t = first; t <= win.to; t += stepMs) ticks.push({ value: t });
                }
                axis.ticks = ticks;
              },
              ticks: { color: COL.muted, maxRotation: 0, autoSkip: true, callback: (v) => tickLabel(v) },
              grid: { color: COL.grid, drawOnChartArea: false },   // no upright lines; the tick marks stay
            },
            kw: {
              position: "left", min: 0, max: kwTop,
              title: { display: true, text: "kW", color: COL.muted },
              // a labelled line at every step (every kW, unless kw_wide_steps)
              // (maxTicksLimit raised and autoSkip off: Chart.js would otherwise thin them out on a short chart)
              ticks: { color: COL.muted, stepSize: kwAxisStep(kwTop, O.kw_wide_steps), maxTicksLimit: 41, autoSkip: false },
              // the kW lines across the chart are drawn by gridPlugin (over the shading, under solar);
              // here only the tick marks by the numbers
              grid: { color: COL.grid, drawOnChartArea: false },
            },
          },
        },
        plugins: [solarOffPlugin, scrubPlugin, nowPlugin],   // the Now label over the scrub line
      };
      if (chart) chart.destroy();
      chart = new Chart($("c").getContext("2d"), cfg);
    }

    // fetch the history if the window moved or it's 5 minutes old, then draw
    async function refresh(force) {
      if (!started) return;
      if (check()) return showMsg(FATAL);
      // a fetch already under way: wait for it first
      if (inflight) await inflight;
      const tz = card.hass.config.time_zone;
      // history from the window's start; Tomorrow's is in the future, so it reads today's (as Today does)
      const from = rangeWindow(rangeId === "tomorrow" ? "today" : rangeId, Date.now(), tz).from;
      const stale = !history || history.from !== from || Date.now() - history.fetchedAt > HISTORY_EVERY_MS;
      if (force || stale) {
        if (!inflight) inflight = fetchHistory(from).finally(() => { inflight = null; });
        await inflight;
      }
      render();
    }

    (async function start() {
      try { Chart = await loadChartJs(); } catch (e) { chartProblem = e.message; }
      load();
      buildPills();
      started = true;
      await refresh(true);
      if (card.isConnected) resume();
    })();

    // "now" moves: redrawn every minute (history fetched again every 5)
    function resume() {
      if (started && !timer) timer = setInterval(() => refresh(false), 60000);
    }
    function pause() {
      clearInterval(timer);
      timer = null;
    }

    // a header sensor changed: redraw the header; a forecast changed: redraw the chart
    const headerKeys = ["solar_today", "forecast_today", "forecast_tomorrow", "forecast_remaining", "battery_capacity"];
    let lastRetry = 0;
    function hassChanged(old) {
      if (!started) return;
      if (FATAL) {
        // showing a problem: look again (no more than every 2 s), and draw once it's gone
        if (Date.now() - lastRetry > 2000) {
          lastRetry = Date.now();
          refresh(false);
        }
        return;
      }
      // nothing fetched yet (a problem was showing until now): fetch and draw
      if (!history) return refresh(false);
      const changed = (k) => !old || old.states[O[k]] !== card.hass.states[O[k]];
      if (["forecast_today", "forecast_tomorrow"].some(changed)) return render();
      if (headerKeys.some(changed)) drawHeader();
    }
    // a new theme: the colours are read again (and the history fetched, if it never was)
    return { resume, pause, hassChanged, themeChanged: () => refresh(false) };
  }
}
battmanDefine("battman-solar-forecast-chart", BattmanSolarForecastChartCard);
battmanPicker("battman-solar-forecast-chart", "Battman Solar forecast chart",
  "Today's solar against Solcast's forecast (10% and 90% too), and when the panels were off; tomorrow's forecast in the header.",
  "battman-solar-forecast-chart");
