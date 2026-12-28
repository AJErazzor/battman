"""Times are battery time: Home Assistant's time zone, whatever zone the phone or computer is in.

Timers ("until 21:00"), the price grid, the State card and Pricy used to take the hour from the device, so from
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
    for cid in ("amber5minpricegrid", "state"):
        src = json.dumps((await _card(hass, cid))["config"], ensure_ascii=False)
        assert "Home Assistant has no time zone set" in src, cid


def test_nothing_here_asks_the_device_for_the_hour() -> None:
    asks = re.compile(r"\.(get|set)(Hours|Minutes|Date|Day|Month|FullYear)\(|toLocaleTimeString\((?!\[\], \{\s*timeZone)|start_time_time")
    for f in ("www/battman-lib.js", "www/battman-overrides.js", "www/battman-overrides-core.js", "www/battman-pricy.js",
              "cards/amber5minpricegrid.yaml", "cards/state.yaml", "cards/amber24hourforecasttable.yaml"):
        assert not asks.search((ROOT / f).read_text()), f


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
