"""The Battman House card (custom:battman-house, www/battman-house.js): loaded on every HA page,
its pictures ship with Battman, its map defaults are real map entries, every number sits in one
stacked column with its label on top, and it's the first card on the Power view. Also: Curvy copies the sensor's curves when it loads them (else its "Saved"
check compares your edit with itself)."""

import re
import subprocess
from pathlib import Path

import yaml


ROOT = Path(__file__).parents[1] / "custom_components/battman"
JS = (ROOT / "www/battman-house.js").read_text()


def test_loaded_and_valid() -> None:
    assert '"house"' in (ROOT / "www/battman.js").read_text()      # started by the one Battman script
    assert subprocess.run(["node", "--check", str(ROOT / "www/battman-house.js")]).returncode == 0
    assert 'battmanDefine("battman-house", BattmanHouseCard)' in JS
    assert 'battmanDefine("battman-house-editor", BattmanHouseEditor)' in JS


def test_pictures_ship_with_battman() -> None:
    pics = re.findall(r'image: "/battmanfiles/images/([\w-]+\.webp)"', JS)
    assert sorted(pics) == ["house-battery.webp", "house-gateway.webp", "house.webp"]
    for p in pics:
        assert (ROOT / "www/images" / p).stat().st_size > 1000
    assert not re.search(r'image: "/local/', JS)               # no one's own files as defaults


def test_no_map_defaults() -> None:
    """v0.25.0: every default is an entity by name (Sigen's and Amber's); the card no longer loads the map."""
    assert not re.findall(r'\w+: "map:(\w+)"', JS) and "battman/entities" not in JS


def test_every_item_can_be_turned_off_and_devices_have_text_and_suffix() -> None:
    items = re.findall(r'\{ key: "(\w+)", title: "[^"]+",([^\n]*)\}', JS)
    assert len(items) == 23
    devices = {k: rest for k, rest in items if k.startswith("pc")}
    assert set(devices) == {"pc1", "pc2", "pc3"}
    for rest in devices.values():
        assert "label:" in rest and "suffix:" in rest and "entity:" in rest
    assert 'const out = { show: true };' in JS                  # every item has a show toggle


def test_every_number_sits_in_exactly_one_column() -> None:
    """The numbers are laid out in HOUSE_COLUMNS (they stack, so a label can't run into the next value).
    An item left out of every column would never be drawn, with no error; one in two would be drawn once."""
    items = re.findall(r'\{ key: "(\w+)", title: "[^"]+",([^\n]*)\}', JS)
    pictures = {k for k, rest in items if "image:" in rest}
    numbers = [k for k, _ in items if k not in pictures and k != "lines"]
    columns = re.search(r"const HOUSE_COLUMNS = \[(.*?)\n\];", JS, re.S).group(1)
    placed = re.findall(r'"(\w+)"', "".join(re.findall(r"keys: \[([^\]]*)\]", columns)))
    assert sorted(placed) == sorted(numbers)                    # each number once, nothing extra
    for k, rest in items:                                       # only the pictures place themselves
        assert ("at: [" in rest) == (k in pictures), k


def test_labels_sit_above_their_values() -> None:
    """A value's label is drawn first (on top), in the theme's muted text colour, like every other label."""
    assert 'const two = (p, sec, pc = "blend", colour = "") =>' in JS
    assert '`${sec ? `<div class="s muted">${esc(sec)}</div>` : ""}<div class="p ${pc}"' in JS


def test_time_to_full_never_shows_60_minutes() -> None:
    """9.995 hours is "10h 0m": the minutes are rounded before they're split from the hours."""
    assert "const mins = Math.round(h * 60);" in JS
    assert "return `${Math.floor(mins / 60)}h ${mins % 60}m`;" in JS
    assert "Math.round((h % 1) * 60)" not in JS


def test_first_on_the_power_view() -> None:
    power = yaml.safe_load((ROOT / "views/05-power.yaml").read_text())
    assert power["sections"][0]["cards"][:2] == [{"type": "custom:battman-house"}, {"type": "custom:battman-batterymode"}]


def test_curvy_copies_the_curves_it_loads() -> None:
    page = (ROOT / "www/battman-curvy.js").read_text()
    assert "data[month] = { sell: [...c.sell], sell_high: [...c.sell_high], buy: [...c.buy], buy_high: [...c.buy_high] };" in page
    assert "data[month] = { sell: c.sell," not in page
