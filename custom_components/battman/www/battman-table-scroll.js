// battman-table-scroll.js
// <battman-table-scroll target="<start_time>"></battman-table-scroll>
//
// A helper for the Amber forecast table (cards/amber24hourforecasttable.yaml). It goes
// inside the table's scroll box (.at6t-wrap) and does three things each time the table
// is drawn. button-card rebuilds the table on every price update, which would otherwise
// throw the box back to the top.
//
//   1. Lock the Now row under the header: it measures the header's height and sets
//      --at6t-head-h on the box, which the Now row's sticky `top` uses.
//   2. Keep the reader's place: after a hand scroll, the next redraw puts the box back
//      where they left it.
//   3. With a target (the card's "Start at: after the 5-min card" option), and only when
//      the Amber 5-min price grid card is visible on the same view, it scrolls so the row
//      whose data-start equals target sits right under the Now row, so the table picks up
//      where the grid's 8 periods stop. After a hand scroll it leaves the box alone for
//      SNAP_BACK_MS, then glides back.
//
// With no target, or the grid not on the view, it only does 1 and 2 (the table starts at the top).

import { battmanDefine } from "./battman-card-base.js";

const SNAP_BACK_MS = 60 * 1000;         // how long a hand scroll is respected before snapping back
const QUIET_MS = 1000;                  // scroll events this soon after our own scroll are ours, not the reader's
const GRID_TAG = "BATTMAN-AMBER5MINPRICEGRID";
const GRID_CHECK_MS = 30 * 1000;        // how long a "grid is / isn't on this view" answer is reused

// What each table remembers between redraws, keyed by the card element that survives them
// (button-card's host element; the table HTML inside it is replaced on every redraw).
//   { userTop, userAt, gridAt, gridSeen }
const memory = new WeakMap();

// The next node up, crossing out of shadow roots.
function up(n) {
  return n.parentNode || n.host || null;
}

// The view this element sits in (sections, masonry, panel, sidebar...), or null.
function viewOf(el) {
  for (let n = up(el); n; n = up(n)) {
    if (n.tagName && /^HUI-.*-VIEW$/.test(n.tagName)) return n;
  }
  return null;
}

// Every element under root, looking inside shadow roots too.
function* deep(root) {
  const stack = [root];
  while (stack.length) {
    const n = stack.pop();
    if (n.shadowRoot) stack.push(n.shadowRoot);
    for (const c of n.children || []) stack.push(c);
    if (n.nodeType === 1) yield n;
  }
}

// Is the 5-min price grid card on this view and actually drawn (not hidden by a condition)?
// The Battman card element itself is display:contents (no box), so check what it draws.
function gridVisible(view) {
  if (!view) return false;
  for (const n of deep(view)) {
    if (n.tagName !== GRID_TAG) continue;
    const drawn = n.firstElementChild;
    if (drawn && drawn.getClientRects().length) return true;
  }
  return false;
}

class BattmanTableScroll extends HTMLElement {
  connectedCallback() {
    this._box = this.closest(".at6t-wrap");
    if (!this._box) return;

    // the element that survives redraws (button-card), to remember things on
    const root = this.getRootNode();
    this._host = (root && root.host) || this._box;
    if (!memory.has(this._host)) memory.set(this._host, { userTop: null, userAt: 0, gridAt: 0, gridSeen: false });
    this._mem = memory.get(this._host);

    this._ourScrollUntil = 0;
    this._onScroll = () => this._scrolled();
    this._box.addEventListener("scroll", this._onScroll, { passive: true });

    // wait a frame so the table has its size, then place it
    requestAnimationFrame(() => this._place(false));
  }

  disconnectedCallback() {
    if (this._box) this._box.removeEventListener("scroll", this._onScroll);
    clearTimeout(this._snapTimer);
    clearTimeout(this._retryTimer);
  }

  // Header height -> --at6t-head-h, so the Now row locks right under it.
  // The real height is fractional on phones (e.g. 30.6px) and offsetHeight rounds it, which
  // could leave a sliver of gap that scrolled rows show through. So round DOWN and tuck the
  // Now row 1px under the header (the header is drawn on top, z-index 2): never a gap.
  _lockNowRow() {
    const head = this._box.querySelector(".at6t-thead");
    if (!head) return;
    const h = Math.max(0, Math.floor(head.getBoundingClientRect().height) - 1);
    this._box.style.setProperty("--at6t-head-h", h + "px");
  }

  // How far down the box the target row's top must go: header + Now row (both stuck at the top).
  _stuckHeight() {
    const head = this._box.querySelector(".at6t-thead");
    const now = this._box.querySelector(".at6t-now");
    // the same sum as the locked rows (header tucked 1px, as in _lockNowRow)
    const headH = head ? Math.max(0, Math.floor(head.getBoundingClientRect().height) - 1) : 0;
    const nowH = now ? now.getBoundingClientRect().height : 0;
    return headH + nowH;
  }

  // scrollTop that puts the target row right under the Now row; null with no target
  _targetTop() {
    const target = this.getAttribute("target");
    if (!target) return null;
    const row = [...this._box.querySelectorAll("tr[data-start]")].find((r) => r.dataset.start === target);
    // the row isn't in the table (e.g. a short hours: option cut it off): go as far down as it goes
    if (!row) return this._box.scrollHeight;
    const boxTop = this._box.getBoundingClientRect().top;
    const rowTop = row.getBoundingClientRect().top;
    return rowTop - boxTop + this._box.scrollTop - this._stuckHeight();
  }

  // Is the grid on this view? Remembered for GRID_CHECK_MS so redraws don't search the page each time.
  _gridOnView() {
    const m = this._mem;
    if (Date.now() - m.gridAt > GRID_CHECK_MS) {
      m.gridSeen = gridVisible(viewOf(this._host));
      m.gridAt = Date.now();
    }
    return m.gridSeen;
  }

  // Scroll the box ourselves (marked so _scrolled doesn't take it for the reader).
  _scrollTo(top, smooth) {
    this._ourScrollUntil = Date.now() + QUIET_MS;
    this._box.scrollTo({ top: Math.max(0, top), behavior: smooth ? "smooth" : "auto" });
  }

  // Put the table where it belongs: the reader's place (if they scrolled recently, or there's no
  // target), else the target row under the Now row, else leave it at the top.
  _place(smooth) {
    if (!this.isConnected) return;
    this._lockNowRow();
    const m = this._mem;
    const target = this.getAttribute("target");

    // reader scrolled by hand recently: keep their place (snap back later, if there's a target)
    const recent = m.userTop !== null && Date.now() - m.userAt < SNAP_BACK_MS;
    if (recent) {
      this._scrollTo(m.userTop, false);
      if (target) this._armSnapBack();
      return;
    }

    // no target: keep any earlier hand-scrolled place (the redraw would otherwise throw it to the top)
    if (!target) {
      if (m.userTop !== null) this._scrollTo(m.userTop, false);
      return;
    }

    // target, but the grid isn't on this view: plain table from the top
    if (!this._gridOnView()) {
      // the grid card may still be loading on first open: look again shortly (a few times)
      this._retries = (this._retries || 0) + 1;
      if (this._retries <= 3) {
        this._mem.gridAt = 0;
        this._retryTimer = setTimeout(() => this._place(false), 1500);
      }
      return;
    }

    const top = this._targetTop();
    if (top !== null) {
      m.userTop = null;
      this._scrollTo(top, smooth);
    }
  }

  // A scroll event: the reader's (remember it) unless it's one of ours.
  _scrolled() {
    if (Date.now() < this._ourScrollUntil) return;
    this._mem.userTop = this._box.scrollTop;
    this._mem.userAt = Date.now();
    if (this.getAttribute("target")) this._armSnapBack();
  }

  // After SNAP_BACK_MS without a hand scroll, glide back to the target.
  _armSnapBack() {
    clearTimeout(this._snapTimer);
    const wait = SNAP_BACK_MS - (Date.now() - this._mem.userAt);
    this._snapTimer = setTimeout(() => {
      this._mem.userTop = null;
      this._place(true);
    }, Math.max(0, wait) + 50);
  }
}

battmanDefine("battman-table-scroll", BattmanTableScroll);
