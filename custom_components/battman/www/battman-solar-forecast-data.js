// Battman Solar forecast chart: the figures, kept apart from the card so they can be tested on their own.
// Used by battman-solar-forecast-chart.js.
//
// Everything is put on one 5-minute grid, so the chart's tooltip can list every line at the same moment.

export const STEP_MS = 5 * 60 * 1000;
const HOUR_MS = 3600 * 1000;
const DAY_MS = 24 * HOUR_MS;

// The range pills, in order. Each says where its window starts and how long it is.
//   today: this day, midnight to midnight (the card shows just its sun hours: see sunHours)
//   tomorrow: the next day, midnight to midnight (Solcast's forecast only; the card shows its sun hours too)
//   24h:   12 hours back to 12 hours ahead
//   48h:   today and tomorrow
//   7d:    today and the next six days (Solcast's forecast for each)
export const RANGES = [
  { id: "today", label: "Today" },
  { id: "tomorrow", label: "Tomorrow" },
  { id: "24h", label: "24h" },
  { id: "48h", label: "48h" },
  { id: "7d", label: "7d" },
];
export const DEFAULT_RANGE = "today";

// The lines, in the order they're drawn in the legend. `axis` is the y axis they belong to (one, kW).
export const SERIES = [
  { id: "solar", label: "Solar", axis: "kw" },
  { id: "forecast", label: "Forecast", axis: "kw" },
  { id: "forecast10", label: "Forecast 10%", axis: "kw" },
  { id: "forecast90", label: "Forecast 90%", axis: "kw" },
];

// A number from a sensor state or attribute, or null (never 0 for "missing").
export function num(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// HA's time zone's offset from UTC at ms, in ms (Adelaide is +10:30 or +9:30).
export function tzOffsetMs(ms, tz) {
  const p = {};
  new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(ms).forEach((x) => { p[x.type] = x.value; });
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - Math.floor(ms / 1000) * 1000;
}

// Midnight (in HA's time zone) at the start of the day ms falls in.
export function dayStart(ms, tz) {
  const off = tzOffsetMs(ms, tz);
  const local = ms + off;
  const midnightLocal = Math.floor(local / DAY_MS) * DAY_MS;
  // the offset can differ at midnight on a daylight-saving day: ask again for that moment
  return midnightLocal - tzOffsetMs(midnightLocal - off, tz);
}

// The window a range pill covers: { from, to } in ms.
export function rangeWindow(rangeId, now, tz) {
  const midnight = dayStart(now, tz);
  if (rangeId === "24h") return { from: now - 12 * HOUR_MS, to: now + 12 * HOUR_MS };
  if (rangeId === "48h") return { from: midnight, to: dayStart(midnight + 2 * DAY_MS + 2 * HOUR_MS, tz) };
  if (rangeId === "tomorrow") {
    const next = dayStart(midnight + DAY_MS + 2 * HOUR_MS, tz);
    return { from: next, to: dayStart(next + DAY_MS + 2 * HOUR_MS, tz) };
  }
  if (rangeId === "7d") return { from: midnight, to: dayStart(midnight + 7 * DAY_MS + 2 * HOUR_MS, tz) };
  // today (2 hours past the next midnight, then back to it, so a 23- or 25-hour day still ends at midnight)
  return { from: midnight, to: dayStart(midnight + DAY_MS + 2 * HOUR_MS, tz) };
}

// The 5-minute grid over [from, to].
export function grid(from, to) {
  const out = [];
  for (let t = Math.ceil(from / STEP_MS) * STEP_MS; t <= to; t += STEP_MS) out.push(t);
  return out;
}

// Solcast's half-hour periods (detailedForecast entries, from any number of day sensors) as points at
// the middle of each period: [{ t, est, p10, p90 }], in time order. Values are kW.
export function forecastPoints(detailedLists) {
  const pts = [];
  for (const list of detailedLists) {
    if (!Array.isArray(list)) continue;
    for (const e of list) {
      const start = Date.parse(e && e.period_start);
      if (!Number.isFinite(start)) continue;
      pts.push({
        t: start + 15 * 60 * 1000,   // the middle of the half hour
        est: num(e.pv_estimate),
        p10: num(e.pv_estimate10),
        p90: num(e.pv_estimate90),
      });
    }
  }
  pts.sort((a, b) => a.t - b.t);
  return pts;
}

// One forecast figure (key: est / p10 / p90) at each grid time, straight-line between the half-hour
// points. Outside the forecast: null.
export function forecastOnGrid(points, times, key) {
  const usable = points.filter((p) => p[key] !== null);
  let i = 0;
  return times.map((t) => {
    if (!usable.length || t < usable[0].t || t > usable[usable.length - 1].t) return null;
    while (i < usable.length - 2 && usable[i + 1].t < t) i += 1;
    const a = usable[i];
    const b = usable[Math.min(i + 1, usable.length - 1)];
    if (t <= a.t || b.t === a.t) return a[key];
    const share = (t - a.t) / (b.t - a.t);
    return Math.round((a[key] + (b[key] - a[key]) * share) * 1000) / 1000;
  });
}

// A sensor's history (HA's history/period rows: { state, last_changed }) as the average of its readings
// in each 5-minute step of the grid. A step with no reading takes the last reading before it (the
// sensor hadn't changed). After `now`, and before the first reading: null.
// scale: multiply each reading (W -> kW is 0.001).
export function historyOnGrid(rows, times, now, scale = 1) {
  const readings = (rows || [])
    .map((r) => ({ t: Date.parse(r.last_changed || r.last_updated), v: num(r.state) }))
    .filter((r) => Number.isFinite(r.t))
    .sort((a, b) => a.t - b.t);
  const out = [];
  let j = 0;
  let last = null;   // the latest reading before the current step
  for (const t of times) {
    if (t > now) { out.push(null); continue; }
    let sum = 0;
    let n = 0;
    while (j < readings.length && readings[j].t < t + STEP_MS) {
      if (readings[j].t < t) {
        last = readings[j].v;              // before this step: only remembered
      } else if (readings[j].v !== null) {
        sum += readings[j].v;              // inside this step: averaged
        n += 1;
        last = readings[j].v;
      } else {
        last = null;                       // unavailable / unknown
      }
      j += 1;
    }
    const v = n ? sum / n : last;
    out.push(v === null ? null : Math.round(v * scale * 1000) / 1000);
  }
  return out;
}

// When the panels made nothing while Solcast expected sun: [[from, to], ...].
// solar / forecast are on the same grid. A block shorter than minMs (a slow start at dawn) is left out.
export const SUN_KW = 0.5;          // forecast above this: the sun should be producing
export const OFF_KW = 0.05;         // actual below this: the panels are off
export const MIN_OFF_MS = 10 * 60 * 1000;
export function solarOffBlocks(times, solar, forecast, minMs = MIN_OFF_MS) {
  const blocks = [];
  let openAt = null;
  times.forEach((t, i) => {
    const s = solar[i];
    const f = forecast[i];
    const off = s !== null && f !== null && s < OFF_KW && f > SUN_KW;
    if (off && openAt === null) {
      openAt = t;                                  // a block starts
    } else if (!off && openAt !== null) {
      blocks.push([openAt, t]);                    // it ends
      openAt = null;
    }
  });
  if (openAt !== null) {
    // still off at the last reading: the block runs to that step's end
    const lastSeen = times.filter((t, i) => solar[i] !== null).pop();
    blocks.push([openAt, lastSeen + STEP_MS]);
  }
  return blocks.filter(([a, b]) => b - a >= minMs);
}

// The top of the kW axis: fitted to the lines that can be seen.
// ids: the lines to fit (the card passes the ones switched on and not hidden); left out: all of them.
// The next labelled line above the highest value (a peak exactly on a line goes up one more, so it
// never sits on the chart's top edge): the next whole kW; or, with wide (the card's kw_wide_steps), the
// next 2 kW past 10 and the next 5 kW past 20. Never below 1.
export function kwAxisMax(series, ids = SERIES.map((sd) => sd.id), wide = false) {
  let top = 0;
  for (const id of ids) {
    for (const v of series[id] || []) if (v !== null && v > top) top = v;
  }
  const step = !wide ? 1 : top >= 20 ? 5 : top >= 10 ? 2 : 1;
  return Math.max(1, (Math.floor(top / step) + 1) * step);
}

// The gap between the kW axis's labelled lines, for a top of max: every kW; or, with wide, as kwAxisMax
// rounds (2 kW past 10, 5 kW past 20).
export function kwAxisStep(max, wide = false) {
  return !wide ? 1 : max > 20 ? 5 : max > 10 ? 2 : 1;
}

// How a day's forecast (kWh) compares with the battery's capacity (kWh), for the Tomorrow numbers' colours:
//   "full":   at least the capacity: enough to fill the battery
//   "nearly": under that, but not under redBelow % of it
//   "bad":    under redBelow % of the capacity
// null when either figure is missing or the capacity isn't above 0 (the number keeps its usual colour).
export function tomorrowRating(kwh, capacity, redBelow = 50) {
  if (kwh === null || kwh === undefined || !(capacity > 0)) return null;
  if (kwh >= capacity) return "full";
  if (kwh < (capacity * redBelow) / 100) return "bad";
  return "nearly";
}

// Pace: how today's actual compares with what Solcast expected by now, for the Actual number's colour.
// Expected by now = today's forecast - the forecast still left today.
//   "full":   at least PACE_GREEN of expected (on pace, or ahead)
//   "nearly": at least PACE_YELLOW of expected (a bit behind)
//   "bad":    under that (well behind)
// null when a figure is missing, or Solcast expected under PACE_MIN_KWH by now: early in the morning
// the figures are so small that 0.2 against 0.3 would read as "well behind" (the number keeps its colour).
export const PACE_GREEN = 0.9;
export const PACE_YELLOW = 0.75;
export const PACE_MIN_KWH = 1;
export function paceRating(actual, forecast, left) {
  if ([actual, forecast, left].some((v) => v === null || v === undefined)) return null;
  const expected = forecast - left;
  if (expected < PACE_MIN_KWH) return null;
  const pace = actual / expected;
  if (pace >= PACE_GREEN) return "full";
  if (pace >= PACE_YELLOW) return "nearly";
  return "bad";
}

// ---- the Bars style: kWh in bars (a bar a day, or a bar an hour for a tapped day) ----

// The card's two looks: the lines (Curve) and the bars (Bars).
export const STYLES = [
  { id: "curve", label: "Curve" },
  { id: "bars", label: "Bars" },
];
export const DEFAULT_STYLE = "curve";

// The whole hours (in HA's time zone) from `from` up to `to`: the start of each, in ms.
// Adelaide is a half hour off UTC, so its hours start at :30 UTC.
export function hourStarts(from, to, tz) {
  const out = [];
  const off = tzOffsetMs(from, tz);
  const first = Math.ceil((from + off) / HOUR_MS) * HOUR_MS - off;
  for (let t = first; t < to; t += HOUR_MS) out.push(t);
  return out;
}

// Solcast's forecast as kWh in each hour: [{ t, est, p10 }], one per hour start.
// points: from forecastPoints (each half hour's average kW, at its middle), so a half hour is kW × 0.5 kWh.
// An hour with no figure for that key: null (never 0 for "missing").
export function hourlyForecast(points, hours) {
  return hours.map((h) => {
    const inHour = points.filter((p) => p.t >= h && p.t < h + HOUR_MS);
    const kwh = (key) => {
      const vals = inHour.map((p) => p[key]).filter((v) => v !== null);
      if (!vals.length) return null;
      const sum = vals.reduce((a, b) => a + b, 0) * 0.5;
      return Math.round(sum * 1000) / 1000;
    };
    return { t: h, est: kwh("est"), p10: kwh("p10") };
  });
}

// What the panels made in each hour, in kWh, from solar power on the 5-minute grid (kW, from
// historyOnGrid). Each step is 5 minutes, so it adds kW × 5/60. An hour with no reading at all
// (the future, or before the history starts): null. The hour under way: what it has made so far.
export function hourlyActual(times, kw, hours) {
  const stepShare = STEP_MS / HOUR_MS;
  return hours.map((h) => {
    let sum = 0;
    let n = 0;
    times.forEach((t, i) => {
      if (t < h || t >= h + HOUR_MS) return;
      if (kw[i] === null || kw[i] === undefined) return;
      sum += kw[i] * stepShare;
      n += 1;
    });
    return n ? Math.round(sum * 1000) / 1000 : null;
  });
}

// The top of the kWh axis: the next step above the highest value (a value exactly on a step goes up
// one more, so the bar never touches the top edge). step: 10 for the days, 1 for the hours. Never below
// one step.
export function kwhAxisMax(values, step) {
  let top = 0;
  for (const v of values) if (v !== null && v !== undefined && v > top) top = v;
  return Math.max(step, (Math.floor(top / step) + 1) * step);
}

// The Today pill's sun hours: the first sun to the last, out to whole hours (in HA's time zone), so
// the chart isn't half night. "Sun" is any forecast line above 0, or solar
// actually making power (above OFF_KW), whichever starts earlier and ends later.
// times / series: the day's 5-minute grid and its lines. Returns { from, to } inside the grid, or null
// when there's no sun at all (no forecast, no solar): then the whole day is shown.
export function sunHours(times, series, tz) {
  let first = null;
  let last = null;
  times.forEach((t, i) => {
    const forecastUp = ["forecast", "forecast10", "forecast90"].some((id) => ((series[id] || [])[i] || 0) > 0);
    const solarUp = ((series.solar || [])[i] || 0) > OFF_KW;
    if (forecastUp || solarUp) {
      if (first === null) first = t;
      last = t;
    }
  });
  if (first === null) return null;
  // out to the whole hour (local time: Adelaide is a half hour off UTC)
  const offFrom = tzOffsetMs(first, tz);
  const from = Math.floor((first + offFrom) / HOUR_MS) * HOUR_MS - offFrom;
  const offTo = tzOffsetMs(last, tz);
  const to = Math.ceil((last + offTo) / HOUR_MS) * HOUR_MS - offTo;
  return { from: Math.max(from, times[0]), to: Math.min(to, times[times.length - 1]) };
}
