# Power

The **Power** view on the Battman dashboard is the live picture: what the house, battery and grid are doing now, what Battman is about to do, and the prices coming up. Its cards sit in three columns, in the order below.

Most of these cards read Sigenergy and Amber sensors by name (`sensor.sigen_plant_…`, `sensor.amber_5min_…`). A card whose sensor is missing says which one instead of showing made-up numbers. Prices are in c/kWh (cents per kWh) unless a card shows dollars.

While **Show help** is on (see [Showing or hiding the guide](../README.md#showing-or-hiding-the-guide)), a **Help** button at the top right of the view puts a "?" on each card. The "?" opens that card's summary from this page.

In the dashboard editor, the cards drawn from Battman's card files (every card here except **House** and **Overrides**) say "There's nothing to set here.", apart from the [Amber 24-hour forecast table's](#amber24hourforecasttable-options) and NEM mix's [card options](#nemmix-options). Each has **Convert to plain YAML**: it asks "Convert this copy to plain YAML? It will stop updating with Battman.", then replaces that copy with the card's full YAML, your entities filled in. The copy no longer updates with Battman releases.

| Card | What it is for |
|---|---|
| [House](#house) | The house picture with live prices, solar, home, grid and battery numbers on it. |
| [Battery mode](#batterymode) | **Active** and **Curtail**, the engine log, and the buttons that set the mode by hand. |
| [State](#state) | What the engine would do right now, and why. Tap for the next hours. |
| [Profit / Loss](#profitloss) | Today's selling, buying, gross and net, in dollars. |
| [Overrides](#overrides) | The five overrides, their timer, presets, scenes and the Net Target. |
| [Amber 5-minute price grid](#amber5minpricegrid) | Current sell and buy price, the countdown to the next price, then the next eight. |
| [Limits](#limits) | Grid export, PV max and max charge limits. |
| [Amber 24-hour forecast table](#amber24hourforecasttable) | Every interval of Amber's forecast, with Amber Advanced's prediction. |
| [Gauges](#gauges) | Battery level, battery power, grid power and home power. |
| [NEM mix](#nemmix) | Where your region's electricity comes from and where it goes. |

<a id="house"></a>
## House

<!-- guide:summary id="power.house" -->
The house picture with live numbers in glass boxes over it: Amber's buy and feed-in prices, solar, home, grid and battery power, temperatures, and lines that move while power flows. Tap a number to open its sensor. The card draws itself, so it needs no other custom card.
<!-- /guide:summary -->

![The House card: a picture of a house with glass boxes over it in three columns: the PV strings, solar and the devices along the top, temperatures and home in the middle, the prices, the battery and the grid along the bottom, joined by lines that move while power flows.](../../www/guide-images/power-house.png)

### What you read

| Item | Shows |
|---|---|
| **FIT** and **BUY** | Amber's feed-in and buy prices in c, coloured by price band (see the [price grid](#amber5minpricegrid)). **LEFT** counts down to the next 5-minute price. |
| **SOLAR** | The plant's solar power in kW (one decimal from 10 kW up), then **Today** kWh, then the next **Sunset** (by day) or **Sunrise** (after dark). |
| **PV2**, **PV1**, **PV3** | Each string's share of the solar power, not the string sensor's own reading. |
| **HOME** | Home power in kW, with **Today** kWh under it. |
| **SOC** | Battery level in %. Under it, in green "Chg 2.4 kW", in dark red "Dischg", or "Floating"; then the kWh in the battery and the rate in %/h; the time "to full" or "to empty"; and the kWh "to full" (not shown at 100%). |
| **GRID** | Grid power in kW: positive is importing, negative is exporting. Anything under 50 W shows 0. Under it, **Import** (dark red), **Export** (green) or **Idle**; while importing, what it costs right now at the buy price (e.g. "Costing 31c/h"); then today's **In** and **Out** kWh. |
| Temperatures, **Device 1** to **Device 3** | Drawn only once you pick a sensor for them. Up to four temperature rows: **Outside**, a second sensor, **Sigen** (the hottest, or the average, of up to three sensors) and **Battery**. A sensor with no reading shows a dash. |

Each box's outline takes the colour of what flows through it: amber for solar, blue for home, green while charging or exporting, orange while discharging, red while importing. The other boxes are grey. Each box fits its own text: a number too wide shrinks its label first, then itself; with room to spare the key numbers (SOLAR, SOC, GRID, FIT and BUY) grow a little bigger.

The lines move while solar is producing, the house is drawing power, the battery is charging or discharging, and the grid is importing or exporting. One pulse follows the power: from the panels into the battery, out to the gateway, then on to the house and the grid. On a phone or computer set to reduce motion, the lines stay still.

Tap a number to open its sensor's details. Tapping **GRID** opens the Energy dashboard. The countdown and the **Import** / **Export** line do nothing.

### Using your own sensors

In the dashboard editor, every item has its own fold-out: **Show**, **Entity**, **Text**, and where they apply **After the value (e.g. W)** and **Picture (e.g. /local/house.png)**. **Solar power** and **Solar today** also take a second sensor ("Add this sensor too (e.g. a third-party inverter; same unit)") that is added to the first.

| Fold-out | Settings besides **Show** | Starts with |
|---|---|---|
| **House picture**, **Battery picture**, **Gateway picture** | **Picture (e.g. /local/house.png)** | Battman's pictures |
| **Outside temperature** | **Text**, **Entity** (a `weather` or `sensor` entity) | **Outside**, no entity |
| **Second temperature** | **Text**, **Entity** | **Inside**, no entity |
| **Sigen temperature** | **Text**, **Sensor (e.g. battery cell temperature)**, **And this sensor (e.g. inverter temperature)**, **And this sensor**, **Show** (**The hottest** or **The average**) | **Sigen**, no entity, the hottest |
| **Battery temperature** | **Text**, **Entity** | **Battery**, no entity |
| **PV string (top)**, **PV string (middle)**, **PV string (bottom)** | **Text**, **Entity** | **PV2**, **PV1**, **PV3** |
| **Solar power** | **Text**, **Entity**, **Add this sensor too (e.g. a third-party inverter; same unit)** | **SOLAR** |
| **Solar today** | **Entity**, **Add this sensor too (e.g. a third-party inverter; same unit)** | |
| **Next sunset / sunrise** | **Entity** | `sun.sun` |
| **Price countdown** | **Text** | **LEFT** |
| **Sell price (feed-in)**, **Buy price** | **Text**, **Entity** | **FIT**, **BUY** |
| **Home power** | **Text**, **Entity** | **HOME** |
| **Home today** | **Entity** | |
| **Device 1**, **Device 2**, **Device 3** | **Text**, **Entity**, **After the value (e.g. W)** | no entity, W |
| **Battery charge** | **Text**, **Entity**, **Battery capacity (kWh)** | **SOC** |
| **Battery charging / discharging** | **Entity**, **Battery charge (%)**, **Battery capacity (kWh)** | |
| **Grid power** | **Text**, **Grid import power**, **Grid export power** | **GRID** |
| **Grid import / export today** | **Grid import power**, **Grid export power**, **Grid import today**, **Grid export today** | |
| **Flow lines** | **Solar power**, **Solar power: add this sensor too**, **Home power**, **Battery power**, **Grid import power**, **Grid export power** | |

Every entity starts as a Sigenergy or Amber sensor, except those marked none and the added sensors, which start empty. Only what differs from these goes into the card's YAML.

An item whose sensor doesn't exist isn't drawn, and nothing says so. If a number is missing, check its sensor in the editor.

<a id="batterymode"></a>
## Battery mode

<!-- guide:summary id="power.batterymode" -->
**Active** turns Battman's control of the battery on or off, **Curtail** stops exports, and the info button opens the engine log. The mode buttons below set the battery's mode by hand; the one for the current mode is lit. A button asks first when pressing it goes against the price.
<!-- /guide:summary -->

![The Battery mode card: two switches labelled Active and Curtail and an information button on the top row, and a row of mode buttons below, with the current mode lit in its colour.](../../www/guide-images/power-batterymode.png)

### Active, Curtail and the engine log

- **Active:** tap asks "Turn Active?". Turning it off says "Battman will stop controlling the battery."; turning it on says "Battman will control the battery again."
- **Curtail:** tap asks "Turn Curtail?". Turning it on says "This will stop any exports." Turning it off says "Exports resume. Curtail stops them while feed-in is negative.", or, while feed-in is negative, "Feed-in is -x.xc. Turning off means you pay to export."
- **Information button:** opens the **Engine log**, the engine's account of its last run.

Each question has **Cancel** and a **Turn on** or **Turn off** button. Holding **Active** or **Curtail** opens that switch's details.

Curtail on sets the Sigenergy grid export limit to 0, and puts it back to 0 if something raises it while Curtail is on. See [Limits](#limits).

### The mode buttons

| Button | Mode it sets | Lit in | Asks first when |
|---|---|---|---|
| **Self Consume** | Self Consume | blue | never |
| **Buy** | Charge | yellow | the buy price is above the limit in **Warn on Buy above** |
| **Sell** | Discharge | green | feed-in is negative |
| **Sell Solar** | Float | orange | feed-in is negative |
| **Drain** | Drain | red | never |
| **House Party** | Float Solar Off | yellow | the buy price is 0 or more |
| **HOOOOVER** | Charge Solar Off | green | the buy price is 0 or more |

The question is the button's name with the reason, and an "… anyway" button next to **Cancel**. The wording and the two settings behind it are under [Confirmations](settings.md#dashboard-confirmations). **House Party** and **HOOOOVER** are for negative buy prices.

With **Mode names** set to Technical ([Dashboard options](settings.md#mode-names)), the buttons show the "Mode it sets" names instead, and the two long ones go over two lines.

With **Simple battery mode** on ([Dashboard options](settings.md#simple-battery-mode)), the card shows only **Buy**, **Sell** and **Self Consume**, and only while the mode is Charge, Discharge or Self Consume. In any other mode it shows the full set.

A mode set by hand shows on the [State](#state) card as "Manual mode change · " and the button's name.

<a id="state"></a>
## State

<!-- guide:summary id="power.state" -->
What the engine would do right now. The **SELL** and **BUY** tiles show the price and battery level each side needs, and glow while that side is acting. The pill at the top says which curve is in use; the pill at the bottom says what the engine is doing and why. Tap the card for the next hours.
<!-- /guide:summary -->

![The State card: a pill at the top reading Normal Curve, Chill, two tiles side by side for SELL and BUY, each marked Override, with a price, an arrow and a battery level.](../../www/guide-images/power-state.png)

### The tiles

Each tile shows a price on the left, an arrow, and a battery level (SOC) on the right, with "if above" (SELL) or "if below" (BUY) between them. SELL acts when the feed-in price is at or above its price and the battery is above its level. BUY acts when the buy price is at or below its price and the battery is below its level.

- **Glowing:** that side is acting.
- **Dimmed numbers:** that condition isn't met. The live value shows under it as "now".
- **Top of the tile:** **Low** (SELL) or **High** (BUY) price from [Sell](settings.md#sell) and [Buy](settings.md#buy), or a badge saying why the numbers are what they are:

| Badge | Means |
|---|---|
| **Override** | A Sell Override or Buy Override sets the price or level. |
| **Solar** / **Anytime** | Sell Solar or Buy Anytime is driving, and the tile shows its numbers. |
| **Rule** | A sell rule set the price (SELL only). |
| **Prorated** | The sell price is the prorated one (SELL only). |
| **Protected** | Sell price protection is on (SELL only; see [Sell price protection](settings.md#protection)). |
| **Peak 5–9pm** | The evening peak (BUY only). |
| **Hoooover** / **House Party** | The mode is HOOOOVER or House Party. The tile shows the live buy price and "Filling up" or "Paid to use". |
| **Plughole** | Drain is running at a negative buy price. The tile is red and says "Skipping negative buy", or "Waiting for" the Buy Override's negative price. |

### The pills

The top pill is one of "Normal Curve, Chill." (green), "Needy Curve, No Sun, Panic!" (orange) or "Needy Curve, High Consumption, Panic!" (dark red). See [Needy curve triggers](settings.md#needy). While the [Auto curve switcher](settings.md#auto-curve) is on, an **Auto** pill sits at the top right, with an orange warning icon when it couldn't act.

The bottom pill names the side that is acting ("Selling" or "Buying") and its reason: an override with its price and level (for example "Sell Override 25c >40%"), "Rule" with "best to" (SELL) or "cheapest to" (BUY) and the time it looks ahead to, "Spike", and so on. When the conditions are met but the mode isn't, it says "Would sell" or "Would buy". For an override that is allowed to reset, it ends with a clock icon and the time it will clear.

### While off-grid

When the Sigenergy grid status is "Off Grid (Auto)" or "Off Grid (Manual)", the card is replaced by a pulsing red (auto) or orange (manual) **OFF GRID!!** panel. It shows how long you've been off ("Panic · Off Grid · off for 1h 05m"), **Lasts about** and **Halve load** (hours the battery lasts at the current load, and at half of it), **Battery** and **Load**. The pill under it reads "On battery" with the solar power, or "No solar". **Lasts about** and **Battery** turn red when the battery will last under 2 hours or is under 15%.

### The next hours

Tap the card to open **Next hours**: what Battman's engine would do over the coming hours, slot by slot. Under **What-if** you can change **Battery level**, **Solar**, **House load**, **Buy price shift** and **Sell price shift** to see the effect. Those changes stay in the window and are never sent to the battery; **Reset to live** puts them back.

<a id="profitloss"></a>
## Profit / Loss

<!-- guide:summary id="power.profitloss" -->
Today's selling and buying in dollars, the gross between them, and the net after your daily network charge. Green when you're ahead, dark red when you're behind. A value Battman doesn't have shows as a dash, never $0.00.
<!-- /guide:summary -->

![The Profit / Loss card: a single strip with SELL in green and BUY in dark red on the left, and GROSS and a larger NET figure on the right.](../../www/guide-images/power-profitloss.png)

### What the figures are

| Figure | Is |
|---|---|
| **SELL** | Today's sell total, in green. |
| **BUY** | Today's buy total, in dark red. |
| **GROSS** | **SELL** minus **BUY**. |
| **NET** | **GROSS** minus the [Daily network charge](settings.md#billing). |

**GROSS** and **NET** are green at zero or above and dark red below. The card's border takes the colour of **NET**. Tapping does nothing.

If `sensor.battman_sell_total`, `sensor.battman_buy_total` or `sensor.battman_parameters` is missing, the card says "Profit / Loss: missing" and names it.

<a id="overrides"></a>
## Overrides

<!-- guide:summary id="power.overrides" -->
Five overrides (Sell Override, Sell Solar, Buy Override, Buy Anytime and Drain Battery), each with a battery level (SOC) and a price. A strip shows what's set, a row appears for each override that is set or pinned, and a timer says how long they last. Tap the strip for the control centre, a row to edit it, the timer to change it.
<!-- /guide:summary -->

![The Overrides card: a strip labelled OVERRIDES, then five coloured rows (Sell Override, Sell Solar, Buy Override, Buy Anytime and Drain Battery), each showing its SOC, price, money and the battery level it is heading for.](../../www/guide-images/power-overrides.png)

| Override | SOC is | Price is |
|---|---|---|
| **Sell Override** (green) | The level to sell down to, in place of the curve. 100% means no selling. | The lowest sell price it will sell at. |
| **Sell Solar** (orange) | The level above which solar is sold, in place of the curve. | The lowest sell price it will sell solar at. |
| **Buy Override** (yellow) | The level to buy up to, in place of the curve. | The highest buy price it will pay. Can be negative. |
| **Buy Anytime** (purple) | The level to charge up to at any time, ignoring the curve. | The highest buy price it will pay. |
| **Drain Battery** (red) | The level to drain down to with solar off, then the override clears. 100% means no draining. | Drain only while the price is below this. |

For **Sell Override** and **Buy Override**, one with only a SOC still follows the curve's prices, and one with only a price still follows the curve's SOC; with both, both must be met and the curves are ignored. **Buy Anytime** needs both: a price above 0 and the battery below its SOC. **Drain Battery** needs a price; its SOC is optional (without one, it drains down to the Buy curve's level for the hour; see [Curvy](curvy.md)). Spike selling beats every override ([Spike selling](settings.md#spike)).

### The strip and the rows

The strip reads **OVERRIDES**, or **OVERRIDES · NO SELL** while a Sell Override or Drain Battery has SOC 100. Tap it for the control centre; hold it for how the dock works. On the right it can show:

- **No reset**, with a dot per locked override, when a set override has **No Reset** on. The strip's border turns amber.
- A blue chip with a moon, a scene's name and 00:01, when a scene is armed.
- **Plughole**, when Drain Battery has it on (**Keep draining at negative prices**) and it can work: Drain Battery has a price, its SOC isn't 100, and the **Buy Override** has a negative price. The Drain Battery row gets a solid red border too.
- The Net Target readout, in teal (see below).

Each row shows the override's name, **SOC**, **PRICE**, and a dollar figure (**EARN** or **COST**) that estimates the kWh still to move times the price (not on Drain Battery, whose price is only a trigger). The right-hand text is the preset's name, "TAP TO SET" for a pinned override that is off, "NO SELLING" or "NO DRAINING", the move "42% → 80%" with its kWh, or "target met". A padlock means **No Reset** is on.

- **Tap a row:** quick edit. **SOC %**, **PRICE ¢**, **No Reset**, a timer (**Start for** 15m, 30m, 1h or 2h; **Run until** sunrise, sunset, midnight or 06:00; or **Timer h** or **Until**, where filling one clears the other), then **Clear**, **Save** (as a preset) or **Set**. Presets for that override sit above as chips. Buy Anytime also has a cost preview and **Calculate cheapest price**, which fills **PRICE ¢** from Amber's forecast with the lowest limit that still reaches the SOC by the finish time.
- **Double-tap a row:** clears it straight away.
- **Hold a row:** what its values mean.

An override that isn't locked clears itself when its timer finishes or is cancelled, when its SOC target is met while no timer is running, and at the daily reset ([Reset overrides at](settings.md#watchdog)). **No Reset** stops that. A Sell Override at 100% with no price is never cleared by the watchdog. With the timer boxes empty, the line under them says when the override will end.

Setting an override with no timer asks first: "No timer set", when it will end, and **Add a timer** or **Set anyway**. Turn that off with [Warn when an override has no timer](settings.md#warn-when-an-override-has-no-timer).

### The timer

The timer bar shows while the timer is running and an override is set or pinned, or all the time with **Always show override timer** on ([Dashboard options](settings.md#always-show-override-timer)).

- **Switch:** starts the timer for its set length (12 hours to begin with), or cancels it.
- **Middle:** the countdown and "until" time, or **OFF** and "tap to set". Tap for the timer sheet: **Extend** (+15m, +30m, +1h, +2h) or **Start for**, **Run until**, **Set until** or **Duration h**, **Cancel timer** and **Set**. Hold for the timer's details.
- **H / M, − and +:** **H** or **M** picks the step. **+** adds an hour or a minute, or starts the timer. **−** takes it off a running timer and does nothing while the timer is off.

"Until" and finish times are in Home Assistant's time zone, where the battery is, even when your phone is somewhere else.

While the timer runs, overrides don't clear when they reach their SOC. When it finishes or is cancelled, unlocked overrides clear.

### Presets and scenes

A **preset** is one override's SOC, price, **No Reset** and timer under a name; for Drain Battery, **Plughole** too. A row shows a preset's name only while all of its settings match. A **scene** is two or more overrides, or an override and a Net Target, saved together. In the control centre, **＋ Save current** saves what's set now: one override becomes a preset chip, more become a scene. Pressing a chip applies it; pressing a scene replaces every override and the Net Target.

A scene that includes a Net Target has a moon: press it to arm that scene, and it's applied at 00:01. A timer saved with **Until** works out the time again each time it's applied. **Manage** shows a **×** on each chip to delete it. The pin on each override in the control centre keeps its row on the card while it's off.

### Net Target

The Net Target is a goal for today's net (sell total minus buy total minus the [Daily network charge](settings.md#billing)). Set it in the control centre: **Sell** for a target, **Buy** for a budget, **Break even**, or **−** and **+** in 5¢ steps (hold to go faster). **Set** on one side clears the other.

The target doesn't buy or sell by itself: it clears overrides when it's reached. The line under the amount says which ones, and when they clear if it isn't reached, such as "Sell Override clears when today's net reaches $5.00, or at 10:00am tomorrow." It turns amber when the target has nothing to clear, because none of that side's overrides is on, or because the one that's on has **No Reset** or is set to No Sell. The target itself ends at midnight; an override it didn't clear carries on to its own end.

The strip counts down "to make" or "to spend" beside **SELL TARGET** or **BUY BUDGET**, or **BREAK EVEN**. When it's reached the strip shows **TARGET MET** or **BUDGET REACHED** with the time and **NET TODAY**, and the watchdog clears that side's overrides: Sell Override, Sell Solar and Drain Battery for a sell target, Buy Override and Buy Anytime for a buy budget. The readout stays until the timer ends, a new target is set, or midnight. With no buy or sell totals, the control centre says "Buy / sell totals unavailable, so no target can be set".

<a id="amber5minpricegrid"></a>
## Amber 5-minute price grid

<!-- guide:summary id="power.amber5minpricegrid" -->
Amber's current SELL price above its current BUY price, each with a countdown to the next 5-minute price and the next eight periods after it. Prices are in c/kWh and coloured by band; an arrow on each period says whether it's up or down on the one before.
<!-- /guide:summary -->

![The Amber 5-minute price grid: a wide SELL tile and a wide BUY tile each showing the time, the price and a countdown, with two rows of four smaller coloured period tiles under each, every one with a time, a price and an arrow.](../../www/guide-images/power-amber5minpricegrid.png "wide")

### Reading it

The wide tile at the top of each half shows **SELL** or **BUY**, the time the price started (in Home Assistant's time zone), the price, and on the right the countdown to the next price. While Battman's estimated-price sensor is on, the price pulses and the countdown has **Estimating** above it. Under it are the next eight periods, each with its start time, its price and ↑, ↓ or → against the period before it (the first against the current price).

A price Battman doesn't have shows "—" on a grey tile.

| Colour | Buy price | Sell price |
|---|---|---|
| Purple | below 0c | 25c and above |
| Green | 0c to 8c | 15c to below 25c |
| Yellow | above 8c to 25c | 5c to below 15c |
| Orange | | 0c to below 5c |
| Dark red | above 25c | below 0c |

The [House](#house) card colours its prices the same way. The prices come from `sensor.amber_5min_current_general_price` and `sensor.amber_5min_current_feed_in_price`, and the periods from the two `sensor.amber_billing_interval_forecasts_…` sensors. If a forecast is empty the card says "No SELL forecast from" or "No BUY forecast from" and the sensor. Tapping the card does nothing.

<a id="limits"></a>
## Limits

<!-- guide:summary id="power.limits" -->
Three Sigenergy limits in blue: **Grid Export Limit**, **PV Max Limit** and **Max Charge Limit**. Tap one to open its control and change it. Battman's own automations also set them, so a value you set can be replaced at the next mode change.
<!-- /guide:summary -->

![The Limits card: three tiles side by side labelled Grid Export Limit, PV Max Limit and Max Charge Limit, each with a blue number and its unit.](../../www/guide-images/power-limits.png)

### What it shows

Each tile shows the limit as a whole number with its unit, or "—" when the sensor has no value. A limit with decimals is rounded for display only. The tiles read `number.sigen_plant_grid_export_limitation`, `number.sigen_plant_pv_max_power_limit` and `number.sigen_plant_ess_max_charging_limit`.

### What changes them

- **Curtail** (the [Battery mode](#batterymode) card) sets **Grid Export Limit** to 0, and puts it back to 0 if you raise it while Curtail is on. Turning Curtail off sets it to 18.2 kW.
- **A mode change** sets **Max Charge Limit** and **PV Max Limit**. **Sell Solar** and **House Party** cut **Max Charge Limit** to 0.1 kW and put **PV Max Limit** at 20 kW. **Drain** puts **PV Max Limit** at 0. Every other mode puts **Max Charge Limit** back to the plant's rated charging power and **PV Max Limit** at 20 kW.

<a id="amber24hourforecasttable"></a>
## Amber 24-hour forecast table

<!-- guide:summary id="power.amber24hourforecasttable" -->
Every interval of Amber's forecast in one scrolling table: its start time, the Sell price, Amber Advanced's predicted Sell (SS), the Buy price and Amber Advanced's predicted Buy (SS). Each price is coloured by band. The first row, **Now**, has a blue marker and shows what Amber is charging this minute: the current Sell and Buy prices, each beside the prediction for the same interval, so you can see how close Amber Advanced was.
<!-- /guide:summary -->

![The Amber forecast table: a scrolling table with the columns Time, Sell, SS, Buy and SS, a first row, Now, with a blue bar at its left and the current prices, then one row per forecast interval, each price on a coloured background.](../../www/guide-images/power-amber24hourforecasttable.png "wide")

### Reading it

The first row, **Now**, is the live price: **Sell** and **Buy** are `sensor.amber_5min_current_feed_in_price` and `sensor.amber_5min_current_general_price`, and the two **SS** cells are Amber Advanced's prediction for the interval you are in, the same figures as the first forecast row. A dash shows where Amber gives no current price (the row stays while either one has a number). Without a current price from either sensor the row is left out and the blue marker goes on the first forecast row.

Below it, the **Time** column is the start of each interval in Home Assistant's time zone, as "Tue 14:30". Prices are in c with two decimals. **Sell** is shown as what you earn: positive earns, negative means you pay to export. **Buy** is the buy price. **SS** is Amber Advanced's predicted price for that interval, and "—" where Amber gives none.

The colours use the same bands as the [price grid](#amber5minpricegrid), judged on the price shown. A Sell of exactly 0c is dark red here but orange on the grid and the [House](#house) card. The header stays put while the rows scroll.

The table has a row for each interval in `sensor.amber_billing_interval_forecasts_feed_in_price`, with the buy price matched from `sensor.amber_billing_interval_forecasts_general_price` by interval. Without forecasts it says "Missing Amber forecast data" and names both sensors. If Home Assistant has no time zone set, it says so and points to **Settings → System → General**. Tapping the card does nothing.

The **Now** row stays under the header while the forecast rows scroll beneath it. When the prices update, the table keeps the place you scrolled to.

<a id="amber24hourforecasttable-options"></a>
### Card options

In the dashboard editor:

| Option | Choices | Starts on |
|---|---|---|
| **Height (px, or auto for no scrollbar)** | The table's tallest size in px, 80 or more; the rest scrolls. `auto` shows the whole table with no scrollbar | 550 |
| **Show** | **Every interval**, or **Next 1 hour** up to **Next 12 hours**: only the intervals starting within that time. The **Now** row always shows | **Every interval** |
| **Start at** | **Top**, or **After the 5-min price card**: the table opens scrolled so the first interval the [price grid](#amber5minpricegrid) doesn't show sits right under **Now**. It does this only while the price grid is on the same view, and not with a height of `auto`. After you scroll by hand it stays where you put it for a minute, then glides back | **Top** |

In YAML they are `height: 300` (or `height: auto`), `hours: 3` and `start_at: after_price_grid`.

<a id="gauges"></a>
## Gauges

<!-- guide:summary id="power.gauges" -->
Four half gauges: battery level (SOC), battery power, grid power and home power, each with a line under it. The colours show whether a reading is comfortable (green), worth a look (orange) or extreme (dark red).
<!-- /guide:summary -->

![The Gauges card: four half-circle gauges in two rows, SOC and battery power on top, grid and home below, each with a needle and a line of text under it.](../../www/guide-images/power-gauges.png)

### Each gauge

| Gauge | Scale | Colours | Line under it |
|---|---|---|---|
| **SOC** | 0 to 100% | dark red below 15%, orange 15% to 55%, green above | The battery's kWh, then in brackets Solcast's cautious (10%) estimate of the solar still to come today, as "(+x kWh)". |
| **In Battery Out** | −10 to 15 kW | dark red below −4, orange −4 to 0, green above 0 | **Current Solar** in kW. |
| **Grid** | −15 to 15 kW | green within 1 kW of zero, orange 1 to 2 kW out, dark red beyond 2 kW | The feed-in price, **Est** or **Act**, then the buy price, in dollars. |
| **Home** | 0 to 15 kW | green below 3 kW, orange 3 to 6, dark red above 6 | **Avg 30m** in kW, with a lightning bolt while the engine is on the needy curve for high consumption. |

**Grid** reads Battman's grid power: positive is importing and negative is exporting, and anything under 50 W is 0. **Est** shows while the current price is an estimate and **Act** once Amber's actual price is in. The average on **Home** is the 30-minute average that [House power above](settings.md#needy) uses.

A value Battman doesn't have shows as "—". The gauges are drawn by the `modern-circular-gauge` card, a separate card that Battman needs installed.

<a id="nemmix"></a>
## NEM mix

<!-- guide:summary id="power.nemmix" -->
Two pie charts (or stacked bars) of your region's electricity from the National Electricity Market: where it's generated and where it goes, in MW. The figures come from the OpenNEM integration, which Battman finds by itself. Without it the card is empty and says so.
<!-- /guide:summary -->

![The NEM mix card: two pie charts, SA Generation Mix and SA Demand Mix, each with coloured slices and a legend.](../../www/guide-images/power-nemmix.png)

### Reading it

**SA Generation Mix** has **Wind**, **Solar (S)** (rooftop), **Solar (L)** (utility), **Imports**, **Battery**, **Gas** (all four gas types together) and **Distillate**. **SA Demand Mix** has **Consumers**, **Solar (S)**, **Exports** and **Battery Charging**. Slices are sorted largest first, and a slice under 4% has no label and isn't in the legend. The middle of each pie shows the total in MW. The legend gives each slice's name and %.

<a id="nemmix-options"></a>
### Card options

In the dashboard editor:

| Option | Choices | Starts on |
|---|---|---|
| **Show** | **Generation and demand**, **Generation only** (just SA Generation Mix) or **Demand only** (just SA Demand Mix) | **Generation and demand** |
| **Chart** | **Pies**, or **Bars**: each mix as one stacked bar, largest block first, with the total in MW above it | **Pies** |
| **Density** | **Spaced**, **Tight** or **Compact**: how much room the charts take | **Spaced** |

In **Bars**, a block of 4% or more shows its % inside it when the % fits, and the legend under the bar names every block, small ones too.

**Tight** and **Compact** take less height. The title and the total in MW share one line, the bars are thinner, and the pies are thick rings with no labels around them. The legend names every slice, and each % is shown once: inside its slice or block when it fits there, otherwise beside its name in the legend. The % text is dark or light to suit the slice's colour. In **Tight** a pie's legend sits beside it. **Compact** puts both mixes in one card, **SA Mix**: two rings side by side, **Gen** and **Demand** in their middles, or two bars labelled **Gen** and **Demand** with one legend under both. The two mixes always add up to the same total, so the card shows it once. With **Show** on one mix, **Compact** looks like **Tight**.

A choice left on its starting value stays out of the card's YAML; in YAML they are `show: generation` or `show: demand`, `style: bar`, and `density: tight` or `density: compact`.

### Pointing and pressing

- **Pointing** at a slice or block shows its name, MW and %, and highlights it in the legend. Pointing at a legend row highlights its slice.
- **Pressing** a slice, block or legend row opens that sensor's details. **Gas** opens the first of its four sensors.
- While the mouse is over a chart, or for 10 seconds after you touch it, the chart stops updating so it holds still while you read it. A ⏸ at its top right means newer figures are waiting.

### When it's empty

- **OpenNEM isn't installed:** "NEM mix needs the OpenNEM integration: install it from the Marketplace and add it for your region (Settings → Repairs has the steps)." See [Battman's NEM mix card needs OpenNEM](../help/repairs.md#opennem-missing).
- **Several regions:** Battman can't tell which to read until you pick one. See [Pick your OpenNEM region](../help/repairs.md#opennem-choose).
- **OpenNEM has no figures:** if its sensor is unavailable, a line above the pies reads "NEM mix: no value from" and names the sensors, with the reason. A fuel that simply isn't running (OpenNEM leaves it out) counts as 0 and doesn't trigger this.

<a id="heading-picture"></a>
## Heading picture

The picture at the top of the view is a `custom:battman-image` card: the Battman strip on screens 768 px wide or more, the wordmark on narrower ones. The heading on the [Finances](finances.md) view is one too. Its editor shows a preview, then the options, then where your own images go: `config/battman/images/` (png, jpg, webp or gif). Reopen the editor to see new ones.

<a id="heading-picture-options"></a>
### Card options

| Option | What it does | Starts on |
|---|---|---|
| **Image** | The picture, from Battman's images and yours. Yours say "(yours)", or "(yours, replaces Battman's)" when they have the same name as one of Battman's. | |
| **Fit** | **Contain (whole image)**, **Cover (fill, crop edges)**, **Stretch (fill, reshape)**, **Actual size** or **Shrink only (if too big)**. | **Contain (whole image)** |
| **Position** | Where the image sits in the card: **Centre**, **Top**, **Bottom**, **Left**, **Right**, **Top left**, **Top right**, **Bottom left** or **Bottom right**. | **Centre** |
| **Height** | **Auto (image's shape)**, **Fill (sections view)**, or **Fixed (px)** with **Height (px)** from 20 to 2000. | **Auto (image's shape)** |
| **Background** | **Card background**, **None (transparent)**, or **Colour** with **Colour (e.g. #1e1e2e or var(--battman-blue))**. | **Card background** |
| **Padding (px)** | Space around the image, 0 to 200. | 0 |
| **Image corner rounding (px)** | 0 to 200. | 0 |
| **Card border and shadow** | The card's frame. | on |
| **Mirror left to right** | Flips the image. | off |
| **Description (for screen readers)** | The image's alt text. | the image's name |
| **Theme (battman, a theme name, or empty)** | A theme for this card alone. **battman** is the [Dashboard theme](settings.md#dashboard); empty takes the view's theme. | empty |
| **On narrow screens (under 768 px, e.g. phones)** | A fold-out with **Image**, **Fit**, **Position**, **Background**, the colour, **Card border and shadow**, **Mirror left to right**, both px settings and **Description (for screen readers)**, used on narrow screens. An empty field keeps the value above. | all empty |
| **In dark mode** | The same fold-out, used while Home Assistant is in dark mode. On a narrow screen in dark mode, **On narrow screens** wins. | all empty |

A setting the card can't use, such as an image that doesn't exist, shows as a problem on the card. Settings left on their starting values stay out of the card's YAML.
