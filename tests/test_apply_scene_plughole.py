"""The apply-scene script sets Plughole (keep draining at negative prices) as the scene's Drain was saved.

Plughole belongs to Drain Battery. A scene replaces every override, so it has to send Plughole every time: on only when
its Drain was saved with it on, and off when the scene has no Drain or was saved before scenes kept Plughole.
"""

from pathlib import Path

import pytest
import yaml
from homeassistant.core import HomeAssistant
from homeassistant.helpers.template import Template

SCRIPT = Path(__file__).parents[1] / "custom_components/battman/blueprints/script/battman_apply_scene.yaml"
SELL = {"soc": 20, "price": 30}


@pytest.mark.parametrize(
    ("values", "expected"),
    [
        ({"sell": SELL, "drain": {"soc": 50, "price": 100, "plughole": True}}, True),
        ({"sell": SELL, "drain": {"soc": 50, "price": 100, "plughole": False}}, False),
        ({"sell": SELL, "drain": {"soc": 50, "price": 100}}, False),  # saved before Plughole was kept
        ({"sell": SELL, "net": {"side": "sell", "price": 1}}, False),  # no Drain in the scene
    ],
)
async def test_scene_sets_plughole(hass: HomeAssistant, values: dict, expected: bool) -> None:
    script = yaml.safe_load(SCRIPT.read_text())
    variables = script["variables"]
    settings = Template(variables["d"], hass).async_render({"v": values, "ov": variables["ov"]})
    assert settings["drainBatteryPlughole"] is expected
    # and the setting is in the event the script sends
    event = next(step for step in script["sequence"] if step.get("event") == "battman_parameters_update")
    sent = Template(event["event_data"]["drainBatteryPlughole"], hass).async_render({"d": settings})
    assert sent is expected
