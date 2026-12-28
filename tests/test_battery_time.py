"""Times are battery time: Home Assistant's time zone, whatever zone the phone or computer is in.

Cards used to take the hour and the date from the device, so from
Sydney a 21:00 timer ended at 20:30 where the battery is. Each is run here as if from several device zones, with
Home Assistant always in Adelaide."""

import json
import os
import re
import shutil
import subprocess
from pathlib import Path

import pytest
from homeassistant.core import HomeAssistant

from .test_amber_grid_state_card_countdown import (  # noqa: F401  (_client is a fixture these cards need)
    FIXED_NOW, LIB, _card, _client, frozen_clock, price_states, run_js)
from .test_overrides_card import JS, WWW

ROOT = Path(__file__).parents[1] / "custom_components/battman"
CHROME = os.environ.get("BATTMAN_CHROME", "/opt/pw-browsers/chromium-1194/chrome-linux/chrome")
NODE_PATH = os.environ.get("BATTMAN_NODE_PATH", "/tmp/pwtest/node_modules")
needs_node = pytest.mark.skipif(not shutil.which("node"), reason="needs node to run the cards' JavaScript")
AWAY = ["Australia/Sydney", "Australia/Perth", "America/New_York"]      # the device's zone
LOCALE = {"LC_ALL": "C.UTF-8", "LANG": "C.UTF-8"}


@needs_node
@pytest.mark.parametrize("zone", ["Australia/Adelaide", *AWAY])
def test_timers_and_clock(zone) -> None:
    r = subprocess.run(["node", str(JS / "battery_time_check.js"), str(WWW)], check=True, capture_output=True, text=True,
                       env={**os.environ, **LOCALE, "TZ": zone})
    out = json.loads(r.stdout)
    assert out["tonight"] == ["2026-12-28T10:30:00.000Z", False]             # 21:00 in Adelaide
    assert out["tomorrow"] == ["2026-12-29T10:30:00.000Z", True]
    assert out["yearEnd"] == ["2026-12-31T19:30:00.000Z", True]              # 06:00 on 1 January
    # across a daylight saving change it still ends when the battery's clock says so
    assert out["overForward"] == ["2026-10-03T19:30:00.000Z", True]          # 06:00 at +10:30
    assert out["skipped"] == ["2026-10-03T17:00:00.000Z", True]              # no 02:30 that night: 03:30
    assert out["overBack"] == ["2026-04-04T20:30:00.000Z", True]             # 06:00 at +09:30
    assert out["twice"] == ["2026-04-04T16:00:00.000Z", True]                # the first 02:30
    assert out["clock"] == "21:00" and out["midnight"] == "00:00"
    assert out["zoned"] == {"year": 2027, "month": 1, "day": 1, "hour": 0, "minute": 0, "second": 5}
    assert out["dayStarts"] == ["2026-12-27T13:30:00.000Z", "2026-10-03T14:30:00.000Z", "2026-04-04T13:30:00.000Z"]
    assert out["date"] == "2027-01-01" and out["hourOf"] is True
    assert out["dates"] == ["2026-12-27T13:30:00.000Z", "2026-12-31T13:30:00.000Z", "2026-10-04T13:30:00.000Z", "2026-04-04T19:30:00.000Z"]
    assert "no time zone" in out["noZone"]                                   # said, never the device's time instead


@needs_node
@pytest.mark.parametrize("zone", AWAY)
def test_overrides_card_from_another_zone(tmp_path, zone) -> None:
    out = tmp_path / "o.json"
    drawn = {}
    for z in ("Australia/Adelaide", zone):
        subprocess.run(["node", str(JS / "overrides_check.mjs"), str(out)], check=True, capture_output=True, text=True,
                       env={**os.environ, **LOCALE, "TZ": z})
        r = json.loads(out.read_text())
        assert [x["n"] for x in r["results"] if not x["ok"]] == []
        drawn[z] = r["snapshots"]
    assert drawn[zone] == drawn["Australia/Adelaide"]


@needs_node
async def test_price_grid_and_state_card_from_another_zone(hass: HomeAssistant) -> None:
    grid = (await _card(hass, "amber5minpricegrid"))["config"]["cards"][0]["custom_fields"]["card"]
    state = json.loads(json.dumps((await _card(hass, "state"))["config"]))["custom_fields"]["content"]
    # 17:30 in Adelaide, inside the evening peak; a sell rule for that hour; a timer to 21:00; a reset at 23:15
    now = FIXED_NOW.replace(hour=7, minute=0, second=0)
    rules = {"state": "True", "attributes": {"rules": [{"isActive": h == 17, "hours_ahead": 4} for h in range(24)]}}
    st = price_states(0.30, 0.20)
    for eid in set(re.findall(r"\b(?:sensor|timer|input_select|input_boolean|binary_sensor)\.battman_\w+", state)):
        st.setdefault(eid, {"state": "x", "attributes": {}})
    st["sensor.sigen_plant_battery_state_of_charge"] = {"state": "80", "attributes": {}}
    st["input_select.battman_mode"] = {"state": "Discharge", "attributes": {}}
    st["sensor.battman_sell_rules"] = rules
    st["sensor.battman_run"] = {"state": "True", "attributes": {
        "sellReason": [True, 0.3, "Rule Active"], "buyReason": [False, 0, "No Buy"], "sellPrice": 0.25, "sellAbove": 40,
        "buyPrice": 0.1, "buyBelow": 50}}
    override = json.loads(json.dumps(st))
    override["sensor.battman_run"]["attributes"]["sellReason"] = [True, 0.3, "Override"]
    override["sensor.battman_run"]["attributes"].update(sellPriceOverride=0.25, sellAboveOverride=40)
    daily = json.loads(json.dumps(override))
    override["timer.battman_override_timer"] = {"state": "active", "attributes": {"finishes_at": "2026-10-20T10:30:00+00:00"}}
    daily["sensor.battman_parameters"]["attributes"]["watchdogResetOverridesAt"] = "2026-10-20T23:15:00"
    jobs = [(grid, st, None), *[(state, s, "sensor.battman_parameters") for s in (st, override, daily)]]
    drawn = {z: run_js(jobs, prelude=frozen_clock(now) + "\n" + LIB, env={**LOCALE, "TZ": z}) for z in ("Australia/Adelaide", *AWAY)}
    here = drawn["Australia/Adelaide"]
    assert not [o for o in here if o.startswith("THROW")]
    assert "13:30" in here[0]                                     # the price's own time, in Adelaide
    assert "Peak 5–9pm" in here[1] and "best to 9pm" in here[1]
    assert "21:00" in here[2] and "23:15" in here[3]
    for z in AWAY:
        assert drawn[z] == here, z


@needs_node
async def test_cards_say_when_home_assistant_has_no_zone(hass: HomeAssistant) -> None:
    base = (WWW / "battman-card-base.js").read_text()
    assert "if (C.batteryTime && !(this._hass.config && this._hass.config.time_zone)) return this.problem(window.BattmanLib.NO_ZONE);" in base
    for f in WWW.glob("battman-*.js"):                       # every drawn card that uses the clock says so, and loads it
        js = f.read_text()
        if "extends BattmanCardBase" in js and re.search(r"BattmanLib\.(zoned|zone|dateOf|dayStartMs)|LIB\.", js):
            assert "static batteryTime = true;" in js and 'import "./battman-lib.js";' in js, f.name
    for cid in ("amber5minpricegrid", "state"):
        src = json.dumps((await _card(hass, cid))["config"], ensure_ascii=False)
        assert "Home Assistant has no time zone set" in src, cid


def test_no_card_asks_the_device_for_the_hour() -> None:
    """Every card's script and file. The countdown alone reads the device's minutes, and only within a 5-minute block."""
    asks = re.compile(r"\.(get|set)(Hours|Minutes|Date|Day|Month|FullYear)\(|to(Date|Time)String\(|start_time_time"
                      r"|toLocale(Date|Time)String\((?!.*timeZone)|T00:00:00'\)|T23:59")
    files = [f for f in (ROOT / "www").glob("battman*.js") if f.name != "battman-countdown.js"] + list((ROOT / "cards").glob("*.yaml"))
    assert len(files) > 40
    for f in files:
        text = re.sub(r"toLocaleTimeString\(\[\], \{\s+", "toLocaleTimeString([], { ", f.read_text())     # (options on the next line)
        found = [line.strip()[:120] for line in text.splitlines() if asks.search(line) and not line.lstrip().startswith("//")]
        assert not found, (f.name, found)


COST = """
globalThis.window = globalThis;
globalThis.document = { querySelector: () => ({ hass: { config: { time_zone: "Australia/Adelaide" } } }) };
const NOW = Date.parse(%(now)s), RealDate = Date;
globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [NOW])); } static now() { return NOW; } };
await import("%(lib)s");
const C = await import("%(data)s");
// Home Assistant's day rows start at Adelaide's midnights; here they arrive as given, whatever was asked for
const rows = %(rows)s.map(([t, change]) => ({ start: RealDate.parse(t), change }));
const asked = [];
const hass = { states: { "sensor.p": { attributes: { billDayOfMonth: 31 } }, "sensor.b": { attributes: { day: 99 } } },
  connection: { sendMessagePromise: async (m) => { asked.push([m.period, m.start_time, m.end_time]); return { "sensor.b": m.period === "day" ? rows : [] }; } } };
const d = C.costData(() => hass, { buy: "sensor.b", sell: "sensor.s", fee: "sensor.f", param: "sensor.p" });
const from = C.fromDateStr("2026-10-03"), today = C.today();
const maps = await d.days(from, today), days = [];
for (let x = from; x <= today; x = C.addDays(x, 1)) days.push([C.toDateStr(x), d.day(maps, x).buy]);
process.stdout.write(JSON.stringify({ asked, days, today: C.toDateStr(today),
  cycles: [0, 1, 8].map((n) => C.toDateStr(d.cycleStart(today, n))) }));
"""


@needs_node
@pytest.mark.parametrize("zone", ["Australia/Adelaide", "Pacific/Auckland", *AWAY])
def test_finances_days_are_the_batterys(zone) -> None:
    """Days across the change to daylight saving (4 October), just after midnight on the 6th in Adelaide."""
    rows = [["2026-10-03T00:00:00+09:30", 3], ["2026-10-04T00:00:00+09:30", 4], ["2026-10-05T00:00:00+10:30", 5]]
    code = COST % {"now": json.dumps("2026-10-06T00:20:00+10:30"), "rows": json.dumps(rows),
                   "lib": (WWW / "battman-lib.js").as_uri(), "data": (WWW / "battman-cost-data.js").as_uri()}
    r = subprocess.run(["node", "--input-type=module", "-e", code], capture_output=True, text=True, env={**os.environ, **LOCALE, "TZ": zone})
    assert r.returncode == 0, r.stderr
    out = json.loads(r.stdout)
    assert out["today"] == "2026-10-06"
    assert out["days"] == [["2026-10-03", 3], ["2026-10-04", 4], ["2026-10-05", 5], ["2026-10-06", 99]]     # today: the live figure
    assert out["asked"] == [["day", "2026-10-02T14:30:00.000Z", "2026-10-06T13:30:00.000Z"]]
    assert out["cycles"] == ["2026-09-30", "2026-08-31", "2026-01-31"]                                      # bill day 31, short months


@pytest.mark.skipif(not (Path(CHROME).exists() and Path(NODE_PATH, "playwright").exists() and shutil.which("node")),
                    reason="needs Playwright and Chromium")
@pytest.mark.parametrize("zone", ["Australia/Adelaide", "Pacific/Auckland", "Australia/Perth"])
def test_pricy_from_another_zone(zone) -> None:
    """At 22:10 on 31 December in Adelaide it's January in Auckland: Pricy still opens on December, and every Amber
    price (made equal to its Adelaide hour) sits in that hour."""
    r = subprocess.run(["node", str(JS / "pricy_zone_check.js"), str(WWW), zone], capture_output=True, text=True, timeout=120,
                       env={**os.environ, "NODE_PATH": NODE_PATH, "CHROME": CHROME})
    assert r.returncode == 0, r.stderr
    out = json.loads(r.stdout.strip().splitlines()[-1])
    assert out["errors"] == [] and out.get("device") == zone, out
    assert out["asked"] == "2026-12-30T13:30:00.000Z"             # history from the battery's midnight
    actual, forecast = out["amber"][:2]
    assert actual == [*range(23), None]
    assert forecast == [*[None] * 22, 22, 23]
    assert [m.lower()[:3] for m in out["month"]][:1] == ["dec"], out["month"]


def _all_cards(zone: str, now: str, state_card: str) -> dict:
    r = subprocess.run(["node", str(JS / "cards_zone_check.js"), str(WWW), zone, now], capture_output=True, text=True, timeout=240,
                       env={**os.environ, "NODE_PATH": NODE_PATH, "CHROME": CHROME, "STATE_CARD": state_card})
    assert r.returncode == 0, r.stderr
    out = json.loads(r.stdout.strip().splitlines()[-1])
    assert out.pop("errors") == [] and out.pop("device") == zone
    return out


@pytest.mark.skipif(not (Path(CHROME).exists() and Path(NODE_PATH, "playwright").exists() and shutil.which("node")),
                    reason="needs Playwright and Chromium")
@pytest.mark.parametrize("now", ["2026-12-31T22:10:00+10:30", "2026-10-04T08:20:00+10:30", "2026-04-05T08:20:00+09:30"])
async def test_every_card_from_another_zone(hass: HomeAssistant, now) -> None:
    """Curvy, Log, Settings, the cost cards, the solar card and Theme studio in a browser: what each shows and asks Home
    Assistant for is the same on any device. On New Year's Eve, and on both daylight saving changeover days."""
    state = json.dumps(await _card(hass, "state"))
    here = await hass.async_add_executor_job(_all_cards, "Australia/Adelaide", now, state)
    for zone in ("Australia/Perth", "Pacific/Auckland"):
        away = await hass.async_add_executor_job(_all_cards, zone, now, state)
        for card, drawn in here.items():
            assert away[card] == drawn, (zone, card)
    if not now.startswith("2026-12-31"):
        return
    # and what Adelaide shows is right: the made-up readings are 10 + their Adelaide hour, a day's cost is its date
    soc = next(d for label, d in here["curvy"]["charts"][0]["sets"] if label == "Today's SOC")
    assert soc == [10 + h for h in range(23)] + [None]
    log = [a for a in here["log 24h"]["asked"] if "battman/log" in str(a)]
    assert log == [["GET", "battman/log?start=2026-12-30%2022%3A10%3A00&end=2026-12-31%2022%3A10%3A00", None]]
    assert "288 of 288 entries" in here["log 24h"]["text"]
    assert "Use this rule at 10pm" in here["settings"]["text"]
    assert "2026-12-31T05:45:00" in json.dumps(here["settings reset time"]["asked"])
    assert here["cost chart days:5"]["charts"][0]["labels"] == ["27 Dec", "28 Dec", "29 Dec", "30 Dec", "31 Dec"]
    assert here["studio"]["hero"].startswith("SELL 22:10") and here["studio"]["state"].startswith("Normal Curve")
