# Battman cards

Battman cards are dashboard cards you can put on any view, on any dashboard, and
that update with Battman releases. Most are plain YAML card files; the ones that draw themselves
(Log, Curvy, Pricy, Cost chart, Cost compare, Settings, Theme studio, House, Image) are scripts.

## Using one

Edit dashboard → **Add card** → search **Battman** → pick one (each has a live
preview). On the dashboard its YAML is just:

```yaml
type: custom:battman-limits
```

Copy and paste it anywhere like any card. Every copy updates when Battman does.

**Make one copy your own:** open the card's editor → **Convert to plain YAML**. You
get the full card YAML with your entities filled in; that copy stops updating.
A card file's top-level `grid_options` (e.g. `columns: full`) is its size in a sections view.
HA only reads `grid_options` on the card as placed, so Battman passes it on: Create
dashboard adds it, a card added from the card picker comes with it, and the card reports it
to HA once loaded. A `grid_options` you set on the placed card always wins.

**Theme.** Battman cards draw in a Battman theme's colours. Placed on a view, a card takes that
view's theme, like any card: on the Battman dashboard that's the one picked under Settings →
Dashboard theme. In the card picker (Add card) the previews are drawn in **Battman Coffee**, so you
can see them in colour; the card you add has no `theme:` and takes its view's.

To give one card its own colours (say on a view without a Battman theme), add `theme:` to it:

```yaml
type: custom:battman-state
theme: Battman Nord     # a theme by name
# theme: battman        # or the Battman dashboard's theme, following it when it changes
```

`theme: battman` uses the theme picked in Settings → Dashboard theme (or the theme studio's
Make Active), whether or not you've taken control of the dashboard. If no theme is picked or
it isn't there, the card says so instead of drawing.

A card with no tap action gets `pointer-events: none` from button-card, which also stops
scrolling inside it; cards that scroll (the forecast table) set `pointer-events: auto`.
The editor is only there on a dashboard you can edit. The Battman dashboard is an ordinary
dashboard you own, so every Battman card on it has the editor.

| Card | What it shows | Needs |
|---|---|---|
| `battman-limits` | Grid export, PV max and max charge limits; tap one to change it | button-card, card-mod |
| `battman-profitloss` | Today's sell, buy, gross, and net after the daily network charge | button-card |
| `battman-amber5minpricegrid` | SELL / BUY now with the 5-min countdown (and "Estimating" while the new price is), then the next 8 periods | button-card |
| `battman-amber24hourforecasttable` | Every Amber forecast interval: Sell, SS, Buy, SS, colour banded (built from Amber's forecast sensors); `height: 300` or `height: auto`, `hours: 3` and `start_at: after_price_grid` change its size, span and starting scroll | button-card |
| `battman-state` | What the engine is doing; tap for the next hours' forecast (the engine's own decisions, slot by slot) | button-card |
| `battman-batterymode` | Active / Curtail switches (each asks "are you sure?"), Engine log popup (info button), battery mode buttons (Sell, Sell Solar, HOOOOVER, House Party and Buy ask first when the press goes against the price: see [Mode button confirmations](#mode-button-confirmations)) | button-card, card-mod |
| `battman-overrides` | Override dock (Sell / Sell Solar / Buy / Buy Anytime / Drain): tap the strip for the control centre (presets, scenes, Net Target), tap a row to edit it, double-tap to clear, hold for help; the override timer under the rows. Draws itself; no options | nothing |
| `battman-gauges` | SOC, battery in/out, grid and home half gauges | modern-circular-gauge |
| `battman-nemmix` | Region generation mix and demand mix (Battman's NEM sensors); `show: generation` or `show: demand` draws just one pie, `style: bar` draws bars, `density: tight` or `density: compact` takes less height | none (draws itself) |
| `battman-curvy` | The SOC curve editor (see [Battman Curvy](#battman-curvy)). Draws itself; no options | nothing |
| `battman-pricy` | The price curve editor (see [Battman Pricy](#battman-pricy)). Draws itself; no options | nothing |
| `battman-settings` | Every Battman setting on one card; drag sections between two columns (order kept per device). Each change is checked: values Battman won't accept are refused, and it says if a change didn't take. Draws itself; no options | nothing |
| `battman-log` | The engine log, mode timeline and charts (see [Battman Log](#battman-log)) | nothing |
| `battman-theme-studio` | The Theme studio: edit a Battman theme with a live preview (including the real State card), save it to HA or make it the dashboard's theme. Draws itself; no options | nothing |
| `battman-cost-chart` | Daily buy, sell and net cost with Sigen import / export, over N days, a bill cycle or From / To (the range is kept per device; it starts on 5 days on a narrow card, 10 on a wide one). Draws itself; no options | nothing |
| `battman-cost-compare` | This bill cycle against the last: the running net cost day by day, and how far ahead or behind you are. Draws itself; no options | nothing |
| `battman-amber-forecast-chart` | Amber's buy and sell price forecasts (price, predicted, low and high) for the next 30 minutes, or 1, 2, 4, 8, 12 or 24 hours; tap a name to hide a line (see [Battman Amber forecast chart](#battman-amber-forecast-chart)). Draws itself; no options | nothing |
| `battman-solar-forecast-chart` | Today's solar against Solcast's forecast (10% and 90% too), and when the panels were off; today's and tomorrow's kWh figures in the header; Today / Tomorrow / 24h / 48h / 7d (see [Battman Solar forecast chart](#battman-solar-forecast-chart)) | nothing |
| `battman-solar-card` | Live power, today's generation and Solcast's forecast for one or two inverters, as Now / Forecast pills, two stacked tables, or either alone (see [Battman Solar](#battman-solar)) | nothing |
| `battman-mode-history-strip` | The battery mode over the last 15 minutes to 24 hours as one coloured strip, on its own; tap or drag for the mode at a point (see [Battman Mode history strip](#battman-mode-history-strip)). Draws itself; no options | nothing |
| `battman-billing` | This billing period's buy, sell, days and income; network fee; bank / reset new income; **Correct totals** popup | button-card |
| `battman-solar-system` | Today's verdict, financials and the ROI timeline | button-card |
| `battman-house` | The house picture with live prices, solar, PV strings, home, grid, battery, temperature and three of your own devices, with moving flow lines (see [Battman House](#battman-house)) | nothing |
| `battman-image` | Any of Battman's images, or yours, with fit, position and size options (see [Battman Image](#battman-image)) | nothing |

`<battman-countdown></battman-countdown>` (the 5-min Amber countdown) is loaded by Battman on
every HA page, so you can also use it in your own cards. It takes its colour and font from
whatever it sits in.

## How a card is made

`custom_components/battman/cards/<id>.yaml` is ordinary card YAML, exactly what
you'd paste onto a view, with a two-line header:

```yaml
# name: Limits
# description: Grid export, PV max and max charge limits. Tap one to change it.
type: vertical-stack
cards:
  - type: custom:button-card
    entity: '[[map:sigen_grid_export_limit]]'
  - type: custom:button-card
    entity: '[[map:parameters]]'
    ...
```

Sigen's, Amber's and Solcast's entities are written by name. `[[map:name]]` is one of Battman's
engine entities from its entity map. Quote it when
it's a whole value, as above. HA's own `{{ … }}` templates are left alone.

## Trying out changes on your own HA

1. Copy the card file to `config/battman/cards/<id>.yaml` (same name).
2. Edit that copy. On this HA it's used instead of Battman's, everywhere the card is.
3. Refresh the page to see the change.
4. While any file is in that folder, a **Repair** lists them, so a local copy is
   never forgotten.
5. When it's right, the file goes into the Battman repo (`custom_components/battman/cards/`)
   and out in the next release. Then delete your local copy.

A new file in that folder (a name Battman doesn't ship) is a new card of your own:
`custom:battman-<name>`, after restarting HA.

Problems show on the card itself: an unknown card, YAML that doesn't parse, a map
entry that doesn't exist, or a card type that isn't installed.

## Battman Image

`custom:battman-image` shows one image: one of Battman's (`www/images/`, updated by releases) or
one of yours. It's built differently from the cards above (it has a real editor rather than a
card file), so there's no **Convert to plain YAML**: its settings are already plain YAML on the
card.

Add card → **Battman Image** → pick the image from the dropdown and set how it fills the card:

```yaml
type: custom:battman-image
image: battman-main.webp
fit: cover            # contain (whole image) | cover (fill, crop edges) | stretch | actual | shrink
position: bottom      # what's kept when cropping, or where it sits: center, top, bottom, left, right, top-left, …
height: fill          # auto (the image's own shape) | fill (the space you give it) | a number of px
background: none      # card | none | colour (then background_color: '#1e1e2e' or var(--battman-blue))
frame: false          # the card's border and shadow
padding: 0            # px
radius: 0             # px, the image's corners
flip: false           # mirror left to right
narrow:               # on a screen under 768 px wide (phones): any of the settings above except height
  fit: contain
dark:                 # in dark mode: the same. On a narrow screen in dark mode, narrow wins.
  image: battman-main.webp
```

- **Resizing.** With `height: fill`, drag the card's size in a sections view and the image follows
  it; `fit` and `position` decide what you see. `fill` needs a sections view (only there does a
  card get a height): anywhere else the card says so. `auto` and a number of px work anywhere.
- **Narrow** is the same line as HA's own *Mobile* visibility condition (under 768 px). It's the
  screen width, not the device: a phone turned sideways can count as wide. It changes live.
- **Your own images** go in `config/battman/images/` (png, jpg, webp or gif; no sub-folders). Battman
  never touches that folder, not on update and not when it's removed. Reopen the card editor to see a
  new one; the dropdown marks them *(yours)*. One with the same name as one of Battman's is used
  instead of Battman's, everywhere, and is marked *(yours, replaces Battman's)*.
- Images are served from `/api/battman/image/<name>` without a login (like `/local/`), because an
  image on a page can't send one. Don't put anything private in that folder.
- **Problems** show on the card: an image that isn't there (named), a setting it doesn't know, or
  `fill` with no height to fill. Never a blank space or a different image.

## Battman Log

`custom:battman-log` is the engine log with the mode timeline and the price, power, grid, battery and
solar charts over the same window. It used to be the Log page in a frame; it's now a card that
draws itself, so it grows to fit (no size to set) and takes the view's theme directly. It has no
options. It looks and works as the page did:

- **Filter Log**: quick ranges (5m to 24h), the ‹ › pager, and From / To.
- **History / Forecast / Both**: History is the log as it always was. Forecast and Both add what the
  engine would do next (`script.battman_engine_forecast`, the same forecast as the Chill card's
  "Next N hours" popup): mode, price, battery charge, grid and power after a dashed "now" line, and
  the log lists the predicted blocks in the popup's own wording (what it does, why, the average
  prices, charge start to end and the dollars), each with a dotted bar. The same From / To and quick
  ranges apply: Forecast covers now to the end of the forecast; Both can start anywhere in the past.
  The forecast is fetched once (about 5 seconds) when you open Forecast or Both, and the reload
  icon fetches it again; changing the range only shows a different slice of it. The choice is
  remembered per device.
- **Log**: collapsed to start; tick modes on or off, or Changes Only.
- **Mode**: tap the timeline for the mode, price and battery at that point, and to limit the log to
  that 5-minute block; drag to scrub (the charts show the same point).
- **Order**: drag any block by its grip; the order is kept per device.
- **Live**: when the engine logs a run the log reloads, and on a quick range the window moves on to
  now (your filters stay). The charts also refresh every minute.

## Battman Curvy

`custom:battman-curvy` is the SOC curve editor: the battery charge the engine aims for at each hour,
for each month (or season), on four curves: Sell, Sell High Consumption, Buy and Buy High
Consumption. Edit the hour boxes, or tap a point on the chart to jump to its box. Actual SOC
(yesterday, an average, or dates you pick) and today's SOC are drawn over it, with each hour's
mode, prices and solar in the hour details. **Save** sends the curves to Battman and checks they
took. Presets, copy / paste / export / import a period, Factory Defaults and Match Actual work on
the period you're editing. It has no options.

## Battman Pricy

`custom:battman-pricy` is the price curve editor: the sell and buy prices the engine works to at
each hour, for each month (or season), on the same four curves. Each curve has two lines (for Sell:
Preferred and Low), edited in two panels; with **Linked** on, changing Preferred also moves Low at
any hour where they were equal. **Set All** sets every hour at once. Today's Amber prices (actual so
far, then the forecast) are drawn over it; if Amber has no prices for today, the overlay is empty
and a note says so. Save, presets and the period tools work as in Curvy. It has no options.

## Battman Cost chart

`custom:battman-cost-chart` is each day's buy, sell and network fee, the net cost, and your Sigen
import and export, from the cost totals' long-term statistics (so it reaches back past the
recorder's purge). Pick 5 to 30 days, this or last bill cycle, or From / To; the range is kept per
device. A "bank it" day is rebuilt from that day's hourly figures. It has no options.

## Battman Cost compare

`custom:battman-cost-compare` is this bill cycle against the last: the running net cost day by day
from your bill day, with how far ahead or behind you are today. It refreshes every minute. It has
no options.

## Battman Amber forecast chart

`custom:battman-amber-forecast-chart` is Amber's price forecasts as a chart, in c/kWh, from now to 15
or 30 minutes, or 1, 2, 4, 8, 12 or 24 hours ahead (the pills; 8 hours to start). Each side has four lines, each solid in its own theme colour (Buy in the
warm colours, Sell in the cool ones): the forecast price, Amber Advanced's prediction and its low and
high. Until the first forecast (the interval under way isn't in Amber's forecasts) the price lines
show Amber's current prices. Sell is shown as what you're paid (positive = earning), as the engine
works it out, so Sell High is always the upper line.
Tap a name under the chart to hide or show that line; the range and the hidden lines are kept per
device. Hover or tap the chart for every shown line's price in that interval. It reads Amber's two
forecast sensors and two current-price sensors (amber2mqtt) and says so on the card if one is missing or has no forecasts. It
refreshes every minute and whenever Amber updates.

Options (all in the card's editor):

- **Chart height** (`chart_height`, px, 150 to 800): the chart's own height, the line names included. The
  card is then as tall as its header plus the chart. Left out, the chart fills the card, which takes its size
  from the dashboard.
- **Buy lines** and **Sell lines**: one switch per line (`show_buy_price`, `show_buy_predicted`, `show_buy_low`,
  `show_buy_high`, `show_sell_price`, `show_sell_predicted`, `show_sell_low`, `show_sell_high`). A line switched
  off isn't drawn and has no name under the chart; the ones left can still be tapped to hide for a while. Left
  out, a line is shown. A new card from the picker comes with all eight written in, so the editor shows them ticked.

```yaml
type: custom:battman-amber-forecast-chart
chart_height: 260
show_buy_low: false
show_buy_high: false
```

## Battman Solar forecast chart

`custom:battman-solar-forecast-chart` is today's solar against Solcast's forecast, as a chart, or as bars
for the next 7 days (the Curve / Bars switch at the top right). To start
it draws Actual, Forecast, Forecast 10%, Left and Left 10%; solar, with the forecast and its 10% shaded;
and a Now marker. The rest is there to turn on. Added from the card picker, it comes with every option written in,
so its options editor shows each as it is.

- **Header**: big numbers in kWh: today's **Actual**, **Forecast**, **Forecast 10%**, **Forecast 90%**,
  **Left**, **Left 10%** and **Left 90%**, and a **Tomorrow** row (Forecast, 10%, 90%). Each one is an
  option (`show_actual`, `show_forecast`, `show_forecast10`, `show_forecast90`, `show_left`, `show_left10`,
  `show_left90`, `show_tomorrow`, `show_tomorrow10`, `show_tomorrow90`). The 90% figures and the Tomorrow row
  start off. With all three Tomorrow figures off, the Tomorrow row goes. Each number is in its line's
  colour (Actual orange, Forecast and Left amber, 10% sky, 90% green), so you can match it to the chart.
- **How the day's doing** (`rate_tomorrow`, off to start): the header numbers in green, yellow or red.
  - The forecasts (today's Forecast, 10% and 90%, and the Tomorrow row) against the battery: green when
    they'd fill it (at least its capacity), yellow when nearly, and red when under `tomorrow_red_below` %
    of it (50). The capacity comes from `battery_capacity` (Sigen's rated energy capacity to start).
  - Today's **Actual** by pace: against what Solcast expected by now (today's Forecast minus Left). Green
    at 90% of that or more, yellow at 75% or more, red under. It keeps its orange until Solcast expected
    at least 1 kWh, so early-morning crumbs don't read as a bad day.
  - **Left**, **Left 10%** and **Left 90%** keep their lines' colours: they always run down to 0, so they'd
    go red every afternoon. Today's actual in the bars stays orange too.
- **Lines**: just solar, on one kW scale: solar power, Solcast's forecast (a faint fill), its 10% and its
  90% (off to start). `line_solar`, `line_forecast`, `line_forecast10` and `line_forecast90` turn each one
  on or off; a line turned off isn't drawn at all. `shade_forecast` (on to start) draws the forecast and its
  10% as shaded areas, with no outline: the 10% in sky from 0 up to its line, and the forecast in amber as
  the band from the 10% line up to the forecast (the gap between the two). Hide the 10% and the forecast's
  area goes down to 0. Turned off, they're lines. Every line is solid, each in its own theme colour:
  solar orange, the forecast amber, 10% sky and 90% green, so no two lines look alike.
- **Grey** (`grey_forecast`, off to start): the forecast numbers and areas in the theme's greys instead
  (both areas from 0, the 10% lighter, over the forecast's). Actual and the solar line keep their orange.
- **Solar off** (`show_solar_off`, off to start): shading where the panels made nothing (under 0.05 kW) while Solcast
  expected sun (over 0.5 kW), for 10 minutes or more. It goes by what the panels did, not by the battery
  mode, so it also shows an inverter that stopped by itself. It's drawn over the forecast's shading and
  under the solar line.
- **Now** (`show_now`): a dotted line at the time now, in solar's colour, with a "Now" box at its top
  (left of the line, or right near the left edge). If a line runs under the box, the box moves sideways
  until it's clear and a short solid line joins it to the Now line; the chart never grows to make room.
- **Grid**: a dotted line across the chart at each labelled kW (drawn over the shading, under solar). No
  vertical lines.
- **Range**: the Today, Tomorrow, 24h (12 hours back to 12 ahead), 48h (today and tomorrow) and 7d (today
  and the next six days, from Solcast's day sensors) pills. Today and Tomorrow show just that day's sun
  hours: from the first sun to the last (the forecast above 0, or the panels making power), out to whole
  hours, with a time label every 2 hours. With no forecast and no solar at all, the whole day. The Now line
  is off the chart at night. Tomorrow is Solcast's forecast only (no Solar line, no Now line). `default_range` picks the
  first one. `chart_height` is the chart's height in px (300).
- **kW scale**: from 0 to the next whole kW above the highest point of the lines you can see (a line turned
  off or hidden from the legend doesn't count, and the scale refits when you tap one). A peak exactly on a
  whole kW goes up one more, so it never sits on the top edge: 8.7 kW tops at 9, 8.0 at 9, 10.5 at 11. A
  labelled line every kW. `kw_wide_steps` (off to start) spaces the lines wider on big systems: every 2 kW
  past 10 kW and every 5 kW past 20, with the top rounded up the same way (10.5 tops at 12, 25 at 30).
- Tap a name under the chart to hide or show that line (or the shading); the range and the hidden lines
  are kept per device. Hover over, tap or slide a finger along the chart: a red line follows it, with a
  box at the top of the chart listing every shown line at that moment.
- **Curve or Bars**: the **Curve / Bars** switch at the top right swaps the lines for bars (kWh). Which
  one you picked is kept per device. `default_style` (`curve` to start) is the one shown first;
  `show_style_toggle` (on to start) shows the switch. With the switch off, the card is always
  `default_style`. The header stays the same in both.
- **Bars, the 7 days**: a bar a day, today and the next six (as far as Solcast's day sensors go). Each bar
  is solid up to the day's **10%** and faded on up to its **forecast**, each part coloured by how its own
  figure compares with the battery: green when it would fill it, yellow when nearly, red when under
  `tomorrow_red_below` % of it (the same rule as `rate_tomorrow`, whether that's on or not). So a day whose
  forecast would fill the battery but whose 10% wouldn't is yellow up to the 10% and faded green above. With
  no battery capacity to go on, the bars are sky (10%) and amber (forecast). Today's bar fills from the bottom in solar's orange with what the
  panels have made so far (`solar_today`). No legend: the colours say it. The kWh scale goes to the next
  10 above the biggest day.
- **Bars, one day's hours** (a little extra): tap a day, anywhere in its column, and it opens that day's
  hours as rows, a row an hour over its sun hours (kWh along the bottom): sky up to the 10% and a faded
  amber cap up to the forecast. For today, a thinner orange bar inside it shows what the panels made each
  hour, so far. Each row's figures are printed at its end, in the bars' order: the 10% and the forecast
  (`6.3 / 8.7`, sky and amber, as the day's totals), or for an hour today that has started, what was made
  and the forecast (`7.6 / 8.8`, orange and amber). **← 7 days** (or tapping **Bars** again) goes
  back; beside it are that day's 10% and forecast totals.
- **Entities**: Sigen's and Solcast's own names to start (`solar_power`, `solar_today`, `forecast_today`,
  `forecast_tomorrow`, `forecast_remaining`); change any in the card's
  options. W and Wh sensors are converted to kW and kWh. Days 3 to 7 come from the sensors named like
  `forecast_today` with `forecast_day_3` … `forecast_day_7` in its place. A sensor the card is set to
  show that doesn't exist is named on the card.

It reads solar power's history from the window's start, once on load and every 5 minutes, and
redraws every minute (the Now line moves). Every colour comes from the Battman theme.

## Battman Solar

`custom:battman-solar-card` shows the inverters you list: live power, today's generation and Solcast's
forecast. **Nothing is assumed**: the card names no inverter, energy or forecast sensor of its own, so it
draws only what you set up and says "No inverters set up" until you add one. (Before v0.39.0 it came with
Sigenergy defaults, which could add figures you hadn't asked for.)

- `view`: `toggle` (default; Now / Forecast pills), `both` (the two tables stacked), `now` or `forecast`.
  `default_view` picks the pill selected first.
- The **10%** pill (shown unless `show_10: false`) chooses which Solcast figure is the big one: 10% (the
  pessimistic case, the default) or the estimate. Tap it to switch; it then reads **Est** and is lit.
  The other figure stays beside it in small text, tagged "est" or "10%". `forecast_basis: p10 | est` sets
  the default. It applies to every figure on the card, in every layout, and is kept per device.
- Now: total kW, today's kWh, what's left today (Solcast's remaining-today forecast) and a progress bar
  of the day done. Forecast: today and tomorrow per inverter, as bars. Tap a row for its sensor.
- `sparkline` (default `total`) draws today's actual power from midnight to midnight with Solcast's
  forecast curve dashed behind it, so you can see whether you're ahead of or behind the day's forecast.
  The dashed curve follows the 10% / Est pill. `total` is one strip under the big number, `rows` one per
  inverter, `both` both, `off` none. Per-inverter curves are the whole forecast curve scaled by that
  inverter's share of the day (Solcast gives one daily total per site). It reads today's history for the
  power sensors, once on load and every 5 minutes.
- `inverters` is a list; add as many as you have in the card options. Each takes `power` (required, its live
  power sensor), `today` (its energy-today sensor), `label` and `site`. `label` is the name on the card; leave
  it blank and the card uses the name of the power sensor's device in Home Assistant (or, if the sensor has no
  device, the sensor's own name). `site` is the Solcast site id (the part after `estimate_` in the sensor's
  attributes, for example `fc06_f7f8_d429_86e2`); with one inverter the whole forecast is used, and with
  several a blank site shows a dash on that inverter (the Total still has the forecast). An inverter with no
  `today` sensor shows a dash for Today, and then so does the Total, since it would be a partial sum.
  Each inverter takes the next theme colour (`color` overrides). W and Wh sensors are converted to kW and kWh.
  The older `symo` and `sig` entries still work if they name their own `power` sensor.
- `forecast_remaining`, `forecast_today` and `forecast_tomorrow` name your Solcast sensors (blank: no forecast).
  `no_export_entity` (an orange "No export" flag while it's on) and `soft_limit_entity` (a red
  "Soft limit" flag) are optional; leave either empty to hide it.
- `show_total`, `show_10` and `show_progress` turn the Total row, the 10% figures and the progress bars on or off.

## Battman Mode history strip

`custom:battman-mode-history-strip` is the Log page's mode timeline as a card of its own: the battery
mode as one coloured strip over the last 15 minutes, 30 minutes, 1, 2, 4, 8, 12 or 24 hours (the pills;
4 hours to start, kept per device). It always ends at now, so there are no dates to set.
Tap or drag along the strip for the mode at that point: a red line marks it, and it gives the same line
as the Log page: the time, the mode, how long it ran (or how long so far, if it's still running), and the
buy price, sell price and SOC then (from the engine log; a dash where the log has none). It uses the same colours as the
Log, the Battery mode buttons and the Live Activity, redraws when the mode changes and once a minute, and
says on the card if the mode entity, the Battman card library or the Battman theme is missing. It has no options.

## Battman Settings

`custom:battman-settings` is every Battman setting on one card, in sections you can drag between
two columns (the order is kept per device). Each change is sent to Battman and checked: it shows
**✓ Saved**, or why not (for example a value out of range). It has no
options.

## Battman Theme studio

`custom:battman-theme-studio` edits a Battman theme: the palette, surfaces, fonts and mode
effects, with a live preview that includes the real State card. **Save to HA** saves it as one of
your themes; **Make Active** makes it the dashboard's theme. It has no options.

## Battman House

`custom:battman-house` is the house picture, drawn by Battman
itself (no button-card, mushroom or card-mod). It's the first card on the Power view.

The numbers sit in see-through glass boxes, in three columns of one width:

| Left | Middle | Right |
|---|---|---|
| PV strings | SOLAR (power, today, next sunset or sunrise) | Devices |
| Temperatures | | HOME (power, today) |
| LEFT (the price countdown), FIT, BUY | SOC | GRID |

Each box's outline takes the colour of what flows through it (solar amber, home blue, charging green,
discharging orange, importing red, exporting green); the others are grey. The glass is mostly clear, so the
house shows through. The boxes along the top share a height (three lines each, so the house shows under them),
and so do the boxes along the bottom. SOC and GRID keep room for their longest content, so the bottom
row doesn't change height when a line comes or goes. A box with nothing in it isn't drawn.

- **SOLAR**: power (one decimal from 10 kW up), today's kWh, and the next sunset by day or the next sunrise after dark (HA's `sun.sun`, in
  HA's time zone).
- **SOC**: the charge (%), then charging or discharging (kW), the kWh in the battery and the rate (%/h), the time
  to full or empty, and the kWh still to full (none when full).
- **GRID**: grid power (one decimal from 10 kW up), Import / Export / Idle, what importing costs right now at
  the buy price (e.g. `Costing 31c/h`, `$5.42/h` from a dollar), and today's **In** and **Out** (kWh).
- **Temperatures**: up to four rows, each with its own text: **Outside temperature** (a weather entity or a
  sensor; "Outside" to start), **Second temperature** (any sensor; "Inside" to start), **Sigen temperature**
  (up to three sensors, e.g. the battery cells and the inverter, shown as the hottest or their average:
  `mode: highest` or `average`) and **Battery temperature**. A sensor with no reading shows a dash.
- **PV strings and devices**: one row each, name on the left and value on the right. A long name wraps onto a
  second line instead of running into its value.

Each box fits its own text. If a value is too wide, the heading's label shrinks first, then the value. With room
to spare the numbers grow (up to a quarter bigger): the key numbers first (SOLAR, SOC, GRID, FIT and BUY), and
every other number stays a step smaller than them. Units are one size on every number.

The **Flow lines** run in the flow's colour and plug into the boxes with a pulsing dot. One pulse follows the power
at one speed: from the panels into the battery, out to the gateway, then on to the house and the grid (from the
battery or the grid at night, and from the grid into the battery when the grid charges it). A longer streak means
more power. On a phone or computer set to reduce motion, the lines stay still.

Every item has a **Show** switch and its own entity, all set in the card's editor. Leave them
alone and the card uses Sigen's and Amber's entities by name.
The temperatures and the three devices have no default: they're drawn once you pick their
entity. An item whose entity doesn't exist isn't drawn. The three devices (the "PC" rows) also
take your own text and what goes after the value (e.g. `W`). The pictures are Battman's;
point House / Battery / Gateway picture at your own (e.g. `/local/house.png`) to change them.

Solar today and Solar power can add a second sensor (**Add this sensor too**, `entity2`), for a
third-party inverter whose figures aren't in the plant's. Both sensors need the same unit. Only add the
second Solar power sensor if the first doesn't already include it. The Flow lines item has its own
`solar2` for the same reason, so the lines move when only the third-party inverter is generating.

Only what you change is written to the card's YAML, e.g.:

```yaml
type: custom:battman-house
buy:
  show: false
pc1:
  label: Office PC
  entity: sensor.office_pc_power
  suffix: W
temperature:
  entity: weather.home
  label: BOM
sigen_temp:
  entity: sensor.sigen_inverter_battery_average_cell_temperature
  entity2: sensor.sigen_inverter_pcs_internal_temperature
  mode: highest
```

## Mode button confirmations

Settings → Dashboard options → **Confirmations**. Active and Curtail always ask first. The mode buttons
ask only when the press goes against the current price, and just switch otherwise:

| Button | Asks when | Setting |
|---|---|---|
| Sell, Sell Solar | the feed-in price is negative (you'd pay to export) | Warn when a mode goes against the price (`confirmPriceMismatch`, default on) |
| HOOOOVER, House Party | the buy price isn't negative (these modes are for negative prices) | the same |
| Buy | the buy price is above your limit | Warn on Buy above (`confirmBuyAbove`, c/kWh; blank or 0 = never, a negative price never asks) |
| Self Consume, Drain | never | |

It doesn't ask when a price isn't available, and a failure in the check never stops the press: the mode is set.
A running override makes no difference. The question is a Battman dialog styled like the info
popups, with Cancel and "<Mode> anyway" buttons inside it (a tap outside it or Escape cancels); a browser without dialog support falls back to its own confirm box.

## Override with no timer

Settings → Dashboard options → Confirmations → **Warn when an override has no timer** (`confirmNoTimer` on the
parameters sensor, default on). On the Overrides card, **Set**, a preset or a scene with no timer shows "No timer set"
inside the same popup, with when the override will end, and **Add a timer** (Cancel for a scene) or **Set anyway**.
It only asks when a timer would help: not while the override timer is running, when clearing, for an override with
No Reset on, or for No Sell (100% with no price). The Net Target and scenes armed for 00:01 never ask.

## Mode names

Settings → Dashboard options → **Mode names** (`technicalModeNames` on the parameters sensor, default off). **Friendly**
shows the button names (Buy, Sell, Sell Solar, HOOOOVER, House Party); **Technical** shows the engine's own
(Charge, Discharge, Float, Charge Solar Off, Float Solar Off). Self Consume, Drain and Solar Soak are the same in both.

It changes only what's on screen, everywhere a mode is named: the mode buttons (long names wrap to two lines), the
State card, the Log page (filters, timeline, each entry's Mode line, forecast chips), the Engine log popup, the
Mode history strip, Curvy, the buttons' questions and the Overrides read-back. The engine, the mode helper
(`input_select.battman_mode`), the engine log file and your automations always use the Technical names. In your
own cards, `window.BattmanLib.modeLabel(engineName)` gives the name the setting asks for.

