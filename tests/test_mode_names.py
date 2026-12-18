"""Settings → Dashboard options → Mode names: Friendly (Buy, Sell, HOOOOVER …) or Technical (the engine's own
names: Charge, Discharge, Charge Solar Off …). Display only: what the engine, the mode helper, the engine log
file and automations use never changes; every place that shows a mode name asks BattmanLib.modeLabel."""

import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).parents[1] / "custom_components/battman"
WWW = ROOT / "www"
needs_node = pytest.mark.skipif(not shutil.which("node"), reason="needs node")

# the five modes with a friendly name; the other three keep theirs
FRIENDLY = {"Charge": "Buy", "Discharge": "Sell", "Float": "Sell Solar",
            "Charge Solar Off": "HOOOOVER", "Float Solar Off": "House Party"}


def _node(script: str, module: bool = False):
    """Run JavaScript in node and return what it printed, as JSON."""
    args = ["node", "--input-type=module", "-"] if module else ["node", "-"]
    r = subprocess.run(args, input=script, capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout.strip().splitlines()[-1])


def _lib_page(technical):
    """Battman's library and log renderer with HA's <home-assistant> stood in for, Mode names set as given."""
    states = {"sensor.battman_parameters": {"attributes": {"technicalModeNames": technical}}}
    return ("globalThis.window = globalThis; globalThis.setTimeout = () => 0; globalThis.setInterval = () => 0;\n"
            f"globalThis.document = {{ querySelector: () => ({{ hass: {{ states: {json.dumps(states)} }} }}), addEventListener() {{}},"
            " documentElement: { style: {} } };\n"
            + (WWW / "battman-lib.js").read_text() + "\n" + (WWW / "battman-enginelog.js").read_text() + "\n")


@needs_node
@pytest.mark.parametrize("technical", [False, True])
def test_mode_label_follows_the_setting(technical) -> None:
    out = _node(_lib_page(technical) + """
const L = window.BattmanLib;
process.stdout.write(JSON.stringify({
  names: ["Charge", "Discharge", "Float", "Charge Solar Off", "Float Solar Off", "Self Consume", "Drain", "Solar Soak"].map((m) => L.modeLabel(m)),
  reason: L.modeLabel("Charge (Anytime)"),          // a trailing "(…)" is kept
  other: L.modeLabel("unknown"),                     // not a mode: as it is
  setting: L.technicalModeNames(),
  given: [L.modeLabel("Charge", true), L.modeLabel("Charge", false)],      // the setting can be passed in
  asks: L.modeWarning({ option: "Charge Solar Off", buy: 5, fit: 1 }),
}));""")
    engine = ["Charge", "Discharge", "Float", "Charge Solar Off", "Float Solar Off", "Self Consume", "Drain", "Solar Soak"]
    shown = engine if technical else [FRIENDLY.get(m, m) for m in engine]
    assert out["names"] == shown
    assert out["reason"] == ("Charge (Anytime)" if technical else "Buy (Anytime)")
    assert out["other"] == "unknown" and out["setting"] is technical and out["given"] == ["Charge", "Buy"]
    name = "Charge Solar Off" if technical else "HOOOOVER"
    assert out["asks"] == f"Buy is 5.0c: {name} is for negative prices. {name} anyway?"


@needs_node
def test_no_hass_means_friendly() -> None:
    """Outside a browser (no document) the library says Friendly instead of failing."""
    out = _node("globalThis.window = globalThis; globalThis.setTimeout = () => 0; globalThis.setInterval = () => 0;\n"
                + (WWW / "battman-lib.js").read_text()
                + "\nprocess.stdout.write(JSON.stringify([window.BattmanLib.technicalModeNames(), window.BattmanLib.modeLabel('Charge')]));")
    assert out == [False, "Buy"]


@needs_node
@pytest.mark.parametrize("technical", [False, True])
def test_engine_log_mode_line_follows_the_setting(technical) -> None:
    """Only the Mode line's names change; parse() still gives the engine's names (the filters work on those)."""
    msg = "Run: 2026-12-18 10:10:20\\nMode: Self Consume → Charge Solar Off (Hoooover)\\nBattery: 40.2% (16.2 kWh)\\n"
    out = _node(_lib_page(technical) + f"""
const EL = window.battmanEngineLog, msg = "{msg}";
const html = EL.render(msg, {{ modeLabel: window.BattmanLib.modeLabel }});
process.stdout.write(JSON.stringify({{ line: (html.match(/Self Consume → [^<]*/) || [""])[0], to: EL.parse(msg).to,
  plain: (EL.render(msg).match(/Self Consume → [^<]*/) || [""])[0] }}));""")
    assert out["line"] == ("Self Consume → Charge Solar Off (Hoooover)" if technical else "Self Consume → HOOOOVER (Hoooover)")
    assert out["to"] == "Charge Solar Off (Hoooover)"
    assert out["plain"] == "Self Consume → Charge Solar Off (Hoooover)"          # without modeLabel: as logged


@needs_node
def test_override_readback_names_house_party_by_the_setting() -> None:
    uri = (WWW / "battman-overrides-core.js").as_uri()
    # (the module takes esc() from the card base, which needs these browser names to load)
    out = _node(f"""
globalThis.window = globalThis;
globalThis.HTMLElement = class {{ attachShadow() {{ return {{}}; }} }};
globalThis.customElements = {{ get: () => undefined, define() {{}} }};
const {{ OVERRIDES, readbackHtml }} = await import("{uri}");
const buy = OVERRIDES.find((o) => o.id === "buy");
const text = (a) => readbackHtml(buy, 0, -100, a).replace(/<[^>]+>/g, "");
console.log(JSON.stringify([text({{}}), text({{ technicalModeNames: true }})]));""", module=True)
    assert out[0].endswith("Other negatives: House Party.")
    assert out[1].endswith("Other negatives: Float Solar Off.")


@needs_node
def test_walkthrough_finds_the_technical_names() -> None:
    """With Technical on, a guide step written with a friendly name points at the button that now shows the
    engine's name; override names ("Sell Override") and other text stay as written."""
    src = (WWW / "battman-tour.js").read_text()
    fn = src[src.index("function inShownNames"):src.index("export function startTour")]
    lib = (WWW / "battman-lib.js").read_text()
    names = re.search(r"BattmanLib\.MODE_NAMES = (\{[^}]*\})", lib).group(1)
    out = _node(f"""globalThis.window = {{ BattmanLib: {{ MODE_NAMES: {names}, technicalModeNames: () => true }} }};
{fn}
const B = "battman-batterymode";
const steps = [{{ card: B, target: "Sell", say: "Tap Sell" }}, {{ popup: "Sell?", target: "Sell anyway", say: "Cancel, or Sell anyway" }},
  {{ card: B, target: "Sell Solar", say: "Sell Solar lights orange" }}, {{ card: "battman-overrides", target: "Sell Override", say: "Tap Sell Override" }},
  {{ card: B, target: "Self Consume", say: "Tap Self Consume" }},
  {{ popup: "Overrides", target: "Sell Solar", say: "Open Sell Solar" }}, {{ card: "battman-overrides", target: "Sell Solar", say: "Check the row" }}];
process.stdout.write(JSON.stringify(steps.map(inShownNames)));""")
    B = "battman-batterymode"
    assert out[0] == {"card": B, "target": "Discharge", "say": "Tap Discharge"}
    assert out[1] == {"popup": "Discharge?", "target": "Discharge anyway", "say": "Cancel, or Discharge anyway"}
    assert out[2] == {"card": B, "target": "Float", "say": "Float lights orange"}
    assert out[3] == {"card": "battman-overrides", "target": "Sell Override", "say": "Tap Sell Override"}
    assert out[4] == {"card": B, "target": "Self Consume", "say": "Tap Self Consume"}
    # the Sell Solar override (its popup and its row) is not the mode button: unchanged
    assert out[5] == {"popup": "Overrides", "target": "Sell Solar", "say": "Open Sell Solar"}
    assert out[6] == {"card": "battman-overrides", "target": "Sell Solar", "say": "Check the row"}


def test_the_setting_is_stored_and_on_the_settings_page() -> None:
    pkg = (ROOT / "packages/battman_parameters.yaml").read_text()
    assert "technicalModeNames: >" in pkg and "trigger.event.data.technicalModeNames | bool" in pkg
    js = (WWW / "battman-settings.js").read_text()
    assert "row('Mode names', 'Technical shows the names your automations and the engine log use'" in js
    assert "setParam(t, 'technicalModeNames', on," in js
    guide = (ROOT / "guide/intermediate/settings.md").read_text()
    assert "### Mode names" in guide and "| HOOOOVER | Charge Solar Off |" in guide


def test_mode_buttons_follow_the_setting_and_wrap() -> None:
    card = (ROOT / "cards/batterymode.yaml").read_text()
    buttons = card.split("- type: custom:button-card")
    for engine in FRIENDLY:
        mine = [b for b in buttons if f"modeLabel(''{engine}''" in b]
        assert mine, engine
        for b in mine:
            assert "technicalModeNames === true" in b and "triggers_update:\n      - '[[map:parameters]]'" in b, engine
            assert b.count("- white-space: normal") == 1, engine                  # long names go over two lines
    assert "name: Buy\n" not in card and "name: HOOOOVER\n" not in card            # no fixed friendly names left


def test_every_place_that_shows_a_mode_asks_the_library() -> None:
    uses = {
        "battman-log.js": "const showMode = (m) => window.BattmanLib.modeLabel(m);",
        "battman-mode-history-strip.js": "window.BattmanLib.modeLabel(m, technical)",
        "battman-curvy.js": "window.BattmanLib.modeLabel(modePart)",
        "battman-forecast-core.js": "chipName('Charge Solar Off', 'Hoooover')",
        "battman-theme-studio.js": 'modeName("Charge Solar Off", "HOOOOVER")',
    }
    for f, text in uses.items():
        assert text in (WWW / f).read_text(), f
    state = (ROOT / "cards/state.yaml").read_text()
    assert "window.BattmanLib.modeLabel(m, TECH)" in state and "const NAME = {" not in state
