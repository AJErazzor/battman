// Battman Solar forecast chart: custom:battman-solar-forecast-chart.
// Today's solar against Solcast's forecast, as a chart:
//   - a header of big numbers: today's actual, forecast (estimate, 10%, 90%) and what's left, and a
//     Tomorrow row (estimate, 10%, 90%), each one an option
//   - lines: solar power, Solcast's forecast (a faint fill) and its 10% / 90%
//   - shading where the panels made nothing while Solcast expected sun ("Solar off")
//   - a dotted Now marker, and Today / 24h / 48h / 7d pills
// With rate_tomorrow, the header numbers go green / yellow / red: the forecasts against the battery,
// today's Actual by pace against Solcast's forecast so far.
// Or, with the Curve / Bars switch at the top right, as bars (kWh):
//   - a bar a day for the next 7 days: solid up to Solcast's 10%, in green / yellow / red against the
//     battery (fills it / nearly / under tomorrow_red_below %), faded on up to the forecast in the
//     forecast's own colour by the same rule; today's actual fills it from the bottom in solar's colour
//   - tap a day: its hours as rows (10%, forecast, and for today what the panels made), the figures
//     printed at each row's end; "← 7 days" goes back
// Tap a name under the chart to hide or show that line; the range, the hidden lines and Curve / Bars are
// kept per device. Every colour is a Battman theme colour. The figures are worked out in
// battman-solar-forecast-data.js.

import { BattmanCardBase, SIGEN, battmanDefine, battmanPicker, cssVar, esc, loadChartJs, missingThemeVars } from "./battman-card-base.js";
import {
  DEFAULT_RANGE, DEFAULT_STYLE, RANGES, SERIES, STEP_MS, STYLES,
  dayStart, forecastOnGrid, forecastPoints, grid, historyOnGrid, hourStarts, hourlyActual, hourlyForecast,
  kwAxisMax, kwAxisStep, kwhAxisMax, num, rangeWindow, solarOffBlocks,
  paceRating, sunHours, tomorrowRating, tzOffsetMs,
} from "./battman-solar-forecast-data.js";

const SAVE_KEY = "battman.solarForecastChart";
const HOUR_MS = 3600 * 1000;
const DAY_MS = 24 * HOUR_MS;
const HISTORY_EVERY_MS = 5 * 60 * 1000;   // history is fetched again this often (the chart redraws every minute)

// ---- the card's options, and what each starts as ----
// To start: the header's Actual, Forecast, Forecast 10%, Left and Left 10%; solar, the forecast and
// its 10%, shaded like areas; the Now marker. The extras (the 90% figures, the Tomorrow row, the Solar off shading) are
// there to turn on.
const DEFAULTS = {
  title: "Solar forecast",
  default_style: DEFAULT_STYLE,     // curve or bars, the look shown first
  show_style_toggle: true,          // the Curve / Bars switch at the top right (off: always default_style)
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
  // the header numbers coloured green / yellow / red. The forecasts (today's and tomorrow's) against the
  // battery: fills it / nearly / under tomorrow_red_below % of it. Today's Actual by pace against what
  // Solcast expected by now: 90%+ / 75%+ / under. Left keeps its colour. Off: each in its line's colour.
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
// rate: with rate_tomorrow on, the number is coloured green / yellow / red instead of its line's colour:
//   "battery": against the battery's capacity (tomorrowRating)
//   "pace":    today's actual against what Solcast expected by now (paceRating)
//   none:      keeps its line's colour (Left: it always runs down to 0, so it would go red every afternoon)
const TODAY_STATS = [
  { option: "show_actual", label: "Actual", entity: "solar_today", line: "solar", rate: "pace" },
  { option: "show_forecast", label: "Forecast", entity: "forecast_today", line: "forecast", rate: "battery" },
  { option: "show_forecast10", label: "Forecast 10%", entity: "forecast_today", attr: "estimate10", line: "forecast10", rate: "battery" },
  { option: "show_forecast90", label: "Forecast 90%", entity: "forecast_today", attr: "estimate90", line: "forecast90", rate: "battery" },
  { option: "show_left", label: "Left", entity: "forecast_remaining", line: "forecast" },
  { option: "show_left10", label: "Left 10%", entity: "forecast_remaining", attr: "estimate10", line: "forecast10" },
  { option: "show_left90", label: "Left 90%", entity: "forecast_remaining", attr: "estimate90", line: "forecast90" },
];
const TOMORROW_STATS = [
  { option: "show_tomorrow", label: "Forecast", entity: "forecast_tomorrow", line: "forecast", rate: "battery" },
  { option: "show_tomorrow10", label: "10%", entity: "forecast_tomorrow", attr: "estimate10", line: "forecast10", rate: "battery" },
  { option: "show_tomorrow90", label: "90%", entity: "forecast_tomorrow", attr: "estimate90", line: "forecast90", rate: "battery" },
];
// grey_forecast: the forecast numbers in this grey (Actual keeps solar's colour)
const GREY_TEXT = "--battman-text-muted";
// rate_tomorrow: the header numbers' colours, by how they compare with the battery's capacity (or, for
// today's Actual, with the pace Solcast expected)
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

// ---- Bars: the colours ----
// A day's bar, by how its 10% compares with the battery (the same rule as rate_tomorrow):
// solid up to the 10%, the faded cap on up to the forecast.
const TIER_COLOUR = {
  full: { solid: "--battman-green", cap: "--battman-green-border" },
  nearly: { solid: "--battman-yellow", cap: "--battman-yellow-border" },
  bad: { solid: "--battman-red", cap: "--battman-red-border" },
};
// No battery capacity to compare with (or an hour's bar): the curve's colours, sky 10% and an amber cap
const PLAIN_BAR = { solid: "--battman-sky", cap: "--battman-amber-border" };

const THEME_VARS = [...new Set([
  ...Object.values(LINE).flatMap((l) => [l.colour, l.fill, l.shade, l.greyShade].filter(Boolean)),
  OFF_COLOUR, GREY_TEXT, GRID_LINE, SCRUB_LINE, "--battman-text-muted", ...Object.values(RATING_COLOUR),
  ...Object.values(TIER_COLOUR).flatMap((t) => [t.solid, t.cap]), PLAIN_BAR.solid, PLAIN_BAR.cap,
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
      { name: "default_style", label: "Shown first: curve or bars", selector: { select: { mode: "dropdown",
        options: STYLES.map((s) => ({ value: s.id, label: s.label })) } } },
      bool("show_style_toggle", "Curve / Bars switch"),
      { name: "default_range", label: "Range shown first (curve)", selector: { select: { mode: "dropdown",
        options: RANGES.map((r) => ({ value: r.id, label: r.label })) } } },
      { name: "", type: "expandable", title: "Header: today", schema: [{ name: "", type: "grid", schema: [
        bool("show_actual", "Actual"), bool("show_forecast", "Forecast"), bool("show_forecast10", "Forecast 10%"),
        bool("show_forecast90", "Forecast 90%"), bool("show_left", "Left"), bool("show_left10", "Left 10%"),
        bool("show_left90", "Left 90%")] }] },
      { name: "", type: "expandable", title: "Header: tomorrow", schema: [{ name: "", type: "grid", schema: [
        bool("show_tomorrow", "Forecast"), bool("show_tomorrow10", "10%"), bool("show_tomorrow90", "90%"),
        bool("rate_tomorrow", "Colour how today and tomorrow are doing")] },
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
    if (config.default_style && !STYLES.some((s) => s.id === config.default_style)) {
      throw new Error(`${this.constructor.cardName}: default_style must be one of ${STYLES.map((s) => s.id).join(", ")}.`);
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
    /* the title, and the Curve / Bars switch on its right */
    .titlerow { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 0 4px 8px; }
    .title { font-size: 18px; }
    .title small { font-size: 12px; color: var(--battman-text-muted); }
    .seg { display: flex; flex: none; gap: 2px; padding: 2px; border: 1px solid var(--divider-color); border-radius: 999px; }
    .seg button { padding: 4px 10px; border: 0; border-radius: 999px; background: transparent; cursor: pointer;
      color: var(--secondary-text-color); font-size: 12px; font-weight: 600; line-height: 1;
      -webkit-tap-highlight-color: transparent; }
    .seg button.on { background: var(--battman-orange-soft-bg); color: var(--battman-orange);
      box-shadow: inset 0 0 0 1px var(--battman-orange-border-strong); }
    /* Bars, a tapped day: its totals beside the "← 7 days" pill */
    .dayline { margin-left: auto; align-self: center; font-size: 12px; color: var(--battman-text-muted); }
    .dayline b { font-weight: 600; }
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
      <div class="titlerow">
        <div class="title" id="titleEl"></div>
        <div class="seg" id="seg"></div>
      </div>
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
    // Curve or Bars; and in Bars, the day tapped (its midnight, in ms), or null for the 7 days
    let style = O.default_style;
    let barDay = null;
    let history = null;          // { from, fetchedAt, rows: { entity: [...] } }
    let inflight = null;         // the history fetch under way (a Promise), so two never overlap

    // the lines this card draws (an option turned off = not drawn at all, not even in the legend)
    const shownLines = SERIES.filter((sd) => O[LINE[sd.id].option]);
    // the sensors the history is fetched for
    const historyEntities = () => shownLines.filter((sd) => LINE[sd.id].entity).map((sd) => O[LINE[sd.id].entity]);

    // ---- kept per device: the range, the hidden lines, and Curve / Bars ----
    function load() {
      try {
        const s = JSON.parse(localStorage.getItem(SAVE_KEY));
        if (s && RANGES.some((r) => r.id === s.range)) rangeId = s.range;
        if (s && Array.isArray(s.hidden)) hidden = new Set(s.hidden.filter((id) => id === OFF_ID || SERIES.some((sd) => sd.id === id)));
        // the look last picked on this device; with the switch turned off, always default_style
        if (s && O.show_style_toggle && STYLES.some((st) => st.id === s.style)) style = s.style;
      } catch (e) { /* nothing kept yet, or storage blocked: the defaults */ }
    }
    function save() {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify({ range: rangeId, hidden: [...hidden], style }));
      } catch (e) { /* no storage */ }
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
      // Bars: each tier's solid and faded colours, and the plain ones
      COL.tier = {};
      for (const k in TIER_COLOUR) COL.tier[k] = { solid: c(TIER_COLOUR[k].solid), cap: c(TIER_COLOUR[k].cap) };
      COL.plain = { solid: c(PLAIN_BAR.solid), cap: c(PLAIN_BAR.cap) };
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
    // rated (rate_tomorrow): colour each number that has a rate by how it's doing, green / yellow / red
    function statsHtml(list, rated = false) {
      const capacity = rated ? reading(O.battery_capacity) : null;
      return list
        .filter((s) => O[s.option])
        .map((s) => {
          const v = reading(O[s.entity], s.attr);
          // the colour of its line; in grey_forecast, the forecasts in grey
          let colour = O.grey_forecast && s.line !== "solar" ? GREY_TEXT : LINE[s.line].colour;
          // rated: green / yellow / red instead (no rating to give, e.g. no capacity: as above)
          const rating = rated ? statRating(s, v, capacity) : null;
          if (rating) colour = RATING_COLOUR[rating];
          return `<div class="stat">
              <div class="v" style="color:var(${colour})">${v === null ? "–" : v.toFixed(1)}</div>
              <div class="n">${esc(s.label)}</div>
            </div>`;
        })
        .join("");
    }
    // A header number's rating (full / nearly / bad), or null for none, by its rate:
    //   battery: the number against the battery's capacity
    //   pace:    today's actual against Solcast's forecast so far (today's forecast - what's left)
    function statRating(stat, value, capacity) {
      if (stat.rate === "battery") {
        return tomorrowRating(value, capacity, O.tomorrow_red_below);
      }
      if (stat.rate === "pace") {
        return paceRating(value, reading(O.forecast_today), reading(O.forecast_remaining));
      }
      return null;
    }
    function drawHeader() {
      $("titleEl").innerHTML = `${esc(O.title)} <small>· kWh today</small>`;
      $("today").innerHTML = statsHtml(TODAY_STATS, O.rate_tomorrow);
      $("today").style.display = $("today").innerHTML ? "" : "none";
      const tmrw = statsHtml(TOMORROW_STATS, O.rate_tomorrow);
      $("tomorrow").innerHTML = tmrw;
      $("tomorrow").style.display = tmrw ? "" : "none";
      $("tmrwLabel").style.display = tmrw ? "" : "none";
    }

    // ---- the Curve / Bars switch (top right) ----
    function drawSeg() {
      const seg = $("seg");
      if (!O.show_style_toggle) {
        seg.style.display = "none";
        return;
      }
      seg.innerHTML = STYLES
        .map((s) => `<button data-s="${s.id}" class="${s.id === style ? "on" : ""}">${esc(s.label)}</button>`)
        .join("");
      seg.querySelectorAll("button").forEach((b) => {
        b.onclick = () => {
          // either button goes to the top of its look: Bars again while on a day goes back to the 7 days
          barDay = null;
          if (b.dataset.s !== style) {
            style = b.dataset.s;
            save();
          }
          refresh(false);
        };
      });
    }

    // ---- the row under the header ----
    // Curve: the range pills. Bars: nothing on the 7 days; on a tapped day, "← 7 days" and its totals.
    // day: the tapped day's { from, est, p10 } (Bars only)
    function drawNav(day) {
      const nav = $("pills");
      if (style === "curve") {
        if (nav.dataset.kind !== "range") buildPills();
        nav.style.display = "";
        return;
      }
      nav.dataset.kind = "bars";
      if (!day) {
        nav.innerHTML = "";
        nav.style.display = "none";
        return;
      }
      const kwh = (v) => (v === null ? "–" : v.toFixed(1));
      nav.innerHTML = `<button class="pill" id="back">← 7 days</button>
        <span class="dayline">${esc(day.label)} ·
          <b style="color:var(${LINE.forecast10.colour})">${kwh(day.p10)}</b> /
          <b style="color:var(${LINE.forecast.colour})">${kwh(day.est)}</b> kWh</span>`;
      nav.style.display = "";
      $("back").onclick = () => {
        barDay = null;
        render();
      };
    }

    // ---- range pills ----
    function buildPills() {
      $("pills").dataset.kind = "range";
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
      // rate_tomorrow: the battery for the forecasts' colours; today's forecast and what's left for the Actual's pace
      const rated = O.rate_tomorrow ? TODAY_STATS.concat(TOMORROW_STATS).filter((s) => O[s.option] && s.rate) : [];
      if (rated.some((s) => s.rate === "battery")) needed.add("battery_capacity");
      if (rated.some((s) => s.rate === "pace")) {
        needed.add("forecast_today");
        needed.add("forecast_remaining");
      }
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
      return forecastSensors()
        .map((id) => card.hass.states[id])
        .filter(Boolean)
        .map((st) => st.attributes.detailedForecast);
    }
    // Solcast's day sensors, in day order: today, tomorrow, then day_3 .. day_7 (named after forecast_today)
    function forecastSensors() {
      const today = O.forecast_today;
      const ids = [today, O.forecast_tomorrow];
      for (let n = 3; n <= 7; n += 1) ids.push(today.replace(/forecast_today$/, `forecast_day_${n}`));
      return ids.filter((id, i) => i === 0 || id !== today);
    }

    // ---- times, in HA's time zone ----
    let fmtHM = null, fmtDay = null, fmtDayHM = null, fmtDate = null, fmtHour = null;
    function makeFormats(tz) {
      fmtHM = new Intl.DateTimeFormat([], { timeZone: tz, hour: "numeric", hour12: true });
      fmtDay = new Intl.DateTimeFormat([], { timeZone: tz, weekday: "short" });
      fmtDayHM = new Intl.DateTimeFormat([], { timeZone: tz, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
      fmtDate = new Intl.DateTimeFormat([], { timeZone: tz, day: "2-digit", month: "2-digit" });   // Bars: under each day
      fmtHour = new Intl.DateTimeFormat([], { timeZone: tz, hour: "2-digit", hourCycle: "h23" });  // Bars: under each hour
    }

    // ================= Bars =================

    // The days to draw: [{ from, label, est, p10, tier }], today first. Each Solcast day sensor gives its
    // day's forecast (the state) and 10% (estimate10), in kWh. The days run on from today, so the list
    // stops at the first sensor that isn't there.
    // tier: how the 10% compares with the battery (full / nearly / bad), or null with no capacity to go on;
    // capTier: the same for the forecast. Each part of the bar takes its own figure's colour, as the header's
    // Tomorrow numbers do: a day whose forecast would fill the battery but whose 10% wouldn't is yellow up
    // to the 10% and faded green above it.
    function barDays(tz) {
      const midnight = dayStart(Date.now(), tz);
      const capacity = reading(O.battery_capacity);
      const out = [];
      for (const [i, id] of forecastSensors().entries()) {
        if (!card.hass.states[id]) break;
        // this day's midnight (2 hours past the day count, then back: right on a daylight-saving day)
        const from = i === 0 ? midnight : dayStart(midnight + i * DAY_MS + 2 * HOUR_MS, tz);
        const est = reading(id);
        const p10 = reading(id, "estimate10");
        out.push({
          from,
          label: i === 0 ? "Today" : fmtDay.format(from),
          est,
          p10,
          tier: tomorrowRating(p10, capacity, O.tomorrow_red_below),
          capTier: tomorrowRating(est, capacity, O.tomorrow_red_below),
        });
      }
      return out;
    }

    // One set of bars. The sets overlap (grouped: false), the one with the lowest order on top.
    // The kWh scale is up the side for the days, along the bottom for the hours (rows).
    function barSet(label, sid, data, colour, extra, rows = false) {
      return {
        label, sid, data,
        ...(rows ? { xAxisID: "kwh", yAxisID: "y" } : { xAxisID: "x", yAxisID: "kwh" }),
        backgroundColor: colour,
        grouped: false,
        barPercentage: 0.82,
        categoryPercentage: 0.92,
        borderRadius: 3,
        ...extra,
      };
    }

    // The scales for both bar charts, with a dotted line at each kWh step (as the curve's kW lines).
    // Days: the days along the bottom, kWh up the side. Hours (rows): the hours down the side, kWh along
    // the bottom.
    function barScales(top, step, rows = false) {
      const names = {
        type: "category",
        grid: { display: false },
        ticks: { color: COL.muted, maxRotation: 0, autoSkip: !rows },
      };
      const kwh = {
        type: "linear",
        min: 0, max: top,
        title: { display: true, text: "kWh", color: COL.muted },
        ticks: { color: COL.muted, stepSize: step, autoSkip: false },
        grid: { color: COL.gridLine },
        border: { display: false, dash: [2, 3] },   // dotted
      };
      if (rows) return { y: { ...names, axis: "y", position: "left" }, kwh: { ...kwh, axis: "x", position: "bottom" } };
      return { x: { ...names, axis: "x", position: "bottom" }, kwh: { ...kwh, axis: "y", position: "left" } };
    }

    // The 7 days: a bar a day.
    // Solid up to the 10% in the 10%'s tier colour, faded on up to the forecast in the forecast's; today's
    // actual fills it from the bottom in solar's colour. No legend (the colours say it). Tap a day: its hours.
    function dailyChart(days) {
      const colours = days.map((d) => ({
        solid: d.tier ? COL.tier[d.tier].solid : COL.plain.solid,
        cap: d.capTier ? COL.tier[d.capTier].cap : COL.plain.cap,
      }));
      const actualToday = reading(O.solar_today);
      const top = kwhAxisMax(days.flatMap((d) => [d.est, d.p10]).concat([actualToday]), 10);
      return {
        type: "bar",
        data: {
          // two lines under each bar: the day, and its date
          labels: days.map((d) => [d.label, fmtDate.format(d.from)]),
          datasets: [
            barSet("Forecast", "forecast", days.map((d) => d.est), colours.map((c) => c.cap), { order: 2 }),
            barSet("Forecast 10%", "forecast10", days.map((d) => d.p10), colours.map((c) => c.solid), { order: 1 }),
            barSet("Actual", "solar", days.map((d, i) => (i === 0 ? actualToday : null)), COL.solar, { order: 0 }),
          ],
        },
        options: {
          responsive: true, maintainAspectRatio: false, animation: false,
          plugins: { legend: { display: false }, tooltip: { enabled: false } },
          // a tap anywhere in a day's column opens its hours (drawn after this tap is done with)
          onClick: (e, els, ch) => {
            const hit = ch.getElementsAtEventForMode(e, "index", { intersect: false }, false);
            if (!hit.length) return;
            barDay = days[hit[0].index].from;
            setTimeout(render, 0);
          },
          onHover: (e, els, ch) => { ch.canvas.style.cursor = "pointer"; },
          scales: barScales(top, 10),
        },
      };
    }

    // A tapped day: a row an hour, over its sun hours (the hours down the side, kWh along the bottom).
    // Sky solid up to the 10%, the amber cap on up to the forecast; for today, what the panels made each
    // hour as a thinner bar in solar's colour. Each row's figures are printed at its end: "10% / forecast",
    // or for an hour today that has started, "made / forecast".
    function hourlyChart(day, tz) {
      const now = Date.now();
      const to = dayStart(day.from + DAY_MS + 2 * HOUR_MS, tz);
      const times = grid(day.from, to);
      const pts = forecastPoints(forecastLists());
      // what the panels made: today only (a later day hasn't happened yet)
      const isToday = day.from === dayStart(now, tz);
      const rows = (history && history.rows) || {};
      const solar = isToday && O.line_solar
        ? historyOnGrid(rows[O.solar_power], times, now, scaleOf(O.solar_power))
        : times.map(() => null);
      const series = {
        forecast: forecastOnGrid(pts, times, "est"),
        forecast10: forecastOnGrid(pts, times, "p10"),
        solar,
      };
      // just the sun hours, as the Today pill does
      const sun = sunHours(times, series, tz) || { from: day.from, to };
      let hours = hourStarts(sun.from, sun.to, tz);
      let fc = hourlyForecast(pts, hours);
      let made = hourlyActual(times, solar, hours);
      // no empty rows at either end: an hour whose forecast, 10% and actual would all print as 0.0
      // (under 0.05 kWh) or are missing
      const empty = (i) => ![fc[i].est, fc[i].p10, made[i]].some((v) => v >= 0.05);
      let first = 0;
      let last = hours.length - 1;
      while (first < last && empty(first)) first += 1;
      while (last > first && empty(last)) last -= 1;
      hours = hours.slice(first, last + 1);
      fc = fc.slice(first, last + 1);
      made = made.slice(first, last + 1);
      const top = kwhAxisMax(fc.flatMap((h) => [h.est, h.p10]).concat(made), 1);
      return {
        type: "bar",
        data: {
          labels: hours.map((h) => fmtHour.format(h)),
          datasets: [
            barSet("Forecast", "forecast", fc.map((h) => h.est), COL.plain.cap, { order: 2 }, true),
            barSet("Forecast 10%", "forecast10", fc.map((h) => h.p10), COL.plain.solid, { order: 1 }, true),
            barSet("Actual", "solar", made, COL.solar, { order: 0, barPercentage: 0.45 }, true),
          ],
        },
        options: {
          indexAxis: "y",                     // rows
          responsive: true, maintainAspectRatio: false, animation: false,
          // room on the right for the figures printed at the end of the longest row
          layout: { padding: { right: 64 } },
          // the figures are printed, so no tooltip and no legend
          plugins: { legend: { display: false }, tooltip: { enabled: false } },
          scales: barScales(top, 1, true),
        },
        plugins: [hourFigures(fc, made)],
      };
    }

    // The figures at the end of each hour's row, in their bars' colours:
    //   an hour that has started today: what the panels made (orange) / the forecast (amber): "7.6 / 8.8"
    //   any other hour: the 10% (sky) / the forecast (amber): "6.3 / 8.7", in the bars' order (as the day's totals above)
    function hourFigures(fc, made) {
      return {
        id: "battmanHourFigures",
        afterDatasetsDraw(ch) {
          const xs = ch.scales.kwh;
          const ctx = ch.ctx;
          const one = (v) => (v === null ? "–" : v.toFixed(1));
          ctx.save();
          ctx.font = `600 11px ${Chart.defaults.font.family}`;
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ch.getDatasetMeta(0).data.forEach((bar, i) => {
            const est = fc[i].est;
            const p10 = fc[i].p10;
            const act = made[i];
            if (est === null && act === null) return;
            // just past the end of the longer bar
            let x = xs.getPixelForValue(Math.max(est || 0, act || 0)) + 5;
            const parts = act !== null
              ? [[one(act), COL.solar], [" / ", COL.muted], [one(est), COL.forecast]]
              : [[one(p10), COL.forecast10], [" / ", COL.muted], [one(est), COL.forecast]];
            for (const [text, colour] of parts) {
              ctx.fillStyle = colour;
              ctx.fillText(text, x, bar.y);
              x += ctx.measureText(text).width;
            }
          });
          ctx.restore();
        },
      };
    }

    // Bars: the 7 days, or the tapped day's hours
    function renderBars(tz) {
      const days = barDays(tz);
      if (!days.length) return showMsg("Entity not found: forecast_today → " + O.forecast_today);
      // a tapped day that midnight has since passed: back to the 7 days
      const day = barDay === null ? null : days.find((d) => d.from === barDay);
      if (!day) barDay = null;
      drawNav(day);
      hideMsg();
      $("wrap").style.height = `${Number(O.chart_height) || DEFAULTS.chart_height}px`;
      const cfg = day ? hourlyChart(day, tz) : dailyChart(days);
      if (chart) chart.destroy();
      chart = new Chart($("c").getContext("2d"), cfg);
    }

    // ================= Curve =================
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
      drawSeg();
      if (style === "curve") drawNav();
      if (!Chart) return showMsg("Chart library unavailable: " + chartProblem);
      if (!history) return showMsg("Loading today's history…");
      if (history.problem) return showMsg("Couldn't read the history: " + history.problem);
      readColors();
      const tz = card.hass.config.time_zone;
      makeFormats(tz);
      if (style === "bars") return renderBars(tz);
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
      // history from the window's start; Tomorrow's is in the future, so it reads today's (as Today does).
      // Bars: today's (only today has hours that have happened).
      const span = style === "bars" || rangeId === "tomorrow" ? "today" : rangeId;
      const from = rangeWindow(span, Date.now(), tz).from;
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
      drawSeg();
      drawNav();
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
  "Today's solar against Solcast's forecast (10% and 90% too), and when the panels were off; tomorrow's forecast in the header. Or as bars: the next 7 days against the battery.",
  "battman-solar-forecast-chart");
