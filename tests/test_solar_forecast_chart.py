"""The Solar forecast chart card (custom:battman-solar-forecast-chart).

- A Chart.js card like the Amber forecast chart (draws itself, in the card picker with its preview picture):
  today's solar against Solcast's forecast.
- Header: today's actual / forecast / 10% / 90% / left, and a Tomorrow row (forecast / 10% / 90%), each an option.
- Just about solar: solar power, Solcast's forecast (a faint fill), 10% and 90%, on one kW scale; shading
  where the panels made nothing while Solcast expected sun; a dotted Now marker with a box in solar's colour
  that moves aside off the lines; dotted kW lines (no vertical ones); a red scrub line with the tooltip at the
  top. No dashed lines, no house load or battery %, no second axis.
- The kW axis tops out at the next whole kW above the lines you can see (kw_wide_steps: 2 kW past 10).
- Header numbers take their line's colour (grey_forecast: the forecasts in grey).
- Today / 24h / 48h / 7d pills; tap a name under the chart to hide or show a line. Both kept per device.
- Bars (the Curve / Bars switch, kept per device; default_style, show_style_toggle): a bar a day for 7 days,
  solid up to the 10% and faded on up to the forecast, each part green / yellow / red against the battery,
  today's actual filling it in solar's colour; no legend. Tap a day: its hours as rows, figures printed.
- Every colour is a Battman theme colour, and no two lines share one in any Battman theme.
- To start: Actual / Forecast / 10% / Left / Left 10%; solar, the forecast and its 10% as shaded areas
  (no outline, the forecast a band above the 10%); Now. The extras
  (90%, Tomorrow, Solar off) are there to turn on. A card from the card picker has every option written
  in, so its editor shows them.
"""

import json
import os
import re
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).parents[1] / "custom_components/battman"
WWW = ROOT / "www"
CARD = WWW / "battman-solar-forecast-chart.js"
DATA = WWW / "battman-solar-forecast-data.js"
CHROME = os.environ.get("BATTMAN_CHROME", "/opt/pw-browsers/chromium-1194/chrome-linux/chrome")
NODE_PATH = os.environ.get("BATTMAN_NODE_PATH", "/tmp/pwtest/node_modules")


def test_a_real_card_in_the_picker() -> None:
    for f in (CARD, DATA):
        assert subprocess.run(["node", "--check", str(f)]).returncode == 0, f.name
    js = CARD.read_text()
    assert "class BattmanSolarForecastChartCard extends BattmanCardBase" in js
    assert 'battmanDefine("battman-solar-forecast-chart", BattmanSolarForecastChartCard)' in js
    assert 'battmanPicker("battman-solar-forecast-chart",' in js
    assert 'static preview = "solar-forecast-chart.webp";' in js
    assert (WWW / "previews/solar-forecast-chart.webp").stat().st_size > 1000
    assert 'from "./battman-card-base.js"' in js and "loadChartJs" in js
    loaded = re.search(r"const SCRIPTS = \[([^\]]*)\]", (WWW / "battman.js").read_text()).group(1)
    assert '"solar-forecast-chart"' in loaded
    # no frame or token, no outside CDN
    for gone in ("access_token", "iframe", "fetch(", "cdn."):
        assert gone not in js.lower(), gone
    docs = (Path(__file__).parents[1] / "docs/cards.md").read_text()
    assert "`battman-solar-forecast-chart`" in docs and "## Battman Solar forecast chart" in docs


def test_every_colour_is_a_theme_colour() -> None:
    js = CARD.read_text()
    # no colour written into the card: no #hex, rgb() or hsl() anywhere in it
    assert not re.search(r"#[0-9a-fA-F]{3,8}\b", js)
    assert not re.search(r"\b(rgba?|hsla?)\(", js)
    # and every theme colour it uses is in every Battman theme
    used = set(re.findall(r'"(--battman-[a-z-]+)"', js)) | set(re.findall(r"var\((--battman-[a-z-]+)\)", js))
    assert used
    for theme in (ROOT / "themes").glob("*.yaml"):
        text = theme.read_text()
        for v in used - {"--battman-font"}:
            assert re.search(rf"^\s+{v[2:]}:", text, re.M), f"{theme.name} has no {v}"


def _theme_colour(text: str, name: str) -> str:
    m = re.search(rf'^\s+battman-{name}:\s*"?([^"\n]+?)"?\s*$', text, re.M)
    return m.group(1).strip().lower() if m else ""


def test_lines_tell_apart_in_every_theme() -> None:
    js = CARD.read_text()
    # the line colours, as the card names them
    line = dict(re.findall(r'(\w+): \{ option: "line_\w+",[^}]*?colour: "--battman-([a-z-]+)"', js))
    assert line == {"solar": "orange", "forecast": "amber", "forecast10": "sky", "forecast90": "green"}
    for theme in (ROOT / "themes").glob("*.yaml"):
        text = theme.read_text()
        colours = {k: _theme_colour(text, v) for k, v in line.items()}
        assert len(set(colours.values())) == 4, f"{theme.name}: {colours}"


def test_header_numbers_match_their_lines() -> None:
    js = CARD.read_text()
    # each header number names the line it takes its colour from
    stats = re.findall(r'\{ option: "show_(\w+)", label: "[^"]+", entity: "\w+",(?: attr: "\w+",)? line: "(\w+)"(?:, rate: "\w+")? \}', js)
    assert dict(stats) == {
        "actual": "solar", "forecast": "forecast", "forecast10": "forecast10", "forecast90": "forecast90",
        "left": "forecast", "left10": "forecast10", "left90": "forecast90",
        "tomorrow": "forecast", "tomorrow10": "forecast10", "tomorrow90": "forecast90"}
    # the numbers rated with rate_tomorrow: the forecasts against the battery, Actual by pace, Left never
    rates = dict(re.findall(r'\{ option: "show_(\w+)",[^\n]*?rate: "(\w+)" \}', js))
    assert rates == {
        "actual": "pace", "forecast": "battery", "forecast10": "battery", "forecast90": "battery",
        "tomorrow": "battery", "tomorrow10": "battery", "tomorrow90": "battery"}


def test_no_dashed_lines() -> None:
    js = CARD.read_text()
    assert "borderDash" not in js          # every line solid
    assert "setLineDash([2, 3])" in js     # only the Now marker is dotted


def _node(code: str):
    r = subprocess.run(["node", "--input-type=module", "-e", code], capture_output=True, text=True, check=True)
    return json.loads(r.stdout)


def test_the_figures() -> None:
    out = _node(f"""
import {{ dayStart, rangeWindow, grid, forecastPoints, forecastOnGrid, historyOnGrid, solarOffBlocks, kwAxisMax, kwAxisStep, num,
  sunHours, tomorrowRating, paceRating }}
  from "{DATA.as_uri()}";
const TZ = "Australia/Adelaide";
const H = 3600000;
// Sun 6 Dec 2026, 14:07 in Adelaide (+10:30)
const now = Date.parse("2026-12-06T03:37:00Z");
const mid = dayStart(now, TZ);
// Solcast: three half hours, 12:00-13:30
const detailed = [
  {{ period_start: "2026-12-06T12:00:00+10:30", pv_estimate: 4, pv_estimate10: 2, pv_estimate90: 5 }},
  {{ period_start: "2026-12-06T12:30:00+10:30", pv_estimate: 6, pv_estimate10: 3, pv_estimate90: 7 }},
  {{ period_start: "2026-12-06T13:00:00+10:30", pv_estimate: "8", pv_estimate10: null, pv_estimate90: 9 }},
];
const pts = forecastPoints([detailed, undefined]);
const t = (hh, mm) => mid + hh * H + mm * 60000;
const times = [t(12, 10), t(12, 15), t(12, 30), t(12, 45), t(13, 15), t(13, 20)];
// history: W readings; one at 11:58 (before the grid), two in the 12:10 step, nothing after
const rows = [
  {{ state: "1000", last_changed: new Date(t(11, 58)).toISOString() }},
  {{ state: "2000", last_changed: new Date(t(12, 11)).toISOString() }},
  {{ state: "4000", last_changed: new Date(t(12, 13)).toISOString() }},
  {{ state: "unavailable", last_changed: new Date(t(12, 50)).toISOString() }},
];
const hist = historyOnGrid(rows, [t(12, 5), t(12, 10), t(12, 15), t(12, 50), t(13, 55), t(14, 30)], t(14, 7), 0.001);
// solar off: 0 kW while the forecast says 4+, from 12:15 for 20 minutes; a 5-minute blip at 13:00 is left out
const g = grid(t(12, 0), t(13, 10));
const solar = g.map((x) => (x >= t(12, 15) && x < t(12, 35)) || x === t(13, 0) ? 0 : 3);
const fc = g.map(() => 5);
console.log(JSON.stringify({{
  midnightLocal: new Date(mid + 10.5 * H).toISOString(),
  today: (({{ from, to }}) => [(from - mid) / H, (to - mid) / H])(rangeWindow("today", now, TZ)),
  h24: (({{ from, to }}) => [(from - now) / H, (to - now) / H])(rangeWindow("24h", now, TZ)),
  h48: (({{ from, to }}) => [(from - mid) / H, (to - mid) / H])(rangeWindow("48h", now, TZ)),
  d7: (({{ from, to }}) => [(from - mid) / H, (to - mid) / H])(rangeWindow("7d", now, TZ)),
  // Adelaide's daylight saving ends 5 April 2027: that day is 25 hours long
  longDay: (({{ from, to }}) => (to - from) / H)(rangeWindow("today", Date.parse("2027-04-04T02:00:00Z"), TZ)),
  gridStep: (g[1] - g[0]) / 60000, gridFirst: (g[0] - mid) / H,
  ptsAt: pts.map((p) => (p.t - mid) / H), p10: pts.map((p) => p.p10),
  est: forecastOnGrid(pts, times, "est"), p10OnGrid: forecastOnGrid(pts, times, "p10"),
  hist,
  off: solarOffBlocks(g, solar, fc).map(([a, b]) => [(a - mid) / H, (b - mid) / H]),
  offNoForecast: solarOffBlocks(g, solar, g.map(() => null)),
  kwSolar: kwAxisMax({{ solar: [2, 8.7], forecast: [null, 5] }}),
  kwForecast: kwAxisMax({{ solar: [2], forecast90: [12] }}),
  kwSmall: kwAxisMax({{ solar: [0.2], forecast: [] }}),
  kwNone: kwAxisMax({{}}),
  kwBig: kwAxisMax({{ solar: [19] }}),
  kwPeak8: kwAxisMax({{ forecast: [7.98] }}),
  kwOnLine: kwAxisMax({{ forecast: [8] }}),
  kwWide: [9.6, 10.5, 25].map((p) => [kwAxisMax({{ solar: [p] }}), kwAxisMax({{ solar: [p] }}, undefined, true)]),
  kwSteps: [kwAxisStep(12), kwAxisStep(12, true), kwAxisStep(9, true), kwAxisStep(30, true)],
  kwVisible: kwAxisMax({{ solar: [2], forecast: [3], forecast90: [12] }}, ["solar", "forecast"]),
  tomorrow: (({{ from, to }}) => [(from - mid) / H, (to - mid) / H])(rangeWindow("tomorrow", now, TZ)),
  // sun hours: forecast from 6:20 to 19:40, solar making power 6:05 (before the forecast) to 19:00, out to
  // whole hours: 6 to 20. Solar's tiny night reading (0.01 kW) isn't sun.
  sun: (() => {{
    const day = grid(mid, mid + 24 * H);
    const at = (x) => (x - mid) / H;
    const sh = sunHours(day, {{
      forecast: day.map((x) => (at(x) >= 6 + 1 / 3 && at(x) <= 19 + 2 / 3 ? 3 : 0)),
      solar: day.map((x) => (at(x) >= 6 + 1 / 12 && at(x) <= 19 ? 2 : 0.01)),
    }}, TZ);
    return [at(sh.from), at(sh.to)];
  }})(),
  sunNone: sunHours([mid, mid + H], {{ forecast: [0, null], solar: [null, 0] }}, TZ),
  // against a 40 kWh battery, red below half: full / nearly / bad; nothing to go on: null
  rating: [[45, 40], [40, 40], [39.9, 40], [20, 40], [19.9, 40], [30, 40, 80], [null, 40], [30, null], [30, 0]]
    .map(([k, c, r]) => tomorrowRating(k, c, r)),
  // pace: actual against forecast - left (expected 10 by now): 90%+ / 75%+ / under; under 1 kWh expected,
  // or a figure missing: null
  pace: [[12, 50, 40], [9, 50, 40], [8.9, 50, 40], [7.5, 50, 40], [7.4, 50, 40], [0.2, 50, 49.5], [null, 50, 40], [9, 50, null]]
    .map(([a, f, l]) => paceRating(a, f, l)),
  nums: [num("1.5"), num(""), num("unknown"), num(null), num(0)],
}}));
""")
    assert out["pace"] == ["full", "full", "nearly", "nearly", "bad", None, None, None]
    assert out["midnightLocal"] == "2026-12-06T00:00:00.000Z"   # midnight in Adelaide
    assert out["today"] == [0, 24]
    assert out["h24"] == [-12, 12]
    assert out["h48"] == [0, 48]
    assert out["d7"] == [0, 168]
    assert out["longDay"] == 25                                   # a daylight-saving day still ends at midnight
    assert out["gridStep"] == 5 and out["gridFirst"] == 12
    assert out["ptsAt"] == [12.25, 12.75, 13.25]                  # each half hour at its middle
    assert out["p10"] == [2, 3, None]                             # missing: null, never 0
    # 12:10 is before the first point: nothing; 12:15 on it; 12:30 halfway between 4 and 6; 13:20 after the last
    assert out["est"] == [None, 4, 5, 6, 8, None]
    assert out["p10OnGrid"] == [None, 2, 2.5, 3, None, None]      # the gap at 13:15 isn't filled with 0
    # history in kW: 12:05 the last reading before it (1 kW); 12:10 averages its two (3 kW); 12:15 carries on;
    # 12:50 unavailable: nothing; 13:55 still nothing; 14:30 is after now: nothing
    assert out["hist"] == [1, 3, 4, None, None, None]
    assert out["off"] == [[12.25, 12 + 35 / 60]]                  # the 20-minute block only
    assert out["offNoForecast"] == []                             # no forecast: never "off"
    assert out["kwSolar"] == 9                                    # 8.7: the next whole kW
    assert out["kwPeak8"] == 8                                    # 7.98: the next whole kW
    assert out["kwOnLine"] == 9                                   # exactly 8: one more, so it isn't on the top edge
    assert out["kwForecast"] == 13                                # the 90% line counts: 12, so 13
    assert out["kwSmall"] == 1 and out["kwNone"] == 1
    assert out["kwBig"] == 20                                     # 19: the next whole kW
    assert out["kwWide"] == [[10, 10], [11, 12], [26, 30]]        # kw_wide_steps: the next 2 kW past 10, 5 kW past 20
    assert out["kwSteps"] == [1, 2, 1, 5]                         # a labelled line every kW, unless wide
    assert out["kwVisible"] == 4                                  # a line that is off or hidden is not fitted (3, so 4)
    assert out["tomorrow"] == [24, 48]                            # the Tomorrow pill: the next day
    assert out["sun"] == [6, 20]                                  # sun hours, out to whole hours
    assert out["sunNone"] is None                                 # no sun at all: the whole day is shown
    assert out["rating"] == ["full", "full", "nearly", "nearly", "bad", "bad", None, None, None]
    assert out["nums"] == [1.5, None, None, None, 0]


def test_the_bar_figures() -> None:
    out = _node(f"""
import {{ dayStart, grid, forecastPoints, hourStarts, hourlyForecast, hourlyActual, kwhAxisMax, STYLES, DEFAULT_STYLE }}
  from "{DATA.as_uri()}";
const TZ = "Australia/Adelaide";
const H = 3600000;
const now = Date.parse("2026-12-06T03:37:00Z");   // Sun 6 Dec 2026, 14:07 in Adelaide
const mid = dayStart(now, TZ);
const t = (hh, mm) => mid + hh * H + mm * 60000;
// Solcast: half hours of 4 and 6 kW (12:00-13:00), then 8 kW with no 10% (13:00-13:30)
const pts = forecastPoints([[
  {{ period_start: "2026-12-06T12:00:00+10:30", pv_estimate: 4, pv_estimate10: 2 }},
  {{ period_start: "2026-12-06T12:30:00+10:30", pv_estimate: 6, pv_estimate10: 3 }},
  {{ period_start: "2026-12-06T13:00:00+10:30", pv_estimate: 8, pv_estimate10: null }},
]]);
const hours = hourStarts(t(11, 40), t(14, 0), TZ);
// solar on the 5-minute grid: 6 kW all through 12:00-13:00, nothing from 13:30
const g = grid(t(12, 0), t(13, 55));
const kw = g.map((x) => (x < t(13, 0) ? 6 : x < t(13, 30) ? 3 : null));
console.log(JSON.stringify({{
  hours: hours.map((h) => (h - mid) / H),
  // Adelaide's hours start at :30 UTC
  hourUtc: new Date(hours[0]).toISOString().slice(11, 16),
  fc: hourlyForecast(pts, hours).map((h) => [h.est, h.p10]),
  made: hourlyActual(g, kw, hours),
  axis: [kwhAxisMax([71, 58.9, null], 10), kwhAxisMax([70], 10), kwhAxisMax([7.98, 3], 1), kwhAxisMax([], 1), kwhAxisMax([null], 10)],
  styles: STYLES.map((s) => s.id), first: DEFAULT_STYLE,
}}));
""")
    assert out["hours"] == [12, 13]                          # the whole hours from 11:40 up to 14:00
    assert out["hourUtc"] == "01:30"
    # 12:00: (4 + 6) × 0.5 = 5 kWh, its 10% (2 + 3) × 0.5; 13:00: 8 × 0.5, no 10%: null, never 0
    assert out["fc"] == [[5, 2.5], [4, None]]
    # 12:00: 6 kW for the hour = 6 kWh; 13:00: 3 kW for half of it = 1.5 kWh (the rest not read yet)
    assert out["made"] == [6, 1.5]
    assert out["axis"] == [80, 80, 8, 1, 10]                 # the next step up; exactly on a step: one more
    assert out["styles"] == ["curve", "bars"] and out["first"] == "curve"


@pytest.mark.skipif(not (Path(CHROME).exists() and Path(NODE_PATH, "playwright").exists() and shutil.which("node")),
                    reason="needs Playwright and Chromium")
def test_solar_forecast_chart_in_a_browser() -> None:
    r = subprocess.run(["node", str(Path(__file__).parent / "js/solar_forecast_check.js"), str(WWW)],
                       capture_output=True, text=True, timeout=120,
                       env={**os.environ, "NODE_PATH": NODE_PATH, "CHROME": CHROME})
    assert r.returncode == 0, r.stderr
    out = json.loads(r.stdout.strip().splitlines()[-1])
    assert out["errors"] == []

    first = out["first"]
    assert first["msg"] == "" and first["active"] == ["Today"] and first["title"] == "Solar forecast · kWh today"
    assert first["today"] == ["Actual=26.8", "Forecast=70.0", "Forecast 10%=42.5", "Left=12.3", "Left 10%=8.1"]
    # the defaults: no Tomorrow row, no 90%, no shading
    assert first["tomorrow"] == [] and not first["tomorrowShown"]
    assert first["labels"] == ["Solar", "Forecast", "Forecast 10%"]
    assert first["axes"] == ["kw", "x"]                      # one kW scale, nothing on the right
    # shaded areas, no outline (shade_forecast): the 10% from 0, the forecast a band down to the 10% line (dataset 2)
    assert first["dashed"] == [] and first["forecastFill"] == 2
    assert first["shaded"] == ["Forecast", "Forecast 10%"]
    # each header number in its line's colour
    assert first["todayColours"] == ["Actual=--battman-orange", "Forecast=--battman-amber", "Forecast 10%=--battman-sky",
                                     "Left=--battman-amber", "Left 10%=--battman-sky"]
    assert first["verticalGrid"] is False                    # dotted kW lines only, no vertical lines
    assert first["solarAt1230"] == 0                         # the panels were off 12:00-13:00
    assert 4.5 < first["solarAt9"] < 5.5                      # W converted to kW
    assert first["kwMax"] == 9 and first["kwStep"] == 1      # 8 kW peak: the next whole kW, a line every kW
    # just the sun hours: the forecast is above 0 from 6:20 to 20:10, so 6:00 to 21:00
    assert first["xMin"] - first["midnight"] == 6 * 3600000 and first["xMax"] - first["midnight"] == 21 * 3600000
    assert first["pills"] == ["Today", "Tomorrow", "24h", "48h", "7d"]
    assert first["height"] == "300px"
    # one history fetch, for solar power only
    assert len(out["firstCalls"]) == 1
    assert "filter_entity_id=sensor.sigen_plant_pv_power&" in out["firstCalls"][0]

    taps = out["afterTaps"]
    assert taps["hidden"] == ["Forecast 10%"] and taps["active"] == ["48h"]
    assert taps["saved"] == {"range": "48h", "hidden": ["forecast10"], "style": "curve"}
    assert (taps["xMax"] - taps["xMin"]) == 48 * 3600000
    assert taps["forecastFill"] == "origin"                  # 10% hidden: the forecast's area goes down to 0
    assert re.fullmatch(r"\w{3} \d\d:\d\d", out["tooltip"]["title"][0])
    assert not any(line.startswith(" Forecast 10%") for line in out["tooltip"]["lines"])   # hidden: not listed
    # the tooltip sits at the top of the chart beside the red scrub line
    assert out["tooltip"]["position"] == "battmanTop" and out["tooltip"]["nearTop"] and out["tooltip"]["scrub"]
    assert out["reloaded"]["hidden"] == ["Forecast 10%"] and out["reloaded"]["active"] == ["48h"]   # kept per device
    # Tomorrow: the next day's sun hours, the forecast only
    tm = out["tomorrowPill"]
    assert tm["active"] == ["Tomorrow"] and "Solar" not in tm["labels"]
    assert tm["xMin"] - tm["midnight"] == 30 * 3600000 and tm["xMax"] - tm["midnight"] == 45 * 3600000
    assert out["week"]["active"] == ["7d"] and (out["week"]["xMax"] - out["week"]["xMin"]) == 7 * 24 * 3600000

    # ---- Bars ----
    # the switch: a bar a day (today, Mon, and Tue from day_3), no legend, nothing under the header
    bars = out["bars"]
    assert bars["type"] == "bar" and bars["seg"] == ["Bars"] and bars["legend"] is False and bars["nav"] == ""
    assert [d[0] for d in bars["labels"]] == ["Today", "Mon", "Tue"]
    assert bars["forecast"] == [70, 61.7, 50] and bars["p10"] == [42.5, 37.8, None]
    assert bars["actual"] == [26.8, None, None] and bars["actualColour"] == "orange"   # today's actual
    # each part by its own figure against the 64 kWh battery: the solid part by the 10% (42.5 and 37.8 nearly:
    # yellow; Tue has no 10%: plain sky), the faded cap by the forecast (70 fills it: green; 61.7 and 50 nearly)
    assert bars["solid"] == ["yellow", "yellow", "sky"]
    assert bars["cap"] == ["green-border", "yellow-border", "yellow-border"]
    assert bars["rows"] == "x"                                # the days stand up
    assert bars["kwhMax"] == 80                               # 70 kWh: the next 10
    assert bars["saved"]["style"] == "bars"                   # kept on this device
    # tap Mon: its hours, the forecast only; "← 7 days" and its totals under the header
    tm = out["barTomorrow"]
    assert tm["labels"][0] == "06" and tm["labels"][-1] == "19"   # the sun hours, no empty hour at the end
    assert all(a is None for a in tm["actual"])
    assert tm["solid"] == ["sky"] and tm["cap"] == ["amber-border"]
    assert tm["rows"] == "y"                                  # the hours lie down: a row an hour
    # each row's end, in the bars' order: "10% / forecast" (12:00: 7.80 + 7.95 kW half hours = 7.9 kWh; 10% 60% of it, 4.7)
    assert len(tm["figures"]) == len(tm["labels"]) and tm["figures"][tm["labels"].index("12")] == "4.7 / 7.9"
    assert tm["nav"] == "← 7 days Mon · 37.8 / 61.7 kWh"
    assert tm["kwhMax"] == 8                                  # a 7.98 kWh peak hour: the next whole kWh
    assert out["barBack"]["nav"] == "" and out["barBack"]["labels"] == bars["labels"]
    # tap today: what the panels made each hour, up to now (14:07); 0 in the panels-off hour
    td = out["barToday"]
    made = dict(zip(td["labels"], td["actual"]))
    assert made["12"] == 0 and 4.5 < made["09"] < 6 and 0 < made["14"] < 2 and made["15"] is None
    # today: "made / forecast" for the hours that have started, "10% / forecast" for the rest
    figs = dict(zip(td["labels"], td["figures"]))
    assert figs["12"] == "0.0 / 7.9" and figs["15"] == "4.2 / 7.0"
    assert td["nav"] == "← 7 days Today · 42.5 / 70.0 kWh"
    assert out["barsReloaded"]["seg"] == ["Bars"] and out["barsReloaded"]["nav"] == ""   # Bars, back on the 7 days
    assert out["noSwitch"] == {"seg": "none", "type": "line"}   # no switch: always default_style
    assert out["barsFirst"]["type"] == "bar" and out["barsFirst"]["saved"] is None       # default_style: bars

    opts = out["options"]
    assert opts["title"] == "Roof · kWh today"
    assert opts["today"] == ["Forecast=70.0", "Forecast 10%=42.5", "Forecast 90%=77.1", "Left=12.3"]
    assert opts["tomorrow"] == ["90%=65.6"] and opts["tomorrowShown"]
    assert opts["labels"] == ["Solar", "Forecast", "Forecast 10%", "Forecast 90%", "Solar off"]
    assert opts["shaded"] == []                                # shade_forecast: false: lines
    assert len(set(opts["colours"][k] for k in ("Solar", "Forecast 10%", "Forecast 90%"))) == 3   # each its own colour
    # grey_forecast: the forecast numbers grey, Actual still solar's colour; both areas from 0
    grey = out["grey"]
    assert grey["todayColours"][0] == "Actual=--battman-orange"
    assert all(c.endswith("=--battman-text-muted") for c in grey["todayColours"][1:])
    assert grey["forecastFill"] == "origin" and grey["shaded"] == ["Forecast", "Forecast 10%"]
    # rate_tomorrow: 61.7 under the 64 kWh battery (yellow), 37.8 under 60% of it (red), 65.6 fills it (green)
    assert out["rated"]["tomorrowColours"] == ["Forecast=--battman-yellow", "10%=--battman-red", "90%=--battman-green"]
    # and today: Actual 26.8 against 57.7 expected by now (70 - 12.3) is 46%: red; Forecast 70 fills the
    # battery: green; 10% 42.5 is under it but over 60%: yellow; Left and Left 10% keep their lines' colours
    assert out["rated"]["todayColours"] == [
        "Actual=--battman-red", "Forecast=--battman-green", "Forecast 10%=--battman-yellow",
        "Left=--battman-amber", "Left 10%=--battman-sky"]
    # kw_wide_steps under 10 kW: still the next whole kW (8.8 with 90%), a line every kW
    assert out["wide"]["kwMax"] == 9 and out["wide"]["kwStep"] == 1
    # Solar off: drawn over the forecast's areas, under the solar line
    order = out["offOrder"]
    assert order.index("off") > order.index("Forecast 10%") and order.index("off") < order.index("Solar")
    stub = out["stub"]
    assert stub["show_tomorrow"] is False and stub["show_solar_off"] is False and stub["line_forecast90"] is False
    assert stub["show_actual"] and stub["show_left10"] and stub["line_forecast10"] and stub["show_now"]
    assert stub["shade_forecast"] is True
    assert stub["grey_forecast"] is False and stub["kw_wide_steps"] is False and stub["rate_tomorrow"] is False
    assert stub["tomorrow_red_below"] == 50 and stub["battery_capacity"] == "sensor.sigen_plant_rated_energy_capacity"
    assert stub["default_range"] == "today" and stub["chart_height"] == 300 and "type" not in stub
    assert stub["default_style"] == "curve" and stub["show_style_toggle"] is True
    assert opts["active"] == ["24h"] and opts["height"] == "360px"

    assert out["missing"].startswith("Entity not found: solar_today → sensor.sigen_plant_daily_pv_energy")
    assert "no time zone" in out["noTz"]
    assert out["back"] == ""
    assert out["badOption"] == "Battman Solar forecast chart has no option colour."
    assert out["goneOption"] == "Battman Solar forecast chart has no option line_load."   # just about solar
    assert "default_range must be one of today, tomorrow, 24h, 48h, 7d" in out["badRange"]
    assert "default_style must be one of curve, bars" in out["badStyle"]
    assert out["picker"] == [{"name": "Battman Solar forecast chart", "preview": True}]
