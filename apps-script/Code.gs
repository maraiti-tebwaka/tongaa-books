/**
 * TONGAA BOOKS — Google Sheet back end
 * Version 1.0 (29 Nov 2026)
 *
 * This script keeps every record of the Tongaa Books app (clients, jobs, quotes,
 * invoices, payments, expenses, tithe) in this Google Sheet.
 *
 * SAFE TO UPGRADE: when a newer Code.gs comes, select all, paste, Save, then
 * Deploy > Manage deployments > pencil > Version: New version > Deploy.
 * Never choose "New deployment" (that changes the link).
 * This script only ever ADDS tabs and columns. It never deletes a row or a column,
 * so your records stay safe through every upgrade.
 *
 * DO NOT type in the "Data (do not edit)" column. The app reads that column.
 * The other columns are copies for you to read, sort and filter.
 */

var BOOKS_VERSION = '1.0';

// Each app table -> its tab, and the readable columns shown in the Sheet.
// Labels are permanent: new versions may ADD columns, never rename them.
var TABLES = {
  settings: { tab: 'Settings',   cols: [['bizName', 'Business']] },
  services: { tab: 'Price List', cols: [['name', 'Service'], ['category', 'Category'], ['price', 'Price'], ['active', 'Active']] },
  clients:  { tab: 'Clients',    cols: [['name', 'Name'], ['type', 'Type'], ['facebook', 'Messenger / Facebook'], ['phone', 'Phone'], ['email', 'Email']] },
  jobs:     { tab: 'Jobs',       cols: [['eventType', 'Event'], ['honoree', 'For'], ['eventDate', 'Event date'], ['venue', 'Venue'], ['clientName', 'Client'], ['status', 'Status']] },
  quotes:   { tab: 'Quotes',     cols: [['number', 'Number'], ['date', 'Date'], ['clientName', 'Client'], ['subject', 'Subject'], ['total', 'Total'], ['status', 'Status']] },
  invoices: { tab: 'Invoices',   cols: [['number', 'Number'], ['date', 'Date'], ['dueDate', 'Due'], ['clientName', 'Client'], ['subject', 'Subject'], ['total', 'Total'], ['void', 'Void']] },
  payments: { tab: 'Payments',   cols: [['receiptNo', 'Receipt'], ['date', 'Date'], ['clientName', 'From'], ['invoiceNo', 'Invoice'], ['amount', 'Amount'], ['method', 'Method'], ['tithe', 'Tithe'], ['void', 'Void']] },
  expenses: { tab: 'Expenses',   cols: [['date', 'Date'], ['category', 'Category'], ['payee', 'Paid to'], ['amount', 'Amount'], ['method', 'Method'], ['note', 'Note']] },
  tithes:   { tab: 'Tithe',      cols: [['date', 'Date'], ['amount', 'Amount'], ['to', 'Given to'], ['method', 'Method'], ['note', 'Note']] }
};
var SYS_COLS = [['updatedAt', 'Updated'], ['updatedBy', 'Updated by'], ['deleted', 'Deleted'], ['syncedAt', 'Synced'], ['json', 'Data (do not edit)']];
var MAX_JSON = 45000; // a Google Sheets cell holds 50,000 characters

// ---------------------------------------------------------------- web app

/** Health check only. Never returns any records. */
function doGet() {
  return json_({ ok: true, app: 'Tongaa Books', version: BOOKS_VERSION });
}

/** All app traffic arrives here as POST, with the secret key in the body (never in the link). */
function doPost(e) {
  var out;
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!keyOk_(req.key)) {
      out = { ok: false, error: 'key' };
    } else if (req.action === 'ping') {
      out = { ok: true, version: BOOKS_VERSION, sheet: ss_().getName(), now: Date.now() };
    } else if (req.action === 'push') {
      out = push_(req.records || []);
    } else if (req.action === 'pull') {
      out = pull_(Number(req.since) || 0);
    } else {
      out = { ok: false, error: 'action' };
    }
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  }
  return json_(out);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ---------------------------------------------------------------- key

function keyOk_(key) {
  var saved = PropertiesService.getScriptProperties().getProperty('BOOKS_KEY');
  if (!saved || typeof key !== 'string' || key.length !== saved.length) return false;
  var diff = 0;
  for (var i = 0; i < saved.length; i++) diff |= saved.charCodeAt(i) ^ key.charCodeAt(i);
  return diff === 0;
}

function makeKey_() {
  var hex = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').toLowerCase();
  var parts = [];
  for (var i = 0; i < 4; i++) parts.push(hex.substr(i * 6, 6));
  return 'tg-' + parts.join('-'); // e.g. tg-1a2b3c-4d5e6f-7a8b9c-0d1e2f
}

// ---------------------------------------------------------------- sheet helpers

function ss_() {
  var id = PropertiesService.getScriptProperties().getProperty('BOOKS_SHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}

/** Makes sure the tab exists and has every column. Adds missing columns at the end. Returns {sheet, idx}. */
function table_(ss, name) {
  var t = TABLES[name];
  var want = [['id', 'ID']].concat(t.cols).concat(SYS_COLS);
  var sh = ss.getSheetByName(t.tab);
  if (!sh) {
    sh = ss.insertSheet(t.tab);
    sh.getRange(1, 1, 1, want.length).setValues([want.map(function (c) { return c[1]; })]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, want.length).setFontWeight('bold').setBackground('#0E1B2C').setFontColor('#FFFFFF');
  }
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var head = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  var missing = want.filter(function (c) { return head.indexOf(c[1]) === -1; });
  if (missing.length) {
    var start = head.filter(function (h) { return h !== ''; }).length + 1;
    if (sh.getMaxColumns() < start + missing.length - 1) sh.insertColumnsAfter(sh.getMaxColumns(), start + missing.length - 1 - sh.getMaxColumns());
    sh.getRange(1, start, 1, missing.length).setValues([missing.map(function (c) { return c[1]; })])
      .setFontWeight('bold').setBackground('#0E1B2C').setFontColor('#FFFFFF');
    head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  }
  var idx = {};
  want.forEach(function (c) { idx[c[0]] = head.indexOf(c[1]); }); // 0-based
  return { sheet: sh, idx: idx, width: head.length, want: want };
}

/** Stops a client name like "=SUM(...)" being treated as a formula. */
function safe_(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'boolean') return v ? 'Yes' : '';
  if (typeof v === 'number') return v;
  var s = String(v);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s.length > 1000 ? s.substr(0, 1000) : s;
}

function rowFor_(t, rec, syncedAt) {
  var row = [];
  for (var i = 0; i < t.width; i++) row.push('');
  var i2;
  for (var k in t.idx) {
    i2 = t.idx[k];
    if (i2 < 0) continue;
    if (k === 'json') row[i2] = JSON.stringify(rec);
    else if (k === 'syncedAt') row[i2] = syncedAt;
    else if (k === 'updatedAt') row[i2] = Number(rec.updatedAt) || 0;
    else row[i2] = safe_(rec[k]);
  }
  return row;
}

// ---------------------------------------------------------------- push / pull

function push_(records) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var ss = ss_();
    var now = Date.now();
    var results = [];
    var byTable = {};
    records.forEach(function (it) {
      if (!it || !TABLES[it.c] || !it.r || typeof it.r.id !== 'string' || !it.r.id || it.r.id.length > 64) {
        results.push({ c: it && it.c, id: it && it.r && it.r.id, status: 'bad' });
        return;
      }
      (byTable[it.c] = byTable[it.c] || []).push(it.r);
    });
    Object.keys(byTable).forEach(function (name) {
      var t = table_(ss, name);
      var sh = t.sheet;
      var n = sh.getLastRow() - 1;
      var ids = n > 0 ? sh.getRange(2, t.idx.id + 1, n, 1).getValues() : [];
      var upd = n > 0 ? sh.getRange(2, t.idx.updatedAt + 1, n, 1).getValues() : [];
      var where = {};
      ids.forEach(function (r, i) { if (r[0] !== '') where[String(r[0])] = i; });
      var appends = [];
      byTable[name].forEach(function (rec) {
        var json = JSON.stringify(rec);
        if (json.length > MAX_JSON) { results.push({ c: name, id: rec.id, status: 'toobig' }); return; }
        var at = where[rec.id];
        if (at !== undefined) {
          var stored = Number(upd[at][0]) || 0;
          if (stored > (Number(rec.updatedAt) || 0)) {
            var cur = sh.getRange(at + 2, t.idx.json + 1).getValue();
            results.push({ c: name, id: rec.id, status: 'stale', r: cur ? JSON.parse(cur) : null });
            return;
          }
          if (at >= n) appends[at - n] = rowFor_(t, rec, now); // same id twice in one batch
          else sh.getRange(at + 2, 1, 1, t.width).setValues([rowFor_(t, rec, now)]);
          upd[at][0] = Number(rec.updatedAt) || 0;
        } else {
          where[rec.id] = n + appends.length; // guards a duplicate id in the same batch
          upd.push([Number(rec.updatedAt) || 0]);
          appends.push(rowFor_(t, rec, now));
        }
        results.push({ c: name, id: rec.id, status: 'ok' });
      });
      if (appends.length) sh.getRange(n + 2, 1, appends.length, t.width).setValues(appends);
    });
    return { ok: true, now: now, results: results };
  } finally {
    lock.releaseLock();
  }
}

function pull_(since) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var ss = ss_();
    var now = Date.now();
    var out = [];
    Object.keys(TABLES).forEach(function (name) {
      var sh = ss.getSheetByName(TABLES[name].tab);
      if (!sh || sh.getLastRow() < 2) return;
      var t = table_(ss, name);
      var n = sh.getLastRow() - 1;
      var synced = sh.getRange(2, t.idx.syncedAt + 1, n, 1).getValues();
      var jsons = sh.getRange(2, t.idx.json + 1, n, 1).getValues();
      for (var i = 0; i < n; i++) {
        if ((Number(synced[i][0]) || 0) >= since && jsons[i][0]) {
          try { out.push({ c: name, r: JSON.parse(jsons[i][0]) }); } catch (e) { /* skip a damaged row */ }
        }
      }
    });
    return { ok: true, now: now, records: out };
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------- setup and menu

/** Run this once from the Apps Script editor (choose "setup", then Run). */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var props = PropertiesService.getScriptProperties();
  props.setProperty('BOOKS_SHEET_ID', ss.getId());
  Object.keys(TABLES).forEach(function (name) { table_(ss, name); });
  startHere_(ss);
  var first = ss.getSheetByName('Sheet1');
  if (first && first.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(first);
  var key = props.getProperty('BOOKS_KEY');
  if (!key) { key = makeKey_(); props.setProperty('BOOKS_KEY', key); }
  Logger.log('Tongaa Books is set up. Your app key is: ' + key);
  Logger.log('Next: Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).');
  // A toast never waits for a click (an alert would hang in the Sheet tab when setup is run from the editor).
  try { ss.toast('Setup done. Your app key is in the Apps Script Execution log, or menu Tongaa Books > Show my app key.', 'Tongaa Books', 15); } catch (e) { /* not shown: see the Execution log */ }
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Tongaa Books')
    .addItem('Show my app key', 'showKey')
    .addItem('Make a new app key (if a phone is lost)', 'newKey')
    .addSeparator()
    .addItem('Back up this Sheet now', 'backupNow')
    .addToUi();
}

function showKey() {
  var key = PropertiesService.getScriptProperties().getProperty('BOOKS_KEY') || '(none yet: run setup first)';
  SpreadsheetApp.getUi().alert('Your Tongaa Books app key:\n\n' + key);
}

function newKey() {
  var ui = SpreadsheetApp.getUi();
  var yes = ui.alert('Make a new app key?', 'Both phones will stop syncing until you type the new key into the app (More > Google Sheet). Your records are not touched.', ui.ButtonSet.YES_NO);
  if (yes !== ui.Button.YES) return;
  var key = makeKey_();
  PropertiesService.getScriptProperties().setProperty('BOOKS_KEY', key);
  ui.alert('Your new app key:\n\n' + key);
}

function backupNow() {
  var ss = ss_();
  var name = 'Tongaa Books backup ' + Utilities.formatDate(new Date(), 'Pacific/Tarawa', 'yyyy-MM-dd HHmm');
  ss.copy(name);
  try { SpreadsheetApp.getUi().alert('Backup saved in your Google Drive as:\n' + name); } catch (e) { Logger.log('Backup saved: ' + name); }
}

function startHere_(ss) {
  var sh = ss.getSheetByName('Start Here') || ss.insertSheet('Start Here', 0);
  sh.clear();
  var lines = [
    ['TONGAA BOOKS — data for the Tongaa Graphics business app'],
    [''],
    ['Every tab here is filled by the app on your phone and Baorina\'s phone. You can read, sort and filter.'],
    ['Do not edit or delete rows here. Change records in the app, so both phones stay the same.'],
    ['Never type in the "Data (do not edit)" column.'],
    [''],
    ['Menu: Tongaa Books > Show my app key / Make a new app key / Back up this Sheet now'],
    ['Back up once a month: Tongaa Books > Back up this Sheet now (a dated copy goes into your Google Drive).'],
    [''],
    ['Back end version ' + BOOKS_VERSION]
  ];
  sh.getRange(1, 1, lines.length, 1).setValues(lines);
  sh.getRange(1, 1).setFontWeight('bold').setFontSize(14);
  sh.setColumnWidth(1, 760);
}
