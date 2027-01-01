"""Shipped themes stay readable: accents against the card, and the text on a selected pill."""

import re
from pathlib import Path

import pytest

ROOT = Path(__file__).parents[1] / "custom_components/battman"
THEMES = sorted((ROOT / "themes").glob("*.yaml"))
ACCENTS = ("red", "darkred", "orange", "amber", "yellow", "green", "blue", "purple", "darkpurple", "teal", "pink", "sky")
PILL_CARDS = ("amber-forecast-chart", "cost-chart", "mode-history-strip", "solar-card")


def _colours(path: Path) -> dict[str, str]:
    """The theme's values, with any comment after a value left out."""
    return dict(re.findall(r'^  ([\w-]+): "([^"]*)"', path.read_text(encoding="utf-8"), re.M))


def _resolve(theme: dict[str, str], value: str) -> str:
    """Follow var(--name) to the colour it ends at."""
    while m := re.fullmatch(r"var\(--([\w-]+)\)", value):
        value = theme[m.group(1)]
    return value


def _contrast(a: str, b: str) -> float:
    """WCAG contrast ratio of two #rrggbb colours."""
    def light(colour: str) -> float:
        parts = [int(colour[i:i + 2], 16) / 255 for i in (1, 3, 5)]
        r, g, b = (c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in parts)
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
    hi, lo = sorted((light(a), light(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


@pytest.mark.parametrize("path", [p for p in THEMES if p.stem != "Battman HA"], ids=lambda p: p.stem)
def test_theme_is_readable(path: Path) -> None:
    # Battman HA is left out: it borrows Home Assistant's own colours, which only a browser can read
    theme = _colours(path)
    card = theme["battman-surface-card"]
    if theme["mode"] == "dark":
        # the aim is 5:1; 4:1 leaves room for well-known palettes (Nord, PICO-8)
        weak = {a: round(_contrast(theme[f"battman-{a}"], card), 1) for a in ACCENTS
                if _contrast(theme[f"battman-{a}"], card) < 4}
        assert not weak, weak
    pill = _resolve(theme, theme["primary-color"])
    text = theme.get("battman-pill-text", card)
    assert _contrast(text, pill) >= 4, (text, pill)


def test_selected_pills_use_the_theme() -> None:
    for name in PILL_CARDS:
        js = (ROOT / f"www/battman-{name}.js").read_text(encoding="utf-8")
        assert "color: var(--battman-pill-text, var(--card-background-color, #fff))" in js, name
