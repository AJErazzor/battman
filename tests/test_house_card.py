"""The Battman House card (custom:battman-house, www/battman-house.js): loaded on every HA page,
its pictures ship with Battman, its map defaults are real map entries, every number sits in one
glass box (three columns of one width), and it's the first card on the Power view. Also: Curvy copies the sensor's curves when it loads them (else its "Saved"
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
    assert len(items) == 26
    devices = {k: rest for k, rest in items if k.startswith("pc")}
    assert set(devices) == {"pc1", "pc2", "pc3"}
    for rest in devices.values():
        assert "label:" in rest and "suffix:" in rest and "entity:" in rest
    assert 'const out = { show: true };' in JS                  # every item has a show toggle


def test_every_number_sits_in_exactly_one_box() -> None:
    """The numbers are laid out in HOUSE_BOXES (glass boxes). An item left out of every box would never be
    drawn, with no error; one in two would be drawn once."""
    items = re.findall(r'\{ key: "(\w+)", title: "[^"]+",([^\n]*)\}', JS)
    pictures = {k for k, rest in items if "image:" in rest}
    numbers = [k for k, _ in items if k not in pictures and k != "lines"]
    boxes = re.search(r"const HOUSE_BOXES = \[(.*?)\n\];", JS, re.S).group(1)
    placed = re.findall(r'"(\w+)"', "".join(re.findall(r"keys: \[([^\]]*)\]", boxes)))
    assert sorted(placed) == sorted(numbers)                    # each number once, nothing extra
    for k, rest in items:                                       # only the pictures place themselves
        assert ("at: [" in rest) == (k in pictures), k


def test_boxes_in_three_columns_of_one_width() -> None:
    """Eight glass boxes in three columns, all one width, 1.5 % apart: strings / SOLAR / devices on top (all
    three lines, so the house shows under them), temperatures and HOME in the middle, prices / SOC / GRID at
    the bottom. The top and bottom rows each share a height."""
    assert "const HOUSE_BOX_W = 31.33;" in JS and "const HOUSE_COL = { left: 1.5, mid: 34.33, right: 67.17 };" in JS
    boxes = re.findall(r'\{ id: "(\w+)", kind: "(\w+)", col: "(\w+)"', JS)
    assert [(b, c) for b, _, c in boxes] == [("strings", "left"), ("solar", "mid"), ("pcs", "right"), ("temps", "left"),
                                             ("home", "right"), ("prices", "left"), ("soc", "mid"), ("grid", "right")]
    assert 'const HOUSE_SAME_HEIGHT = [["strings", "solar", "pcs"], ["prices", "soc", "grid"]];' in JS
    # the box kinds are classes of their own (k-head, k-rows): an item's .head / .row styles must not reach the box
    assert '<div class="box k-${box.kind}"' in JS and ".box.k-head > .it:not(.head)" in JS


def test_labels_beside_their_values() -> None:
    """A heading or a row has its label on the left (the theme's muted text colour) and its value on the right;
    a long row name wraps (only if its number can't shrink enough) instead of running under its value."""
    assert 'const two = (p, sec, colour = "", worst = "") =>' in JS
    assert 'const name = sec ? `<div class="s muted">${esc(sec)}</div>` : "";' in JS
    assert 'const cls = `p ${colour ? "" : "text"}${worst ? " worst" : ""}`;' in JS
    assert 'return `${name}<div class="${cls}"${style}>${value}</div>`;' in JS
    assert ".head { display: flex; justify-content: space-between;" in JS
    assert ".row .s { flex: 1 1 auto; min-width: min-content; white-space: normal;" in JS


def test_text_fits_its_box() -> None:
    """Each box fits its own text: too wide, a heading's label shrinks first (to 60 %), then the values (to
    55 %). With room to spare the numbers grow, up to HOUSE_GROW_MAX: the key numbers (SOLAR, SOC, GRID,
    FIT / BUY) first, the rest a step smaller than the smallest key number."""
    assert "--ls: 1; --hs: 1; --vs: 1; --fs: 1; --ss: 1;" in JS
    assert 'shrink(box, "--ls", heads, 0.6);' in JS and 'shrink(box, "--hs", heads, 0.55);' in JS
    assert 'const HOUSE_KEY_BOXES = ["solar", "soc", "grid", "prices"];' in JS
    assert "const HOUSE_GROW_MAX = 1.25;" in JS and "const HOUSE_OTHER_STEP = 0.85;" in JS
    assert "for (const id of HOUSE_KEY_BOXES) if (!this._boxes[id].hidden) grow(id, this._boxes[id]);" in JS
    assert "new ResizeObserver(() => this._layout())" in JS


def test_row_names_stay_on_one_line() -> None:
    """A row's name (e.g. Study PC) stays on one line: the name / number gap is 4 px and the number shrinks
    first (to HOUSE_ROW_MIN); the devices keep room for a 3-digit reading ("555 W"), so the box and the
    top row don't change as a PC goes from 99 W to 124 W."""
    assert "column-gap: 4px; }" in JS[JS.index(".row { display: flex;"):]
    assert "const HOUSE_ROW_MIN = 0.8;" in JS and "const HOUSE_DEVICE_DIGITS = 3;" in JS
    assert "while (wraps(box) && rowVs > HOUSE_ROW_MIN)" in JS
    assert 'const worst = "5".repeat(HOUSE_DEVICE_DIGITS) + suffix;' in JS
    assert '<span class="ghost" aria-hidden="true">${unit(worst)}</span>' in JS
    assert ".p.worst > .ghost { visibility: hidden; }" in JS
    # growing starts from the size the row fit left (not from 1, which would wrap the name again)
    assert 'let vs = parseFloat(box.style.getPropertyValue("--vs")) || 1;' in JS


def test_bottom_row_keeps_its_height() -> None:
    """SOC and GRID keep room for their longest content, so the bottom row doesn't jump when a line comes or
    goes (a full battery, the grid idle). Every box's first line sits at its top and the rest spread down it,
    so neighbouring boxes' top lines are level."""
    css = JS[JS.index('[data-box="soc"], [data-box="grid"] {'):]
    assert "min-height: calc(" in css[:css.index("}")]
    assert "flex-direction: column; justify-content: space-between;" in JS


def test_temperatures() -> None:
    """Up to four temperature rows: the outside (a weather entity or a sensor), a second sensor, Sigen (the
    hottest or the average of up to three sensors) and the battery. A missing reading is a dash."""
    assert '{ key: "temp2", title: "Second temperature", label: "Inside", ent: { entity: "" }' in JS
    assert '{ key: "sigen_temp", title: "Sigen temperature", label: "Sigen", mode: "highest", ent: { entity: "", entity2: "", entity3: "" }' in JS
    assert 'const HOUSE_MODES = ["highest", "average"];' in JS
    assert "if (\"mode\" in v && !HOUSE_MODES.includes(v.mode))" in JS
    assert 'const n = st.mode === "average" ? ns.reduce((a, b) => a + b, 0) / ns.length : Math.max(...ns);' in JS
    assert '"unavailable"' not in JS


def test_grid_box_lines() -> None:
    """GRID: Import / Export / Idle, what importing costs now (at the buy price), and today's In and Out;
    one decimal from 10 kW up, like SOLAR."""
    assert 'const word = g.dir === "import" ? "Import" : g.dir === "export" ? "Export" : "Idle";' in JS
    assert 'if (g.dir === "import" && buy !== null) out.push(`Costing ${houseMoney(g.kw * buy * 100)}`);' in JS
    assert "out.push(`In ${kwh(st.import_today)}`, `Out ${kwh(st.export_today)}`);" in JS
    assert "const dp = g.kw >= 10 ? 1 : 2;" in JS
    assert 'const houseMoney = (c) => (Math.abs(c) >= 100 ? `$${(c / 100).toFixed(2)}` : `${Math.round(c)}c`) + "/h";' in JS


def test_soc_lines_keep_everything_but_full() -> None:
    """SOC: the percentage on the heading; the kWh in the battery with the rate; the time to full or empty;
    the kWh to full (not "Full": the percentage says it)."""
    assert 'return two(v === null ? dash : `${houseRound(v, 1)}%`, st.label);' in JS
    assert 'if (soc < 100) out.push(`${houseRound(((100 - soc) / 100) * cap, 1)} kWh to full`);' in JS
    assert '? "Full"' not in JS


def test_sun_line() -> None:
    """SOLAR's third line: the next sunset by day, the next sunrise after dark, from HA's sun."""
    assert '{ key: "sun", title: "Next sunset / sunrise", ent: { entity: "sun.sun" }' in JS
    assert 'const up = e.state === "above_horizon";' in JS
    assert 'return lines([`${up ? "Sunset" : "Sunrise"} ${time}`]);' in JS


def test_flow_lines_follow_the_power() -> None:
    """One pulse follows the power at one speed: each line's streak starts when the pulse reaches it
    (solar, then the battery, then the gateway, then home / grid). Still for reduced motion."""
    assert "const speed = W * 0.32;" in JS
    assert "if (batt.on && !batt.rev) atGateway.push(go(batt, solar.on ? solar.end : 0));" in JS
    assert "if (home && home.on) go(home, tJ);" in JS
    assert 'keyTimes="0;${a.toFixed(4)};${b.toFixed(4)};1"' in JS
    assert 'matchMedia("(prefers-reduced-motion: reduce)")' in JS and "@media (prefers-reduced-motion: reduce)" in JS
    # the old CSS lines and pointer bars are gone
    assert "HOUSE_FLOWS" not in JS and "HOUSE_STATIC" not in JS and "HOUSE_COLUMNS" not in JS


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
