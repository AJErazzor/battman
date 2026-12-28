// Battery time (battman-lib.js): run with TZ set to the device's zone; Home Assistant's is always Adelaide here.
// Prints JSON: what each function gives at chosen moments, so every device zone can be compared.
// usage: TZ=Australia/Perth node battery_time_check.js <www dir>
const fs = require("fs"), path = require("path");
const RealDate = Date;
let now = 0;
globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } };
globalThis.window = globalThis;
let config = { time_zone: "Australia/Adelaide" };
globalThis.document = { querySelector: () => ({ hass: { config } }) };
(0, eval)(fs.readFileSync(path.join(process.argv[2], "battman-lib.js"), "utf8"));
const L = window.BattmanLib;
const next = (from, at) => { now = RealDate.parse(from); const r = L.nextAt(at); return [new RealDate(now + r.sec * 1000).toISOString(), r.roll]; };
const out = {
  // 8pm Adelaide (+10:30), for 9pm: an hour away, tonight
  tonight: next("2026-12-28T20:00:00+10:30", "21:00"),
  tomorrow: next("2026-12-28T21:30:00+10:30", "21:00"),
  yearEnd: next("2026-12-31T21:30:00+10:30", "06:00"),
  // clocks go forward on 4 October 2026 (2:00 becomes 3:00) and back on 5 April 2026 (3:00 becomes 2:00)
  overForward: next("2026-10-03T22:00:00+09:30", "06:00"),
  skipped: next("2026-10-03T22:00:00+09:30", "02:30"),
  overBack: next("2026-04-04T22:00:00+10:30", "06:00"),
  twice: next("2026-04-04T22:00:00+10:30", "02:30"),
  clock: L.clk(new RealDate("2026-12-28T10:30:00Z")),
  midnight: L.clk(new RealDate("2026-12-28T13:30:00Z")),
  zoned: L.zoned(RealDate.parse("2026-12-31T13:30:05Z")),
  // the date a moment falls on, that date's midnight, and the hour a moment falls in, each quarter hour of three days
  date: L.dateOf(RealDate.parse("2026-12-31T13:30:00Z")),
  dates: [["2026-12-28", 0, 0], ["2026-12-31", 1, 0], ["2026-10-04", 1, 0], ["2026-04-05", 0, 5]].map((a) => new RealDate(L.dateMs(...a)).toISOString()),
  hourOf: ["2026-12-28T00:00:00Z", "2026-10-03T00:00:00Z", "2026-04-04T00:00:00Z"].every((from) =>
    Array.from({ length: 192 }, (_, i) => RealDate.parse(from) + i * 900000 + 1).every((t) => L.hourOf(t) === L.zoned(t).hour)),
  dayStarts: ["2026-12-28T05:00:00Z", "2026-10-04T05:00:00Z", "2026-04-05T05:00:00Z"].map((t) => new RealDate(L.dayStartMs(RealDate.parse(t))).toISOString()),
};
config = {};
try { L.nextAt("21:00"); out.noZone = "no error"; } catch (e) { out.noZone = e.message; }
process.stdout.write(JSON.stringify(out));
