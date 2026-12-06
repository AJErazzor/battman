# What Battman's dependencies are for

**To install them, follow the list in the README's [Install](README.md#install) section**: that's the
one list, in order, with where to get each. This page says what each is used for and what happens
without it.

Battman checks for the dashboard cards at startup and raises a **Repair** naming any that are missing.

| Dashboard card | Used by |
|---|---|
| button-card | Battery mode, Limits, State, Profit/loss, Billing and Solar system cards, the Amber 5-minute price grid and the Amber 24-hour forecast table |
| card-mod | Battery mode and Limits cards |
| modern-circular-gauge | Gauges card |


Battman ships **Chart.js** 4.4.0 (`www/vendor/`), so the charts on the Log, Cost chart, Cost
compare, Curvy, Pricy, Amber forecast chart and Solar forecast chart cards work without the internet, and **marked** 18.1.2, which draws the
built-in guide's pages on the Help view. The only
thing loaded from the internet is **Google Fonts**: the theme studio's font browser, and themes that
turn on a custom font.

The Log, Curvy, Pricy, Cost chart, Cost compare, Amber forecast chart, Solar forecast chart, Solar,
House, Overrides, Settings, Guide, Theme studio and NEM mix cards draw themselves (NEM mix uses `battman-pie-card`, Battman's copy of [power-pie-card](https://github.com/stefanschaedeli/power-pie-card) with MW support, so you don't install that one).
None of them need extra cards.

Integrations Battman reads (all by name):

| Integration | Used for | If it's missing |
|---|---|---|
| Sigenergy (Sigenergy-Local-Modbus), **v1.1.0 or newer, including 2.x** | The engine reads and sets the Sigen by name (`select.sigen_plant_remote_ems_control_mode`, the PV / charging / export limits, battery SOC and capacity, grid status, the battery's rated powers); the cost totals use its total import / export energy; battery power, solar, grid and house figures on the cards | Sigenergy-Local-Modbus 2.0 changed the stored state of its status sensors from labels (`On Grid`) to keys (`on_grid`); Battman reads the grid connection status in both forms and treats any other value as not on grid. A Repair names any Sigen entity Battman uses that's missing or disabled, and another says if the integration is older than v1.1.0 (the first with every name Battman uses). An install that predates v1.1.0 may keep older entity names after updating: rename them to the names the Repair gives |
| Amber, through **amber2mqtt** (the Amber2MQTT app) and HA's **MQTT** integration (not HA's built-in Amber Electric integration, whose sensors have other names) | By name: `sensor.amber_5min_current_general_price` and `sensor.amber_5min_current_feed_in_price` (the prices now, with `start_time`, `end_time` and `estimate`), `sensor.amber_billing_interval_forecasts_general_price` and `sensor.amber_billing_interval_forecasts_feed_in_price` (a `Forecasts` list of slots with `start_time`, `end_time`, `duration` and `per_kwh`). The engine decides on them; the price views, price grid, State, Pricy and the forecast table show them | A Repair names any that's missing or disabled. Prices: the cards say which is missing. Forecasts: Pricy shows a note and works without the forecast part of the overlay |
| HA Companion app | Live Activity blueprints (the phone it shows on) | Only needed if you use the Live Activity |
| Solcast (Solcast PV Forecast) | Solar forecast, by name: `sensor.solcast_pv_forecast_forecast_today` (Curvy overlay and badge; State projection), `sensor.solcast_pv_forecast_forecast_tomorrow` (State projection), `sensor.solcast_pv_forecast_forecast_remaining_today` (the engine's high-consumption check; Gauges). The Solar forecast chart reads those three (their `estimate10` / `estimate90` and half-hourly `detailedForecast` too) and `forecast_day_3` … `forecast_day_7` for its 7d range | A Repair names any that's missing or disabled. The engine skips its sun check (and says so in its log) rather than reading 0 kWh; Curvy and the State popup show a note; Gauges show — |
| OpenNEM | Region generation and demand (its region sensor, e.g. `sensor.opennem_sa`, found by Battman): Battman's NEM sensors and the NEM mix card | Battman makes no NEM sensors (they appear when OpenNEM is installed, and aren't on the Battman device); a Repair says the NEM mix card needs OpenNEM (it's optional: press Ignore if you don't want it) and the card says so too. OpenNEM installed but no region sensor yet: they're unknown and say so |

The Sigenergy integration ships some sensors **disabled** (the README's Install list says which to
enable): **Available Max Active Power** is for the Overrides card (Battman's Repair names it until you
enable it), **Sigen PV Power** for Curvy's actual-solar overlay, **PV Power** for the Solar forecast
chart's Solar line and the Log card, and **Third-Party PV Power** for the Log card, with a third-party
solar inverter.

Sigenergy-Local-Modbus 2.0 renamed four entities in English, and a fresh 2.x install builds their
IDs from the new names (an install that was upgraded keeps the old IDs). Battman finds these four in
the entity registry by the integration's register key, so it works with the IDs your install has:

| 1.x ID | Fresh 2.x ID |
|---|---|
| `number.sigen_plant_pv_max_power_limit` | `number.sigen_plant_pv_maximum_power_limit` |
| `number.sigen_plant_ess_max_charging_limit` | `number.sigen_plant_ess_maximum_charging_power_limit` |
| `number.sigen_plant_grid_export_limitation` | `number.sigen_plant_grid_export_power_limit` |
| `sensor.sigen_plant_available_max_active_power` | `sensor.sigen_plant_available_maximum_active_power` |

When none is found, Battman uses the 1.x ID and the Repair names it as missing. The map
(`/api/battman/entities`) carries them as `sigen_pv_max_power_limit`, `sigen_ess_max_charging_limit`,
`sigen_grid_export_limit` and `sigen_available_max_active_power`.

Battman's own pieces that other parts rely on:

- **Entity map** (`/api/battman/entities`): every Battman page (Battman's engine entities).
- **Packages** (`homeassistant: packages: !include_dir_named packages` in configuration.yaml): Battman's
  engine sensors and helpers in `packages/battman/`. Without it, a Repair names what's missing.
- **Themes** (`frontend: themes: !include_dir_merge_named themes` in configuration.yaml): Battman's
  themes in `themes/battman/`. Without it, every Battman page says "no theme" and a Repair says what to add.
- **automations.yaml / scripts.yaml** included in configuration.yaml (HA's default): Battman's engine
  automations and scripts (and the Live Activity ones) are written there. Without them, a Repair.
- **Recorder** (HA's default): keeps the cost odometers' long-term statistics (their graphs).
  Without it, those graphs are empty.
- **Engine log**: `<config>/battman/engine.log`, written by Battman; the Log card reads it.
- **NEM sensors** (`sensor.battman_nem_*`, 14 of them, MW): made by Battman from the OpenNEM sensor's
  attributes, because dashboard cards can only read states. They replace hand-made template sensors
  (`sensor.opennem_sa_*`, `sensor.sa_*`): once the NEM mix card checks out, those can go.
- **Battman theme** (`--battman-*` colours): every Battman page shows an error without one.
- **`battman-lib.js`** (`window.BattmanLib`): the Overrides card's rows and popups, the theme studio's dock previews,
  the Billing card's Correct totals popup, and the battery mode colours (`MODE_HUE`) the Log card uses.
