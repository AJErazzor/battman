# Battman

Home battery automation for Home Assistant.

Battman controls a Sigenergy battery from Amber prices and a Solcast solar forecast. It ships its
engine (as Home Assistant blueprints and packages you can open and trace), a dashboard (Power,
Curvy, Pricy, Finances, Settings, Log, Theme), its cards and themes.

## Install

Battman needs **Home Assistant 2026.11 or later**. (On 2026.10 the popups come up without the theme's colours: HA starts the tap event above the themed view.)

Battman can't install other things for you. Set these up first, in this order; this is the one list
of everything Battman needs. ([DEPENDENCIES.md](DEPENDENCIES.md) says what each is used for and
what happens without it.) Battman checks at startup and raises a **Repair** naming anything missing.

**Integrations** (from the Marketplace, HA's community store, unless it says otherwise):

1. **Sigenergy**: [Sigenergy-Local-Modbus](https://github.com/TypQxQ/Sigenergy-Local-Modbus),
   v1.1.0 or newer (2.x works). Then enable the sensors it ships disabled (Settings → Entities →
   search → Enable): **Available Max Active Power**, **Sigen PV Power** and **PV Power**, and also
   **Third-Party PV Power** if you have a third-party solar inverter.
2. **Solcast**: [Solcast PV Forecast](https://github.com/BJReplay/ha-solcast-solar).
3. **Amber prices**, through MQTT:
   - **MQTT**: HA's own integration (Settings → Devices & services → Add integration → MQTT), with a
     broker such as the Mosquitto broker app.
   - **amber2mqtt**: the Amber2MQTT app (Settings → Apps → ⋮ → Repositories → add
     `https://github.com/cabberley/amber2mqtt-addon`, then install Amber2MQTT and give it your Amber
     API key). Battman reads its sensors by name (`sensor.amber_5min_current_general_price`, …), so
     HA's built-in Amber Electric integration won't do instead.
4. *Optional*: **OpenNEM**: [sensor.opennem](https://github.com/bacco007/sensor.opennem), for the NEM
   mix card on the Power view.
5. *Optional*: the **HA Companion app** on your iPhone, for the Live Activity.

**Dashboard cards** (from the Marketplace, as Dashboard / Frontend):

- [button-card](https://github.com/custom-cards/button-card)
- [card-mod](https://github.com/thomasloven/lovelace-card-mod)
- [modern-circular-gauge](https://github.com/selvalt7/modern-circular-gauge)

Nothing else: Battman's other cards draw themselves, and it ships its own copy of Chart.js.

**`configuration.yaml`**: Battman writes its engine and themes into these folders (a Repair tells
you if a line is missing). `automations.yaml` and `scripts.yaml` must stay included, as they are in a
new HA install.

```yaml
homeassistant:
  packages: !include_dir_named packages
frontend:
  themes: !include_dir_merge_named themes
```

Then install Battman:

1. Marketplace → ⋮ → **Custom repositories** → add `https://github.com/AJErazzor/battman`, type **Integration**.
2. Download **Battman**, then restart Home Assistant.
3. Settings → Devices & services → **Add integration** → Battman.

## Themes

Battman installs its themes (Battman Coffee, Battman OG, Battman Abyss, …) into
`config/themes/battman/` and reloads themes automatically (with the `frontend: themes:` line from
[Install](#install)).

The shipped themes in that folder belong to Battman and are replaced on every
update, so don't edit them.

**Your own themes** go in `config/themes/battman/custom/`. Battman never touches
that folder, not on update and not when Battman is removed. The Theme studio's
**Save to HA** button writes there for you (admins only) and reloads themes.
Names must start with `Battman `, and can't be the name of a theme Battman ships. Battman themes define `--battman-*` colours. The text on a
selected pill (5d, 8h, …) is the card's background colour; set `battman-pill-text` in a theme to use another.

## The Battman dashboard

When you first add the integration, Battman creates a **Battman** dashboard at
`/battman` in the sidebar, with all of Battman's views written into it
(from `custom_components/battman/views/*.yaml`, entity names filled from the entity map).
It's an ordinary dashboard and it's **yours from the start**: edit, rearrange, delete views.

Views, in order: **Power** (your control centre, built from Battman cards), **Curvy** (SOC
curve editor), **Pricy** (price curve editor), **Finances** (cost chart, cost compare,
Billing and Solar System cards), **Settings** (every setting on one page: drag its sections
between two columns, the order is kept per device), **Log**, **Theme** (the theme studio) and
**Help** (Battman's built-in guide).
To fix a period's buy and sell totals, use **Correct Totals** on the Billing card: it opens a
popup and asks before changing anything.

What updates with Battman releases: every **Battman card** on it (`custom:battman-<id>`,
including Curvy, Pricy, Log, the Theme studio and the Finances cards). What doesn't:
the views themselves (which cards are on them, and their layout). Battman is moving
everything into cards so less and less of it is fixed.

- **Want a fresh one?** Delete the dashboard (Settings → Dashboards), then press
  **Create dashboard** on the Battman device (Settings → Devices & services → Battman),
  or run the action `battman.create_dashboard`. If something is already at `/battman`,
  nothing is created and the message says so.
- **Theme:** pick one under **Settings → Dashboard options**, or use **Make Active** in
  the Theme view (they do the same thing).
- **No Help tab?** Turn on **Settings → Dashboard options → Show help** on the dashboard (if it's
  already on, turn it off and on again): it adds the Help view as the last tab and changes nothing else.
  Turning it off takes the Help view off.

## The guide

Battman's guide ships with it and opens in the dashboard's **Help** view. The same pages are in
[custom_components/battman/guide](custom_components/battman/guide/README.md), so you can read
them here too. A page and section can be linked from any dashboard:
`/battman/help?page=help/repairs#packages-not-loaded` opens the Repairs page at that section.

## Cards

Curvy, Pricy, the Log, Cost chart, Cost compare, Settings and the Theme studio are cards that
draw themselves (`custom:battman-curvy` and so on): add them to any view like any card, no frame
needed. The rest are Battman's card files (see [docs/cards.md](docs/cards.md)). Battman serves
their scripts and images from `/battmanfiles/`.

Cards use Sigen's, Amber's and Solcast's entities by name, and find Battman's engine entities
through Battman's **entity map** (Battman name → entity in your HA). They take their colours from a **Battman theme**. If an entity or theme colour is missing, the
card shows an error saying exactly what.

## Theme mode colours sensor

`sensor.battman_theme_mode_colours` holds the eight battery modes' colours in the Battman
dashboard's theme as hex, by mode, e.g. `{"Self Consume":"#81a1c1","Charge":"#e9d8a6",…}`; its
`hues` attribute says which theme colour each mode got. The five everyday modes are the Power
view's Battery mode button colours; the three party modes (Charge Solar Off, Float Solar Off,
Solar Soak) get the theme's other palette colours that look most different from the rest, worked
out per theme, so all eight are always clearly different (the Log card uses the same list). It's
for things that can't read theme colours, like an iPhone Live Activity. It's a template sensor in Battman's packages: templates can't see HA's
themes, so an open Battman page works the colours out and saves them in Battman's settings,
and keeps them in step when the theme is picked or changes (a Battman update included). Until a dashboard theme is picked and its colours saved (or if a colour
can't be read) it's `unknown`, and the `problem` attribute says why.

## The engine

Battman's engine is template sensors and helpers in `packages/battman/`, and automations and
scripts made from Battman's blueprints. It runs while **Active**
(`input_boolean.battman_enable`) is on. Details: [docs/engine.md](docs/engine.md).

**Starting values.** On a fresh install every setting starts at its default and the SOC and price
curves start as Battman's factory curves (`custom_components/battman/factory_curves.yaml`, the same
ones Curvy's and Pricy's **Factory defaults** buttons load). Your own settings and curves are never
replaced by them.

**30-minute load average.** `sensor.battman_load_30m_avg` is a Statistics sensor Battman makes from
home power (Sigen's `sensor.sigen_plant_consumed_power`): the mean over the last 30 minutes. When it has no
value the engine skips its high-consumption check and says so in the engine log.

Battman writes `packages/battman/` on every update (don't edit those files). HA reads that folder
when `configuration.yaml` has `homeassistant: packages: !include_dir_named packages`; if it doesn't,
a Repair says so.

## NEM sensors

`sensor.battman_nem_*` (MW): the region's generation by source (wind, rooftop and utility
solar, imports, battery, gas CCGT / OCGT / steam / recip, distillate) and where it goes
(exports, battery charging, total supply, consumers), made from the OpenNEM integration's
region sensor (e.g. `sensor.opennem_sa`). Battman finds it itself, and follows it if you switch
OpenNEM to another region; only if OpenNEM has several regions does Configure ask which one
(a Repair says so). Their `source` attribute names the sensor they read. A source OpenNEM
doesn't report is unknown, never 0. They only exist while the OpenNEM integration is installed,
and aren't on the Battman device (find them under Settings → Entities, "battman_nem").
Without OpenNEM, a Repair says the NEM mix card needs it; OpenNEM is optional, so you can
press **Ignore** (it stays ignored) and remove the card instead.

## Battman cards

Cards you can add to any dashboard (Add card → search "Battman"), and that update
with Battman releases. Each is a plain YAML file you can copy and try changes on.
See [docs/cards.md](docs/cards.md).

**Battman Image** (`custom:battman-image`) shows any of Battman's images, or your own from
`config/battman/images/`, with fit, position and size options, and different settings for phones
or dark mode. See [Battman Image](docs/cards.md#battman-image).

## Live Activity

Your battery on your phone's lock screen. Battman creates the automations and script
for it (from its own blueprints) and keeps them updated; you pick the phone and what
it follows on the Battman dashboard, **Settings → Notifications**. See
[docs/live-activity.md](docs/live-activity.md).

## Notifications

One **Notifications** section on the Settings page: a shared notify target, then the cheap-price
and negative-price Amber alerts, the Live Activity, its feed-in spike alert, and the off-grid
alert. Every alert is off until you switch it on. Battman makes their automations from its own
blueprints, and **Create automations** (a button on the Battman device) makes any you deleted.
See [docs/notifications.md](docs/notifications.md).

## Entity map

The map holds Battman's engine entities (`buy_total`, `parameters`, `mode`, …), pointing at
Battman's own entities. Other integrations' entities
(Sigen, Amber, Solcast) and Battman's own grid power and load average sensors aren't on it: Battman
uses them by name, and a Repair names any Sigen, Amber or Solcast entity that's missing (see
[DEPENDENCIES.md](DEPENDENCIES.md)). Battman's **Configure** screen only has the OpenNEM region,
when OpenNEM has several.

## Removing Battman

Deleting the Battman integration takes away what Battman wrote: its engine and Live Activity
automations and scripts (by their ids; everything else in `automations.yaml` / `scripts.yaml`
stays), `packages/battman/` and the entities it made, its blueprints and its shipped themes. It
keeps the engine log (`battman/engine.log`), your own cards, images and themes, and your Battman
dashboard. A notification lists what was removed.

## Updating

New versions appear in Home Assistant under **Settings → Updates** once the Marketplace sees a new GitHub Release. Install the update, then restart Home Assistant.

If you forget the restart, Battman notices within 5 minutes and raises a
**Repair** ("Restart to finish updating Battman") with a Restart button.

## License

MIT
