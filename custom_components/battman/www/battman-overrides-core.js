// Battman Overrides, the part the Overrides card and the Theme studio share: the five overrides (one list),
// and the OVERRIDES strip and the override rows drawn from them. Pure functions of the settings (the parameters
// sensor's attributes) and the states, so the same code draws the card and the studio's preview.
//
//   stripHtml(attrs, states, E)       the 52px strip: No reset chip, armed scene, Plughole, Net Target readout
//   rowHtml(override, attrs, states, E)   one 60px row (SOC, price, cost, preset name, lock)
//   E = the entity names: { soc, capacity, sellTotal, buyTotal }
//   readbackHtml(override, soc, price, attrs)   the plain-words line under the edit popup's SOC / price boxes
//                                     (attrs = the other overrides' settings, for the lines where they interact)
//   netReadbackHtml(side, target, timerSeconds, attrs)   the same for the Net Target
//   noTimerText(override, settings, attrs)   when it ends with no timer, for the line under the timer boxes
//   needTimer(settings, attrs, timerRunning) and askTimerHtml(…)   the "No timer set" question

import { esc } from "./battman-card-base.js";

// One entry per override. Colours come from the hue name: --battman-<hue>, -border, -wash, -border-soft, -soft-bg.
export const OVERRIDES = [
  { id: "sell", name: "Sell Override", helpSoc: "Fixed battery level to sell down to, overriding the normal time-based curve. Setting 100% means no selling at all.", helpPrice: "Minimum sell price — energy only sold if price is above this value.", label: "SELL<br>OVERRIDE", hue: "green", soc: "sellOverrideSOC", price: "sellOverridePrice",
    reset: "sellOverrideAllowReset", pin: "sellOverridePinned", dir: "down", money: "EARN", specialAt: 100, specialDesc: "NO SELLING",
    socLabel: "Down to %", priceLabel: "At or above ¢" },
  { id: "sellsolar", name: "Sell Solar", helpSoc: "Battery level threshold for solar selling, overriding the normal time-based curve.", helpPrice: "Minimum sell price — solar only sold if price is above this value. Leave it blank to sell at any price, even negative.", label: "SELL<br>SOLAR", hue: "orange", soc: "sellSolarSOC", price: "sellSolarPrice",
    reset: "sellSolarAllowReset", pin: "sellSolarPinned", dir: "down", money: "EARN", specialAt: 0, specialDesc: "",
    socLabel: "Down to %", priceLabel: "Above ¢" },
  { id: "buy", name: "Buy Override", helpSoc: "Fixed battery level to buy up to, overriding the normal time-based curve.", helpPrice: "Maximum buy price — energy only bought if price is below this value.", label: "BUY<br>OVERRIDE", hue: "yellow", soc: "buyOverrideSOC", price: "buyOverridePrice",
    reset: "buyOverrideAllowReset", pin: "buyOverridePinned", dir: "up", money: "COST", specialAt: 0, specialDesc: "", allowNegative: true,
    socLabel: "Up to %", priceLabel: "At or below ¢" },
  { id: "any", name: "Buy Anytime", helpSoc: "Target battery level to charge up to at any time, ignoring the time-based curve.", helpPrice: "Maximum buy price — energy only bought if price is at or below this value. Needs both SOC and price, and never buys during peak tariff.", label: "BUY<br>ANYTIME", hue: "purple", soc: "buyAnytimeSOC", price: "buyAnytimePrice",
    reset: "buyAnytimeAllowReset", pin: "buyAnytimePinned", dir: "up", money: "COST", specialAt: 0, specialDesc: "",
    socLabel: "Up to %", priceLabel: "At or below ¢" },
  { id: "drain", name: "Drain Battery", helpSoc: "Fixed battery level to drain down to — the house runs off the battery with solar off until this level, then the override clears.", helpPrice: "Only drain while the buy price is below this value. Needed: without a price, Drain does nothing.", label: "DRAIN<br>BATTERY", hue: "red", soc: "drainBatterySOC", price: "drainBatteryPrice",
    reset: "drainBatteryAllowReset", pin: "drainBatteryPinned", dir: "down", money: "", specialAt: 100, specialDesc: "NO DRAINING",
    socLabel: "Down to %", priceLabel: "Buy below ¢" },
];
export const colours = (o) => {
  const v = `var(--battman-${o.hue}`;
  return { c: `${v})`, dim: `${v}-border)`, wash: `${v}-wash)`, washBorder: `${v}-border-soft)`, bg: `${v}-soft-bg)` };
};

export const num = (v) => parseFloat(v) || 0;
export const isTrue = (v) => v === true || v === "true";
export const isFalse = (v) => v === false || v === "false";
export const pad2 = (n) => ("0" + n).slice(-2);
export const money = (v) => {
  if (isNaN(v)) return "—";
  const n = Math.abs(v) < 0.005 ? 0 : v;
  return (n < 0 ? "−" : "") + "$" + Math.abs(n).toFixed(2);
};
export const isOn = (o, a) => {
  const soc = num(a[o.soc]), price = num(a[o.price]);
  return soc > 0 || price > 0 || (!!o.allowNegative && price < 0);
};

// ── Plughole (keep draining at negative prices) ──────────────────────────────────────────────
// The switch's words, also used by the hold preview.
export const PLUG_TEXT = "Keep draining at negative prices";
// Can Plughole do anything? The engine only drains with a buy price set, and a Drain SOC of 100 means no draining.
// It also needs a negative Buy Override price to wait for: without one the engine charges at any negative price.
// The strip's chip and the Drain row's border both use this, so they always agree.
export const plugReady = (a) => isTrue(a.drainBatteryPlughole)
  && num(a.drainBatteryPrice) > 0
  && num(a.drainBatterySOC) < 100
  && num(a.buyOverridePrice) < 0;

// ── presets: one override's saved values ─────────────────────────────────────────────────────
// What gets saved for an override. Drain also keeps its Plughole switch.
export const presetValue = (o, soc, price, locked, plug) => {
  const x = { soc, price, allowReset: !locked };
  if (o.id === "drain") x.plughole = !!plug;
  return x;
};
// The settings to send when a saved value is applied. A Drain preset with no Plughole value (saved before presets
// kept it) turns Plughole off, so a preset always gives the same result.
export const presetAttrs = (o, x = {}) => {
  const d = { [o.soc]: num(x.soc), [o.price]: num(x.price), [o.reset]: !isFalse(x.allowReset) };
  if (o.id === "drain") d.drainBatteryPlughole = isTrue(x.plughole);
  return d;
};
// Is this saved value exactly what the override is set to now?
const presetMatches = (o, x, a) => num(x.soc) === num(a[o.soc])
  && num(x.price) === num(a[o.price])
  && isFalse(x.allowReset) === isFalse(a[o.reset])
  && (o.id !== "drain" || isTrue(x.plughole) === isTrue(a.drainBatteryPlughole));

// What a saved preset (a scene or a single-override chip) does, as rows for the press-and-hold preview:
// [{ c: colour, n: name, v: value }]. One row per override, the Net Target, Overnight (scenes that can be armed:
// they have a net target and more than one part), No reset, and how long it runs. Plain words, no markup.
const fmtC = (v) => (Math.round(v * 100) / 100).toString() + "¢";
const fmtDur = (sec) => {
  const m = Math.round(sec / 60);
  if (m < 60) return m + " min";
  const h = Math.round(m / 6) / 10;
  return h + (h === 1 ? " hour" : " hours");
};
export function presetRows(p, armed) {
  const v = (p && p.values) || {};
  const rows = [];
  let noReset = false;
  OVERRIDES.forEach((o) => {
    const x = v[o.id];
    if (!x) return;
    const soc = num(x.soc), price = num(x.price);
    if (x.allowReset === false) noReset = true;
    let val;
    if (o.specialAt > 0 && soc === o.specialAt && price === 0) val = o.specialDesc.charAt(0) + o.specialDesc.slice(1).toLowerCase();
    else {
      const parts = [soc > 0 ? (o.dir === "down" ? "down to " : "up to ") + soc.toFixed(0) + "%" : "any SOC"];
      if (price !== 0) parts.push((o.dir === "down" && o.money === "EARN" ? "min " : "max ") + fmtC(price));
      val = parts.join(" · ");
    }
    rows.push({ c: colours(o).c, n: o.name, v: val });
    if (o.id === "drain" && isTrue(x.plughole)) rows.push({ c: colours(o).c, n: "Plughole", v: PLUG_TEXT });
  });
  const net = v.net;
  if (net) {
    const pr = num(net.price), be = pr !== 0 && Math.abs(pr) < 0.005, buy = net.side === "buy";
    rows.push({ c: "var(--battman-teal)", n: "Net Target",
      v: buy ? (be ? "Buy budget: break even" : "Buy budget " + money(pr)) : (be ? "Sell to break even" : "Sell target " + money(pr)) });
    if (Object.keys(v).length > 1) rows.push({ c: "var(--battman-blue)", n: "Overnight ☾", v: armed ? "armed: starts 00:01 tonight" : "starts 00:01 when armed" });
  }
  if (noReset) rows.push({ c: "var(--battman-amber)", n: "No reset", v: "stays until you clear it" });
  let run = p && p.timer_at ? "until " + p.timer_at : (p && num(p.timer) > 0 ? fmtDur(num(p.timer)) : "");
  if (net) run = run ? run + " or target met" : "until target met";
  rows.push({ c: "var(--battman-text-muted)", n: "Runs", v: run || "no timer" });
  return rows;
}

// The Net Target state: today's net (sell total - buy total - daily network charge), the target set
// (sell or buy), what is left to reach it, and a "met" time that stays until midnight.
export function netState(a, states, E) {
  const day = (id) => {
    const s = states[id];
    return s && s.attributes ? parseFloat(s.attributes.day) : NaN;   // a missing total is unknown, not $0
  };
  const net = day(E.sellTotal) - day(E.buyTotal) - num(a.dailyNetworkCharge);
  const ts = num(a.netTargetSellPrice), tb = num(a.netTargetBuyPrice);
  const met = (v) => {
    if (!v || typeof v !== "string" || v.indexOf("|") < 0) return null;
    const p = v.split("|"), t = new Date(p[0].trim().replace(/\.\d+/, ""));
    if (isNaN(t.getTime())) return null;
    // met today, by the battery's day (battman-lib.js: battery time)
    const L = window.BattmanLib;
    if (L.dayStartMs(t) !== L.dayStartMs(Date.now())) return null;
    return { t, v: parseFloat(p[1]) || 0 };
  };
  const mode = ts !== 0 ? "sell" : (tb !== 0 ? "buy" : "");
  const target = mode === "sell" ? ts : tb;
  const sm = met(a.netTargetSellMet), bm = met(a.netTargetBuyMet);
  let metK = "";
  if (!mode) {
    if (sm && (!bm || sm.t >= bm.t)) metK = "sell";
    else if (bm) metK = "buy";
  }
  let rem = mode === "sell" ? target - net : (mode === "buy" ? net - target : 0);
  if (rem < 0) rem = 0;
  return { net, mode, target, be: mode !== "" && Math.abs(target) < 0.005, rem, met: metK,
    metAt: metK === "sell" ? sm.t : (metK === "buy" ? bm.t : null), active: mode !== "" || metK !== "" };
}

const LOCK = "M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z";
export const lockSvg = (px, block) => `<svg viewBox="0 0 24 24" style="width:${px}px;height:${px}px;fill:var(--battman-amber);flex:none${block ? ";display:block" : ""}"><path d="${LOCK}"/></svg>`;

// ── the 52px OVERRIDES strip ─────────────────────────────────────────────────────────────────
export function stripHtml(a, states, E) {
  const NS = netState(a, states, E);
  let anyOn = false, noSell = false, warn = false, warnDots = "";
  OVERRIDES.forEach((o) => {
    const soc = num(a[o.soc]);
    const on = isOn(o, a);
    if (on) anyOn = true;
    if (o.specialAt > 0 && soc === o.specialAt) noSell = true;
    if (on && isFalse(a[o.reset])) {
      warn = true;
      const c = colours(o).c;
      warnDots += `<div style="width:7px;height:7px;border-radius:50%;background:${c};box-shadow:0 0 6px ${c}"></div>`;
    }
  });
  const label = noSell ? "OVERRIDES · NO SELL" : "OVERRIDES";
  const lcolor = noSell ? "var(--battman-green)" : (anyOn ? "var(--battman-text-bright)" : "var(--battman-text-muted)");

  const lockChip = (warn && !NS.active)
    ? `<div style="display:flex;align-items:center;gap:7px;flex:none">${lockSvg(13)}`
      + `<span style="font-size:10px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;color:var(--battman-amber);white-space:nowrap">No reset</span>`
      + `<div style="display:flex;gap:5px;align-items:center">${warnDots}</div></div>`
    : "";

  const armName = String(a.armedScene || "").trim();
  const armChip = armName
    ? `<div title="Runs at 00:01" style="display:flex;align-items:center;gap:5px;height:24px;padding:0 8px;border-radius:12px;flex:0 1 auto;min-width:0;background:var(--battman-blue-soft-bg);border:1px solid var(--battman-blue-border-strong)">`
      + `<svg viewBox="0 0 24 24" class="moon" style="width:12px;height:12px;fill:var(--battman-blue);flex:none"><path d="M12.3 2a9.9 9.9 0 0 0 0 20 10 10 0 0 0 8.7-5.1A8 8 0 0 1 12.3 2z"/></svg>`
      + `<span style="font-size:10px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;color:var(--battman-blue);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0">${esc(armName)}</span>`
      + `<span style="font-size:10px;font-weight:800;color:var(--battman-blue);flex:none">00:01</span></div>`
    : "";

  const plugChip = plugReady(a)
    ? `<div style="display:flex;align-items:center;gap:4px;height:24px;padding:0 8px;border-radius:12px;flex:none;background:var(--battman-red-soft-bg);border:1px solid var(--battman-red)">`
      + `<span style="font-size:10px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;color:var(--battman-red);white-space:nowrap">Plughole</span></div>`
    : "";

  let netRight = "";
  if (NS.active) {
    const TC = "var(--battman-teal)";
    const t1 = `font-size:12px;font-weight:800;letter-spacing:0.04em;color:${TC};white-space:nowrap`;
    const t2 = `font-size:12px;font-weight:700;opacity:0.9;color:${TC};white-space:nowrap`;
    const big = (lbl, v) =>
      `<div style="display:flex;flex-direction:column;align-items:flex-end;flex:none">`
      + `<span style="font-size:8px;font-weight:800;letter-spacing:0.1em;color:${TC};opacity:0.6;white-space:nowrap">${lbl}</span>`
      + `<span style="font-size:22px;font-weight:900;color:${TC};line-height:1;white-space:nowrap">${v}</span></div>`;
    const word = NS.mode === "sell" ? " to make" : " to spend";
    if (NS.mode && NS.be) {
      netRight = `<div style="text-align:right;line-height:1.25;flex:none"><div style="${t1}">BREAK EVEN</div><div style="${t2}">${money(NS.rem)}${word}</div></div>`;
    } else if (NS.mode) {
      netRight = `<div style="display:flex;align-items:center;gap:12px;flex:none"><span style="${t2}">${money(NS.rem)}${word}</span>${big(NS.mode === "sell" ? "SELL TARGET" : "BUY BUDGET", money(NS.target))}</div>`;
    } else {
      const at = NS.metAt ? " " + window.BattmanLib.clk(NS.metAt) : "";
      netRight = `<div style="display:flex;align-items:center;gap:12px;flex:none"><span style="${t1}">${NS.met === "sell" ? "TARGET MET" : "BUDGET REACHED"}${at}</span>${big("NET TODAY", money(NS.net))}</div>`;
    }
  }

  const bg = NS.met
    ? "linear-gradient(var(--battman-teal-soft-bg),var(--battman-teal-soft-bg)),var(--battman-surface-card)"
    : "var(--battman-surface-card)";
  let border;
  if (NS.active) border = "1px solid var(--battman-teal-border)";
  else if (OVERRIDES.some((o) => (num(a[o.soc]) > 0 || num(a[o.price]) > 0) && isFalse(a[o.reset]))) border = "1px solid var(--battman-amber-border-soft)";
  else border = armName ? "1px solid var(--battman-blue-border)" : "1px solid var(--battman-border-neutral-soft)";

  return `<div class="strip" style="background:${bg};border:${border}">`
    + `<div class="strip-in"><div style="display:flex;align-items:center;gap:10px;min-width:0">`
    + `<div style="font-size:11px;font-weight:800;letter-spacing:0.14em;color:${lcolor};white-space:nowrap;flex:none">${label}</div>${armChip}${plugChip}</div>`
    + `${lockChip}${netRight}</div></div>`;
}

// ── read-back: what the typed SOC / price will make the engine do ────────────────────────────
// Plain dim text under the edit boxes (tap popup and control centre). The wording follows the engine's
// own checks (battman_engine_decide.yaml, sellReason / buyReason), including the combinations it ignores:
// those get an amber line saying what to fill in. Key values are bold in the override's colour.

// The style of the read-back line: same look as the popup's other plain hint lines, left-aligned with the
// section headings; text-wrap:pretty stops a lone word dangling on a second line.
export const READBACK_STYLE = "font-size:12px;font-weight:600;line-height:1.35;text-align:left;text-wrap:pretty;"
  + "color:var(--battman-text-dim);margin:-2px 0 10px";

// Buy Override with a negative price buys at any SOC, so its SOC box is locked (and saved as 0)
export const socLocked = (o, price) => !!o.allowNegative && price < 0;

// soc, price = the numbers typed (0 = blank). a = the parameters sensor's attributes: Buy Override reads
// Drain + Plughole, Buy Anytime reads Buy Override (the engine checks those first).
// A mode's name by Settings → Mode names (technicalModeNames on the parameters attributes `a`):
// the engine's name when Technical, otherwise the friendly one.
const modeName = (engine, friendly, a) => (a && a.technicalModeNames === true ? engine : friendly);

export function readbackHtml(o, soc, price, a = {}) {
  const K = colours(o);
  const b = (t) => `<b style="color:${K.c}">${t}</b>`;
  const warn = (t) => `<b style="color:var(--battman-amber)">${t}</b>`;
  const S = soc.toFixed(0) + "%";
  const priceText = (v) => (v < 0 ? "−" : "") + parseFloat(Math.abs(v).toFixed(2)) + "¢";
  const P = priceText(price);
  const hasS = soc > 0;
  const hasP = price > 0;

  // a negative price only means something on Buy Override
  if (price < 0 && !o.allowNegative) return warn("The price can't be negative here.");
  if (!hasS && !hasP && price === 0) return "Off. The Curves decide.";

  if (o.id === "sell") {
    if (soc >= 100) return `${b("No selling.")} Spike rules still apply.`;
    if (hasS && hasP) return `Sells while battery is ${b("above " + S)} &amp; sell price ${b(P + " or more")}.`;
    if (hasP) return `Sells down to ${b("SOC Curve")} when sell price is ${b(P + " or more")}.`;
    return `Sells while battery is ${b("above " + S)} &amp; sell price hits ${b("Price Curve")}.`;
  }

  if (o.id === "sellsolar") {
    // the engine sells solar only while battery is ABOVE the %, so 100% never sells
    if (soc >= 100) return b("No solar selling.");
    if (hasS && hasP) return `Sells solar while battery is ${b("above " + S)} &amp; price ${b("above " + P)}.`;
    if (hasS) return `Sells solar while battery is ${b("above " + S)} at ${b("any price, even negative")}.`;
    return warn("Won't sell solar without a Down to %. Enter one, e.g. 60.");
  }

  if (o.id === "buy") {
    if (price < 0) {
      // between this price and 0 the engine runs House Party (solar off, no charging);
      // with Drain + Plughole set, Drain takes those prices first until it reaches its own SOC
      const plug = isTrue(a.drainBatteryPlughole) && num(a.drainBatteryPrice) > 0;
      // House Party in the names Settings → Mode names asks for (Float Solar Off when Technical)
      const party = modeName("Float Solar Off", "House Party", a);
      const other = plug ? ` Other negatives: Drain (Plughole), then ${party}.` : ` Other negatives: ${party}.`;
      return `Buys whenever buy price is ${b(P + " or less")}, at any SOC.${other}`;
    }
    // a positive (or no) price still lets the engine charge on any negative buy price (HOOOOVER), whatever the SOC
    const neg = " Always buys negative.";
    if (hasS && hasP) return `Buys while battery is ${b("up to " + S)} &amp; buy price is ${b(P + " or less")}.${neg}`;
    if (hasP) return `Buys up to ${b("SOC Curve")} when buy price is ${b(P + " or less")}.${neg}`;
    return `Buys up to ${b(S)} when buy price hits ${b("Price Curve")}.${neg}`;
  }

  if (o.id === "any") {
    if (!hasS) return warn("Won't buy without an Up to %. Enter one, e.g. 80.");
    if (!hasP) return warn("Won't buy without a price. Enter one, e.g. 8.");
    // a setting, not a live readout: no cost / kWh (they change with the SOC every minute)
    // any Buy Override is checked first in the engine, so Buy Anytime never fires while one is on
    const blocked = num(a.buyOverrideSOC) > 0 || num(a.buyOverridePrice) !== 0;
    const line = `Buys while battery is ${b("below " + S)} &amp; buy price is ${b(P + " or less")}. Not during peak.`;
    return blocked ? line + " " + warn("Ignored while Buy Override is on.") : line;
  }

  if (o.id === "drain") {
    if (soc >= 100) return b("No draining.");
    if (!hasP) return warn("Won't drain without a buy price. Enter one, e.g. 8.");
    const line = `${hasS ? "Drains above " + b(S) : "Drains to " + b("SOC Curve")} when buy is ${b("under " + P)}`;
    // negative prices: only with Plughole on, and only down to the Buy Override's negative price, where buying starts
    const buyAt = num(a.buyOverridePrice);
    if (!isTrue(a.drainBatteryPlughole)) return `${line}, ${b("but not negative")}.`;
    if (buyAt < 0) return `${line}, ${b("even negative")}, to make room to buy at ${b(priceText(buyAt))}.`;
    return `${line}. ${warn("Plughole does nothing without a negative Buy Override.")}`;
  }
  return "";
}

// ── when an override or the Net Target ends ──────────────────────────────────────────────────
// These follow the watchdog's own rules (battman_engine_watchdog.yaml): an override clears at its timer's end; with no
// timer, at its battery level or the daily reset. No reset stops all of that, and No Sell is never cleared.
// "d" below is a set of settings as they're sent to the parameters sensor ({ sellOverrideSOC: 30, … }).

// Does Battman ever clear this override by itself?
const isNoSell = (o, d) => o.id === "sell" && num(d[o.soc]) === 100 && num(d[o.price]) === 0;
const clearsItself = (o, d) => !isFalse(d[o.reset]) && !isNoSell(o, d);

// A time so many seconds from now, in battery time: "4:07pm", "10:00am tomorrow", "6:00am in 2 days"
function whenText(sec) {
  // (sec is rounded to a whole second: the extra half keeps 10:00am from reading 9:59am)
  const L = window.BattmanLib, now = Date.now(), at = now + sec * 1000 + 500, t = L.zoned(at);
  const days = Math.round((L.dayStartMs(at) - L.dayStartMs(now)) / 86400000);
  const day = days === 0 ? "" : (days === 1 ? " tomorrow" : ` in ${days} days`);
  return `${t.hour % 12 || 12}:${pad2(t.minute)}${t.hour < 12 ? "am" : "pm"}${day}`;
}

// Seconds until the daily reset (Settings → Watchdog → Reset overrides at), or 0 when no time is set
function resetSec(a) {
  const m = String(a.watchdogResetOverridesAt || "").match(/T(\d\d:\d\d)/);
  return m ? window.BattmanLib.nextAt(m[1]).sec : 0;
}

// What ends this override when it has no timer, whichever comes first: { level: "50%" or "", time: "10:00am" or "" }
function endsWithoutTimer(o, d, a) {
  const soc = num(d[o.soc]), sec = resetSec(a);
  return { level: soc > 0 ? soc.toFixed(0) + "%" : "", time: sec ? whenText(sec) : "" };
}

// The small line under an override's timer boxes while they're empty
export function noTimerText(o, d, a) {
  if (!isOn(o, d)) return "no timer";
  const e = clearsItself(o, d) ? endsWithoutTimer(o, d, a) : { level: "", time: "" };
  const ends = [e.level, e.time].filter(Boolean).join(" or ");
  return ends ? `no timer · ends at ${ends}` : "no timer · stays until cleared";
}

// The overrides in d that a timer would have ended: the ones "No timer set" asks about. None when the warning is
// off (Settings → Confirmations) or a timer is already running, as that timer will end them.
export const needTimer = (d, a, timerRunning) => (isFalse(a.confirmNoTimer) || timerRunning ? []
  : OVERRIDES.filter((o) => isOn(o, d) && clearsItself(o, d)));

const WARNING = "M13 14h-2V9h2m0 9h-2v-2h2M1 21h22L12 2 1 21z";   // a triangle with an exclamation mark

// The "No timer set" question about those overrides, shown in place of the editor and its title. Its buttons are data-a="asktimer"
// (back to the editor to add one; "Cancel" when there's no editor to go to, as for a scene) and data-a="askset".
export function askTimerHtml(list, d, a, canAdd) {
  const b = (o, t) => `<b style="color:${colours(o).c}">${t}</b>`;
  const names = list.map((o) => b(o, o.name)).join(" &amp; ");
  const many = list.length > 1;
  const ends = list.map((o) => endsWithoutTimer(o, d, a));
  const time = ends[0].time;
  // one override names its level; several can have different ones
  let level = "";
  if (ends.some((e) => e.level)) level = many ? "each reaches its battery level" : `the battery reaches <b>${ends[0].level}</b>`;
  let until = level || (time ? `<b>${time}</b>` : "you clear " + (many ? "them" : "it"));
  if (level && time) until = `${level}, or <b>${time}</b>, whichever is first`;
  const btn = "flex:1;text-align:center;padding:12px 4px;border-radius:7px;font-size:11px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;cursor:pointer";
  // the title line leaves room for the popup's close button, like every other popup's
  return `<div style="font-size:14px;font-weight:800;letter-spacing:0.04em;text-transform:uppercase;color:var(--battman-amber);display:flex;align-items:center;gap:8px;min-height:44px;box-sizing:border-box;padding:0 60px 9px 0;margin-bottom:12px;border-bottom:1px solid var(--battman-amber-border)">`
    + `<svg viewBox="0 0 24 24" style="width:18px;height:18px;flex:none;fill:currentColor"><path d="${WARNING}"/></svg>No timer set</div>`
    + `<div style="font-size:14px;line-height:1.5;color:var(--battman-text-bright);margin-bottom:16px">${names} ${many ? "stay" : "stays"} on until ${until}.</div>`
    + `<div style="display:flex;gap:8px"><div data-a="asktimer" style="${btn};color:var(--battman-blue);border:1px solid var(--battman-blue-border)">${canAdd ? "Add a timer" : "Cancel"}</div>`
    + `<div data-a="askset" style="${btn};background:var(--battman-amber-wash);color:var(--battman-amber);border:1px solid var(--battman-amber-border)">Set anyway</div></div>`;
}

// Net Target read-back. The target does one thing: it clears its own side's overrides when today's net gets there.
// It ends at midnight (the day's net starts again); an override it didn't clear carries on to its own end.
const TARGET_CLEARS = { sell: ["sell", "sellsolar", "drain"], buy: ["buy", "any"] };
// side = "sell" | "buy", v = the target ($), timerSec = the timer's seconds (0 = none), a = the parameters attributes
export function netReadbackHtml(side, v, timerSec, a) {
  if (!v) return "";   // the readout above already says "off"
  const teal = (t) => `<b style="color:var(--battman-teal)">${t}</b>`;
  const warn = (t) => `<b style="color:var(--battman-amber)">${t}</b>`;
  const on = OVERRIDES.filter((o) => TARGET_CLEARS[side].includes(o.id) && isOn(o, a));
  if (!on.length) return warn(`Does nothing yet: no ${side === "sell" ? "Sell, Sell Solar or Drain" : "Buy Override or Buy Anytime"} is on.`);
  const kept = on.filter((o) => !clearsItself(o, a)).map((o) =>
    warn(`Won't clear ${o.name}: ${isNoSell(o, a) ? "it's set to No Sell" : "No reset is on"}.`));
  const cleared = on.filter((o) => clearsItself(o, a));
  if (!cleared.length) return kept.join(" ");
  const names = cleared.map((o) => `<b style="color:${colours(o).c}">${o.name}</b>`).join(" &amp; ");
  const reached = Math.abs(v) < 0.005 ? teal("breaks even") : `${side === "sell" ? "reaches" : "drops to"} ${teal(money(v))}`;
  const endSec = timerSec > 0 ? timerSec : resetSec(a);
  const or = endSec ? `, or at ${teal(whenText(endSec))}` : "";
  return [`${names} ${cleared.length > 1 ? "clear" : "clears"} when today's net ${reached}${or}.`, ...kept].join(" ");
}

// Does midnight end the Net Target before its timer (or, with none, the daily reset) does? Then the small line says so.
export function targetEndsAtMidnight(timerSec, a) {
  const end = timerSec > 0 ? timerSec : resetSec(a);
  return !end || end > window.BattmanLib.nextAt("00:00").sec + 60;
}

// ── one 60px override row ────────────────────────────────────────────────────────────────────
export function rowHtml(o, a, states, E) {
  const K = colours(o);
  const soc = num(a[o.soc]), price = num(a[o.price]);
  const on = isOn(o, a);
  const bg = on ? K.bg : `linear-gradient(${K.wash},${K.wash}), var(--battman-surface-card)`;
  const border = on ? K.dim : K.washBorder;
  const cur = parseFloat(states[E.soc] && states[E.soc].state);   // NaN when unavailable: shown as —, never 0%
  const isSpecial = o.specialAt > 0 && soc === o.specialAt;
  const locked = isFalse(a[o.reset]);
  const plug = o.id === "drain" && plugReady(a);   // a solid border; the strip's chip says the word

  // the name of a saved preset that is exactly this row's value (and nothing else)
  let pname = "";
  for (const p of a.overridePresets || []) {
    const v = p.values || {};
    if (Object.keys(v).length === 1 && v[o.id] && presetMatches(o, v[o.id], a)) { pname = p.name; break; }
  }

  const rem = o.dir === "up" ? soc - cur : cur - soc;
  const cap = states[E.capacity];
  const kwh = Math.abs(rem) * ((cap ? parseFloat(cap.state) : NaN) / 100);
  const live = on && soc > 0 && !isSpecial && rem > 0.5;
  // no figure for Drain (o.money is empty): its price is only a trigger, not what anything costs
  const cost = (o.money && live && price > 0) ? kwh * price / 100 : 0;

  // the cost column steps down (or moves inline) as the preset name and SOC / PRICE take more width
  const nameW = (on && pname) ? pname.length * 7.5 : 0;
  let costFz = 24, costMw = 52, costInline = false;
  if (cost > 0) {
    if (nameW > 116) costInline = true;
    else if (nameW > 96) { costFz = 18; costMw = 44; }
    else if (nameW > 72) { costFz = 20; costMw = 48; }
  }
  if (cost > 0 && costFz === 24) {
    const wide = (soc >= 100 ? 1 : 0) + (price >= 10 ? 1 : 0);
    if (wide >= 2) { costFz = 18; costMw = 44; }
    else if (wide >= 1) { costFz = 20; costMw = 48; }
  }

  let l1 = "", l2 = "", l3 = "";
  const P = pname.toUpperCase();
  if (isSpecial) {
    if (pname && on) { l1 = `<span>${esc(P)}</span>`; l2 = `<span>${o.specialDesc}</span>`; }
    else l1 = `<span>${o.specialDesc}</span>`;
  } else if (pname && on) l1 = `<span>${esc(P)}</span>`;
  else if (!on) l1 = "<span>TAP TO SET</span>";

  if (on && soc > 0 && !isSpecial) {
    if (live) {
      l2 = cur.toFixed(0) + "% → " + soc.toFixed(0) + "%";
      l3 = (isNaN(kwh) ? "—" : kwh.toFixed(1)) + " kWh";
    } else if (isNaN(cur)) {   // SOC unavailable: neither "target met" nor a made-up gap
      l2 = "—% → " + soc.toFixed(0) + "%";
      l3 = "— kWh";
    } else l2 = "target met";
  }
  if (costInline && l3) l3 += ` <span style="font-weight:800;opacity:1;letter-spacing:0.04em">· $${cost.toFixed(2)}</span>`;

  const vOp = on ? "1" : "0.5", tOp = on ? "1" : "0.75", nOp = on ? "1" : "0.55";
  const fmt = (v, u, d) => (v > 0 ? v.toFixed(d) + u : "—");
  const vcol = (label, val, mw, fz, op, pr = 8) =>
    `<div style="display:flex;flex-direction:column;min-width:${mw}px;flex:none;padding-right:${pr}px">`
    + `<span style="font-size:8px;font-weight:700;letter-spacing:0.1em;opacity:0.55;margin-bottom:3px">${label}</span>`
    + `<span style="height:23px;display:flex;align-items:center;${val === "—" ? "justify-content:center;" : ""}font-size:${fz}px;font-weight:900;line-height:1;white-space:nowrap;opacity:${op}">${val}</span></div>`;

  const moneyCol = (cost > 0 && !costInline) ? vcol(o.money, "$" + cost.toFixed(2), costMw, costFz, "1", 0) : "";
  const labelCol = `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;width:64px;flex:none">`
    + (locked ? `<div style="line-height:0;margin-bottom:3px">${lockSvg(16, true)}</div>` : "")
    + `<div style="font-size:11px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;line-height:1.15;text-align:center;opacity:${tOp}">${o.label}</div></div>`;
  const priceTxt = (o.allowNegative && price < 0) ? price.toFixed(1) + "¢" : fmt(price, "¢", 1);

  return `<div class="row" data-id="${o.id}" style="background:${bg};border:${plug ? "1.5px solid " + K.c : "1px solid " + border};color:${K.c}">`
    + `<div style="display:flex;align-items:center;gap:8px;padding:0 12px 0 10px;height:100%">`
    + labelCol + vcol("SOC", fmt(soc, "%", 0), 50, 24, vOp) + vcol("PRICE", priceTxt, 54, 24, vOp) + moneyCol
    + `<div style="margin-left:auto;flex:0 1 auto;text-align:right;line-height:1.25;white-space:nowrap;min-width:0">`
    + (l1 ? `<div style="font-size:12px;font-weight:800;letter-spacing:0.04em;display:flex;align-items:center;gap:4px;justify-content:flex-end;opacity:${nOp}">${l1}</div>` : "")
    + (l2 ? `<div style="font-size:12px;font-weight:700;opacity:0.9">${l2}</div>` : "")
    + (l3 ? `<div style="font-size:12px;font-weight:700;opacity:0.9">${l3}</div>` : "")
    + `</div></div></div>`;
}
