"""battman-pie-card: the NEM mix card draws its pies itself (no power-pie-card from HACS).

It's power-pie-card v0.3.2 renamed, with megawatt support. Stock power-pie-card reads `mw` as
milliwatts and only shows W or kW, which made the NEM mix card show 2.3 W instead of 2,285.9 MW.
"""

from pathlib import Path

ROOT = Path(__file__).parents[1]
JS = (ROOT / "custom_components/battman/www/battman-pie-card.js").read_text()
INIT = (ROOT / "custom_components/battman/www/battman.js").read_text()      # the script that starts all of them


def test_pie_card_is_shipped_and_loaded() -> None:
    assert '"pie-card"' in INIT
    assert 'battmanDefine("battman-pie-card", ' in JS
    assert 'customElements.define("power-pie-card"' not in JS      # never claim the stock card's name


def test_megawatts() -> None:
    assert 'u === "mw") return value * 1000000' in JS               # MW is megawatts, not milliwatts
    assert '["kW", "MW"].includes(c.display_unit)' in JS
    assert "min_pct_label" in JS and "hide_legend_value" in JS


def test_nemmix_uses_it_and_needs_nothing_from_hacs() -> None:
    text = (ROOT / "custom_components/battman/cards/nemmix.yaml").read_text()
    assert "custom:battman-pie-card" in text and "custom:power-pie-card" not in text
    assert "power-pie-card" not in (ROOT / "custom_components/battman/dependencies.py").read_text()


def test_gas_group_solar_names_and_show_option() -> None:
    """#59: the four gas kinds are one "Gas" slice (the pie card sums them), the solar slices are
    Solar (S) / Solar (L), and the card's `show:` picks one pie."""
    text = (ROOT / "custom_components/battman/cards/nemmix.yaml").read_text()
    assert "name: Gas\n" in text and "name: Solar (S)" in text and "name: Solar (L)" in text
    assert "Gas (CCGT)" not in text and "Rooftop Solar" not in text
    assert "sensor.battman_nem_gas_recip" in text                # the warning line still names a missing member
    assert "Array.isArray(e.entities)" in JS and "parts.some((p) => !isFinite(p))" in JS   # a group needs every member
    cards = (ROOT / "custom_components/battman/www/battman-cards.js").read_text()
    for v in ('"both"', '"generation"', '"demand"'):
        assert v in cards
    assert "cardConfig(id, data, this._config)" in cards          # the dashboard card and Convert both apply it


# ── style: bar (#63) ─────────────────────────────────────────────────────────

import json
import os
import shutil
import subprocess

import pytest

CHROME = os.environ.get("BATTMAN_CHROME", "/opt/pw-browsers/chromium-1194/chrome-linux/chrome")
NODE_PATH = os.environ.get("BATTMAN_NODE_PATH", "/tmp/pwtest/node_modules")


def test_bar_style_wiring() -> None:
    """The pie card takes `style: bar`; the NEM mix card passes it to both pies, and its editor offers it."""
    assert subprocess.run(["node", "--check", str(ROOT / "custom_components/battman/www/battman-pie-card.js")]).returncode == 0
    assert 'c.style = c.style === "bar" ? "bar" : "pie"' in JS
    cards = (ROOT / "custom_components/battman/www/battman-cards.js").read_text()
    assert 'name: "style"' in cards and '["pie", "Pies"], ["bar", "Bars"]' in cards
    assert '"bar"' in cards and "isn't one of pie, bar" in cards          # a bad value is said on the card
    assert "`style: bar`" in (ROOT / "custom_components/battman/cards/nemmix.yaml").read_text()


@pytest.mark.skipif(not (Path(CHROME).exists() and Path(NODE_PATH, "playwright").exists() and shutil.which("node")),
                    reason="needs Playwright and Chromium")
def test_bar_style_in_a_browser() -> None:
    r = subprocess.run(["node", str(Path(__file__).parent / "js/pie_bar_check.js"),
                        str(ROOT / "custom_components/battman/www")],
                       capture_output=True, text=True, timeout=120,
                       env={**os.environ, "NODE_PATH": NODE_PATH, "CHROME": CHROME})
    assert r.returncode == 0, r.stderr
    out = json.loads(r.stdout.strip().splitlines()[-1])
    assert out["errors"] == []
    bar = out["bar"]
    assert bar["isBar"] and bar["arcs"] == 0 and bar["total"] == "2,343.8 MW"
    # the same slices as the pie, largest first, Gas summed from its two sensors (55 + 12.5)
    assert bar["legend"] == ["Solar (S)", "Wind", "Solar (L)", "Gas", "Battery"]     # every block, small ones too
    assert [s["color"] for s in bar["segs"]][:2] == ["rgb(249, 160, 102)", "rgb(166, 227, 161)"]
    widths = [s["width"] for s in bar["segs"]]
    assert widths == sorted(widths, reverse=True) and sum(widths) == pytest.approx(100 - 5 * 0.8)   # slice_gap each
    assert [s["label"] for s in bar["segs"]] == ["48%", "35%", "13%", "", ""]           # under min_pct_label: none
    assert [s["shown"] for s in bar["segs"]][:3] == [True, True, True]
    # a pie is still a pie by default, and a bad style falls back to it
    assert out["pie"]["arcs"] == 5 and not out["pie"]["isBar"] and out["pie"]["total"] is None
    assert out["bad"]["arcs"] == 5 and not out["bad"]["isBar"]
    assert out["hover"][0].endswith("hot") and all(c.endswith("dim") for c in out["hover"][1:])
    # a sensor with no value drops its block and the rest fill the bar
    assert out["noWind"]["legend"] == ["Solar (S)", "Solar (L)", "Gas", "Battery"]
    assert sum(s["width"] for s in out["noWind"]["segs"]) == pytest.approx(100 - 4 * 0.8)


# ── density: tight / compact, and battman-pie-pair (v0.68.0) ────────────────

def test_density_wiring() -> None:
    """The pie card takes `density`; the NEM mix card offers it and puts compact pairs in one card."""
    assert 'c.density = ["tight", "compact"].includes(c.density) ? c.density : "spaced"' in JS
    assert 'battmanDefine("battman-pie-pair", ' in JS
    cards = (ROOT / "custom_components/battman/www/battman-cards.js").read_text()
    assert 'name: "density"' in cards and '["spaced", "Spaced"], ["tight", "Tight"], ["compact", "Compact"]' in cards
    assert '"custom:battman-pie-pair"' in cards and "isn't one of spaced, tight, compact" in cards
    text = (ROOT / "custom_components/battman/cards/nemmix.yaml").read_text()
    assert "caption: Gen" in text and "caption: Demand" in text


def _density_run() -> dict:
    r = subprocess.run(["node", str(Path(__file__).parent / "js/pie_density_check.js"),
                        str(ROOT / "custom_components/battman/www")],
                       capture_output=True, text=True, timeout=120,
                       env={**os.environ, "NODE_PATH": NODE_PATH, "CHROME": CHROME})
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout.strip().splitlines()[-1])


def _each_pct_once(chart: dict) -> None:
    """Every slice's % is shown exactly once: inside the chart, or on its legend row."""
    assert len(chart["inside"]) == len(chart["legend"])
    for inside, row in zip(chart["inside"], chart["legend"]):
        assert inside["shown"] != bool(row["pct"]), (inside, row)
        if not inside["shown"]:
            assert row["pct"] == inside["text"]


@pytest.mark.skipif(not (Path(CHROME).exists() and Path(NODE_PATH, "playwright").exists() and shutil.which("node")),
                    reason="needs Playwright and Chromium")
def test_density_in_a_browser() -> None:
    out = _density_run()
    assert out["errors"] == []
    dark, light = "rgba(0, 0, 0, 0.78)", "rgba(255, 255, 255, 0.92)"

    # tight bar: title and total on one line (none over the bar); the small blocks' % in the legend
    bar = out["tightBar"]
    assert "dense" in bar["classes"] and bar["title"] == "SA Generation Mix" and bar["total"] == "2,343.8 MW"
    assert not bar["totalOverBar"]
    _each_pct_once(bar)
    assert [r["pct"] for r in bar["legend"]] == ["", "", "", "3%", "2%"]
    assert {i["color"] for i in bar["inside"] if i["shown"]} == {dark}          # light slices: dark text

    # narrower: the 13% block no longer fits, so its % moves to the legend
    assert [r["pct"] for r in out["narrowBar"]["legend"]] == ["", "", "13%", "3%", "2%"]
    _each_pct_once(out["narrowBar"])

    # tight pie: the ring fills its box, the % inside the ring, no caption in the hole
    pie = out["tightPie"]
    assert pie["viewBox"] == "0 0 42 42" and not pie["centerShown"]
    _each_pct_once(pie)

    # compact bars: one card, the first chart's total, labelled rows, one legend naming every slice
    pb = out["pairBar"]
    assert pb["title"] == "SA Mix" and pb["total"] == "2,343.8 MW" and pb["rowLabels"] == ["Gen", "Demand"]
    assert [r["name"] for r in pb["legend"]] == ["Solar (S)", "Wind", "Solar (L)", "Gas", "Battery", "Consumers", "Exports"]
    assert [r["pct"] for r in pb["legend"]] == ["", "", "", "3%", "2%", "", ""]
    assert all("bare" in c["classes"] and c["title"] is None for c in pb["charts"])

    # compact pies: side by side, the caption in each hole, each with its own legend
    pp = out["pairPie"]
    assert [c["center"] for c in pp["charts"]] == ["Gen", "Demand"] and pp["legend"] == []
    for c in pp["charts"]:
        _each_pct_once(c)
    assert pp["charts"][1]["inside"][1]["color"] == light                     # a dark slice gets light text

    # spaced is as before: outside labels in the slice colour, the total in the hole
    sp = out["spaced"]
    assert sp["viewBox"] == "-8 -8 58 58" and sp["center"] == "2,343.8" and "dense" not in sp["classes"]
    assert [r["pct"] for r in sp["legend"]] == ["48%", "35%", "13%"]
