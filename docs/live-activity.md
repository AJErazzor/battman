# Battman Live Activity

Shows your battery on your phone's lock screen (iPhone Live Activity via the Home
Assistant Companion app): feed-in price, buy price, today's net $, battery SOC as
the progress bar, the battery mode as the icon and the mode's theme colour as the
bar colour.

## What Battman sets up for you

Nothing to build by hand. On first start Battman creates, from its own blueprints:

| Made by Battman | What it does |
|---|---|
| `script.battman_live_activity_push` | Sends or clears the Live Activity on the chosen phone |
| `automation.battman_live_activity_on_off` | Push when the switch turns on, clear when off, restart every 7 h (iOS ends them after ~8 h) |
| `automation.battman_live_activity_updates` | One push each time the new 5-minute prices land (`binary_sensor.battman_estimated_price` goes off), 10 s later so an engine mode change goes in the same push; also a push when the battery mode changes. SOC rides along. About 12 pushes an hour |
| `automation.battman_live_activity_follow` | Flip the switch from another entity (e.g. a car's ignition), if you set one; after Home Assistant starts, turn it off if the entity is in its hide state |

The feed-in spike alert is not part of the Live Activity: it is its own automation (`battman_spike_alert`, see [notifications.md](notifications.md)) and works whether or not the Live Activity is showing.

They read their settings from Battman's settings sensor (`sensor.battman_parameters`), like every
other Battman setting. You set them on the Battman dashboard under **Settings → Notifications**. It goes to the shared notify target (see
[docs/notifications.md](notifications.md)):

| Setting | Where | Default |
|---|---|---|
| Enabled | `liveActivityEnabled`: off, and nothing can start it (car follow, switch, dashboard) and a running one is cleared | on |
| Showing now | `switch.battman_live_activity` (a template switch: its state is `liveActivity`) | off |
| Follow entity | `liveActivityFollow` (blank = don't follow; picked with Home Assistant's entity picker) | blank |
| Show / hide states | `liveActivityFollowOn` / `liveActivityFollowOff` (chosen from the entity's own states, or ones it has reported lately) | `ON` / `OFF` |
| Hide after | `liveActivityFollowDelay` (minutes, 0–60) | 2 |

Before v0.26.0 these were separate Battman
entities; updating carries their values over. Before v0.34.0 the phone was its own setting
(`liveActivityPhone`); it is now the shared notify target.

## Push limit and the car safety check

The Companion app's push service allows about 500 notifications per phone per day
(it resets at midnight UTC), and once it's used up **every** notification to that phone
is refused, not just the Live Activity. So the Live Activity pushes on the price tick, not on
every SOC change: about 300 a day even if it were left on all day.

With a follow entity set, two safety checks stop it running when it shouldn't:

- **On each price tick**: if the entity has been in its hide state for the hide delay,
  and got there after the Live Activity was turned on, the switch is turned off instead
  of pushing. One you turn on by hand while the car is parked keeps going.
- **After Home Assistant starts**: once the hide delay has passed, the switch is turned off
  if the entity is in its hide state. A car turned off while Home Assistant was restarting
  is otherwise never seen as a change.

With the notify target on **Off** nothing is sent, so a new install is harmless until you pick one.

## Yours to edit; getting Battman's version back

- They're normal automations and a script (in `automations.yaml` / `scripts.yaml`).
  Edit them if you like: Battman never overwrites one that exists.
- **Create automations** (button on the Battman device, or the action
  `battman.create_automations`) creates any that are **missing**. To reset one to
  Battman's version: delete it, then press the button.
- Because they're made from Battman's blueprints, fixes in a Battman release reach them
  automatically (Battman updates the blueprints and reloads). If you **take control** of
  one, it stops following the blueprint.
- If HA can't load them (e.g. `automation: !include automations.yaml` was removed from
  configuration.yaml), a Repair says so.

Nothing is made up: a value that isn't available shows as "—", an unknown battery
mode shows a red "?" icon, and with no dashboard theme picked the bar is grey
(`sensor.battman_theme_mode_colours` says why in its `problem` attribute).

## Swapping over from the old automations

1. Update Battman and restart. Check Settings → Automations: the three
   "Battman Live Activity" automations and the script are there.
2. Battman dashboard → **Settings → Notifications**: pick the notify target, set Follow to your
   car's ignition sensor (`ON` / `OFF`, 2 min).
3. **Disable** (don't delete) the old ones: *Battery Live Activity – car, start, stop,
   update, keep-alive, FIT spike alert* and the script *Battery Live Activity – push*.
4. Pick a theme on the Battman dashboard (Settings → Dashboard options), or the bar is grey.
   This works on a dashboard you've taken control of too.
5. Flip the Live Activity switch on and off, and drive somewhere.
6. When you're happy: delete the old automations and script. Before deleting the helpers
   `input_boolean.battery_live_activity` and `input_text.theme_mode_colours`, open each one →
   ⋮ → **Related** to make sure nothing else uses them.

The tap-through opens `/battman`; change "Open when tapped" in the push script if you
want somewhere else.
