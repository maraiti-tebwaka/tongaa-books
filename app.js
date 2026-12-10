/* Tongaa Books — the Tongaa Graphics business app
 * Bookings, quotations, invoices, receipts, income, expenses, tithe and growth.
 * Data lives on each device and in your own Google Sheet (see apps-script/Code.gs).
 * UPGRADE RULES (for every future version):
 *  - Never rename or remove a saved field. Only add new ones, with a default when missing.
 *  - Bump APP_VERSION here and CACHE in sw.js together.
 *  - If a saved field must change shape, raise SCHEMA and add a step to migrate().
 */
'use strict';
const APP_VERSION = '2.6.0';
const SCHEMA = 1;
const COLS = ['settings', 'services', 'clients', 'jobs', 'quotes', 'invoices', 'payments', 'expenses', 'tithes', 'ratecards'];
// tables added after the first Google Sheet back end: if the Sheet's script is older, keep them waiting instead of dropping them
const NEW_TABLES = ['ratecards'];
const P = 'tb1.';

// ------------------------------------------------------------------ defaults
const DEFAULT_SETTINGS = {
  bizName: 'Tongaa Graphics',
  tagline: 'Capture Your Best Moments',
  owner: 'Maraiti Tebwaka',
  address: 'Banraeaba, South Tarawa, Republic of Kiribati',
  phone: '',
  email: '', // typed once in Settings: kept in the private Google Sheet, not in this public code
  facebook: 'facebook.com/MaraitiTebwaka',
  tin: '',
  payInfo: '', // older single bank box (kept so old data still works)
  banks: [], // [{ id, label, details }] up to 3 accounts clients can pay into
  defaultBank: 'all', // a bank id, or 'all' to show every account
  quotePrefix: 'QT-', invoicePrefix: 'TG-', receiptPrefix: 'RC-',
  quoteNext: 1, invoiceNext: 1, receiptNext: 1,
  depositPct: 0, // 0 = clients pay in full online before the event (no deposit line)
  quoteValidDays: 14,
  invoiceDueDays: 7,
  titheRate: 10,
  titheRoundUp: true,
  titheTo: 'Tarawa Baptist Church',
  bookingLimit: 5,
  targets: { 2027: 25000, 2028: 45000, 2029: 65000 },
  quoteNotes: 'Thank you for choosing Tongaa Graphics! Kam bati n rabwa.',
  invoiceNotes: 'Thank you for choosing Tongaa Graphics! Kam bati n rabwa.',
  terms: 'Please pay in full by bank transfer before the event date to confirm your booking. Cash is not collected at the event.',
  receiptNote: 'Thank you for your payment. Kam bati n rabwa!'
};
// Standard price list, Business Plan Nov 2026. Combo first: offer it first.
// Event price lists (one A4 page each, sent to people who ask "how much for a ...?")
const RC_NOTE = 'Special offer: we stay from the start of your event until it ends, with no extra charge for late finishes.';
const RC_OLD_COVER = { 'rc-wedding': 'Morning ceremony, reception, then the couple and bridal party photoshoot.', 'rc-birthday': 'Night only, during the party (up to 4 hours).', 'rc-graduation': 'Daytime only: the ceremony plus family photos.' };
const RC_PAY = 'Please pay in full by bank transfer before the event date to confirm your booking.\nPayment timing can be discussed and agreed if needed.\nUse your name as the payment reference. An official receipt is sent once payment is received.\nCash is not collected on the event day.';
const DEFAULT_RATECARDS = [
  { id: 'rc-wedding', event: 'Weddings', coverage: 'Morning ceremony, reception, then the couple and bridal party photoshoot. From the start of the wedding until it ends.', packages: [
    { name: 'Photos Only', desc: 'Edited photos of the ceremony, the reception and the couple and bridal party photoshoot.', price: 250 },
    { name: 'Photos + Highlight Video', desc: 'All the photos, plus a highlight video of the wedding (less than 30 minutes).', price: 350 },
    { name: 'Photos + Highlight + Full Film', desc: 'All the photos, the highlight video, and the full film of the wedding.', price: 400 }] },
  { id: 'rc-birthday', event: 'Birthday Parties', coverage: 'Night only, from the start of the party until it ends, even when the party finishes late.', packages: [
    { name: 'Photos Only', desc: 'Edited photos of the party.', price: 200 },
    { name: 'Photos + Highlight Video', desc: 'All the photos, plus a highlight video of the party (less than 30 minutes).', price: 250 },
    { name: 'Photos + Highlight + Full Film', desc: 'All the photos, the highlight video, and the full film of the party.', price: 350 }] },
  { id: 'rc-graduation', event: 'Graduations', coverage: 'Daytime only: the ceremony plus family photos, from start to finish.', packages: [
    { name: 'Photos Only', desc: 'Edited photos of the ceremony and family photos.', price: 200 },
    { name: 'Photos + Highlight Video', desc: 'All the photos, plus a highlight video of the day (less than 30 minutes).', price: 300 }] }
];
const DEFAULT_SERVICES = [
  { id: 'svc-combo', name: 'Photo + Video Combo', desc: 'Full event coverage, photos and highlight video', price: 450, category: 'Combo' },
  { id: 'svc-photo', name: 'Photo Only, Standard', desc: 'Up to 4 hours coverage, 50+ edited photos', price: 250, category: 'Photography' },
  { id: 'svc-video', name: 'Video Only, Standard', desc: 'Up to 4 hours filming, 3 to 5 minute highlight video', price: 350, category: 'Videography' },
  { id: 'svc-wedding', name: 'Premium Wedding Package', desc: 'Photo, video, banner and album design', price: 850, category: 'Wedding' },
  { id: 'svc-edu', name: 'Educational / Awareness Video', desc: 'One location, 3 to 5 minutes, voiceover and graphics', price: 650, category: 'Videography' },
  { id: 'svc-banner', name: 'Banner Design', desc: 'Custom event or business banner, print-ready', price: 80, category: 'Design' },
  { id: 'svc-tshirt', name: 'T-Shirt Mockup Design', desc: 'Custom design, print-ready file', price: 60, category: 'Design' },
  { id: 'svc-express', name: 'Express Edit (add-on)', desc: 'Rush delivery in 2 to 3 weeks', price: 150, category: 'Add-on' }
];
const CLIENT_TYPES = ['Private', 'Government', 'Business', 'Church', 'School', 'NGO'];
const EVENT_TYPES = ['Wedding', '1st Birthday', '21st Birthday', 'Birthday', 'Graduation', 'Church event', 'Christmas Party', 'Anniversary', 'Corporate / Government', 'School event', 'Design job', 'Other'];
const JOB_STATUS = ['Enquiry', 'Booked', 'Shot', 'Editing', 'Review', 'Delivered', 'Closed', 'Cancelled'];
const JOB_LABEL = { Review: 'Baorina review' };
const PENDING = ['Shot', 'Editing', 'Review'];
const METHODS = ['Cash', 'Bank transfer', 'PayPal', 'Other'];
const EXP_CATS = ['Equipment & gear', 'Software & subscriptions', 'Internet & phone', 'Transport & fuel', 'Printing & banners', 'Freight & shipping', 'Props & refreshments', 'Helpers', 'Marketing & ads', 'Bank & PayPal fees', 'Refund to client', 'Loan repayment', 'Other'];

// ------------------------------------------------------------------ helpers
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; };
const r2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const money = n => (r2(n) < 0 ? '-' : '') + '$' + Math.abs(r2(n)).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money0 = n => (n < 0 ? '-' : '') + '$' + Math.abs(Math.round(n)).toLocaleString('en-AU');
const sum = (arr, f) => r2(arr.reduce((a, x) => a + num(typeof f === 'function' ? f(x) : x[f]), 0));
const pad = (n, w = 2) => String(n).padStart(w, '0');
function uid() { const a = new Uint8Array(7); crypto.getRandomValues(a); return Date.now().toString(36) + Array.from(a, b => (b % 36).toString(36)).join(''); }
function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function parseISO(s) { const p = String(s || '').split('-').map(Number); if (!p[0]) return new Date(); return new Date(p[0], (p[1] || 1) - 1, p[2] || 1); }
const today = () => iso(new Date());
const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function fdate(s) { if (!s) return ''; const d = parseISO(s); return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); }
function fdateDow(s) { if (!s) return 'No date'; const d = parseISO(s); return DOW[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); }
function ddmmyy(s) { if (!s) return ''; const d = parseISO(s); return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + String(d.getFullYear()).slice(2); }
function monthName(ym) { const [y, m] = ym.split('-').map(Number); return MONTH[m - 1] + ' ' + y; }
function daysFrom(s) { return Math.round((parseISO(s) - parseISO(today())) / 86400000); }
function ago(ms) { if (!ms) return 'never'; const m = Math.round((Date.now() - ms) / 60000); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; const h = Math.round(m / 60); if (h < 24) return h + ' h ago'; return Math.round(h / 24) + ' days ago'; }

const LS = {
  get(k, d) { try { const v = localStorage.getItem(P + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(P + k, JSON.stringify(v)); return true; } catch (e) { toast('This device could not save. Export a backup now (More > Backup).', 'bad'); return false; } },
  del(k) { try { localStorage.removeItem(P + k); } catch (e) { /* ignore */ } }
};

let toastTimer;
function toast(msg, kind) {
  let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.className = 'toast' + (kind ? ' ' + kind : ''); t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, kind === 'bad' ? 5200 : 2600);
}

// ------------------------------------------------------------------ data
let DB = LS.get('db', null);
let OUTBOX = LS.get('outbox', {});
// config.js (public, no secrets) holds the Google Sheet web app link and the Google Client ID
const CFG = window.TB_CONFIG || {};
const SHEET_URL = /^https:\/\/script\.google\.com\/|^http:\/\/localhost(:\d+)?\//.test(String(CFG.sheetUrl || '').trim()) ? String(CFG.sheetUrl).trim() : '';
const CLIENT_ID = /\.apps\.googleusercontent\.com$/.test(String(CFG.googleClientId || '').trim()) && !/^PASTE/.test(CFG.googleClientId) ? String(CFG.googleClientId).trim() : '';
let SESSION = LS.get('session', null); // { token, email, name } after Google sign-in
let ME = SESSION ? SESSION.name : '';
let CONN = null;
function refreshConn() { CONN = SESSION && SESSION.token && SHEET_URL ? { url: SHEET_URL } : null; }
refreshConn();
let LAST_PULL = LS.get('lastPull', 0);
let LAST_OK = LS.get('lastOk', 0);

function initDB() {
  if (!DB || typeof DB !== 'object') {
    DB = {}; COLS.forEach(c => { DB[c] = {}; });
    DEFAULT_SERVICES.forEach((s, i) => { DB.services[s.id] = Object.assign({}, s, { sort: i, active: true, _v: SCHEMA, createdAt: 1, updatedAt: 1, updatedBy: 'setup' }); queue('services', s.id); });
    DB.settings.main = { id: 'main', _v: SCHEMA, createdAt: 1, updatedAt: 1, updatedBy: 'setup' }; queue('settings', 'main');
  }
  COLS.forEach(c => { if (!DB[c] || typeof DB[c] !== 'object') DB[c] = {}; });
  // starter price lists: added once, with an old timestamp so anything already in the Sheet wins
  DEFAULT_RATECARDS.forEach((r, i) => { if (!DB.ratecards[r.id]) { DB.ratecards[r.id] = Object.assign({ payment: RC_PAY, notes: RC_NOTE, active: true, sort: i, _v: SCHEMA, createdAt: 1, updatedAt: 1, updatedBy: 'setup' }, JSON.parse(JSON.stringify(r))); queue('ratecards', r.id); } });
  // Dec 2026: event packages now live in Event price lists, so the old Business Plan event items are hidden (only if never edited)
  ['svc-combo', 'svc-photo', 'svc-video', 'svc-wedding'].forEach(id => { const v = DB.services[id]; if (v && v.active !== false && v.updatedBy === 'setup' && !v.deleted) { DB.services[id] = Object.assign({}, v, { active: false, updatedAt: Date.now(), updatedBy: ME || 'update' }); queue('services', id); } });
  // Dec 2026: full-event coverage promotion. Only touches starter lists still showing the old wording.
  DEFAULT_RATECARDS.forEach(r => { const cur = DB.ratecards[r.id]; if (cur && cur.coverage === RC_OLD_COVER[r.id]) { DB.ratecards[r.id] = Object.assign({}, cur, { coverage: r.coverage, notes: cur.notes || RC_NOTE, updatedAt: Date.now(), updatedBy: ME || 'update' }); queue('ratecards', r.id); } });
  migrate();
  persist();
}
function migrate() {
  // Version 1 is the first schema. Future steps go here, for example:
  // COLS.forEach(c => Object.values(DB[c]).forEach(r => { if ((r._v || 1) < 2) { /* change r */ r._v = 2; } }));
}
function persist() { LS.set('db', DB); LS.set('outbox', OUTBOX); }
function queue(c, id) { OUTBOX[c + '/' + id] = DB[c][id].updatedAt; }
function save(c, rec) {
  const now = Date.now();
  const old = DB[c][rec.id];
  rec._v = SCHEMA;
  rec.createdAt = rec.createdAt || (old && old.createdAt) || now;
  rec.updatedAt = Math.max(now, ((old && old.updatedAt) || 0) + 1);
  rec.updatedBy = ME || 'Unknown';
  DB[c][rec.id] = rec;
  queue(c, rec.id);
  persist();
  scheduleSync();
  return rec;
}
function removeRec(c, id) { const r = DB[c][id]; if (r) save(c, Object.assign({}, r, { deleted: true })); }
function all(c) { return Object.values(DB[c]).filter(r => !r.deleted); }
function get(c, id) { const r = id && DB[c][id]; return r && !r.deleted ? r : null; }
function banksOf(s) {
  const list = (s.banks || []).filter(b => b && (b.details || '').trim());
  if (!list.length && (s.payInfo || '').trim()) return [{ id: 'b1', label: 'Bank account', details: s.payInfo }];
  return list;
}
function payBanks(d) { // the account(s) shown on this quote or invoice
  const s = S(), list = banksOf(s), pick = (d && d.payTo) || s.defaultBank || 'all';
  const one = list.filter(b => b.id === pick);
  return pick === 'all' || !one.length ? list : one;
}
function payHTML(d) {
  const list = payBanks(d);
  if (!list.length) return '';
  return `<div class="doc-box"><h4>Bank details</h4>${list.map(b => `${list.length > 1 ? `<b>${esc(b.label || 'Bank account')}</b><br>` : ''}${esc(b.details)}`).join('<br><br>')}</div>`;
}
function S() { const s = Object.assign({}, DEFAULT_SETTINGS, DB.settings.main || {}); s.targets = Object.assign({}, DEFAULT_SETTINGS.targets, (DB.settings.main || {}).targets || {}); return s; }

// ------------------------------------------------------------------ business rules
const grossUp = v => (num(v) ? Math.ceil(r2(num(v) / 0.95)) : 0); // government jobs: cover the 5% withholding

function docCalc(doc) {
  const gov = !!doc.gov;
  const items = (doc.items || []).map(it => {
    const base = num(it.rate), rate = gov ? grossUp(base) : base, qty = num(it.qty);
    return Object.assign({}, it, { shownRate: rate, amount: r2(qty * rate) });
  });
  const subtotal = sum(items, 'amount');
  const discounts = (doc.discounts || []).filter(d => num(d.amount) > 0).map(d => ({ label: d.label || 'Discount', amount: r2(num(d.amount)) }));
  const discountTotal = sum(discounts, 'amount');
  const total = r2(Math.max(0, subtotal - discountTotal));
  return { items, subtotal, discounts, discountTotal, total };
}
function invPayments(invId) { return all('payments').filter(p => p.invoiceId === invId && !p.void); }
function invPaid(invId) { return sum(invPayments(invId), 'amount'); }
function invStatus(inv) {
  if (inv.void) return 'Void';
  const total = docCalc(inv).total, paid = invPaid(inv.id), bal = r2(total - paid);
  if (total > 0 && bal <= 0) return 'Paid';
  if (paid > 0) return inv.dueDate && inv.dueDate < today() ? 'Overdue' : 'Part paid';
  if (inv.dueDate && inv.dueDate < today()) return 'Overdue';
  return 'Unpaid';
}
function invBalance(inv) { return inv.void ? 0 : r2(docCalc(inv).total - invPaid(inv.id)); }
function quoteStatus(q) { const s = q.status || 'Open'; return s === 'Open' && q.validUntil && q.validUntil < today() ? 'Expired' : s; }
const STATUS_CHIP = { Paid: 'green', 'Part paid': 'amber', Unpaid: 'blue', Overdue: 'red', Void: 'dark', Open: 'blue', Accepted: 'green', Invoiced: 'green', Declined: 'dark', Expired: 'amber',
  Enquiry: '', Booked: 'blue', Shot: 'amber', Editing: 'amber', Review: 'gold', Delivered: 'green', Closed: 'green', Cancelled: 'dark' };
const chip = s => `<span class="chip ${STATUS_CHIP[s] || ''}">${esc(JOB_LABEL[s] || s)}</span>`;

function nextNumber(kind, dateStr) {
  const s = S();
  const prefix = { quote: s.quotePrefix, invoice: s.invoicePrefix, receipt: s.receiptPrefix }[kind] || '';
  const start = Math.max(1, Math.floor(num({ quote: s.quoteNext, invoice: s.invoiceNext, receipt: s.receiptNext }[kind])) || 1);
  const used = kind === 'receipt' ? Object.values(DB.payments).map(p => p.receiptNo) : Object.values(DB[kind + 's']).map(d => d.number);
  let max = 0;
  used.forEach(n => { if (n && String(n).startsWith(prefix)) { const m = String(n).slice(prefix.length).match(/^\d{4}(\d+)$/); if (m) max = Math.max(max, parseInt(m[1], 10)); } });
  const d = parseISO(dateStr || today());
  return prefix + String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1) + pad(Math.max(start, max + 1), 3);
}
function titheFor(amount) {
  const s = S(), t = num(amount) * (num(s.titheRate) || 10) / 100;
  return s.titheRoundUp === false ? r2(t) : Math.ceil(r2(t));
}
function titheSummary() {
  const due = sum(all('payments').filter(p => !p.void), 'tithe');
  const given = sum(all('tithes'), 'amount');
  return { due, given, balance: r2(due - given) };
}
function jobName(j) { return j ? [j.eventType, j.honoree].filter(Boolean).join(' | ') || 'Job' : ''; }
function jobIsPending(j) { return PENDING.includes(j.status) || (j.status === 'Booked' && j.eventDate && j.eventDate < today()); }
function pendingJobs() { return all('jobs').filter(jobIsPending).sort((a, b) => (a.eventDate || '').localeCompare(b.eventDate || '')); }
function ytTitle(j) { return [j.eventType, j.honoree, ddmmyy(j.titleDate || j.eventDate)].filter(Boolean).join(' | '); }
function clientName(id) { const c = get('clients', id); return c ? c.name : ''; }
function dupNumbers() {
  const seen = {}, d = [];
  all('invoices').forEach(i => { if (seen[i.number]) d.push(i.number); seen[i.number] = 1; });
  all('quotes').forEach(i => { if (seen[i.number]) d.push(i.number); seen[i.number] = 1; });
  all('payments').forEach(p => { if (p.receiptNo && seen[p.receiptNo]) d.push(p.receiptNo); seen[p.receiptNo] = 1; });
  return d;
}

// ------------------------------------------------------------------ sync with the Google Sheet
let syncing = false, again = false, syncTimer = null, syncState = 'local', syncMsg = '';
function scheduleSync(ms) { clearTimeout(syncTimer); syncTimer = setTimeout(() => sync(), ms == null ? 1500 : ms); pill(); }
async function api(body) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 45000);
  let res;
  try {
    res = await fetch(SHEET_URL, { method: 'POST', body: JSON.stringify(Object.assign({}, body, { session: SESSION ? SESSION.token : '' })), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow', signal: ctl.signal });
  } catch (e) { throw new Error(navigator.onLine ? 'Could not reach your Google Sheet. Check the internet and try again.' : 'No internet right now. Your changes are kept on this device.'); }
  finally { clearTimeout(tm); }
  const text = await res.text();
  let j; try { j = JSON.parse(text); } catch (e) { throw new Error('The Google Sheet link did not answer. Check the link ends with /exec and access is set to "Anyone".'); }
  if (!j.ok && j.error === 'auth' && body.action !== 'login') { signedOut('Your sign-in has ended. Please sign in again.'); throw new Error('Please sign in again.'); }
  if (!j.ok && j.error === 'notallowed') throw new Error((j.email || 'This Google account') + ' is not allowed to open Tongaa Books. Use Maraiti\'s or Baorina\'s Google account.');
  if (!j.ok) throw new Error(j.error === 'auth' ? 'Google sign-in failed. Please try again.' : 'Google Sheet error: ' + j.error);
  return j;
}
let needServerUpdate = false;
async function sync(manual) {
  if (!CONN) { syncState = 'local'; pill(); return false; }
  if (syncing) { again = true; return false; }
  syncing = true; syncState = 'sync'; pill();
  let changed = false;
  try {
    const keys = Object.keys(OUTBOX);
    for (let i = 0; i < keys.length; i += 150) {
      const batch = [];
      keys.slice(i, i + 150).forEach(k => {
        const c = k.slice(0, k.indexOf('/')), id = k.slice(k.indexOf('/') + 1), r = DB[c] && DB[c][id];
        if (r) batch.push({ k, c, r }); else delete OUTBOX[k];
      });
      if (!batch.length) continue;
      const sent = {}; batch.forEach(b => { sent[b.k] = b.r.updatedAt; });
      const res = await api({ action: 'push', records: batch.map(b => ({ c: b.c, r: b.r })) });
      (res.results || []).forEach(x => {
        const k = x.c + '/' + x.id, cur = DB[x.c] && DB[x.c][x.id];
        if (!cur || cur.updatedAt !== sent[k]) return; // changed again meanwhile: send next time
        if (x.status === 'stale' && x.r) { DB[x.c][x.id] = x.r; changed = true; }
        if (x.status === 'bad' && NEW_TABLES.includes(x.c)) { needServerUpdate = true; return; } // the Sheet's script is older: keep it waiting
        if (x.status !== 'ok' && x.status !== 'stale') console.warn('Not saved to Sheet', x);
        delete OUTBOX[k];
      });
      persist();
    }
    const res = await api({ action: 'pull', since: LAST_PULL });
    (res.records || []).forEach(({ c, r }) => {
      if (!COLS.includes(c) || !r || !r.id) return;
      if (OUTBOX[c + '/' + r.id]) return; // this device has a newer change waiting
      const cur = DB[c][r.id];
      if (!cur || (num(r.updatedAt) >= num(cur.updatedAt) && JSON.stringify(cur) !== JSON.stringify(r))) { DB[c][r.id] = r; changed = true; }
    });
    LAST_PULL = res.now; LAST_OK = Date.now();
    LS.set('lastPull', LAST_PULL); LS.set('lastOk', LAST_OK);
    persist();
    syncState = Object.keys(OUTBOX).length ? 'wait' : 'ok'; syncMsg = '';
    if (manual) toast('Synced with your Google Sheet');
  } catch (e) {
    syncState = navigator.onLine ? 'err' : 'wait'; syncMsg = e.message || String(e);
    if (manual) toast(syncMsg, 'bad');
  } finally {
    syncing = false; pill();
    if (changed && !isEditing()) { keepScroll = true; render(); }
    if (again) { again = false; scheduleSync(400); }
  }
  return syncState === 'ok';
}
function pill() {
  const el = $('#syncpill'); if (!el) return;
  const n = Object.keys(OUTBOX).length;
  let cls = 'local', txt = 'Not signed in';
  if (CONN) {
    if (syncState === 'sync') { cls = 'sync'; txt = 'Syncing…'; }
    else if (syncState === 'err') { cls = 'err'; txt = 'Sync problem'; }
    else if (n) { cls = 'wait'; txt = n + ' waiting'; }
    else { cls = 'ok'; txt = 'Synced'; }
  }
  el.className = 'pill ' + cls; el.querySelector('span').textContent = txt;
}

// ------------------------------------------------------------------ router
let ROUTE = { parts: ['home'], q: {} };
function parseHash() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  const [path, qs] = h.split('?');
  const q = {}; (qs || '').split('&').filter(Boolean).forEach(p => { const [k, v] = p.split('='); q[k] = v || ''; });
  return { parts: (path || 'home').split('/').filter(Boolean), q };
}
function go(h) { if (location.hash === h) render(); else location.hash = h; }
function back(fallback) { if (history.length > 1) history.back(); else go(fallback || '#/home'); }
function isEditing() { return ROUTE.parts[0] === 'edit' || ROUTE.parts[0] === 'pay' || ROUTE.parts[0] === 'settings' || ROUTE.parts[0] === 'connect'; }
let EDIT = null; // working copy for quote/invoice editors

function render() {
  ROUTE = parseHash();
  const [a, b, c] = ROUTE.parts;
  const tab = { home: 'home', jobs: 'jobs', job: 'jobs', sales: 'sales', quote: 'sales', invoice: 'sales', receipt: 'sales', money: 'money', more: 'more' }[a] ||
    (a === 'edit' ? ({ job: 'jobs', quote: 'sales', invoice: 'sales', expense: 'money', tithe: 'money', income: 'money' }[b] || 'more') : a === 'pay' ? 'sales' : 'more');
  $$('#nav a').forEach(x => x.classList.toggle('on', x.dataset.tab === tab));
  const nf = $('#navfoot'); if (nf) nf.textContent = 'Tongaa Books ' + APP_VERSION + (ME ? ' · ' + ME : '');
  let html;
  try {
    const V = {
      home: vHome, jobs: vJobs, job: () => vJob(b), sales: vSales, quote: () => vDoc('quote', b), invoice: () => vDoc('invoice', b), receipt: () => vDoc('receipt', b),
      money: vMoney, more: vMore, clients: vClients, client: () => vClient(b), services: vServices, ratecards: vRatecards, ratecard: () => vRatecard(b), settings: vSettings, connect: vConnect, backup: vBackup, help: vHelp, pin: vPin,
      pay: () => vPay(b), edit: () => vEdit(b, c)
    };
    html = (V[a] || vHome)();
  } catch (e) { console.error(e); html = `<div class="banner red"><div><b>Something went wrong on this screen.</b>${esc(e.message)}</div></div><a class="btn" href="#/home">Go home</a>`; }
  $('#main').innerHTML = html;
  if (!keepScroll) window.scrollTo(0, 0);
  keepScroll = false;
  after.forEach(f => f()); after = [];
  pill();
}
let after = [];
let keepScroll = false; // true when a background sync or search redraws the screen

// ------------------------------------------------------------------ shared view pieces
const backBtn = (label, fb) => `<button class="back noprint" data-act="back" data-fb="${esc(fb || '#/home')}">‹ ${esc(label || 'Back')}</button>`;
function tabs(list, cur, base) { return `<div class="tabs">${list.map(([k, l]) => `<a href="${base}?tab=${k}" class="${k === cur ? 'on' : ''}">${esc(l)}</a>`).join('')}</div>`; }
function field(label, inner, hint) { return `<div class="f"><label class="l">${esc(label)}</label>${inner}${hint ? `<div class="hint">${hint}</div>` : ''}</div>`; }
function inp(name, val, type, extra) { return `<input type="${type || 'text'}" name="${name}" value="${esc(val == null ? '' : val)}" ${extra || ''}>`; }
function sel(name, opts, val, extra) { return `<select name="${name}" ${extra || ''}>${opts.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`; }
function area(name, val, extra) { return `<textarea name="${name}" ${extra || ''}>${esc(val || '')}</textarea>`; }
function check(name, on, label) { return `<label class="check"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}> ${esc(label)}</label>`; }
function formData(form) {
  const o = {};
  $$('input,select,textarea', form).forEach(el => { if (!el.name || el.name.startsWith('_')) return; o[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim(); });
  return o;
}
function clientPicker(cur, name) {
  const cl = all('clients').sort((a, b) => a.name.localeCompare(b.name));
  const opts = [['', '— Choose a client —']].concat(cl.map(c => [c.id, c.name + (c.type && c.type !== 'Private' ? ' (' + c.type + ')' : '')])).concat([['__new', '+ New client…']]);
  return `${field('Client', sel(name || 'clientId', opts, cur || '', 'data-picker="client"'))}
  <div class="newclient hide card" style="background:#FBFBFC">
    ${field('New client name', inp('_nc_name', '', 'text', 'placeholder="Name as on Messenger"'))}
    <div class="grid2">${field('Type', sel('_nc_type', CLIENT_TYPES, 'Private'))}${field('Phone', inp('_nc_phone', '', 'tel'))}</div>
    ${field('Messenger / Facebook name', inp('_nc_fb', ''))}
  </div>`;
}
function resolveClient(form, data, field) {
  field = field || 'clientId';
  if (data[field] !== '__new') return data[field];
  const name = $('[name=_nc_name]', form).value.trim();
  if (!name) throw new Error('Type the new client\'s name.');
  const c = save('clients', { id: uid(), name, type: $('[name=_nc_type]', form).value, phone: $('[name=_nc_phone]', form).value.trim(), facebook: $('[name=_nc_fb]', form).value.trim() });
  return c.id;
}
function moneyLine(label, v, cls) { return `<div class="row between ${cls || ''}"><span>${esc(label)}</span><span class="num">${money(v)}</span></div>`; }

// ------------------------------------------------------------------ HOME
function vHome() {
  const s = S(), t = today(), ym = t.slice(0, 7), yr = t.slice(0, 4);
  const pays = all('payments').filter(p => !p.void), exps = all('expenses');
  const monthIn = sum(pays.filter(p => (p.date || '').startsWith(ym)), 'amount');
  const monthOut = sum(exps.filter(x => (x.date || '').startsWith(ym)), 'amount');
  const yearIn = sum(pays.filter(p => (p.date || '').startsWith(yr)), 'amount');
  const tithe = titheSummary();
  const unpaid = all('invoices').filter(i => !i.void && invBalance(i) > 0);
  const owed = sum(unpaid, invBalance);
  const pend = pendingJobs();
  const limit = Math.max(1, num(s.bookingLimit) || 5);
  const upcoming = all('jobs').filter(j => ['Enquiry', 'Booked'].includes(j.status) && j.eventDate && j.eventDate >= t).sort((a, b) => a.eventDate.localeCompare(b.eventDate)).slice(0, 5);
  const target = num(s.targets[yr]);
  const dups = dupNumbers();
  const hello = ME ? 'Mauri, ' + ME : 'Mauri';
  let h = `<h1 class="page">${esc(hello)}</h1><p class="sub" style="margin-top:-8px">${fdateDow(t)}</p>`;
  if (!CONN) h += `<div class="banner amber"><div><b>Not signed in</b>Sign in with Google so your records are saved to your Google Sheet and shared between your devices.<div style="margin-top:8px"><button class="btn small dark" data-act="signin">Sign in</button></div></div></div>`;
  else if (syncState === 'err') h += `<div class="banner red"><div><b>Sync problem</b>${esc(syncMsg)}<div style="margin-top:8px"><button class="btn small" data-act="syncnow">Try again</button></div></div></div>`;
  if (!s.email || !s.tin || !banksOf(s).length) h += `<div class="banner blue"><div><b>Finish your business details</b>Add your email, TIN and bank details for invoices. They are saved in your private Google Sheet, never in the app's code.<div style="margin-top:8px"><a class="btn small dark" href="#/settings">Open settings</a></div></div></div>`;
  if (dups.length) h += `<div class="banner red"><div><b>Same number used twice: ${esc(dups.join(', '))}</b>This can happen when two devices add one while offline. Open one of them and change its number.</div></div>`;
  h += pend.length >= limit
    ? `<div class="banner red"><div><b>Bookings paused: ${pend.length} projects waiting for delivery</b>Reopen when fewer than ${limit} are waiting.</div></div>`
    : `<div class="banner green"><div><b>Bookings open: ${pend.length} waiting for delivery</b>The limit is fewer than ${limit} waiting.</div></div>`;
  h += `<div class="quick">
    <a class="btn" href="#/edit/quote/new"><b>+</b>Quote</a>
    <a class="btn" href="#/edit/invoice/new"><b>+</b>Invoice</a>
    <a class="btn" href="#/pay/new"><b>$</b>Payment in</a>
    <a class="btn" href="#/edit/job/new"><b>+</b>Booking</a>
    <a class="btn" href="#/edit/expense/new"><b>−</b>Expense</a>
    <a class="btn" href="#/edit/tithe/new"><b>♥</b>Tithe given</a>
  </div>`;
  h += `<div class="split"><div>`;
  h += `<div class="grid2">
    <div class="stat hero"><div class="k">${esc(MONTH[new Date().getMonth()])} in</div><div class="v">${money0(monthIn)}</div></div>
    <div class="stat"><div class="k">Spent</div><div class="v">${money0(monthOut)}</div><div class="small muted">Profit ${money0(monthIn - monthOut)}</div></div>
  </div>`;
  h += `<a class="card tap tithe" href="#/money?tab=tithe" style="display:block;text-decoration:none;color:inherit;margin-top:10px">
    <div class="row between"><div><div class="stat k" style="border:0;padding:0;background:none">Tithe to give</div><div style="font-size:24px;font-weight:800" class="num">${money(Math.max(0, tithe.balance))}</div></div>
    <div class="right small muted">Set aside so far<br><b class="num" style="color:var(--ink)">${money(tithe.due)}</b><br>Given ${money(tithe.given)}</div></div>
    ${tithe.balance < 0 ? `<div class="small" style="margin-top:6px">You have given ${money(-tithe.balance)} ahead.</div>` : ''}
  </a>`;
  h += `<a class="card tap" href="#/sales?tab=invoices&f=unpaid" style="display:block;text-decoration:none;color:inherit">
    <div class="row between"><div><b>Owed to you</b><div class="small muted">${unpaid.length} unpaid invoice${unpaid.length === 1 ? '' : 's'}</div></div><div class="amt" style="font-size:20px">${money(owed)}</div></div></a>`;
  if (target) {
    const pct = Math.min(100, Math.round(yearIn / target * 100));
    h += `<div class="card"><div class="row between"><b>${yr} income target</b><span class="small muted">${money0(yearIn)} of ${money0(target)}</span></div><div class="bar" style="margin-top:8px"><span style="width:${pct}%"></span></div><div class="small muted" style="margin-top:4px">${pct}% reached</div></div>`;
  }
  h += `</div><div>`;
  h += `<h2>Coming up</h2>`;
  h += upcoming.length ? `<div class="list">${upcoming.map(jobCard).join('')}</div>` : `<div class="card empty">No bookings coming up.</div>`;
  h += `<h2>Waiting for delivery (${pend.length})</h2>`;
  h += pend.length ? `<div class="list">${pend.map(jobCard).join('')}</div>` : `<div class="card empty">Nothing waiting. Well done.</div>`;
  h += `</div></div>`;
  return h;
}

// ------------------------------------------------------------------ JOBS
function jobCard(j) {
  const d = j.eventDate ? daysFrom(j.eventDate) : null;
  const when = j.eventDate ? fdateDow(j.eventDate) + (d >= 0 && d <= 14 && ['Enquiry', 'Booked'].includes(j.status) ? (d === 0 ? ' · today' : d === 1 ? ' · tomorrow' : ' · in ' + d + ' days') : '') : 'No date yet';
  return `<a class="card tap item" href="#/job/${esc(j.id)}" style="text-decoration:none;color:inherit">
    <div class="grow"><div class="t">${esc(jobName(j))}</div><div class="m">${esc(when)}${j.venue ? ' · ' + esc(j.venue) : ''}</div>${j.clientName ? `<div class="m">${esc(j.clientName)}</div>` : ''}</div>${chip(j.status || 'Enquiry')}</a>`;
}
function vJobs() {
  const tab = ROUTE.q.tab || 'coming', t = today();
  let list = all('jobs');
  if (tab === 'coming') list = list.filter(j => ['Enquiry', 'Booked'].includes(j.status) && !(j.eventDate && j.eventDate < t)).sort((a, b) => (a.eventDate || '9999').localeCompare(b.eventDate || '9999'));
  else if (tab === 'waiting') list = pendingJobs();
  else if (tab === 'done') list = list.filter(j => ['Delivered', 'Closed', 'Cancelled'].includes(j.status)).sort((a, b) => (b.eventDate || '').localeCompare(a.eventDate || ''));
  else list = list.sort((a, b) => (b.eventDate || '').localeCompare(a.eventDate || ''));
  return `<h1 class="page">Jobs</h1>${tabs([['coming', 'Coming up'], ['waiting', 'Waiting delivery'], ['done', 'Done'], ['all', 'All']], tab, '#/jobs')}
    ${list.length ? `<div class="list">${list.map(jobCard).join('')}</div>` : '<div class="card empty">No jobs here yet.</div>'}
    <a class="fab" href="#/edit/job/new">+ New booking</a>`;
}
function vJob(id) {
  const j = get('jobs', id);
  if (!j) return backBtn('Jobs', '#/jobs') + '<div class="card empty">This job was not found.</div>';
  const quotes = all('quotes').filter(q => q.jobId === id), invs = all('invoices').filter(i => i.jobId === id);
  const pays = all('payments').filter(p => !p.void && (p.jobId === id || invs.some(i => i.id === p.invoiceId)));
  const exps = all('expenses').filter(x => x.jobId === id);
  const c = get('clients', j.clientId);
  const idx = JOB_STATUS.indexOf(j.status || 'Enquiry');
  const nextS = JOB_STATUS[idx + 1] && idx < 6 ? JOB_STATUS[idx + 1] : null;
  const yt = ytTitle(j);
  return `${backBtn('Jobs', '#/jobs')}
  <h1 class="page">${esc(jobName(j))}</h1>
  <div class="row wrap" style="margin:-4px 0 12px">${chip(j.status || 'Enquiry')}<span class="sub">${esc(fdateDow(j.eventDate))}${j.eventTime ? ' · ' + esc(j.eventTime) : ''}</span></div>
  ${nextS ? `<button class="btn primary block" data-act="jobstatus" data-id="${esc(id)}" data-s="${nextS}">Move to: ${esc(JOB_LABEL[nextS] || nextS)}</button>` : ''}
  <div class="card" style="margin-top:10px">
    ${j.venue ? `<div><b>Venue:</b> ${esc(j.venue)}</div>` : ''}
    ${c ? `<div><b>Client:</b> <a href="#/client/${esc(c.id)}">${esc(c.name)}</a>${c.phone ? ' · ' + esc(c.phone) : ''}</div>` : j.clientName ? `<div><b>Client:</b> ${esc(j.clientName)}</div>` : ''}
    ${j.wants ? `<div><b>Wants:</b> ${esc(j.wants)}</div>` : ''}
    ${j.notes ? `<div style="white-space:pre-line;margin-top:6px">${esc(j.notes)}</div>` : ''}
    <div class="row wrap" style="margin-top:8px">${j.photosDone ? '<span class="chip green">Photos delivered</span>' : '<span class="chip">Photos not delivered</span>'}${j.videoDone ? '<span class="chip green">Video delivered</span>' : '<span class="chip">Video not delivered</span>'}</div>
  </div>
  ${yt && j.honoree ? `<div class="card"><div class="small muted">YouTube title</div><div class="row between"><b>${esc(yt)}</b><button class="btn small" data-act="copy" data-text="${esc(yt)}">Copy</button></div>${j.ytLink && /^https:\/\//.test(j.ytLink) ? `<a href="${esc(j.ytLink)}" target="_blank" rel="noopener">${esc(j.ytLink)}</a>` : ''}</div>` : ''}
  <div class="actions"><a class="btn" href="#/edit/job/${esc(id)}">Edit</a><a class="btn" href="#/edit/quote/new?job=${esc(id)}">+ Quote</a><a class="btn" href="#/edit/invoice/new?job=${esc(id)}">+ Invoice</a></div>
  <h2>Money for this job</h2>
  ${quotes.map(q => docCard('quote', q)).join('')}${invs.map(i => docCard('invoice', i)).join('')}
  ${pays.length ? `<div class="card">${pays.map(p => `<div class="row between"><span>${fdate(p.date)} · ${esc(p.receiptNo || '')}</span><b class="num">${money(p.amount)}</b></div>`).join('')}</div>` : ''}
  ${exps.length ? `<div class="card"><div class="small muted">Costs</div>${exps.map(x => `<div class="row between"><span>${esc(x.category)} ${x.payee ? '· ' + esc(x.payee) : ''}</span><b class="num">−${money(x.amount)}</b></div>`).join('')}</div>` : ''}
  ${!quotes.length && !invs.length && !pays.length ? '<div class="card empty">No quote or invoice yet.</div>' : ''}
  <div class="actions"><a class="btn small" href="#/edit/expense/new?job=${esc(id)}">+ Cost for this job</a><button class="btn small danger" data-act="del" data-c="jobs" data-id="${esc(id)}" data-fb="#/jobs">Delete job</button></div>`;
}

// ------------------------------------------------------------------ SALES
function docCard(kind, d) {
  const calc = docCalc(d);
  if (kind === 'quote') {
    return `<a class="card tap item" href="#/quote/${esc(d.id)}" style="text-decoration:none;color:inherit"><div class="grow"><div class="t">${esc(d.number)} · ${esc(d.clientName || '')}</div><div class="m">${esc(d.subject || '')} · ${fdate(d.date)}</div></div><div class="right"><div class="amt">${money(calc.total)}</div>${chip(quoteStatus(d))}</div></a>`;
  }
  const st = invStatus(d), bal = invBalance(d);
  return `<a class="card tap item" href="#/invoice/${esc(d.id)}" style="text-decoration:none;color:inherit"><div class="grow"><div class="t">${esc(d.number)} · ${esc(d.clientName || '')}</div><div class="m">${esc(d.subject || '')} · ${fdate(d.date)}</div>${bal > 0 && st !== 'Void' ? `<div class="m">Balance <b style="color:var(--ink)">${money(bal)}</b></div>` : ''}</div><div class="right"><div class="amt">${money(calc.total)}</div>${chip(st)}</div></a>`;
}
function vSales() {
  const tab = ROUTE.q.tab || 'invoices', f = ROUTE.q.f || 'all';
  let h = `<h1 class="page">Sales</h1>${tabs([['quotes', 'Quotes'], ['invoices', 'Invoices'], ['receipts', 'Receipts']], tab, '#/sales')}`;
  if (tab === 'quotes') {
    const list = all('quotes').sort((a, b) => (b.number || '').localeCompare(a.number || ''));
    h += list.length ? `<div class="list">${list.map(q => docCard('quote', q)).join('')}</div>` : '<div class="card empty">No quotes yet.</div>';
    h += `<a class="fab" href="#/edit/quote/new">+ New quote</a>`;
  } else if (tab === 'invoices') {
    let list = all('invoices').sort((a, b) => (b.number || '').localeCompare(a.number || ''));
    if (f === 'unpaid') list = list.filter(i => !i.void && invBalance(i) > 0);
    if (f === 'paid') list = list.filter(i => invStatus(i) === 'Paid');
    h += `<div class="tabs">${[['all', 'All'], ['unpaid', 'Not fully paid'], ['paid', 'Paid']].map(([k, l]) => `<a href="#/sales?tab=invoices&f=${k}" class="${k === f ? 'on' : ''}">${l}</a>`).join('')}</div>`;
    if (f === 'unpaid' && list.length) h += `<div class="card"><div class="row between"><b>Total owed</b><b class="num">${money(sum(list, invBalance))}</b></div></div>`;
    h += list.length ? `<div class="list">${list.map(i => docCard('invoice', i)).join('')}</div>` : '<div class="card empty">No invoices here.</div>';
    h += `<a class="fab" href="#/edit/invoice/new">+ New invoice</a>`;
  } else {
    const list = all('payments').sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.receiptNo || '').localeCompare(a.receiptNo || ''));
    h += list.length ? `<div class="list">${list.map(payCard).join('')}</div>` : '<div class="card empty">No receipts yet. A receipt is made each time you record a payment.</div>';
  }
  return h;
}
function payCard(p) {
  return `<a class="card tap item" href="#/receipt/${esc(p.id)}" style="text-decoration:none;color:inherit"><div class="grow"><div class="t">${esc(p.receiptNo || '')} · ${esc(p.clientName || 'Payment')}</div><div class="m">${fdate(p.date)} · ${esc(p.method || '')}${p.invoiceNo ? ' · for ' + esc(p.invoiceNo) : p.what ? ' · ' + esc(p.what) : ''}</div></div><div class="right"><div class="amt">${money(p.amount)}</div>${p.void ? chip('Void') : `<span class="small muted">tithe ${money(p.tithe)}</span>`}</div></a>`;
}

// ---- the document itself
function docHTML(kind, d) {
  const s = S();
  const c = get('clients', d.clientId) || {};
  const label = { quote: 'QUOTATION', invoice: 'INVOICE', receipt: 'RECEIPT' }[kind];
  const no = kind === 'receipt' ? d.receiptNo : d.number;
  const from = [s.address, s.phone && 'Phone ' + s.phone, s.email, s.facebook && 'Facebook: ' + s.facebook, s.tin && 'TIN ' + s.tin].filter(Boolean).map(esc).join('<br>');
  const to = [c.facebook && 'Messenger: ' + c.facebook, c.phone && 'Phone ' + c.phone, c.email, c.address].filter(Boolean).map(esc).join('<br>');
  let meta = `<div>No. <b>${esc(no)}</b></div><div>Date: ${fdate(d.date)}</div>`;
  if (kind === 'quote' && d.validUntil) meta += `<div>Valid until: ${fdate(d.validUntil)}</div>`;
  if (kind === 'invoice' && d.dueDate) meta += `<div>Due: ${fdate(d.dueDate)}</div>`;
  let body = '';
  if (kind === 'receipt') {
    const inv = get('invoices', d.invoiceId);
    const bal = inv ? invBalanceAfter(inv, d) : null;
    body = `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
      <div><div class="small" style="color:#666">Amount received</div><div class="receipt-amt">${money(d.amount)}</div><div>${esc(d.method || '')}${d.ref ? ' · Ref ' + esc(d.ref) : ''}</div></div>
      <span class="stamp ${d.void ? 'void' : ''}">${d.void ? 'VOID' : 'PAID'}</span></div>
      <table style="margin-top:12px"><tbody>
      ${inv ? `<tr><td>For invoice</td><td class="n"><b>${esc(inv.number)}</b></td></tr><tr><td>${esc(inv.subject || 'Invoice total')}</td><td class="n">${money(docCalc(inv).total)}</td></tr><tr><td>Balance still to pay</td><td class="n"><b>${money(Math.max(0, bal))}</b></td></tr>` : `<tr><td>For</td><td class="n">${esc(d.what || 'Services')}</td></tr>`}
      </tbody></table>
      ${s.receiptNote ? `<div class="doc-box">${esc(s.receiptNote)}</div>` : ''}`;
  } else {
    const k = docCalc(d);
    const paid = kind === 'invoice' ? invPaid(d.id) : 0, bal = r2(k.total - paid);

    body = `${d.subject ? `<div class="doc-subject">${esc(d.subject)}</div>` : ''}
    <table><thead><tr><th>Description</th><th class="n">Qty</th><th class="n">Rate</th><th class="n">Amount</th></tr></thead><tbody>
    ${k.items.map(it => `<tr><td><b>${esc(it.name || '')}</b>${it.desc ? `<div class="desc">${esc(it.desc)}</div>` : ''}</td><td class="n">${esc(num(it.qty))}</td><td class="n">${money(it.shownRate)}</td><td class="n">${money(it.amount)}</td></tr>`).join('')}
    ${k.discounts.map(x => `<tr class="disc"><td colspan="3">${esc(x.label)}</td><td class="n">−${money(x.amount)}</td></tr>`).join('')}
    </tbody></table>
    <div class="doc-sum">
      ${k.discounts.length ? `<div><span>Subtotal</span><span>${money(k.subtotal)}</span></div><div><span>Discount</span><span>−${money(k.discountTotal)}</span></div>` : ''}
      <div class="tot"><span>Total (AUD)</span><span>${money(k.total)}</span></div>
      ${kind === 'invoice' && paid > 0 ? `<div><span>Paid</span><span>−${money(paid)}</span></div>` : ''}
      ${kind === 'invoice' && !d.void ? (bal > 0 ? `<div class="due"><span>Balance due</span><span>${money(bal)}</span></div>` : `<div style="justify-content:flex-end"><span class="stamp">PAID</span></div>`) : ''}
      ${kind === 'invoice' && d.void ? `<div style="justify-content:flex-end"><span class="stamp void">VOID</span></div>` : ''}
    </div>
    ${(kind === 'invoice' && !d.void && bal > 0) || kind === 'quote' ? payHTML(d) : ''}
    ${d.notes ? `<div class="doc-box"><h4>Notes</h4>${esc(d.notes)}</div>` : ''}
    ${d.terms ? `<div class="doc-box"><h4>Terms</h4>${esc(d.terms)}</div>` : ''}`;
  }
  return `<article class="doc" id="doc">
    <div class="doc-head"><img src="logo.png" alt="${esc(s.bizName)}"><div class="doc-title"><h1>${label}</h1>${meta}</div></div>
    <div class="doc-body">
      <div class="doc-parties"><div><h4>From</h4><p><b>${esc(s.bizName)}</b>${s.owner ? '<br>' + esc(s.owner) : ''}<br>${from}</p></div>
      <div><h4>${kind === 'receipt' ? 'Received from' : kind === 'quote' ? 'Prepared for' : 'Bill to'}</h4><p><b>${esc(d.clientName || c.name || '')}</b>${to ? '<br>' + to : ''}</p></div></div>
      ${body}
    </div>
    <div class="doc-foot"><b>${esc(s.bizName)}</b> · ${esc(s.tagline)}</div>
  </article>`;
}
function invBalanceAfter(inv, pay) {
  // balance right after this payment (payments up to and including it, by date then time)
  const total = docCalc(inv).total;
  const upto = invPayments(inv.id).filter(p => (p.date || '') < (pay.date || '') || ((p.date || '') === (pay.date || '') && (p.createdAt || 0) <= (pay.createdAt || 0)));
  return r2(total - sum(upto, 'amount'));
}
function shareText(kind, d) {
  const s = S();
  const lines = [s.bizName + ' — ' + { quote: 'Quotation', invoice: 'Invoice', receipt: 'Receipt' }[kind] + ' ' + (kind === 'receipt' ? d.receiptNo : d.number)];
  if (kind === 'receipt') {
    lines.push('Received with thanks: ' + money(d.amount) + ' (' + (d.method || '') + ') on ' + fdate(d.date));
    const inv = get('invoices', d.invoiceId);
    if (inv) { lines.push('For invoice ' + inv.number + (inv.subject ? ' — ' + inv.subject : '')); lines.push('Balance still to pay: ' + money(Math.max(0, invBalanceAfter(inv, d)))); }
    if (s.receiptNote) lines.push('', s.receiptNote);
  } else {
    const k = docCalc(d);
    if (d.subject) lines.push(d.subject);
    lines.push('');
    k.items.forEach(it => lines.push('• ' + it.name + (num(it.qty) !== 1 ? ' x' + num(it.qty) : '') + ': ' + money(it.amount)));
    k.discounts.forEach(x => lines.push('• ' + x.label + ': −' + money(x.amount)));
    lines.push('Total: ' + money(k.total));
    if (kind === 'invoice') { const paid = invPaid(d.id); if (paid > 0) lines.push('Paid: ' + money(paid)); lines.push('Balance due: ' + money(Math.max(0, r2(k.total - paid)))); if (d.dueDate) lines.push('Due: ' + fdate(d.dueDate)); }

    if (kind === 'quote' && d.validUntil) lines.push('Valid until ' + fdate(d.validUntil));
    const pb = payBanks(d);
    if (pb.length) { lines.push('', 'Bank details:'); pb.forEach(b => lines.push((pb.length > 1 ? (b.label || 'Bank account') + ': ' : '') + b.details)); }
    if (d.notes) lines.push('', d.notes);
  }
  return lines.join('\n');
}
function vDoc(kind, id) {
  const c = kind === 'receipt' ? 'payments' : kind + 's';
  const d = get(c, id);
  const fb = '#/sales?tab=' + (kind === 'receipt' ? 'receipts' : c);
  if (!d) return backBtn('Sales', fb) + '<div class="card empty">Not found.</div>';
  let top = '', acts = '';
  if (kind === 'invoice') {
    const st = invStatus(d), bal = invBalance(d);
    const pays = invPayments(d.id);
    top = `<div class="row wrap" style="margin:-4px 0 10px">${chip(st)}${d.gov ? '<span class="chip blue">Government: grossed up for 5% withholding</span>' : ''}</div>`;
    if (!d.void && bal > 0) acts += `<a class="btn primary" href="#/pay/new?invoice=${esc(id)}">Record payment</a>`;
    acts += `<a class="btn" href="#/edit/invoice/${esc(id)}">Edit</a>`;
    if (pays.length) top += `<div class="card"><b>Payments</b>${pays.map(p => `<a class="row between" href="#/receipt/${esc(p.id)}" style="padding:6px 0;text-decoration:none;color:inherit"><span>${fdate(p.date)} · ${esc(p.receiptNo)} · ${esc(p.method || '')}</span><b class="num">${money(p.amount)}</b></a>`).join('')}</div>`;
    if (d.gov) top += `<div class="banner blue"><div>After the 5% government withholding you should receive about <b>${money(r2(docCalc(d).total * 0.95))}</b>. Government payments need a Treasury payment voucher (PV), so expect a wait and follow up.</div></div>`;
  } else if (kind === 'quote') {
    const st = quoteStatus(d);
    top = `<div class="row wrap" style="margin:-4px 0 10px">${chip(st)}${d.gov ? '<span class="chip blue">Government: grossed up for 5% withholding</span>' : ''}</div>`;
    if (d.invoiceId && get('invoices', d.invoiceId)) top += `<div class="banner green"><div>Turned into invoice <a href="#/invoice/${esc(d.invoiceId)}">${esc(get('invoices', d.invoiceId).number)}</a>.</div></div>`;
    else acts += `<button class="btn primary" data-act="toinvoice" data-id="${esc(id)}">Accepted: make invoice</button>`;
    acts += `<a class="btn" href="#/edit/quote/${esc(id)}">Edit</a>`;
    if (st === 'Open' || st === 'Expired') acts += `<button class="btn" data-act="quotestatus" data-id="${esc(id)}" data-s="Declined">Declined</button>`;
  } else {
    top = `<div class="row wrap" style="margin:-4px 0 10px">${d.void ? chip('Void') : '<span class="chip green">Received</span>'}<span class="chip gold">Tithe set aside ${money(d.tithe)}</span></div>`;
    acts += `<a class="btn" href="#/pay/${esc(id)}">Edit</a>`;
  }
  const more = kind === 'invoice' ? (d.void ? `<button class="btn small" data-act="void" data-c="invoices" data-id="${esc(id)}" data-v="0">Restore (un-void)</button>` : `<button class="btn small danger" data-act="void" data-c="invoices" data-id="${esc(id)}" data-v="1">Void this invoice</button>`)
    : kind === 'quote' ? `<button class="btn small danger" data-act="del" data-c="quotes" data-id="${esc(id)}" data-fb="#/sales?tab=quotes">Delete quote</button>`
    : (d.void ? `<button class="btn small" data-act="void" data-c="payments" data-id="${esc(id)}" data-v="0">Restore payment</button>` : `<button class="btn small danger" data-act="void" data-c="payments" data-id="${esc(id)}" data-v="1">Void this payment</button>`);
  return `${backBtn('Sales', fb)}<h1 class="page noprint">${esc(kind === 'receipt' ? d.receiptNo : d.number)}</h1>
    <div class="docwrap"><div class="docside noprint">${top}
    <div class="actions">${acts}<button class="btn" data-act="jpg" data-kind="${kind}" data-id="${esc(id)}">Save as image (JPG)</button><button class="btn" data-act="print" data-kind="${kind}" data-id="${esc(id)}">Print / PDF</button><button class="btn" data-act="share" data-kind="${kind}" data-id="${esc(id)}">Share text</button></div>
    </div><div class="docmain">${docHTML(kind, d)}</div>
    <div class="docside2 noprint"><div class="actions">${more}</div>
    <p class="small muted">Image (JPG): best for Messenger and chats. On a phone it opens the share menu so you can send it straight away. Print / PDF: for NGOs, government and businesses that need a formal PDF (choose "Save as PDF" as the printer).</p></div></div>`;
}

// ------------------------------------------------------------------ MONEY
function vMoney() {
  const tab = ROUTE.q.tab || 'income';
  let h = `<h1 class="page">Money</h1>${tabs([['income', 'Income'], ['expenses', 'Expenses'], ['tithe', 'Tithe'], ['growth', 'Growth']], tab, '#/money')}`;
  if (tab === 'income') {
    const list = all('payments').sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    h += groupByMonth(list, payCard, p => p.void ? 0 : p.amount, 'Record payments from an invoice, or add income that had no invoice.');
    h += `<a class="fab" href="#/pay/new">+ Payment in</a>`;
  } else if (tab === 'expenses') {
    const list = all('expenses').sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    h += groupByMonth(list, x => `<a class="card tap item" href="#/edit/expense/${esc(x.id)}" style="text-decoration:none;color:inherit"><div class="grow"><div class="t">${esc(x.category)}</div><div class="m">${fdate(x.date)}${x.payee ? ' · ' + esc(x.payee) : ''}${x.note ? ' · ' + esc(x.note) : ''}</div></div><div class="amt">−${money(x.amount)}</div></a>`, x => x.amount, 'No expenses yet.');
    h += `<a class="fab" href="#/edit/expense/new">+ Expense</a>`;
  } else if (tab === 'tithe') h += vTithe();
  else h += vGrowth();
  return h;
}
function groupByMonth(list, card, val, emptyMsg) {
  if (!list.length) return `<div class="card empty">${esc(emptyMsg)}</div>`;
  const g = {};
  list.forEach(x => { const k = (x.date || '').slice(0, 7) || 'No date'; (g[k] = g[k] || []).push(x); });
  return Object.keys(g).sort().reverse().map(k => `<div class="monthhead"><span>${k === 'No date' ? k : monthName(k)}</span><span class="num">${money(sum(g[k], val))}</span></div><div class="list">${g[k].map(card).join('')}</div>`).join('');
}
function vTithe() {
  const t = titheSummary(), s = S();
  const gifts = all('tithes').sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const recent = all('payments').filter(p => !p.void).sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 12);
  return `<div class="split"><div><div class="card tithe"><div class="k small muted" style="font-weight:700;text-transform:uppercase;letter-spacing:.04em">Tithe to give now</div>
    <div style="font-size:30px;font-weight:900" class="num">${money(Math.max(0, t.balance))}</div>
    <div class="small">Set aside from business payments: <b>${money(t.due)}</b> · Given: <b>${money(t.given)}</b>${t.balance < 0 ? ` · Ahead by <b>${money(-t.balance)}</b>` : ''}</div>
    <p class="verse">"Honour the LORD with thy substance, and with the firstfruits of all thine increase." Proverbs 3:9 (KJV)</p>
    <a class="btn primary block" href="#/edit/tithe/new" style="margin-top:8px">Record tithe given</a></div>
    <p class="small muted">${num(s.titheRate) || 10}% of every business payment received is set aside first, ${s.titheRoundUp === false ? 'to the cent' : 'rounded up to the next dollar'}.</p>
    <h2>Tithe given</h2>
    ${gifts.length ? `<div class="list">${gifts.map(g => `<a class="card tap item" href="#/edit/tithe/${esc(g.id)}" style="text-decoration:none;color:inherit"><div class="grow"><div class="t">${esc(g.to || 'Tithe')}</div><div class="m">${fdate(g.date)}${g.method ? ' · ' + esc(g.method) : ''}${g.note ? ' · ' + esc(g.note) : ''}</div></div><div class="amt">${money(g.amount)}</div></a>`).join('')}</div>` : '<div class="card empty">No tithe recorded yet.</div>'}
    </div><div><h2>Set aside from recent payments</h2>
    ${recent.length ? `<div class="card"><table class="t"><thead><tr><th>Date</th><th>From</th><th class="n">Received</th><th class="n">Tithe</th></tr></thead><tbody>${recent.map(p => `<tr><td>${fdate(p.date)}</td><td>${esc(p.clientName || p.what || '')}</td><td class="n">${money(p.amount)}</td><td class="n">${money(p.tithe)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="card empty">No payments yet.</div>'}</div></div>`;
}
function vGrowth() {
  const s = S();
  const years = new Set([today().slice(0, 4)]);
  all('payments').forEach(p => p.date && years.add(p.date.slice(0, 4)));
  all('expenses').forEach(x => x.date && years.add(x.date.slice(0, 4)));
  const yrs = Array.from(years).sort().reverse();
  const y = ROUTE.q.y && years.has(ROUTE.q.y) ? ROUTE.q.y : yrs[0];
  const pays = all('payments').filter(p => !p.void && (p.date || '').startsWith(y));
  const exps = all('expenses').filter(x => (x.date || '').startsWith(y));
  const gifts = all('tithes').filter(g => (g.date || '').startsWith(y));
  const inc = [], out = [];
  for (let m = 1; m <= 12; m++) { const k = y + '-' + pad(m); inc.push(sum(pays.filter(p => p.date.startsWith(k)), 'amount')); out.push(sum(exps.filter(x => x.date.startsWith(k)), 'amount')); }
  const tIn = sum(inc, v => v), tOut = sum(out, v => v), target = num(s.targets[y]);
  const max = Math.max(1, ...inc, ...out);
  const W = 340, H = 150, bw = 10;
  const bars = inc.map((v, i) => { const x = 8 + i * 27.5, hi = v / max * (H - 24), ho = out[i] / max * (H - 24); return `<rect x="${x}" y="${H - 16 - hi}" width="${bw}" height="${hi}" rx="2" fill="#4A7FB5"><title>${MON[i]} income ${money(v)}</title></rect><rect x="${x + bw + 1}" y="${H - 16 - ho}" width="${bw}" height="${ho}" rx="2" fill="#1A2433"><title>${MON[i]} expenses ${money(out[i])}</title></rect><text x="${x + bw}" y="${H - 3}" font-size="9" text-anchor="middle" fill="#6B7686">${MON[i][0]}</text>`; }).join('');
  const bySvc = {};
  all('invoices').filter(i => !i.void && (i.date || '').startsWith(y)).forEach(i => docCalc(i).items.forEach(it => { const k = it.name || 'Other'; bySvc[k] = r2((bySvc[k] || 0) + it.amount); }));
  const byClient = {}; pays.forEach(p => { const k = p.clientName || p.what || 'Other'; byClient[k] = r2((byClient[k] || 0) + num(p.amount)); });
  const byCat = {}; exps.forEach(x => { byCat[x.category] = r2((byCat[x.category] || 0) + num(x.amount)); });
  const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n || 6);
  const jobsDone = all('jobs').filter(j => ['Delivered', 'Closed'].includes(j.status) && (j.eventDate || '').startsWith(y)).length;
  return `<div class="row between"><b>Year</b>${sel('_year', yrs, y, 'data-act-change="year" style="width:auto"')}</div>
  <div class="kpis" style="margin-top:10px">
    <div class="stat hero"><div class="k">Income</div><div class="v">${money0(tIn)}</div></div>
    <div class="stat"><div class="k">Expenses</div><div class="v">${money0(tOut)}</div></div>
    <div class="stat"><div class="k">Profit</div><div class="v">${money0(tIn - tOut)}</div></div>
    <div class="stat tithe"><div class="k">Tithe given</div><div class="v">${money0(sum(gifts, 'amount'))}</div></div><div class="stat"><div class="k">Jobs delivered</div><div class="v">${jobsDone}</div></div></div>
  ${target ? `<div class="card" style="margin-top:10px"><div class="row between"><b>Target ${money0(target)}</b><span class="small muted">${Math.round(tIn / target * 100)}%</span></div><div class="bar" style="margin-top:6px"><span style="width:${Math.min(100, tIn / target * 100)}%"></span></div></div>` : ''}
  <div class="split" style="margin-top:10px"><div class="card" style="margin:0"><div class="row" style="gap:14px;font-size:13px"><span><b style="color:#4A7FB5">■</b> Income</span><span><b>■</b> Expenses</span></div>
    <svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Income and expenses by month">${bars}</svg></div>
  <div class="card" style="margin:0"><table class="t"><thead><tr><th>Month</th><th class="n">In</th><th class="n">Out</th><th class="n">Profit</th></tr></thead><tbody>
  ${inc.map((v, i) => v || out[i] ? `<tr><td>${MONTH[i]}</td><td class="n">${money0(v)}</td><td class="n">${money0(out[i])}</td><td class="n">${money0(v - out[i])}</td></tr>` : '').join('') || '<tr><td colspan="4" class="muted">No money recorded in ' + esc(y) + '.</td></tr>'}
  </tbody></table></div></div>
  <div class="cols3"><div><h2>Sales by service (invoiced)</h2>${tableOf(top(bySvc))}</div>
  <div><h2>Top clients (received)</h2>${tableOf(top(byClient))}</div>
  <div><h2>Spending by category</h2>${tableOf(top(byCat, 13))}</div></div>
  <div class="actions"><button class="btn" data-act="csv" data-y="${esc(y)}">Download ${esc(y)} as CSV (Excel)</button></div>`;
}
function tableOf(rows) { return rows.length ? `<div class="card"><table class="t"><tbody>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${money(v)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="card empty">Nothing yet.</div>'; }

// ------------------------------------------------------------------ MORE
function vMore() {
  const link = (h, t, d) => `<a class="card tap item" href="${h}" style="text-decoration:none;color:inherit"><div class="grow"><div class="t">${t}</div><div class="m">${d}</div></div><span>›</span></a>`;
  return `<h1 class="page">More</h1><div class="list">
    ${link('#/clients', 'Clients', all('clients').length + ' clients')}
    ${link('#/ratecards', 'Event price lists', 'One A4 page per event to send to people who ask for prices')}
    ${link('#/services', 'Price list', 'Packages and prices used in quotes')}
    ${link('#/connect', 'Account and sync', SESSION ? 'Signed in as ' + esc(SESSION.email) + ' · last sync ' + ago(LAST_OK) : 'Not signed in')}
    ${link('#/settings', 'Business settings', 'Details on documents, numbers, deposit, tithe, targets')}
    ${link('#/backup', 'Backup and export', 'Save a copy of everything, or restore one')}
    ${link('#/pin', 'Lock with a PIN', LS.get('pin', null) ? 'PIN is on for this device' : 'Off')}
    ${link('#/help', 'Help and setup', 'Sign in, install on any device, how sync works')}
  </div>
  ${installBtn()}
  <p class="small muted" style="text-align:center;margin-top:18px">Tongaa Books ${APP_VERSION} · ${SESSION ? 'Signed in as ' + esc(SESSION.name) : 'Not signed in'}</p>`;
}
let installEvt = null;
function installBtn() { return installEvt ? `<button class="btn primary block" data-act="install">Install Tongaa Books on this device</button>` : ''; }

function vClients() {
  const q = (ROUTE.q.s || '').toLowerCase();
  const list = all('clients').filter(c => !q || (c.name + ' ' + (c.facebook || '') + ' ' + (c.phone || '')).toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name));
  return `${backBtn('More', '#/more')}<h1 class="page">Clients</h1>
  <input type="search" placeholder="Search name, Messenger or phone" value="${esc(ROUTE.q.s || '')}" data-act-input="clientsearch" style="margin-bottom:10px">
  ${list.length ? `<div class="list">${list.map(c => `<a class="card tap item" href="#/client/${esc(c.id)}" style="text-decoration:none;color:inherit"><div class="grow"><div class="t">${esc(c.name)}</div><div class="m">${esc([c.type, c.facebook, c.phone].filter(Boolean).join(' · '))}</div></div><span>›</span></a>`).join('')}</div>` : '<div class="card empty">No clients yet. They are added when you make a booking, quote or invoice.</div>'}
  <a class="fab" href="#/edit/client/new">+ Client</a>`;
}
function vClient(id) {
  const c = get('clients', id);
  if (!c) return backBtn('Clients', '#/clients') + '<div class="card empty">Not found.</div>';
  const jobs = all('jobs').filter(j => j.clientId === id), invs = all('invoices').filter(i => i.clientId === id), qs = all('quotes').filter(q => q.clientId === id);
  const pays = all('payments').filter(p => p.clientId === id && !p.void);
  const owed = sum(invs.filter(i => !i.void), invBalance);
  return `${backBtn('Clients', '#/clients')}<h1 class="page">${esc(c.name)}</h1>
  <div class="card">${[['Type', c.type], ['Messenger / Facebook', c.facebook], ['Phone', c.phone], ['Email', c.email], ['Address', c.address]].filter(x => x[1]).map(([k, v]) => `<div><b>${k}:</b> ${esc(v)}</div>`).join('')}${c.notes ? `<div style="white-space:pre-line;margin-top:6px">${esc(c.notes)}</div>` : ''}</div>
  <div class="grid2"><div class="stat"><div class="k">Paid you</div><div class="v">${money0(sum(pays, 'amount'))}</div></div><div class="stat"><div class="k">Owes</div><div class="v">${money0(owed)}</div></div></div>
  <div class="actions"><a class="btn" href="#/edit/client/${esc(id)}">Edit</a><a class="btn" href="#/edit/job/new?client=${esc(id)}">+ Booking</a><a class="btn" href="#/edit/quote/new?client=${esc(id)}">+ Quote</a><a class="btn" href="#/edit/invoice/new?client=${esc(id)}">+ Invoice</a></div>
  ${jobs.length ? '<h2>Jobs</h2><div class="list">' + jobs.map(jobCard).join('') + '</div>' : ''}
  ${qs.length || invs.length ? '<h2>Quotes and invoices</h2>' + qs.map(q => docCard('quote', q)).join('') + invs.map(i => docCard('invoice', i)).join('') : ''}
  <div class="actions"><button class="btn small danger" data-act="del" data-c="clients" data-id="${esc(id)}" data-fb="#/clients">Delete client</button></div>`;
}
function vServices() {
  const list = all('services').sort((a, b) => (a.sort || 0) - (b.sort || 0) || a.name.localeCompare(b.name));
  return `${backBtn('More', '#/more')}<h1 class="page">Price list</h1><p class="sub">Other services for quotes and invoices. Event packages (weddings, birthdays, graduations…) come from <a href="#/ratecards">Event price lists</a> and show in quotes automatically. Faded items are hidden from quotes; open one and tick "Show in the price list" to use it again. Discounts go on the quote or invoice as a separate line.</p>
  <div class="list">${list.map(v => `<a class="card tap item" href="#/edit/service/${esc(v.id)}" style="text-decoration:none;color:inherit;${v.active === false ? 'opacity:.5' : ''}"><div class="grow"><div class="t">${esc(v.name)}</div><div class="m">${esc(v.desc || '')}</div></div><div class="amt">${money(v.price)}</div></a>`).join('')}</div>
  <a class="fab" href="#/edit/service/new">+ Service</a>`;
}

// ------------------------------------------------------------------ EVENT PRICE LISTS
// "Weddings" + "Photos Only" -> "Wedding: Photos Only" (event name made singular for the quote line)
function rcItemName(ev, pkg) { const e = String(ev || '').trim().replace(/ies$/i, 'y').replace(/(Parties)$/i, 'Party').replace(/s$/i, ''); return (e ? e + ': ' : '') + pkg; }
function rcSorted() { return all('ratecards').sort((a, b) => (a.sort || 0) - (b.sort || 0) || String(a.event).localeCompare(String(b.event))); }
function rcPackages(d) { return (Array.isArray(d.packages) ? d.packages : []).filter(p => p && (p.name || p.price)); }
function vRatecards() {
  const list = rcSorted();
  return `${backBtn('More', '#/more')}<h1 class="page">Event price lists</h1>
  <p class="sub">One A4 page for each kind of event. Open one, then save it as an image (JPG) for Messenger or as a PDF.</p>
  ${needServerUpdate ? '<div class="banner red"><div><b>Not saved to the Google Sheet yet.</b> Paste the new Code.gs into Apps Script and deploy a new version. Until then, price list changes stay on this device.</div></div>' : ''}
  ${list.length ? `<div class="list">${list.map(r => { const ps = rcPackages(r); const lo = ps.length ? Math.min(...ps.map(p => num(p.price))) : 0;
    return `<a class="card tap item" href="#/ratecard/${esc(r.id)}" style="text-decoration:none;color:inherit;${r.active === false ? 'opacity:.5' : ''}"><div class="grow"><div class="t">${esc(r.event)}</div><div class="m">${ps.length} package${ps.length === 1 ? '' : 's'}${ps.length ? ' · from ' + money0(lo) : ''}${r.active === false ? ' · hidden' : ''}</div></div><span>›</span></a>`; }).join('')}</div>` : '<div class="card empty">No event price lists yet.</div>'}
  <a class="fab" href="#/edit/ratecard/new">+ Event</a>`;
}
function rcHTML(d) {
  const s = S();
  const contact = [s.phone && 'Phone ' + s.phone, s.email, s.facebook && 'Facebook: ' + s.facebook].filter(Boolean).map(esc).join(' &nbsp;·&nbsp; ');
  const pay = String(d.payment || '').split('\n').map(x => x.trim()).filter(Boolean);
  const ps = rcPackages(d);
  return `<article class="doc rc" id="doc">
    <div class="doc-head"><img src="logo.png" alt="${esc(s.bizName)}"><div class="doc-title"><h1>PRICE LIST</h1><div class="rc-event">${esc(d.event || '')}</div>${d.validFrom ? `<div>Prices from ${fdate(d.validFrom)}</div>` : ''}</div></div>
    <div class="doc-body">
      ${d.coverage ? `<div class="rc-cover"><h4>What we cover</h4>${esc(d.coverage)}</div>` : ''}
      <table class="rc-table"><thead><tr><th>Package</th><th class="n">Price</th></tr></thead><tbody>
      ${ps.map(p => `<tr><td><div class="rc-name">${esc(p.name || '')}</div>${p.desc ? `<div class="desc">${esc(p.desc)}</div>` : ''}</td><td class="n rc-price">${money0(num(p.price))}</td></tr>`).join('')}
      </tbody></table>
      <p class="rc-aud">All prices are in Australian dollars (AUD).</p>
      ${d.notes ? `<div class="doc-box"><h4>Good to know</h4>${esc(d.notes)}</div>` : ''}
      ${pay.length ? `<div class="doc-box rc-pay"><h4>Payment</h4><ul>${pay.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      <div class="rc-contact"><b>To book, message ${esc(s.bizName)}</b>${contact ? '<br>' + contact : ''}</div>
    </div>
    <div class="doc-foot"><b>${esc(s.bizName)}</b> · ${esc(s.tagline)}</div>
  </article>`;
}
function rcFileName(d) { return (S().bizName + ' Price List - ' + (d.event || 'Event')).replace(/[\\/:*?"<>|]+/g, '-'); }
function vRatecard(id) {
  const d = get('ratecards', id);
  if (!d) return backBtn('Event price lists', '#/ratecards') + '<div class="card empty">Not found.</div>';
  const nm = esc(rcFileName(d));
  return `${backBtn('Event price lists', '#/ratecards')}<h1 class="page noprint">${esc(d.event)}</h1>
    <div class="docwrap"><div class="docside noprint">
    <div class="actions"><button class="btn primary" data-act="jpg" data-kind="ratecard" data-id="${esc(id)}" data-name="${nm}">Save as image (JPG)</button><button class="btn" data-act="print" data-kind="ratecard" data-id="${esc(id)}" data-name="${nm}">Print / PDF</button><a class="btn" href="#/edit/ratecard/${esc(id)}">Edit prices</a></div>
    </div><div class="docmain">${rcHTML(d)}</div>
    <div class="docside2 noprint"><p class="small muted">Image (JPG): best for Messenger. On a phone it opens the share menu so you can send it straight away. Print / PDF: for NGOs, government and businesses that need a formal PDF. Both are A4.</p></div></div>`;
}
function eRatecard(id) {
  const r = id !== 'new' ? get('ratecards', id) : null;
  const d = r || { event: '', coverage: '', packages: [], payment: RC_PAY, notes: '', active: true };
  const ps = rcPackages(d).slice();
  const rows = Math.max(6, ps.length + 1);
  let pk = '';
  for (let i = 0; i < rows; i++) {
    const p = ps[i] || {};
    pk += `<div class="card" style="background:#FBFBFC;padding:10px 12px;margin:8px 0"><div class="small muted" style="margin-bottom:4px">Package ${i + 1}${i >= ps.length ? ' (leave empty if not needed)' : ''}</div>
      <div class="grid2">${field('Name', inp('p_name_' + i, p.name, 'text', 'placeholder="e.g. Photos Only"'))}${field('Price (AUD)', inp('p_price_' + i, p.price, 'number', 'step="1" min="0" inputmode="decimal"'))}</div>
      ${field("What's included", area('p_desc_' + i, p.desc, 'rows="2"'))}</div>`;
  }
  const inner = `${field('Event', inp('event', d.event, 'text', 'required placeholder="e.g. Weddings, Birthday Parties, Church Events"'))}
  ${field('What you cover', area('coverage', d.coverage, 'rows="2" placeholder="e.g. Night only, during the party (up to 4 hours)."'))}
  <fieldset><legend>Packages</legend>${pk}</fieldset>
  ${field('Good to know (optional)', area('notes', d.notes, 'rows="2" placeholder="e.g. Delivery time, travel to outer islands, extra hours"'))}
  ${field('Payment (one point per line)', area('payment', d.payment, 'rows="5"'))}
  <div class="grid2">${field('Prices from (optional)', inp('validFrom', d.validFrom, 'date'))}${field('Order in the list', inp('sort', d.sort != null ? d.sort : 10, 'number', 'step="1"'))}</div>
  ${check('active', d.active !== false, 'Show this event in the list')}`;
  return formShell(r ? 'Edit ' + (d.event || 'event') : 'New event price list', r ? '#/ratecard/' + id : '#/ratecards', inner, 'ratecard', id, 'ratecards');
}

// one menu for quotes and invoices: event packages (from Event price lists) first, then other services
function addPicker(svcs) {
  const og = (label, opts) => opts.length ? `<optgroup label="${esc(label)}">${opts.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('')}</optgroup>` : '';
  const ev = rcSorted().filter(r => r.active !== false).map(r => og(r.event, rcPackages(r).map((p, i) => ['rc:' + r.id + ':' + i, p.name + ' — ' + money(num(p.price))]))).join('');
  return `<select name="_addsvc" data-act-change="addsvc" style="flex:1"><option value="">+ Add from price list…</option>${ev}${og(ev ? 'Other services' : 'Price list', svcs.map(v => [v.id, v.name + ' — ' + money(v.price)]))}</select>`;
}

// ------------------------------------------------------------------ EDIT FORMS
function vEdit(kind, id) {
  const fn = { job: eJob, client: eClient, service: eService, ratecard: eRatecard, quote: eDocForm, invoice: eDocForm, expense: eExpense, tithe: eTithe }[kind];
  return fn ? fn(id, kind) : '<div class="card empty">Unknown form.</div>';
}
function formShell(title, fb, inner, name, id, delC) {
  return `${backBtn('Cancel', fb)}<h1 class="page">${esc(title)}</h1><form data-form="${name}" data-id="${esc(id || 'new')}" autocomplete="off">${inner}
  <div class="savebar"><button class="btn primary" type="submit">Save</button></div>
  ${delC && id && id !== 'new' ? `<div class="actions"><button type="button" class="btn small danger" data-act="del" data-c="${delC}" data-id="${esc(id)}" data-fb="${esc(fb)}">Delete</button></div>` : ''}</form>`;
}
function eJob(id) {
  const j = id !== 'new' ? get('jobs', id) : null;
  const d = j || { status: 'Booked', clientId: ROUTE.q.client || '', eventType: 'Wedding', eventDate: '' };
  const inner = `${clientPicker(d.clientId)}
  <div class="grid2">${field('Event', sel('eventType', EVENT_TYPES, d.eventType))}${field('Status', sel('status', JOB_STATUS.map(s => [s, JOB_LABEL[s] || s]), d.status))}</div>
  ${field('For (name on the video title)', inp('honoree', d.honoree, 'text', 'placeholder="e.g. Tekoba Iaokabu, or Timon & Tien"'))}
  <div class="grid2">${field('Event date', inp('eventDate', d.eventDate, 'date'))}${field('Start time', inp('eventTime', d.eventTime, 'time'))}</div>
  ${field('Venue', inp('venue', d.venue))}
  ${field('Date for the YouTube title', inp('titleDate', d.titleDate, 'date'), 'For birthdays use the birthday itself, not the party date. Leave empty to use the event date.')}
  ${field('What they want', inp('wants', d.wants, 'text', 'placeholder="e.g. Photo + Video Combo"'))}
  ${field('Notes', area('notes', d.notes))}
  <fieldset><legend>Delivery</legend>${check('photosDone', d.photosDone, 'Photos delivered')}${check('videoDone', d.videoDone, 'Video delivered')}${field('YouTube link', inp('ytLink', d.ytLink, 'url', 'placeholder="https://youtu.be/…"'))}</fieldset>`;
  return formShell(j ? 'Edit booking' : 'New booking', j ? '#/job/' + id : '#/jobs', inner, 'job', id, 'jobs');
}
function eClient(id) {
  const c = id !== 'new' ? get('clients', id) : null, d = c || { type: 'Private' };
  const inner = `${field('Name', inp('name', d.name, 'text', 'required'))}${field('Type', sel('type', CLIENT_TYPES, d.type), 'Government clients get prices grossed up for the 5% withholding.')}
  ${field('Messenger / Facebook name', inp('facebook', d.facebook))}<div class="grid2">${field('Phone', inp('phone', d.phone, 'tel'))}${field('Email', inp('email', d.email, 'email'))}</div>
  ${field('Address / office', inp('address', d.address))}${field('Notes', area('notes', d.notes))}`;
  return formShell(c ? 'Edit client' : 'New client', c ? '#/client/' + id : '#/clients', inner, 'client', id, 'clients');
}
function eService(id) {
  const v = id !== 'new' ? get('services', id) : null, d = v || { active: true, price: '' };
  const inner = `${field('Name', inp('name', d.name, 'text', 'required'))}${field('What is included', area('desc', d.desc))}
  <div class="grid2">${field('Price (AUD)', inp('price', d.price, 'number', 'step="0.01" min="0" inputmode="decimal" required'))}${field('Category', inp('category', d.category))}</div>
  ${check('active', d.active !== false, 'Show in the price list')}`;
  return formShell(v ? 'Edit service' : 'New service', '#/services', inner, 'service', id, 'services');
}
function eExpense(id) {
  const x = id !== 'new' ? get('expenses', id) : null, d = x || { date: today(), category: EXP_CATS[0], method: 'Cash', jobId: ROUTE.q.job || '' };
  const jobs = [['', '— Not for one job —']].concat(all('jobs').sort((a, b) => (b.eventDate || '').localeCompare(a.eventDate || '')).slice(0, 60).map(j => [j.id, jobName(j) + (j.eventDate ? ' · ' + fdate(j.eventDate) : '')]));
  const inner = `<div class="grid2">${field('Date', inp('date', d.date, 'date', 'required'))}${field('Amount (AUD)', inp('amount', d.amount, 'number', 'step="0.01" min="0" inputmode="decimal" required'))}</div>
  ${field('Category', sel('category', EXP_CATS, d.category))}${field('Paid to', inp('payee', d.payee, 'text', 'placeholder="e.g. DHL, Epidemic Sound, fuel station"'))}
  ${field('Paid by', sel('method', METHODS, d.method))}${field('For a job (optional)', sel('jobId', jobs, d.jobId))}${field('Note', inp('note', d.note))}`;
  return formShell(x ? 'Edit expense' : 'New expense', '#/money?tab=expenses', inner, 'expense', id, 'expenses');
}
function eTithe(id) {
  const g = id !== 'new' ? get('tithes', id) : null, s = S();
  const d = g || { date: today(), amount: Math.max(0, titheSummary().balance) || '', to: s.titheTo, method: 'Bank transfer' };
  const inner = `<div class="grid2">${field('Date', inp('date', d.date, 'date', 'required'))}${field('Amount (AUD)', inp('amount', d.amount, 'number', 'step="0.01" min="0" inputmode="decimal" required'))}</div>
  ${field('Given to', inp('to', d.to))}${field('How', sel('method', METHODS, d.method))}${field('Note / reference', inp('note', d.note))}`;
  return formShell(g ? 'Edit tithe' : 'Tithe given', '#/money?tab=tithe', inner, 'tithe', id, 'tithes');
}

// ---- quote / invoice editor
function eDocForm(id, kind) {
  const c = kind + 's', s = S();
  const existing = id !== 'new' ? get(c, id) : null;
  if (!EDIT || EDIT.kind !== kind || EDIT.id !== id) {
    let rec;
    if (existing) rec = JSON.parse(JSON.stringify(existing));
    else {
      const job = get('jobs', ROUTE.q.job), cl = get('clients', ROUTE.q.client || (job && job.clientId));
      rec = { date: today(), clientId: cl ? cl.id : '', jobId: job ? job.id : '', subject: job ? jobName(job) : '', items: [], discounts: [], gov: !!(cl && cl.type === 'Government'),
        notes: kind === 'quote' ? s.quoteNotes : s.invoiceNotes, terms: s.terms, payTo: s.defaultBank || 'all' };
      if (kind === 'quote') { rec.validUntil = addDays(rec.date, num(s.quoteValidDays) || 14); rec.status = 'Open'; } else rec.dueDate = addDays(rec.date, num(s.invoiceDueDays) || 7);
    }
    EDIT = { kind, id, rec };
  }
  const d = EDIT.rec;
  const jobs = [['', '— No booking linked —']].concat(all('jobs').sort((a, b) => (b.eventDate || '').localeCompare(a.eventDate || '')).slice(0, 80).map(j => [j.id, jobName(j) + (j.eventDate ? ' · ' + fdate(j.eventDate) : '')]));
  const svcs = all('services').filter(v => v.active !== false).sort((a, b) => (a.sort || 0) - (b.sort || 0));
  const inner = `${existing ? `<p class="sub">Number <b>${esc(existing.number)}</b></p>` : `<p class="sub">Number given when saved: <b>${esc(nextNumber(kind, d.date))}</b></p>`}
  ${clientPicker(d.clientId)}
  ${field('Booking', sel('jobId', jobs, d.jobId))}
  ${field('Subject', inp('subject', d.subject, 'text', 'placeholder="e.g. 1st Birthday | Tekoba Iaokabu"'))}
  <div class="grid2">${field('Date', inp('date', d.date, 'date', 'required'))}${kind === 'quote' ? field('Valid until', inp('validUntil', d.validUntil, 'date')) : field('Due date', inp('dueDate', d.dueDate, 'date'))}</div>
  <fieldset><legend>Items</legend><div id="items">${itemsHTML(d)}</div>
    <div class="row wrap">${addPicker(svcs)}<button type="button" class="btn small" data-act="additem">+ Custom line</button></div>
  </fieldset>
  <fieldset><legend>Discount</legend><div id="discounts">${discHTML(d)}</div>
    <div class="row wrap"><button type="button" class="btn small" data-act="adddisc">+ Discount line</button><button type="button" class="btn small" data-act="referral">10% referral discount</button></div>
    <div class="hint">The standard price stays on the document and the discount shows as its own line.</div></fieldset>
  ${check('gov', d.gov, 'Government job: gross up prices ÷ 0.95 for the 5% withholding')}
  ${banksOf(s).length ? field('Client pays into', sel('payTo', [['all', 'All accounts']].concat(banksOf(s).map(b => [b.id, b.label || 'Bank account'])), d.payTo || s.defaultBank || 'all')) : `<p class="hint">Add your bank accounts in More > Business settings to show them on documents.</p>`}
  <div class="totals" id="totals">${totalsHTML(d)}</div>
  ${field('Notes on the document', area('notes', d.notes))}${field('Terms', area('terms', d.terms))}
  ${kind === 'quote' && existing ? field('Status', sel('status', ['Open', 'Accepted', 'Declined', 'Invoiced'], d.status || 'Open')) : ''}`;
  return formShell(existing ? 'Edit ' + kind : 'New ' + kind, existing ? '#/' + kind + '/' + id : '#/sales?tab=' + c, inner, 'doc', id);
}
function itemsHTML(d) {
  if (!d.items.length) return '<p class="small muted">No items yet. Add one from the price list.</p>';
  return d.items.map((it, i) => `<div class="line-item" data-i="${i}">
    <div class="row"><input type="text" data-item="name" data-i="${i}" value="${esc(it.name)}" placeholder="Item" class="grow"><button type="button" class="btn small danger" data-act="delitem" data-i="${i}" aria-label="Remove">✕</button></div>
    <textarea data-item="desc" data-i="${i}" placeholder="What is included" style="min-height:52px;margin-top:6px">${esc(it.desc || '')}</textarea>
    <div class="row" style="margin-top:6px"><label class="small" style="width:44px">Qty</label><input type="number" data-item="qty" data-i="${i}" value="${esc(it.qty)}" step="0.5" min="0" inputmode="decimal" style="width:80px"><label class="small" style="width:44px;text-align:right">Rate</label><input type="number" data-item="rate" data-i="${i}" value="${esc(it.rate)}" step="0.01" min="0" inputmode="decimal" class="grow"></div>
  </div>`).join('');
}
function discHTML(d) {
  return (d.discounts || []).map((x, i) => `<div class="row" style="margin-bottom:6px"><input type="text" data-disc="label" data-i="${i}" value="${esc(x.label)}" class="grow"><input type="number" data-disc="amount" data-i="${i}" value="${esc(x.amount)}" step="0.01" min="0" inputmode="decimal" style="width:110px"><button type="button" class="btn small danger" data-act="deldisc" data-i="${i}" aria-label="Remove">✕</button></div>`).join('');
}
function totalsHTML(d) {
  const k = docCalc(d), dep = num(S().depositPct);
  return `${moneyLine('Subtotal' + (d.gov ? ' (grossed up)' : ''), k.subtotal)}${k.discountTotal ? moneyLine('Discount', -k.discountTotal) : ''}
  <div class="row between big"><span>Total</span><span class="num">${money(k.total)}</span></div>
  ${dep > 0 && dep < 100 ? moneyLine('Deposit to book (' + dep + '%)', r2(k.total * dep / 100), 'small') : ''}
  ${d.gov ? moneyLine('You receive after 5% withholding', r2(k.total * 0.95), 'small') : ''}`;
}

// ---- payment form
function vPay(id) {
  const p = id !== 'new' ? get('payments', id) : null;
  const inv = get('invoices', (p && p.invoiceId) || ROUTE.q.invoice);
  const s = S();
  const bal = inv ? invBalance(inv) + (p ? num(p.amount) : 0) : 0;
  const d = p || { date: today(), amount: inv ? bal : '', method: 'Cash', clientId: inv ? inv.clientId : '' };
  const dep = num(s.depositPct), total = inv ? docCalc(inv).total : 0;
  const quick = inv && !p ? `<div class="row wrap" style="margin:-4px 0 12px">${dep > 0 && dep < 100 && invPaid(inv.id) === 0 ? `<button type="button" class="btn small" data-act="setamt" data-v="${r2(total * dep / 100)}">Deposit ${dep}%: ${money(r2(total * dep / 100))}</button>` : ''}<button type="button" class="btn small" data-act="setamt" data-v="${bal}">Full balance: ${money(bal)}</button></div>` : '';
  const inner = `${inv ? `<div class="card"><b>${esc(inv.number)}</b> · ${esc(inv.clientName || '')}<div class="small muted">${esc(inv.subject || '')} · total ${money(total)} · balance ${money(bal)}</div></div>` : clientPicker(d.clientId) + field('What for', inp('what', d.what, 'text', 'placeholder="e.g. Banner design for church"'))}
  <div class="grid2">${field('Date', inp('date', d.date, 'date', 'required'))}${field('Amount (AUD)', inp('amount', d.amount, 'number', 'step="0.01" min="0.01" inputmode="decimal" required data-act-input="tithepreview"'))}</div>
  ${quick}
  <div class="grid2">${field('Paid by', sel('method', METHODS, d.method))}${field('Reference', inp('ref', d.ref, 'text', 'placeholder="Transfer ref"'))}</div>
  ${field('Note', inp('note', d.note))}
  <div class="banner amber" id="tithepreview">${titheLine(d.amount)}</div>`;
  return formShell(p ? 'Edit payment ' + (p.receiptNo || '') : 'Payment received', p ? '#/receipt/' + id : inv ? '#/invoice/' + inv.id : '#/money?tab=income', inner, 'pay', id + (inv ? '|' + inv.id : ''));
}
function titheLine(amount) { const a = num(amount); return a > 0 ? `<div>Tithe set aside from this payment: <b>${money(titheFor(a))}</b> (${num(S().titheRate) || 10}%). A receipt is made when you save.</div>` : '<div>Type the amount. The tithe is set aside automatically and a receipt is made.</div>'; }

// ------------------------------------------------------------------ SETTINGS / CONNECT / BACKUP / HELP / PIN
function vSettings() {
  const s = S(), y = new Date().getFullYear();
  const yrs = [y, y + 1, y + 2, y + 3].filter((v, i, a) => a.indexOf(v) === i);
  const inner = `<div class="fsgrid"><fieldset><legend>On your documents</legend>
    ${field('Business name', inp('bizName', s.bizName))}${field('Tagline', inp('tagline', s.tagline))}${field('Owner name', inp('owner', s.owner))}
    ${field('Address', inp('address', s.address))}<div class="grid2">${field('Phone', inp('phone', s.phone, 'tel'))}${field('Email', inp('email', s.email, 'email'))}</div>
    <div class="grid2">${field('Facebook', inp('facebook', s.facebook))}${field('TIN', inp('tin', s.tin))}</div>
  </fieldset>
  <fieldset><legend>Bank accounts clients pay into</legend>
    ${[0, 1, 2].map(i => { const b = banksOf(s)[i] || {}; return `<div class="line-item"><div class="small muted" style="font-weight:700">Account ${i + 1}${i ? ' (optional)' : ''}</div>
      ${field('Name for this account', inp('bank_label_' + i, b.label || '', 'text', `placeholder="${['e.g. Tongaa Graphics (ANZ)', 'e.g. Baorina (ANZ)', 'e.g. another account'][i]}"`))}
      ${field('Details shown to clients', area('bank_details_' + i, b.details || '', 'placeholder="Bank, account name, account number"'))}</div>`; }).join('')}
    ${field('Show on new quotes and invoices', sel('defaultBank', [['all', 'All accounts above']].concat(banksOf(s).map(b => [b.id, b.label || 'Bank account'])), s.defaultBank || 'all'), 'You can also choose per quote or invoice. Kept in your private Google Sheet, never in the app\'s code.')}
  </fieldset>
  <fieldset><legend>Numbers</legend>
    <div class="grid3">${field('Quote prefix', inp('quotePrefix', s.quotePrefix))}${field('Invoice prefix', inp('invoicePrefix', s.invoicePrefix))}${field('Receipt prefix', inp('receiptPrefix', s.receiptPrefix))}</div>
    <div class="grid3">${field('Next quote no.', inp('quoteNext', s.quoteNext, 'number', 'min="1"'))}${field('Next invoice no.', inp('invoiceNext', s.invoiceNext, 'number', 'min="1"'))}${field('Next receipt no.', inp('receiptNext', s.receiptNext, 'number', 'min="1"'))}</div>
    <div class="hint">Numbers look like ${esc(s.invoicePrefix)}${String(y).slice(2)}${pad(new Date().getMonth() + 1)}001: prefix, year and month, then a running number. To carry on from Zoho, set "Next invoice no." to your last Zoho number plus one.</div>
  </fieldset>
  <fieldset><legend>Quotes and invoices</legend>
    <div class="grid3">${field('Deposit %', inp('depositPct', s.depositPct, 'number', 'min="0" max="100"'))}${field('Quote valid (days)', inp('quoteValidDays', s.quoteValidDays, 'number', 'min="1"'))}${field('Invoice due (days)', inp('invoiceDueDays', s.invoiceDueDays, 'number', 'min="0"'))}</div>
    <div class="hint">0 = clients pay the full amount online before the event (your choice, Dec 2026). Any other % only adds a quick "deposit" button when you record a payment; documents never show a payment plan.</div>
    ${field('Quote notes', area('quoteNotes', s.quoteNotes))}${field('Invoice notes', area('invoiceNotes', s.invoiceNotes))}${field('Terms', area('terms', s.terms))}${field('Receipt message', area('receiptNote', s.receiptNote))}
  </fieldset>
  <fieldset><legend>Tithe</legend>
    <div class="grid2">${field('Tithe %', inp('titheRate', s.titheRate, 'number', 'min="1" step="0.5"'))}${field('Usually given to', inp('titheTo', s.titheTo))}</div>
    ${check('titheRoundUp', s.titheRoundUp !== false, 'Round each tithe up to the next dollar')}
  </fieldset>
  <fieldset><legend>Bookings and growth</legend>
    ${field('Pause bookings when this many projects wait for delivery', inp('bookingLimit', s.bookingLimit, 'number', 'min="1"'))}
    <div class="grid2">${yrs.map(v => field(v + ' income target', inp('target_' + v, s.targets[v] || '', 'number', 'min="0" step="100"'))).join('')}</div>
    <div class="hint">2027 is Year 1 of the Business Plan targets ($25,000, then $45,000, then $65,000).</div>
  </fieldset></div>`;
  return formShell('Business settings', '#/more', inner, 'settings', 'main');
}
function vConnect() {
  const n = Object.keys(OUTBOX).length;
  if (!SESSION) return `${backBtn('More', '#/more')}<h1 class="page">Account and sync</h1><div class="banner amber"><div><b>Not signed in</b>Records are kept on this device only until you sign in.</div></div><button class="btn primary" data-act="signin">Sign in with Google</button>`;
  return `${backBtn('More', '#/more')}<h1 class="page">Account and sync</h1>
  <div class="card"><div class="small muted">Signed in as</div><div style="font-size:19px;font-weight:800">${esc(SESSION.name)}</div><div class="muted">${esc(SESSION.email)}</div></div>
  <div class="banner ${syncState === 'err' ? 'red' : n ? 'amber' : 'green'}"><div><b>${syncState === 'err' ? 'The last sync failed' : n ? n + ' change(s) waiting to upload' : 'Everything is saved in your Google Sheet'}</b>Last good sync: ${ago(LAST_OK)}.${syncState === 'err' ? '<br>' + esc(syncMsg) : ''}</div></div>
  <div class="actions"><button class="btn primary" data-act="syncnow">Sync now</button><button class="btn danger" data-act="signout">Sign out of this device</button></div>
  <p class="small muted">Signing out removes the records from this device only. They stay safe in your Google Sheet and come back when you sign in again.</p>`;
}
function vBackup() {
  const counts = COLS.filter(c => c !== 'settings').map(c => `${all(c).length} ${c}`).join(' · ');
  return `${backBtn('More', '#/more')}<h1 class="page">Backup and export</h1>
  <div class="card"><b>On this device</b><div class="small muted">${esc(counts)}</div></div>
  <h2>Save a full copy</h2><p class="sub">A .json file with every record (also deleted ones). Keep it in your Google Drive or on your Kodak drive. It can restore everything.</p>
  <button class="btn primary block" data-act="exportjson">Download full backup (.json)</button>
  <h2>For Excel or Google Sheets</h2><p class="sub">Income, expenses and tithe given, one row each.</p>
  <button class="btn block" data-act="csv" data-y="all">Download all money as CSV</button>
  <h2>Restore</h2><p class="sub">Choose a backup file. Newer records are kept; nothing is deleted. Restored records are then uploaded to your Google Sheet.</p>
  <input type="file" accept=".json,application/json" data-act-change="importjson">`;
}
function vHelp() {
  return `${backBtn('More', '#/more')}<h1 class="page">Help and setup</h1>
  <div class="card"><h3>1. Sign in</h3><p class="small" style="margin:0">On any phone, tablet or computer, open the app and press <b>Sign in with Google</b>. Only the Google accounts listed in the <b>Users</b> tab of your Google Sheet can get in. Everything already on the device is uploaded after signing in.</p></div>
  <div class="card"><h3>2. Add or remove a person</h3><p class="small" style="margin:0">In the Google Sheet, Users tab: one row per person (Google email, name, Active). Type <b>No</b> in Active to stop someone. They are signed out on their next sync.</p></div>
  <div class="card"><h3>3. Install the app</h3><p class="small" style="margin:0"><b>Samsung (Chrome):</b> ⋮ menu > Add to home screen > Install.<br><b>Huawei (Edge):</b> ⋯ menu > Add to phone > Install.<br><b>iPhone or iPad (Safari):</b> Share button > Add to Home Screen.<br><b>Computer or laptop (Chrome or Edge):</b> click the install icon at the right end of the address bar, then Install. It opens in its own window like a normal program.</p></div>
  <div class="card"><h3>How sync works</h3><p class="small" style="margin:0">Every change is saved on the device first, so the app works with no internet. When there is internet it goes to your Google Sheet and your other devices pick it up within a minute. The pill at the top shows the state: Synced, waiting, or a problem.</p></div>
  <div class="card"><h3>Upgrades never touch your records</h3><p class="small" style="margin:0">The app (code) and your records (the Google Sheet) are kept apart. A new version replaces only the code. Download a full backup before each upgrade anyway.</p></div>
  <div class="card"><h3>If a phone or computer is lost</h3><p class="small" style="margin:0">In the Sheet: menu Tongaa Books > Sign out every device. Then sign in again on the devices you still use. Also change that Google account's password.</p></div>`;
}
function vPin() {
  const on = !!LS.get('pin', null);
  return `${backBtn('More', '#/more')}<h1 class="page">Lock with a PIN</h1><p class="sub">Asks for a PIN when the app opens and after 3 minutes away. For this device only. Useful when others use it.</p>
  <form data-form="pin" autocomplete="off">${field(on ? 'New PIN (leave empty to turn the lock off)' : 'Choose a 4 to 6 digit PIN', inp('tb-newpin', '', 'text', 'class="masked" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" data-lpignore="true" data-1p-ignore="true"'))}
  <div class="savebar"><button class="btn primary" type="submit">${on ? 'Save' : 'Turn on'}</button></div></form>`;
}

// ------------------------------------------------------------------ actions (taps)
const ACT = {
  back(el) { EDIT = null; back(el.dataset.fb); },
  syncnow() { sync(true).then(() => render()); },
  copy(el) { copyText(el.dataset.text); },
  jobstatus(el) { const j = get('jobs', el.dataset.id); if (!j) return; const s = el.dataset.s; const u = Object.assign({}, j, { status: s }); save('jobs', u); toast('Moved to ' + (JOB_LABEL[s] || s)); render(); },
  del(el) { if (!confirm('Delete this? It disappears from every device. (It stays in the Sheet, marked deleted.)')) return; removeRec(el.dataset.c, el.dataset.id); EDIT = null; toast('Deleted'); go(el.dataset.fb || '#/home'); },
  void(el) { const c = el.dataset.c, r = get(c, el.dataset.id); if (!r) return; const v = el.dataset.v === '1'; if (v && !confirm(c === 'payments' ? 'Void this payment? Its receipt shows VOID and its tithe is no longer counted.' : 'Void this invoice? It stays on record, marked VOID.')) return; save(c, Object.assign({}, r, { void: v })); render(); },
  quotestatus(el) { const q = get('quotes', el.dataset.id); if (q) { save('quotes', Object.assign({}, q, { status: el.dataset.s })); render(); } },
  toinvoice(el) {
    const q = get('quotes', el.dataset.id); if (!q) return;
    const s = S(), date = today();
    const inv = save('invoices', { id: uid(), number: nextNumber('invoice', date), date, dueDate: addDays(date, num(s.invoiceDueDays) || 7), clientId: q.clientId, clientName: q.clientName, jobId: q.jobId, quoteId: q.id,
      subject: q.subject, items: JSON.parse(JSON.stringify(q.items || [])), discounts: JSON.parse(JSON.stringify(q.discounts || [])), gov: q.gov, payTo: q.payTo || '', notes: s.invoiceNotes, terms: q.terms, total: docCalc(q).total });
    save('quotes', Object.assign({}, q, { status: 'Invoiced', invoiceId: inv.id }));
    const j = get('jobs', q.jobId); if (j && j.status === 'Enquiry') save('jobs', Object.assign({}, j, { status: 'Booked' }));
    toast('Invoice ' + inv.number + ' made'); go('#/invoice/' + inv.id);
  },
  print(el) {
    const kind = el.dataset.kind, d = get(kind === 'receipt' ? 'payments' : kind + 's', el.dataset.id);
    const old = document.title; document.title = el.dataset.name || ((kind === 'receipt' ? d.receiptNo : d.number) + ' ' + (d.clientName || '')).trim();
    const restore = () => { document.title = old; window.removeEventListener('afterprint', restore); };
    window.addEventListener('afterprint', restore); window.print(); setTimeout(restore, 4000);
  },
  async jpg(el) {
    const kind = el.dataset.kind, d = get(kind === 'receipt' ? 'payments' : kind + 's', el.dataset.id); if (!d) return;
    const src = $('.docmain .doc'); if (!src) return;
    const name = (el.dataset.name || ((kind === 'receipt' ? d.receiptNo : d.number) + ' ' + (d.clientName || '')).trim()).replace(/[\\/:*?"<>|]+/g, '-') + '.jpg';
    const label = el.textContent; el.disabled = true; el.textContent = 'Making image...';
    const box = document.createElement('div');
    try {
      if (!window.html2canvas) await new Promise((ok, bad) => { const sc = document.createElement('script'); sc.src = 'lib/html2canvas.min.js'; sc.onload = ok; sc.onerror = () => bad(new Error('load')); document.head.appendChild(sc); });
      // a fixed A4-like width, so the picture looks the same from a phone or a laptop
      box.style.cssText = 'position:fixed;left:-10000px;top:0;width:800px;background:#fff';
      const copy = src.cloneNode(true); copy.style.cssText = 'margin:0;box-shadow:none;border-radius:0;max-width:none;width:800px;min-height:1131px;display:flex;flex-direction:column'; // A4 shape: 210 x 297
      const foot = copy.querySelector('.doc-foot'); if (foot) foot.style.marginTop = 'auto';
      box.appendChild(copy); document.body.appendChild(box);
      await Promise.all([...copy.querySelectorAll('img')].map(i => i.complete ? 1 : new Promise(r => { i.onload = i.onerror = r; })));
      const canvas = await window.html2canvas(copy, { scale: 2, backgroundColor: '#ffffff', logging: false, windowWidth: 800 });
      const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.9));
      const file = new File([blob], name, { type: 'image/jpeg' });
      const touch = matchMedia('(pointer:coarse)').matches;
      if (touch && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: name }).catch(() => {});
      } else {
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
        toast('Saved ' + name);
      }
    } catch (e) { toast('Could not make the image. Try Print / PDF instead.', 'bad'); }
    finally { box.remove(); el.disabled = false; el.textContent = label; }
  },
  share(el) {
    const kind = el.dataset.kind, d = get(kind === 'receipt' ? 'payments' : kind + 's', el.dataset.id), text = shareText(kind, d);
    if (navigator.share) navigator.share({ text }).catch(() => {}); else copyText(text);
  },
  additem() { readEditor(); EDIT.rec.items.push({ name: '', desc: '', qty: 1, rate: 0 }); redrawItems(); },
  delitem(el) { readEditor(); EDIT.rec.items.splice(+el.dataset.i, 1); redrawItems(); },
  adddisc() { readEditor(); EDIT.rec.discounts.push({ label: 'Special discount', amount: '' }); redrawItems(); },
  deldisc(el) { readEditor(); EDIT.rec.discounts.splice(+el.dataset.i, 1); redrawItems(); },
  referral() { readEditor(); const k = docCalc(EDIT.rec); EDIT.rec.discounts.push({ label: 'Referral discount (10%)', amount: r2(k.subtotal * 0.1) }); redrawItems(); },
  setamt(el) { const a = $('[name=amount]'); a.value = el.dataset.v; $('#tithepreview').innerHTML = titheLine(a.value); },
  signout() { signOut(); },
  signin() { showLogin(); },
  exportjson() { download('Tongaa-Books-backup-' + today() + '.json', JSON.stringify({ app: 'Tongaa Books', version: APP_VERSION, schema: SCHEMA, exportedAt: new Date().toISOString(), by: ME, data: DB }), 'application/json'); },
  csv(el) { exportCSV(el.dataset.y); },
  install() { if (installEvt) { installEvt.prompt(); installEvt = null; } },
  noop() {}
};
const CHANGE = {
  addsvc(el) {
    if (!el.value) return; readEditor();
    const m = /^rc:(.+):(\d+)$/.exec(el.value);
    if (m) {
      const r = get('ratecards', m[1]), p = r && rcPackages(r)[+m[2]];
      if (p) EDIT.rec.items.push({ name: rcItemName(r.event, p.name), desc: [p.desc, r.coverage && 'Coverage: ' + r.coverage].filter(Boolean).join(' '), qty: 1, rate: r2(num(p.price)), rateCard: r.id });
    } else { const v = get('services', el.value); if (v) EDIT.rec.items.push({ name: v.name, desc: v.desc, qty: 1, rate: v.price, serviceId: v.id }); }
    el.value = ''; redrawItems();
  },
  year(el) { go('#/money?tab=growth&y=' + el.value); },
  importjson(el) { const f = el.files && el.files[0]; if (f) importJSON(f); }
};
const INPUT = {
  tithepreview(el) { $('#tithepreview').innerHTML = titheLine(el.value); },
  clientsearch(el) { clearTimeout(INPUT._t); INPUT._t = setTimeout(() => { history.replaceState(null, '', '#/clients?s=' + encodeURIComponent(el.value)); keepScroll = true; const pos = el.selectionStart; render(); const n = $('[data-act-input=clientsearch]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }, 250); }
};
function readEditor() {
  if (!EDIT) return;
  $$('[data-item]').forEach(el => { const it = EDIT.rec.items[+el.dataset.i]; if (it) it[el.dataset.item] = el.dataset.item === 'qty' || el.dataset.item === 'rate' ? el.value : el.value; });
  $$('[data-disc]').forEach(el => { const x = EDIT.rec.discounts[+el.dataset.i]; if (x) x[el.dataset.disc] = el.value; });
  const g = $('[name=gov]'); if (g) EDIT.rec.gov = g.checked;
}
function redrawItems() { $('#items').innerHTML = itemsHTML(EDIT.rec); $('#discounts').innerHTML = discHTML(EDIT.rec); $('#totals').innerHTML = totalsHTML(EDIT.rec); }

// ------------------------------------------------------------------ form submits
const SUBMIT = {
  job(form, data, id) {
    data.clientId = resolveClient(form, data);
    const old = id !== 'new' ? get('jobs', id) : null;
    const rec = Object.assign({}, old || { id: uid() }, data, { clientName: clientName(data.clientId) });
    save('jobs', rec); toast('Booking saved'); go('#/job/' + rec.id);
  },
  client(form, data, id) {
    if (!data.name) throw new Error('Type a name.');
    const old = id !== 'new' ? get('clients', id) : null;
    const rec = save('clients', Object.assign({}, old || { id: uid() }, data));
    if (old && old.name !== rec.name) ['jobs', 'quotes', 'invoices', 'payments'].forEach(c => all(c).filter(x => x.clientId === rec.id).forEach(x => save(c, Object.assign({}, x, { clientName: rec.name }))));
    toast('Client saved'); go('#/client/' + rec.id);
  },
  ratecard(form, data, id) {
    if (!data.event) throw new Error('Type the event name.');
    const packages = [];
    for (let i = 0; i < 40; i++) {
      if (!('p_name_' + i in data)) break;
      const name = data['p_name_' + i], desc = data['p_desc_' + i], price = data['p_price_' + i];
      delete data['p_name_' + i]; delete data['p_desc_' + i]; delete data['p_price_' + i];
      if (!name && !price && !desc) continue;
      if (!name) throw new Error('Package ' + (i + 1) + ' needs a name.');
      packages.push({ name, desc, price: r2(num(price)) });
    }
    if (!packages.length) throw new Error('Add at least one package.');
    const old = id !== 'new' ? get('ratecards', id) : null;
    const rec = save('ratecards', Object.assign({}, old || { id: uid() }, data, { packages, sort: num(data.sort) }));
    toast('Price list saved'); go('#/ratecard/' + rec.id);
  },
  service(form, data, id) {
    const old = id !== 'new' ? get('services', id) : null;
    save('services', Object.assign({}, old || { id: uid(), sort: 100 }, data, { price: r2(num(data.price)) })); toast('Saved'); go('#/services');
  },
  expense(form, data, id) {
    if (!(num(data.amount) > 0)) throw new Error('Type the amount.');
    const old = id !== 'new' ? get('expenses', id) : null;
    save('expenses', Object.assign({}, old || { id: uid() }, data, { amount: r2(num(data.amount)) })); toast('Expense saved'); go('#/money?tab=expenses');
  },
  tithe(form, data, id) {
    if (!(num(data.amount) > 0)) throw new Error('Type the amount.');
    const old = id !== 'new' ? get('tithes', id) : null;
    save('tithes', Object.assign({}, old || { id: uid() }, data, { amount: r2(num(data.amount)) })); toast('Tithe recorded'); go('#/money?tab=tithe');
  },
  doc(form, data, id) {
    readEditor();
    const kind = EDIT.kind, c = kind + 's';
    data.clientId = resolveClient(form, data);
    if (!data.clientId) throw new Error('Choose a client.');
    const items = EDIT.rec.items.filter(it => (it.name || '').trim() || num(it.rate)).map(it => ({ name: (it.name || '').trim(), desc: (it.desc || '').trim(), qty: num(it.qty) || 0, rate: r2(num(it.rate)), serviceId: it.serviceId || '' }));
    if (!items.length) throw new Error('Add at least one item.');
    const discounts = EDIT.rec.discounts.filter(x => num(x.amount) > 0).map(x => ({ label: (x.label || 'Discount').trim(), amount: r2(num(x.amount)) }));
    const old = id !== 'new' ? get(c, id) : null;
    const rec = Object.assign({}, old || { id: uid(), number: nextNumber(kind, data.date) }, data, { items, discounts, gov: !!data.gov, clientName: clientName(data.clientId) });
    if (kind === 'quote' && !rec.status) rec.status = 'Open';
    rec.total = docCalc(rec).total;
    save(c, rec);
    if (rec.jobId) { const j = get('jobs', rec.jobId); if (j && !j.clientId) save('jobs', Object.assign({}, j, { clientId: rec.clientId, clientName: rec.clientName })); }
    EDIT = null; toast((old ? 'Saved ' : 'Made ') + rec.number); go('#/' + kind + '/' + rec.id);
  },
  pay(form, data, idPair) {
    const [id, invId] = String(idPair).split('|');
    const amount = r2(num(data.amount));
    if (!(amount > 0)) throw new Error('Type the amount received.');
    const old = id !== 'new' ? get('payments', id) : null;
    const inv = get('invoices', invId || (old && old.invoiceId));
    let rec;
    if (inv) rec = Object.assign({}, old || { id: uid() }, data, { invoiceId: inv.id, invoiceNo: inv.number, clientId: inv.clientId, clientName: inv.clientName, jobId: inv.jobId || '' });
    else { data.clientId = resolveClient(form, data); rec = Object.assign({}, old || { id: uid() }, data, { clientName: clientName(data.clientId) || data.what || '' }); }
    rec.amount = amount;
    rec.tithe = titheFor(amount); // fixed at the time of payment
    if (!rec.receiptNo) rec.receiptNo = nextNumber('receipt', rec.date);
    if (inv && !old) {
      const after = r2(invBalance(inv) - amount);
      if (after < 0 && !confirm('This is ' + money(-after) + ' more than the balance. Save anyway?')) return;
    }
    save('payments', rec);
    if (inv && inv.jobId) { const j = get('jobs', inv.jobId); if (j && j.status === 'Enquiry') save('jobs', Object.assign({}, j, { status: 'Booked' })); }
    toast('Receipt ' + rec.receiptNo + ' made · tithe ' + money(rec.tithe) + ' set aside'); go('#/receipt/' + rec.id);
  },
  settings(form, data) {
    const s = S(), targets = Object.assign({}, s.targets);
    Object.keys(data).filter(k => k.startsWith('target_')).forEach(k => { const v = num(data[k]); const y = k.slice(7); if (v > 0) targets[y] = v; else delete targets[y]; delete data[k]; });
    ['quoteNext', 'invoiceNext', 'receiptNext', 'depositPct', 'quoteValidDays', 'invoiceDueDays', 'titheRate', 'bookingLimit'].forEach(k => { data[k] = num(data[k]); });
    if (!(data.titheRate > 0)) throw new Error('The tithe % must be more than 0.');
    const banks = [];
    [0, 1, 2].forEach(i => { const det = (data['bank_details_' + i] || '').trim(), lab = (data['bank_label_' + i] || '').trim(); if (det) banks.push({ id: 'b' + (i + 1), label: lab || 'Bank account ' + (i + 1), details: det }); delete data['bank_details_' + i]; delete data['bank_label_' + i]; });
    data.banks = banks; data.payInfo = '';
    if (data.defaultBank !== 'all' && !banks.some(b => b.id === data.defaultBank)) data.defaultBank = 'all';
    save('settings', Object.assign({}, DB.settings.main || {}, s, data, { id: 'main', targets }));
    toast('Settings saved'); go('#/more');
  },
  async pin(form, data) {
    const pin = data['tb-newpin'];
    if (!pin) { LS.del('pin'); toast('PIN lock is off'); go('#/more'); return; }
    if (!/^\d{4,6}$/.test(pin)) throw new Error('Use 4 to 6 digits.');
    LS.del('pinFails'); LS.del('pinUntil');
    LS.set('pin', await sha(pin)); toast('PIN lock is on'); go('#/more');
  }
};

// ------------------------------------------------------------------ files
function download(name, text, type) {
  const blob = new Blob([text], { type: type || 'text/plain' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  toast('Downloaded ' + name);
}
function exportCSV(y) {
  const inY = d => y === 'all' || (d || '').startsWith(y);
  const rows = [['Date', 'Type', 'Number', 'Name', 'Details', 'Category / method', 'Amount', 'Tithe set aside']];
  all('payments').filter(p => !p.void && inY(p.date)).forEach(p => rows.push([p.date, 'Income', p.receiptNo, p.clientName, p.invoiceNo ? 'Invoice ' + p.invoiceNo : (p.what || ''), p.method, p.amount, p.tithe]));
  all('expenses').filter(x => inY(x.date)).forEach(x => rows.push([x.date, 'Expense', '', x.payee, x.note, x.category, -num(x.amount), '']));
  all('tithes').filter(g => inY(g.date)).forEach(g => rows.push([g.date, 'Tithe given', '', g.to, g.note, g.method, -num(g.amount), '']));
  const body = [rows[0]].concat(rows.slice(1).sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
  const csv = body.map(r => r.map(v => { let s = v == null ? '' : String(v); if (/^[=+\-@]/.test(s) && isNaN(Number(s))) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');
  download('Tongaa-Books-money-' + y + '.csv', '﻿' + csv, 'text/csv');
}
function importJSON(file) {
  const fr = new FileReader();
  fr.onload = () => {
    let j; try { j = JSON.parse(fr.result); } catch (e) { toast('That file is not a Tongaa Books backup.', 'bad'); return; }
    if (!j || j.app !== 'Tongaa Books' || !j.data) { toast('That file is not a Tongaa Books backup.', 'bad'); return; }
    let n = 0;
    COLS.forEach(c => Object.values(j.data[c] || {}).forEach(r => { if (!r || !r.id) return; const cur = DB[c][r.id]; if (!cur || num(r.updatedAt) > num(cur.updatedAt)) { DB[c][r.id] = r; queue(c, r.id); n++; } }));
    persist(); scheduleSync(300);
    toast(n ? n + ' records restored' : 'Nothing newer in that file'); render();
  };
  fr.readAsText(file);
}
function copyText(t) {
  const done = () => toast('Copied');
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(done, () => prompt('Copy this:', t));
  else prompt('Copy this:', t);
}
async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('tb1|' + s)); return Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join(''); }

// ------------------------------------------------------------------ lock and first run
let hiddenAt = 0;
function lockScreen() {
  if (!LS.get('pin', null) || $('#lock')) return;
  const o = document.createElement('div'); o.className = 'overlay'; o.id = 'lock';
  o.innerHTML = `<form class="box" autocomplete="off"><img src="logo.png" alt=""><h3>Enter your PIN</h3><input type="text" class="pinput masked" name="tb-unlock-${Date.now()}" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" data-form-type="other" autofocus><p class="small" id="pinwait" style="color:#B42318;min-height:1.2em;margin:6px 0 0"></p><button class="btn primary block" style="margin-top:10px">Unlock</button><p class="small muted">Forgot it? Clear this site's data in the browser settings, then sign in again. Your records are safe in the Google Sheet.</p></form>`;
  document.body.appendChild(o);
  const f = $('form', o), i = $('input', o); setTimeout(() => i.focus(), 50);
  // wrong PINs: after 5 tries the lock waits 30 s, then 1, 2, 4... minutes (counts survive a reload)
  const w = $('#pinwait', o);
  const waitLeft = () => Math.max(0, LS.get('pinUntil', 0) - Date.now());
  const tick = () => { const ms = waitLeft(); if (!$('#lock')) return; if (ms > 0) { w.textContent = 'Too many wrong tries. Wait ' + Math.ceil(ms / 1000) + ' s.'; setTimeout(tick, 1000); } else w.textContent = ''; };
  tick();
  f.onsubmit = async e => {
    e.preventDefault();
    if (waitLeft() > 0) { tick(); return; }
    if (await sha(i.value) === LS.get('pin', '')) { LS.del('pinFails'); LS.del('pinUntil'); o.remove(); return; }
    const n = (LS.get('pinFails', 0) || 0) + 1; LS.set('pinFails', n);
    if (n >= 5) { LS.set('pinUntil', Date.now() + 30000 * Math.pow(2, Math.min(n - 5, 6))); tick(); }
    f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake'); i.value = '';
  };
}
// ---- Google sign-in (only the emails in the Sheet's Users tab are let in)
function showLogin(msg) {
  if ($('#login')) { if (msg) $('#loginmsg').textContent = msg; return; }
  const o = document.createElement('div'); o.className = 'overlay'; o.id = 'login';
  const ready = SHEET_URL && CLIENT_ID;
  o.innerHTML = `<div class="box"><img src="logo.png" alt=""><h3 style="margin:6px 0 4px">Tongaa Books</h3>
    <p class="small muted" style="margin:0 0 14px">Sign in with the Google account of Maraiti or Baorina.</p>
    ${ready ? '<div id="gbtn" style="display:flex;justify-content:center;min-height:44px"></div>' : '<div class="banner red"><div><b>Setup not finished</b>config.js needs the Google Sheet link and the Google Client ID.</div></div>'}
    <p class="small" id="loginmsg" style="color:var(--red);min-height:18px;margin:10px 0 0">${esc(msg || '')}</p>
    <p class="small" id="gsimsg" style="color:var(--red);margin:4px 0 0"></p>
    <p class="small muted" style="margin:8px 0 0">Once signed in, the app also works with no internet.</p></div>`;
  document.body.appendChild(o);
  if (!ready) return;
  const draw = () => {
    try {
      google.accounts.id.initialize({ client_id: CLIENT_ID, callback: r => loginWithIdToken(r.credential), auto_select: false, cancel_on_tap_outside: true });
      google.accounts.id.renderButton($('#gbtn'), { theme: 'filled_black', size: 'large', shape: 'pill', text: 'signin_with', width: 280 });
    } catch (e) { $('#gsimsg').textContent = 'Google sign-in could not start. Check the internet and reload.'; }
  };
  if (window.google && google.accounts && google.accounts.id) draw();
  else {
    const sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true;
    sc.onload = draw; sc.onerror = () => { $('#gsimsg').textContent = 'Cannot reach Google sign-in. Connect to the internet, then reload.'; };
    document.head.appendChild(sc);
  }
}
async function loginWithIdToken(idToken) {
  const m = $('#loginmsg'); if (m) { m.style.color = 'var(--muted)'; m.textContent = 'Checking…'; }
  try {
    const r = await api({ action: 'login', idToken });
    const firstTime = LS.get('syncedUrl', '') !== SHEET_URL || (SESSION && SESSION.email !== r.email);
    SESSION = { token: r.session, email: r.email, name: r.name }; ME = r.name;
    LS.set('session', SESSION); LS.set('me', ME); refreshConn();
    if (firstTime) { COLS.forEach(c => Object.keys(DB[c]).forEach(id => queue(c, id))); LAST_PULL = 0; LS.set('lastPull', 0); LS.set('syncedUrl', SHEET_URL); persist(); }
    const o = $('#login'); if (o) o.remove();
    toast('Signed in as ' + r.name); render(); sync();
  } catch (e) { if (m) { m.style.color = 'var(--red)'; m.textContent = e.message; } }
}
function signedOut(msg) { SESSION = null; LS.del('session'); refreshConn(); syncState = 'local'; pill(); showLogin(msg); }
async function signOut() {
  const n = Object.keys(OUTBOX).length;
  if (n && CONN) await sync(true);
  const left = Object.keys(OUTBOX).length;
  if (!confirm(left ? left + ' change(s) are NOT saved to the Google Sheet yet and will be lost. Sign out anyway?' : 'Sign out of this device? Your records stay safe in the Google Sheet.')) return;
  try { if (CONN) await api({ action: 'logout' }); } catch (e) { /* signed out on this device anyway */ }
  ['db', 'outbox', 'lastPull', 'lastOk', 'session', 'me', 'syncedUrl', 'pin', 'pinFails', 'pinUntil'].forEach(k => LS.del(k));
  location.hash = '#/home'; location.reload();
}

// ------------------------------------------------------------------ wiring
document.addEventListener('click', e => {
  const a = e.target.closest('[data-act]');
  if (a && ACT[a.dataset.act] && a.tagName !== 'SELECT' && a.tagName !== 'INPUT') { e.preventDefault(); ACT[a.dataset.act](a, e); }
  if (e.target.closest('#syncpill')) { if (CONN) sync(true).then(() => { if (!isEditing()) render(); }); else showLogin(); }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.actChange && CHANGE[el.dataset.actChange]) CHANGE[el.dataset.actChange](el, e);
  if (el.dataset.picker === 'client') {
    const box = el.closest('form') && $('.newclient', el.closest('form'));
    if (box) box.classList.toggle('hide', el.value !== '__new');
    if (EDIT && el.value && el.value !== '__new') { const c = get('clients', el.value); const g = $('[name=gov]'); if (c && g) { g.checked = c.type === 'Government'; readEditor(); $('#totals').innerHTML = totalsHTML(EDIT.rec); } }
  }
  if (el.name === 'jobId' && EDIT && el.value) { const j = get('jobs', el.value), sj = $('[name=subject]'); if (j && sj && !sj.value) sj.value = jobName(j); }
  if (el.name === 'gov' && EDIT) { readEditor(); $('#totals').innerHTML = totalsHTML(EDIT.rec); }
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.actInput && INPUT[el.dataset.actInput]) INPUT[el.dataset.actInput](el, e);
  if ((el.dataset.item || el.dataset.disc) && EDIT) { readEditor(); $('#totals').innerHTML = totalsHTML(EDIT.rec); }
});
document.addEventListener('submit', async e => {
  const form = e.target.closest('[data-form]'); if (!form) return;
  e.preventDefault();
  const fn = SUBMIT[form.dataset.form]; if (!fn) return;
  try { await fn(form, formData(form), form.dataset.id); }
  catch (err) { toast(err.message || String(err), 'bad'); }
});
window.addEventListener('hashchange', () => { if (!parseHash().parts[0].startsWith('edit')) EDIT = null; render(); });
window.addEventListener('online', () => scheduleSync(300));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') hiddenAt = Date.now();
  else { if (hiddenAt && Date.now() - hiddenAt > 180000) lockScreen(); scheduleSync(300); }
});
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
setInterval(() => { if (document.visibilityState === 'visible' && CONN && !syncing) sync(); }, 60000);

// service worker: works offline, and shows "Update ready" for new versions
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').then(reg => {
    const offer = w => {
      if (!w || $('.update')) return;
      const b = document.createElement('div'); b.className = 'update banner blue';
      b.innerHTML = '<div><b>A new version of Tongaa Books is ready</b>Your records are not touched.</div><button class="btn small dark x">Update</button>';
      document.body.appendChild(b); $('button', b).onclick = () => w.postMessage('update');
    };
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); }); });
    setInterval(() => reg.update().catch(() => {}), 3600000);
  }).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

initDB();
render();
lockScreen();
if (!SESSION) showLogin();
if (CONN) scheduleSync(600);
