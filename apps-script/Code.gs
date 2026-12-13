/**
 * বিজয় কুইজ-২০২৬ — Google Apps Script ব্যাকএন্ড (ডাটাবেস = Google Sheet)
 * -----------------------------------------------------------------------
 * এই কোড Google Sheet-কে ডাটাবেস বানিয়ে একটা API সার্ভার তৈরি করে।
 * কোনো ট্যাব/হেডার নিজে লিখতে হবে না — নিচের setup() একবার Run করলেই সব তৈরি হয়ে যায়।
 * আগে Run করা থাকলেও আবার Run করা নিরাপদ (পুরনো ডেটা মোছে না)।
 *
 * সেটআপের ধাপগুলো README_BN.md ফাইলে দেখুন।
 *
 * নিরাপত্তার মূল কথা:
 *  - প্রশ্ন শুধু startQuiz-এ, কুইজের শুরুর সময় পার হওয়ার পর, কনফার্মড শিক্ষার্থীকে যায়। তার আগে ব্রাউজারের
 *    Inspect/Network-এ প্রশ্নের কিছুই থাকে না। সঠিক উত্তর কখনোই ব্রাউজারে যায় না।
 *  - নম্বর গোনা হয় সার্ভারে। শুরু ও জমার সময় সার্ভারের ঘড়িতে (মিলিসেকেন্ড) রেকর্ড হয়।
 */

const DEFAULT_ADMIN_USERNAME = "admin";
const DEFAULT_ADMIN_PASSWORD = "bijoy2026"; // ডিপ্লয়ের পরই অ্যাডমিন প্যানেল থেকে বদলে ফেলুন
const MAIL_NAME = "বিজয় কুইজ-২০২৬ — অগ্রদূত";
const IMAGE_FOLDER = "Bijoy Quiz Question Images";
const NEGATIVE_FRACTION = 0.25; // নেগেটিভ মার্কিং = প্রশ্নের নম্বরের ২৫%
const ADMIN_TOKEN_TTL_MS = 12 * 3600000; // অ্যাডমিন লগইন ১২ ঘণ্টা পর নিজে থেকে বন্ধ
const BACKUP_FOLDER = "Bijoy Quiz Backups";
const SIG_FOLDER = "Bijoy Quiz Signatures";
const SUBMIT_GRACE_MS = 6000; // সময় শেষের পর এতটুকু দেরিতে আসা জমা গ্রহণযোগ্য (নেটওয়ার্ক দেরি)

const REG_HEADERS = ["id", "name", "className", "institution", "division", "phone", "email", "password", "bkashSender", "transactionId", "status", "note", "createdAt", "studentToken", "resetHash", "resetExpires", "resetTries", "resetSentAt"];
const NOTICE_HEADERS = ["id", "message", "active", "createdAt"];
const CONTACT_HEADERS = ["id", "email", "phone", "message", "status", "createdAt"];
const QUESTION_HEADERS = ["id", "text", "imageUrl", "optionsJson", "correct", "active", "fixedOrder", "createdAt"];
const QUIZ_HEADERS = ["id", "title", "startAt", "durationMin", "questionCount", "marksPerQuestion", "negative", "entryWindowMin", "maxTabSwitches", "rules", "status", "mailSentAt", "createdAt", "certPublished", "certWinners", "certSigners", "certAuto", "certMailedAt", "certMailNext", "resultPublished", "resultMailedAt", "resultMailNext", "remindMailedAt"];
const ATTEMPT_HEADERS = [
  "id", "quizId", "registrationId", "name", "className", "institution", "phone", "status",
  "startedAtMs", "submittedAtMs", "deadlineMs", "orderJson", "answersJson", "answered",
  "tab", "shot", "fsexit", "devtools", "copy", "rightclick", "resumes", "deviceToken",
  "lastSeenMs", "currentIndex", "eventsJson", "score", "correct", "wrong", "unanswered",
  "timeMs", "cancelReason", "submitReason", "createdAt",
];

const CERT_TEXT_KEYS = ["orgName", "titleParticipation", "titleWinner", "ribbon", "lead", "bodyParticipation", "bodyWinner"];
const DEFAULT_SETTINGS = { regFee: 16, bkashNumber: "01872821870", siteUrl: "", maintenanceMode: "FALSE", syncSeconds: 5, mailRelays: "[]" };
const EVENT_COUNTERS = { tab: "tab", shot: "shot", fsexit: "fsexit", devtools: "devtools", copy: "copy", rightclick: "rightclick" };
const DONE_STATUSES = ["submitted", "auto_submitted", "timeout"];

/* =====================================================================
 * সেটআপ
 * ===================================================================== */

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const defs = [
    ["Registrations", REG_HEADERS],
    ["Settings", ["key", "value"]],
    ["Admins", ["username", "passwordHash", "token", "tokenAt"]],
    ["AuditLog", ["time", "admin", "action", "detail"]],
    ["Signatories", ["id", "name", "designation", "fileId", "createdAt"]],
    ["Announcements", ["id", "quizId", "message", "createdAtMs"]],
    ["Notices", NOTICE_HEADERS],
    ["Contacts", CONTACT_HEADERS],
    ["Questions", QUESTION_HEADERS],
    ["Quizzes", QUIZ_HEADERS],
    ["Attempts", ATTEMPT_HEADERS],
  ];
  defs.forEach(function (d) {
    let sh = ss.getSheetByName(d[0]);
    if (!sh) sh = ss.insertSheet(d[0]);
    ensureHeaders_(sh, d[1]);
  });
  // ডিফল্ট শিট (Sheet1) থাকলে মুছে ফেলা
  const first = ss.getSheetByName("Sheet1") || ss.getSheetByName("শিট1");
  if (first && ss.getSheets().length > 1 && first.getLastRow() === 0) ss.deleteSheet(first);

  // ফোন, ট্রানজেকশন আইডি ও সময় যেন সংখ্যা/তারিখ হয়ে না যায় — প্লেইন টেক্সট
  forceTextColumn_(getSheet_("Registrations"), REG_HEADERS.indexOf("phone") + 1);
  forceTextColumn_(getSheet_("Registrations"), REG_HEADERS.indexOf("bkashSender") + 1);
  forceTextColumn_(getSheet_("Registrations"), REG_HEADERS.indexOf("transactionId") + 1);
  forceTextColumn_(getSheet_("Quizzes"), QUIZ_HEADERS.indexOf("startAt") + 1);
  forceTextColumn_(getSheet_("Attempts"), ATTEMPT_HEADERS.indexOf("phone") + 1);

  // সেটিংস
  const st = getSheet_("Settings");
  const existing = st.getDataRange().getValues().slice(1).map(function (r) { return r[0]; });
  Object.keys(DEFAULT_SETTINGS).forEach(function (k) {
    if (existing.indexOf(k) === -1) putSetting_(st, 0, k, DEFAULT_SETTINGS[k]);
  });
  // আগে নম্বর হিসেবে জমা হয়ে শুরুর ০ হারিয়ে গেলে ঠিক করে দেওয়া
  const bRow = findRow_(st, "bkashNumber", 1);
  if (bRow > 0) putSetting_(st, bRow, "bkashNumber", normPhone_(st.getRange(bRow, 2).getValue()));

  // ডিফল্ট অ্যাডমিন
  const ad = getSheet_("Admins");
  if (ad.getLastRow() < 2) ad.appendRow([DEFAULT_ADMIN_USERNAME, hashPw_(DEFAULT_ADMIN_PASSWORD), ""]);

  ensureHeaders_(getSheet_("Admins"), ["username", "passwordHash", "token", "tokenAt"]);
  installTriggers_();
  Logger.log("সেটআপ সম্পন্ন! এখন Deploy → New deployment (বা Manage deployments → New version) করুন।");
  Logger.log("অ্যাডমিন লগইন — username: " + DEFAULT_ADMIN_USERNAME + " | password: " + DEFAULT_ADMIN_PASSWORD);
}

/** প্রতি ৫ মিনিটে: যাদের সময় শেষ হয়ে গেছে কিন্তু ব্রাউজার বন্ধ করে চলে গেছে, তাদের উত্তর নিজে নিজে জমা করে নেয়। */
function installTriggers_() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (["finalizeExpiredTick", "backupTick"].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("finalizeExpiredTick").timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger("backupTick").timeBased().everyDays(1).atHour(3).create(); // প্রতি রাতে শিটের ব্যাকআপ কপি
}

function finalizeExpiredTick() {
  finalizeExpired_("");
  try { certAutoTick_(); } catch (e) { Logger.log("certAuto: " + e); }
  try { reminderTick_(); } catch (e) { Logger.log("reminder: " + e); }
}

/* =====================================================================
 * শিট সহায়ক ফাংশন
 * ===================================================================== */

function getSheet_(name) {
  return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
}

function ensureHeaders_(sheet, headers) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
    return;
  }
  const existing = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  headers.forEach(function (h) {
    if (existing.indexOf(h) === -1) {
      sheet.getRange(1, sheet.getLastColumn() + 1).setValue(h);
      existing.push(h);
    }
  });
}

function forceTextColumn_(sheet, colIndex) {
  if (colIndex < 1) return;
  sheet.getRange(1, colIndex, Math.max(sheet.getMaxRows(), 1000), 1).setNumberFormat("@");
}

function headers_(sheet) {
  return sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
}

function rowToObj_(hs, vals) {
  const o = {};
  hs.forEach(function (h, i) { o[h] = vals[i]; });
  return o;
}

function sheetObjects_(sheet) {
  const last = sheet.getLastRow();
  if (last < 2) return [];
  const hs = headers_(sheet);
  const vals = sheet.getRange(2, 1, last - 1, hs.length).getValues();
  return vals.map(function (r, i) {
    const o = rowToObj_(hs, r);
    o._row = i + 2;
    return o;
  });
}

/** যে কলামগুলোর মান সবসময় টেক্সট থাকতে হবে (শুরুর ০ যেন না হারায়, তারিখ-স্ট্রিং যেন তারিখ না হয়ে যায়) */
// ব্যবহারকারীর লেখা সব টেক্সট-কলাম "@" ফরম্যাটে: ০ হারায় না, আর "=…" দিয়ে শুরু হলেও Sheets সেটাকে সূত্র (formula) হিসেবে চালায় না
const TEXT_HEADERS = ["phone", "bkashSender", "transactionId", "startAt", "name", "institution", "division", "className", "email", "message", "text", "title", "rules", "note", "detail", "admin", "action", "designation"];

/** নামের সাথে মিলিয়ে সঠিক কলামে নতুন সারি বসায় (হেডারের ক্রম বদলালেও ঠিক থাকে)।
 *  আগে ওই সারির টেক্সট-কলামগুলোকে "@" ফরম্যাট করে নেয়, তাই 01712… কখনো 1712… হয়ে যায় না। */
function appendByHeaders_(sheet, obj, noLock) {
  const hs = headers_(sheet);
  const row = hs.map(function (h) { return Object.prototype.hasOwnProperty.call(obj, h) && obj[h] !== undefined && obj[h] !== null ? obj[h] : ""; });
  const lock = noLock ? null : LockService.getScriptLock();
  if (lock) lock.waitLock(20000);
  try {
    const r = sheet.getLastRow() + 1;
    hs.forEach(function (h, i) {
      if (TEXT_HEADERS.indexOf(h) >= 0) sheet.getRange(r, i + 1).setNumberFormat("@");
    });
    sheet.getRange(r, 1, 1, hs.length).setValues([row]);
  } finally {
    if (lock) lock.releaseLock();
  }
}

function writeRow_(sheet, row, hs, obj) {
  hs.forEach(function (h, i) {
    if (TEXT_HEADERS.indexOf(h) >= 0) sheet.getRange(row, i + 1).setNumberFormat("@");
  });
  sheet.getRange(row, 1, 1, hs.length).setValues([hs.map(function (h) { return obj[h] === undefined || obj[h] === null ? "" : obj[h]; })]);
}

/** কোনো একটা কলামে (ডিফল্ট ১ম = id) হুবহু মিল খুঁজে সারি নম্বর দেয়; না পেলে -১ */
function findRow_(sheet, value, col) {
  const last = sheet.getLastRow();
  if (last < 2 || value === undefined || value === null || value === "") return -1;
  const f = sheet.getRange(2, col || 1, last - 1, 1).createTextFinder(String(value)).matchEntireCell(true).matchCase(false).findNext();
  return f ? f.getRow() : -1;
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function ok_(data) { return jsonOut_({ ok: true, data: data === undefined ? {} : data }); }
function fail_(message, code) { return jsonOut_({ ok: false, message: message, code: code || "" }); }

function pj_(s, def) {
  try { return s ? JSON.parse(s) : def; } catch (e) { return def; }
}
function isTrue_(v) { return v === true || String(v).toUpperCase() === "TRUE"; }
function toIso_(v) {
  if (v instanceof Date) return v.toISOString();
  return String(v || "");
}
function uuid_() { return Utilities.getUuid(); }
function hashPw_(pw) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, "bq26|" + String(pw) + "|agrodut", Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ("0" + (b & 0xff).toString(16)).slice(-2); }).join("");
}
function shuffle_(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
function normPhone_(v) {
  let s = String(v || "").replace(/[^0-9]/g, "");
  if (s.length === 10 && s.charAt(0) === "1") s = "0" + s;
  return s;
}

/* ---- ক্যাশ ---- */
function cacheGet_(key) {
  try { const v = CacheService.getScriptCache().get(key); return v ? JSON.parse(v) : null; } catch (e) { return null; }
}
function cachePut_(key, obj, sec) {
  try { CacheService.getScriptCache().put(key, JSON.stringify(obj), sec); } catch (e) { /* ignore */ }
}
function cacheDrop_(keys) {
  try { CacheService.getScriptCache().removeAll(keys); } catch (e) { /* ignore */ }
}

/* =====================================================================
 * সেটিংস
 * ===================================================================== */

function getSettings_() {
  let s = cacheGet_("settings_v1");
  if (!s) {
    s = {};
    getSheet_("Settings").getDataRange().getValues().slice(1).forEach(function (r) { s[r[0]] = r[1]; });
    cachePut_("settings_v1", s, 30);
  }
  s.maintenanceMode = isTrue_(s.maintenanceMode);
  return s;
}

function setSettings_(body) {
  const allowed = ["regFee", "bkashNumber", "siteUrl", "maintenanceMode", "syncSeconds"];
  const sh = getSheet_("Settings");
  const rows = sh.getDataRange().getValues();
  const idx = {};
  for (let i = 1; i < rows.length; i++) idx[rows[i][0]] = i + 1;
  allowed.forEach(function (k) {
    if (body[k] === undefined) return;
    putSetting_(sh, idx[k], k, k === "bkashNumber" ? normPhone_(body[k]) : body[k]);
  });
  cacheDrop_(["settings_v1", "public_v1"]);
}

/** একটা সেটিংস লাইন লেখে; বিকাশ নম্বর "@" (টেক্সট) ফরম্যাটে, যাতে শুরুর ০ থেকে যায় */
function putSetting_(sh, row, key, value) {
  const r = row || sh.getLastRow() + 1;
  if (!row) sh.getRange(r, 1).setValue(key);
  const cell = sh.getRange(r, 2);
  if (key === "bkashNumber") cell.setNumberFormat("@");
  cell.setValue(key === "bkashNumber" ? String(value) : value);
}

function syncSeconds_() {
  const n = +getSettings_().syncSeconds;
  return n >= 2 ? n : 5;
}

/** সবার জন্য খোলা তথ্য: ফি, বিকাশ নম্বর, পরবর্তী কুইজ (শুধু নাম ও সময়) */
function publicSettings_() {
  let p = cacheGet_("public_v1");
  if (!p) {
    const s = getSettings_();
    const now = Date.now();
    const upcoming = allQuizzes_()
      .filter(function (q) { return q.status === "published" && now <= new Date(q.startAt).getTime() + q.entryWindowMin * 60000; })
      .sort(function (a, b) { return new Date(a.startAt) - new Date(b.startAt); });
    const n = upcoming[0];
    p = {
      regFee: +s.regFee || 16,
      bkashNumber: normPhone_(s.bkashNumber),
      siteUrl: String(s.siteUrl || ""),
      maintenanceMode: s.maintenanceMode,
      syncSeconds: syncSeconds_(),
      nextQuiz: n ? { id: n.id, title: n.title, startAt: n.startAt, durationMin: n.durationMin, questionCount: n.questionCount } : null,
    };
    cachePut_("public_v1", p, 15);
  }
  p.serverNow = Date.now();
  return p;
}

/* ---- নিরাপত্তা সহায়ক: লগইনে ভুল-চেষ্টার সীমা, লেখা পরিষ্কার, অডিট লগ ---- */

function lockKey_(kind, id) { return "lk_" + kind + "_" + hashPw_(String(id).toLowerCase()).slice(0, 16); }
function isLocked_(kind, id, limit) {
  const c = cacheGet_(lockKey_(kind, id));
  return !!c && c.n >= (limit || 5);
}
function noteFail_(kind, id) {
  const k = lockKey_(kind, id);
  const c = cacheGet_(k) || { n: 0 };
  cachePut_(k, { n: c.n + 1 }, 900); // ১৫ মিনিট
}
function clearFails_(kind, id) { cacheDrop_([lockKey_(kind, id)]); }

/** ব্যবহারকারীর লেখা টেক্সট: কন্ট্রোল-অক্ষর বাদ, দৈর্ঘ্যের সীমা, শুরুতে = + - @ থাকলে সরিয়ে দেওয়া (Excel/Sheets সূত্র-ইনজেকশন ঠেকাতে) */
function safeText_(v, max) {
  return String(v === undefined || v === null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max || 200).replace(/^[=+\-@\s]+/, "").trim();
}

function audit_(admin, action, detail) {
  try {
    appendByHeaders_(getSheet_("AuditLog"), { time: new Date().toISOString(), admin: String(admin || ""), action: String(action), detail: String(detail || "").slice(0, 300) });
  } catch (e) { Logger.log("audit: " + e); }
}

function auditList_() {
  const sh = getSheet_("AuditLog");
  const last = sh.getLastRow();
  if (last < 2) return [];
  const from = Math.max(2, last - 149);
  return sh.getRange(from, 1, last - from + 1, 4).getValues().map(function (r) { return { time: toIso_(r[0]), admin: String(r[1]), action: String(r[2]), detail: String(r[3]) }; }).reverse();
}

/* =====================================================================
 * অ্যাডমিন অথ
 * ===================================================================== */

const ADMIN_HEADERS = ["username", "passwordHash", "token", "tokenAt"];

/** টোকেন ঠিক থাকলে অ্যাডমিনের ইউজারনেম, নইলে "" (১২ ঘণ্টা পর মেয়াদ শেষ) */
function checkAdmin_(token) {
  if (!token) return "";
  const c = cacheGet_("adm_" + token);
  if (c && c.u) return c.u;
  const sh = getSheet_("Admins");
  ensureHeaders_(sh, ADMIN_HEADERS);
  const row = findRow_(sh, token, 3);
  if (row < 0) return "";
  const at = +sh.getRange(row, 4).getValue() || 0;
  if (at && Date.now() - at > ADMIN_TOKEN_TTL_MS) return "";
  if (!at) sh.getRange(row, 4).setValue(Date.now()); // পুরনো টোকেন — এখন থেকে ১২ ঘণ্টা
  const u = String(sh.getRange(row, 1).getValue());
  cachePut_("adm_" + token, { u: u }, 120);
  return u;
}

function adminLogin_(username, password) {
  const sh = getSheet_("Admins");
  ensureHeaders_(sh, ADMIN_HEADERS);
  const rows = sh.getDataRange().getValues();
  const h = hashPw_(password);
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(username) && String(rows[i][1]) === h) {
      const old = String(rows[i][2] || "");
      if (old) cacheDrop_(["adm_" + old]);
      const token = uuid_();
      sh.getRange(i + 1, 3).setValue(token);
      sh.getRange(i + 1, 4).setValue(Date.now());
      return token;
    }
  }
  return null;
}

function adminChangePassword_(token, oldPw, newPw) {
  const sh = getSheet_("Admins");
  const row = findRow_(sh, token, 3);
  if (row < 0) return "অনুমতি নেই";
  if (String(sh.getRange(row, 2).getValue()) !== hashPw_(oldPw)) return "বর্তমান পাসওয়ার্ড ভুল।";
  sh.getRange(row, 2).setValue(hashPw_(newPw));
  return "";
}


/* ---- একাধিক অ্যাডমিন ---- */
function listAdmins_(token) {
  const mine = findRow_(getSheet_("Admins"), token, 3);
  return sheetObjects_(getSheet_("Admins")).map(function (a) { return { username: String(a.username), me: a._row === mine }; });
}

function addAdmin_(username, password) {
  username = String(username || "").trim();
  if (username.length < 3) return "ইউজারনেম কমপক্ষে ৩ অক্ষরের হতে হবে";
  if (String(password || "").length < 6) return "পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে";
  const sh = getSheet_("Admins");
  const exists = sheetObjects_(sh).some(function (a) { return String(a.username).toLowerCase() === username.toLowerCase(); });
  if (exists) return "এই ইউজারনেম আগে থেকেই আছে";
  sh.appendRow([username, hashPw_(password), ""]);
  return "";
}

function deleteAdmin_(token, username) {
  const sh = getSheet_("Admins");
  const list = sheetObjects_(sh);
  if (list.length <= 1) return "শেষ অ্যাডমিনকে মোছা যাবে না";
  const mine = findRow_(sh, token, 3);
  const target = list.filter(function (a) { return String(a.username) === String(username); })[0];
  if (!target) return "অ্যাডমিন পাওয়া যায়নি";
  if (target._row === mine) return "নিজের অ্যাকাউন্ট নিজে মোছা যাবে না";
  const old = String(target.token || "");
  if (old) cacheDrop_(["adm_" + old]);
  sh.deleteRow(target._row);
  return "";
}

/* =====================================================================
 * রেজিস্ট্রেশন ও শিক্ষার্থী অথ
 * ===================================================================== */

function regFromRow_(o) {
  return {
    id: o.id, name: o.name, className: o.className, institution: o.institution, division: o.division,
    phone: normPhone_(o.phone), email: String(o.email || ""), status: o.status || "pending", note: o.note || "",
    _row: o._row,
  };
}

const CLASS_LIST = ["প্রথম", "দ্বিতীয়", "তৃতীয়", "চতুর্থ", "পঞ্চম", "ষষ্ঠ", "সপ্তম", "অষ্টম", "নবম", "দশম", "একাদশ", "দ্বাদশ"];
const DIVISION_LIST = ["ঢাকা", "চট্টগ্রাম", "রাজশাহী", "খুলনা", "বরিশাল", "সিলেট", "রংপুর", "ময়মনসিংহ", "কুমিল্লা"];

function registerStudent_(d) {
  const sh = getSheet_("Registrations");
  const name = safeText_(d.name, 80);
  const institution = safeText_(d.institution, 120);
  const phone = normPhone_(d.phone);
  const email = String(d.email || "").trim().toLowerCase();
  const bkash = normPhone_(d.bkashSender);
  const trx = safeText_(d.transactionId, 40).replace(/\s/g, "");
  if (name.length < 2 || institution.length < 2 || !d.password) return "প্রয়োজনীয় তথ্য অনুপস্থিত বা খুব ছোট";
  if (CLASS_LIST.indexOf(d.className) < 0) return "শ্রেণি ঠিক নেই";
  if (d.division && DIVISION_LIST.indexOf(d.division) < 0) return "বিভাগ ঠিক নেই";
  if (!/^01[0-9]{9}$/.test(phone)) return "সঠিক মোবাইল নম্বর দিন (০১ দিয়ে শুরু, ১১ ডিজিট)";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 100) return "সঠিক ইমেইল দিন";
  if (!/^01[0-9]{9}$/.test(bkash)) return "বিকাশ নম্বর সঠিক নয়";
  if (!/^[A-Za-z0-9_\-]{4,40}$/.test(trx)) return "ট্রানজেকশন আইডি সঠিক নয় (শুধু ইংরেজি অক্ষর-সংখ্যা)";
  if (String(d.password).length < 4 || String(d.password).length > 64) return "পাসওয়ার্ড ৪ থেকে ৬৪ অক্ষরের হতে হবে";
  const all = sheetObjects_(sh);
  for (let i = 0; i < all.length; i++) {
    if (normPhone_(all[i].phone) === phone || String(all[i].email).trim().toLowerCase() === email) {
      return "এই মোবাইল নম্বর বা ইমেইল দিয়ে ইতিমধ্যে নিবন্ধন করা আছে। একই তথ্য দিয়ে দ্বিতীয়বার নিবন্ধন করা যাবে না।";
    }
  }
  const obj = {
    id: uuid_(), name: name, className: d.className, institution: institution, division: d.division || "",
    phone: phone, email: email, password: hashPw_(d.password), bkashSender: bkash,
    transactionId: trx, status: "pending", note: "", createdAt: new Date().toISOString(), studentToken: "",
  };
  appendByHeaders_(sh, obj);
  notifyRegistered_(obj);
  return "";
}

function findRegByContact_(phone, email) {
  const p = normPhone_(phone);
  const e = String(email || "").trim().toLowerCase();
  if (!p || !e) return null;
  const all = sheetObjects_(getSheet_("Registrations"));
  for (let i = 0; i < all.length; i++) {
    if (normPhone_(all[i].phone) === p && String(all[i].email).trim().toLowerCase() === e) return all[i];
  }
  return null;
}

function studentLogin_(email, password) {
  const sh = getSheet_("Registrations");
  const hs = headers_(sh);
  const row = findRow_(sh, String(email || "").trim(), hs.indexOf("email") + 1);
  if (row < 0) return null;
  const o = rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]);
  if (String(o.password) !== hashPw_(password)) return null;
  const old = String(o.studentToken || "");
  if (old) cacheDrop_(["st_" + old]);
  const token = uuid_();
  sh.getRange(row, hs.indexOf("studentToken") + 1).setValue(token);
  return token;
}

/** টোকেন → শিক্ষার্থী। fresh=true হলে ক্যাশ ছাড়া সরাসরি শিট থেকে (কনফার্ম স্ট্যাটাস নিশ্চিত করতে) */
function studentAuth_(token, fresh) {
  if (!token) return null;
  if (!fresh) {
    const c = cacheGet_("st_" + token);
    if (c) return c;
  }
  const sh = getSheet_("Registrations");
  const hs = headers_(sh);
  const row = findRow_(sh, token, hs.indexOf("studentToken") + 1);
  if (row < 0) return null;
  const reg = regFromRow_(Object.assign(rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]), { _row: row }));
  cachePut_("st_" + token, reg, 20);
  return reg;
}


/* ---- পাসওয়ার্ড রিসেট (ইমেইলে ৬ ডিজিটের কোড + লিংক) ---- */
const RESET_TTL_MS = 15 * 60000;
const RESET_COOLDOWN_MS = 60000;
const RESET_MAX_TRIES = 5;

function regByEmail_(email) {
  const sh = getSheet_("Registrations");
  ensureHeaders_(sh, REG_HEADERS); // পুরনো শিটে নতুন কলাম না থাকলে যোগ করে নেয়
  const hs = headers_(sh);
  const row = findRow_(sh, String(email || "").trim(), hs.indexOf("email") + 1);
  if (row < 0) return null;
  return { sh: sh, hs: hs, row: row, o: rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]) };
}

function resetCodeHash_(code, email) {
  return hashPw_(String(code) + "|" + String(email).trim().toLowerCase() + "|reset");
}

function resetCodeMail_(reg, code) {
  const site = String(getSettings_().siteUrl || "").replace(/\/$/, "");
  const link = site
    ? '<p><a href="' + site + "/student/forgot?email=" + encodeURIComponent(reg.email) + "&code=" + code + '" style="background:#c8102e;color:#fff;padding:11px 20px;border-radius:8px;text-decoration:none;font-weight:bold">পাসওয়ার্ড বদলাতে এখানে ক্লিক করুন</a></p>'
    : "";
  return mailLayout_("পাসওয়ার্ড রিসেট", [
    "প্রিয় " + escHtml_(reg.name) + ", আপনার পাসওয়ার্ড রিসেটের কোড:",
    '<span style="display:block;font-size:32px;letter-spacing:8px;font-weight:bold;color:#064b36;background:#fbf4e4;border:2px dashed #e9a820;padding:12px;text-align:center;border-radius:8px">' + code + "</span>",
    "কোডটি <b>১৫ মিনিট</b> পর্যন্ত চালু থাকবে। সাইটে কোডটি ও নতুন পাসওয়ার্ড দিন" + (site ? ", অথবা নিচের বাটনে ক্লিক করুন" : "") + "।",
    link,
    "<small>আপনি যদি পাসওয়ার্ড রিসেটের অনুরোধ না করে থাকেন, এই ইমেইলটি উপেক্ষা করুন — আপনার পাসওয়ার্ড বদলাবে না। কাউকে এই কোড দেবেন না।</small>",
  ], false);
}

/** ধাপ ১: ইমেইলে কোড পাঠানো। ইমেইল নিবন্ধিত কিনা সেটা বাইরে ফাঁস করা হয় না। */
function requestPasswordReset_(email) {
  email = String(email || "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "সঠিক ইমেইল দিন" };
  // পুরো সাইটজুড়ে অপব্যবহার ঠেকাতে: ১০ মিনিটে সর্বোচ্চ ৪০টি অনুরোধ
  const gk = "rs_global";
  const g = cacheGet_(gk) || { n: 0 };
  if (g.n >= 40) return { error: "এখন অনেক অনুরোধ আসছে — কয়েক মিনিট পরে আবার চেষ্টা করুন।" };
  cachePut_(gk, { n: g.n + 1 }, 600);

  const r = regByEmail_(email);
  if (!r) return { sent: true }; // ইচ্ছাকৃতভাবে একই উত্তর
  const now = Date.now();
  if (+r.o.resetSentAt && now - +r.o.resetSentAt < RESET_COOLDOWN_MS) return { sent: true, wait: true };

  const code = String(Math.floor(100000 + Math.random() * 900000));
  const set = function (k, v) { r.sh.getRange(r.row, r.hs.indexOf(k) + 1).setValue(v); };
  set("resetHash", resetCodeHash_(code, r.o.email));
  set("resetExpires", now + RESET_TTL_MS);
  set("resetTries", 0);
  set("resetSentAt", now);
  const ok = sendMailSafe_(r.o.email, "বিজয় কুইজ-২০২৬ — পাসওয়ার্ড রিসেট কোড", resetCodeMail_(r.o, code));
  if (!ok) return { error: "ইমেইল পাঠানো যাচ্ছে না — কিছুক্ষণ পরে আবার চেষ্টা করুন বা আয়োজকদের জানান।" };
  return { sent: true };
}

/** ধাপ ২: কোড মিলিয়ে নতুন পাসওয়ার্ড বসানো */
function confirmPasswordReset_(email, code, newPassword) {
  const BAD = { error: "কোডটি ভুল বা মেয়াদ শেষ। আবার কোড চেয়ে নিন।" };
  if (String(newPassword || "").length < 4) return { error: "পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে" };
  const r = regByEmail_(email);
  if (!r || !r.o.resetHash) return BAD;
  const now = Date.now();
  const tries = +r.o.resetTries || 0;
  if (now > +r.o.resetExpires || tries >= RESET_MAX_TRIES) return BAD;
  const set = function (k, v) { r.sh.getRange(r.row, r.hs.indexOf(k) + 1).setValue(v); };
  if (String(r.o.resetHash) !== resetCodeHash_(String(code || "").trim(), r.o.email)) {
    set("resetTries", tries + 1);
    return { error: "কোড মেলেনি" + (tries + 1 >= RESET_MAX_TRIES ? " — অনেকবার ভুল হয়েছে, আবার নতুন কোড চেয়ে নিন।" : " (আর " + (RESET_MAX_TRIES - tries - 1) + " বার চেষ্টা করা যাবে)।") };
  }
  set("password", hashPw_(newPassword));
  set("resetHash", "");
  set("resetExpires", "");
  set("resetTries", 0);
  const old = String(r.o.studentToken || "");
  if (old) cacheDrop_(["st_" + old]);
  set("studentToken", ""); // সব চালু সেশন বন্ধ
  sendMailSafe_(r.o.email, "বিজয় কুইজ-২০২৬ — আপনার পাসওয়ার্ড বদলানো হয়েছে", mailLayout_("পাসওয়ার্ড বদলানো হয়েছে ✓", [
    "প্রিয় " + escHtml_(r.o.name) + ", আপনার পাসওয়ার্ড সফলভাবে বদলানো হয়েছে। নতুন পাসওয়ার্ড দিয়ে এখন লগইন করুন।",
    "<small>এটা আপনি না করে থাকলে এখনই আয়োজকদের জানান।</small>",
  ], true));
  return {};
}

/* =====================================================================
 * নোটিশ ও যোগাযোগ
 * ===================================================================== */

function listActiveNotices_() {
  return sheetObjects_(getSheet_("Notices"))
    .filter(function (n) { return isTrue_(n.active); })
    .reverse()
    .slice(0, 5)
    .map(function (n) { return { id: n.id, message: n.message }; });
}

/* =====================================================================
 * প্রশ্ন ব্যাংক
 * ===================================================================== */

function questionFromRow_(o) {
  const opts = pj_(o.optionsJson, []);
  return {
    id: o.id, text: String(o.text || ""), imageUrl: String(o.imageUrl || ""), options: opts,
    correct: +o.correct || 0, active: isTrue_(o.active), fixedOrder: isTrue_(o.fixedOrder),
  };
}

function allQuestions_() {
  return sheetObjects_(getSheet_("Questions")).map(questionFromRow_);
}

function questionMap_() {
  const m = {};
  allQuestions_().forEach(function (q) { m[q.id] = q; });
  return m;
}

function getImageFolder_() {
  const it = DriveApp.getFoldersByName(IMAGE_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(IMAGE_FOLDER);
}

function uploadImage_(dataUrl) {
  const m = /^data:(.+?);base64,(.+)$/.exec(String(dataUrl || ""));
  if (!m) throw new Error("ছবির ফরম্যাট ঠিক নেই");
  const blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], "q_" + Date.now() + ".jpg");
  const file = getImageFolder_().createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return "https://lh3.googleusercontent.com/d/" + file.getId();
}

function validateQuestion_(q) {
  const opts = (q.options || []).map(function (o) { return String(o || "").trim(); });
  if (!String(q.text || "").trim() && !q.imageData && !q.imageUrl) return "প্রশ্নের লেখা বা ছবি দিন";
  if (opts.filter(Boolean).length < 2 || opts.length > 6) return "২ থেকে ৬টি অপশন দিন";
  if (+q.correct < 0 || +q.correct >= opts.length || !opts[+q.correct]) return "সঠিক উত্তর ঠিক করে বাছুন";
  return "";
}

function saveQuestion_(q) {
  const err = validateQuestion_(q);
  if (err) return { error: err };
  const sh = getSheet_("Questions");
  let imageUrl = String(q.imageUrl || "");
  if (q.removeImage) imageUrl = "";
  if (q.imageData) imageUrl = uploadImage_(q.imageData);
  // ফাঁকা অপশন বাদ দিলে সঠিক উত্তরের সূচক সরে যায় — তাই সূচক নতুন করে হিসাব
  const rawOpts = q.options.map(function (o) { return String(o || "").trim(); });
  const opts = [];
  let correct = 0;
  rawOpts.forEach(function (o, i) {
    if (!o) return;
    if (i === +q.correct) correct = opts.length;
    opts.push(o);
  });
  const obj = {
    id: q.id || uuid_(), text: String(q.text || "").trim(), imageUrl: imageUrl, optionsJson: JSON.stringify(opts),
    correct: correct, active: q.active === false ? "FALSE" : "TRUE", fixedOrder: q.fixedOrder ? "TRUE" : "FALSE", createdAt: new Date().toISOString(),
  };
  const row = q.id ? findRow_(sh, q.id) : -1;
  if (row > 0) {
    const hs = headers_(sh);
    const old = rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]);
    obj.createdAt = old.createdAt || obj.createdAt;
    writeRow_(sh, row, hs, obj);
  } else appendByHeaders_(sh, obj);
  return { id: obj.id };
}

/* =====================================================================
 * কুইজ
 * ===================================================================== */

function quizFromRow_(o) {
  const ew = parseInt(o.entryWindowMin, 10);
  const mt = parseInt(o.maxTabSwitches, 10);
  return {
    id: o.id, title: String(o.title || ""), startAt: toIso_(o.startAt),
    durationMin: +o.durationMin || 10, questionCount: +o.questionCount || 1, marksPerQuestion: +o.marksPerQuestion || 1,
    negative: isTrue_(o.negative), negativePct: Math.round(NEGATIVE_FRACTION * 100),
    entryWindowMin: isNaN(ew) ? 10 : ew, maxTabSwitches: isNaN(mt) || mt < 1 ? 3 : mt,
    rules: String(o.rules || ""), status: o.status || "draft", mailSentAt: o.mailSentAt ? toIso_(o.mailSentAt) : "",
    remindMailedAt: o.remindMailedAt ? toIso_(o.remindMailedAt) : "", resultPublished: isTrue_(o.resultPublished), resultMailedAt: o.resultMailedAt ? toIso_(o.resultMailedAt) : "", resultMailNext: parseInt(o.resultMailNext, 10) || 0,
    certAuto: isTrue_(o.certAuto), certMailedAt: o.certMailedAt ? toIso_(o.certMailedAt) : "", certMailNext: parseInt(o.certMailNext, 10) || 0, certPublished: isTrue_(o.certPublished), certWinners: isNaN(parseInt(o.certWinners, 10)) ? 3 : Math.max(0, parseInt(o.certWinners, 10)), certSigners: pj_(o.certSigners, []),
  };
}

function allQuizzes_() {
  return sheetObjects_(getSheet_("Quizzes")).map(quizFromRow_);
}

function quizById_(id) {
  const sh = getSheet_("Quizzes");
  const row = findRow_(sh, id);
  if (row < 0) return null;
  const hs = headers_(sh);
  return quizFromRow_(rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]));
}

function saveQuiz_(b) {
  const sh = getSheet_("Quizzes");
  const startMs = new Date(b.startAt).getTime();
  if (!b.title || isNaN(startMs)) return { error: "কুইজের নাম ও সঠিক তারিখ-সময় দিন" };
  const active = allQuestions_().filter(function (q) { return q.active; }).length;
  if (+b.questionCount < 1) return { error: "প্রশ্নসংখ্যা কমপক্ষে ১ হতে হবে" };
  if (+b.questionCount > active) return { error: "প্রশ্ন ব্যাংকে সক্রিয় প্রশ্ন আছে মাত্র " + active + "টি" };
  if (+b.durationMin < 1) return { error: "সময়কাল কমপক্ষে ১ মিনিট হতে হবে" };
  const obj = {
    id: b.id || uuid_(), title: String(b.title).trim(), startAt: new Date(startMs).toISOString().replace("Z", "+00:00"),
    durationMin: +b.durationMin, questionCount: +b.questionCount, marksPerQuestion: +b.marksPerQuestion || 1,
    negative: b.negative ? "TRUE" : "FALSE", entryWindowMin: Math.max(0, +b.entryWindowMin || 0), maxTabSwitches: Math.max(1, +b.maxTabSwitches || 3),
    rules: String(b.rules || ""), status: b.status === "published" ? "published" : "draft", mailSentAt: "", createdAt: new Date().toISOString(),
    certPublished: "FALSE", certWinners: 3, certSigners: "[]", certAuto: "FALSE", certMailedAt: "", certMailNext: 0, resultPublished: "FALSE", resultMailedAt: "", resultMailNext: 0, remindMailedAt: "",
  };
  ensureHeaders_(sh, QUIZ_HEADERS);
  const row = b.id ? findRow_(sh, b.id) : -1;
  if (row > 0) {
    const hs = headers_(sh);
    const old = rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]);
    obj.mailSentAt = old.mailSentAt || "";
    obj.createdAt = old.createdAt || obj.createdAt;
    obj.certPublished = old.certPublished === "" || old.certPublished === undefined ? "FALSE" : old.certPublished;
    obj.certWinners = old.certWinners === "" || old.certWinners === undefined ? 3 : old.certWinners;
    obj.certSigners = old.certSigners || "[]";
    obj.certAuto = old.certAuto || "FALSE";
    obj.certMailedAt = old.certMailedAt || "";
    obj.certMailNext = old.certMailNext || 0;
    obj.resultPublished = old.resultPublished || "FALSE";
    obj.resultMailedAt = old.resultMailedAt || "";
    obj.resultMailNext = old.resultMailNext || 0;
    // সময় বদলালে রিমাইন্ডার আবার যাবে; নইলে আগেরটা ধরে রাখা
    obj.remindMailedAt = new Date(old.startAt).getTime() === startMs ? old.remindMailedAt || "" : "";
    writeRow_(sh, row, hs, obj);
  } else appendByHeaders_(sh, obj);
  cacheDrop_(["public_v1"]);
  return { id: obj.id };
}

/* ---- জোরালো শাফল ---- */

/** অপশনের ক্রম: p[প্রদর্শিত-অবস্থান] = মূল-সূচক। সঠিক উত্তরকে targetPos-এ বসায়, বাকিগুলো এলোমেলো;
 *  বেশিরভাগ অপশন যেন নিজের আগের জায়গায় না থাকে (হালকা শাফল ঠেকাতে) সেটা নিশ্চিত করে। */
function makePerm_(n, correct, targetPos, fixedOrder) {
  const id = [];
  for (let i = 0; i < n; i++) id.push(i);
  if (fixedOrder || n < 2) return id;
  const maxFixed = n >= 4 ? 1 : n === 3 ? 1 : 2;
  for (let t = 0; t < 80; t++) {
    const others = shuffle_(id.filter(function (i) { return i !== correct; }));
    const p = [];
    let o = 0, fixed = 0;
    for (let pos = 0; pos < n; pos++) {
      p.push(pos === targetPos ? correct : others[o++]);
      if (p[pos] === pos) fixed++;
    }
    if (fixed <= maxFixed && fixed < n) return p;
  }
  return shuffle_(id);
}

/** প্রশ্ন বাছাই ও ক্রম: ব্যাংক থেকে এলোমেলো count-টি বেছে, ১২টি এলোমেলো ক্রমের মধ্যে ব্যাংকের ক্রম থেকে
 *  সবচেয়ে দূরের ক্রমটি নেয় (পাশাপাশি থাকা প্রশ্ন আলাদা হয়ে যায়)। সঠিক উত্তরের অবস্থান ক-খ-গ-ঘ-তে সমানভাবে ছড়িয়ে দেয়। */
function buildOrder_(pool, count) {
  const n = Math.min(count, pool.length);
  const bankIdx = {};
  pool.forEach(function (q, i) { bankIdx[q.id] = i; });
  const subset = shuffle_(pool).slice(0, n).sort(function (a, b) { return bankIdx[a.id] - bankIdx[b.id]; });

  let best = null, bestScore = -1;
  const tries = n > 3 ? 12 : 1;
  for (let t = 0; t < tries; t++) {
    const cand = shuffle_(subset.map(function (_, i) { return i; }));
    let score = 0;
    for (let pos = 0; pos < n; pos++) {
      score += Math.abs(cand[pos] - pos);
      if (pos < n - 1 && Math.abs(cand[pos + 1] - cand[pos]) === 1) score -= n; // আগে পাশাপাশি ছিল, এখনও আছে — খারাপ
    }
    if (score > bestScore) { bestScore = score; best = cand; }
  }

  const counts = [0, 0, 0, 0, 0, 0];
  return best.map(function (si) {
    const q = subset[si];
    const nOpt = q.options.length;
    let target = q.correct;
    if (!q.fixedOrder) {
      let min = 1e9, picks = [];
      for (let pos = 0; pos < nOpt; pos++) {
        if (counts[pos] < min) { min = counts[pos]; picks = [pos]; } else if (counts[pos] === min) picks.push(pos);
      }
      target = picks[Math.floor(Math.random() * picks.length)];
    }
    const p = makePerm_(nOpt, q.correct, target, q.fixedOrder);
    counts[p.indexOf(q.correct)]++;
    return { q: q.id, p: p };
  });
}

function quizEndMs_(q) {
  return new Date(q.startAt).getTime() + q.entryWindowMin * 60000 + q.durationMin * 60000;
}

/* =====================================================================
 * পরীক্ষার চেষ্টা (Attempts)
 * ===================================================================== */

function loadAttempt_(attemptId) {
  const sh = getSheet_("Attempts");
  const row = findRow_(sh, attemptId);
  if (row < 0) return null;
  const hs = headers_(sh);
  return { row: row, hs: hs, a: rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]) };
}

function saveAttempt_(ctx) {
  writeRow_(getSheet_("Attempts"), ctx.row, ctx.hs, ctx.a);
}

function attemptsForReg_(regId) {
  const sh = getSheet_("Attempts");
  const last = sh.getLastRow();
  if (last < 2) return [];
  const hs = headers_(sh);
  const col = hs.indexOf("registrationId") + 1;
  const cells = sh.getRange(2, col, last - 1, 1).createTextFinder(String(regId)).matchEntireCell(true).findAll();
  return cells.map(function (c) {
    const row = c.getRow();
    return { row: row, hs: hs, a: rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]) };
  }).filter(function (c) { return c.a.status !== "reset"; });
}

function allAttempts_(quizId) {
  const sh = getSheet_("Attempts");
  const hs = headers_(sh);
  const list = sheetObjects_(sh).filter(function (a) { return a.status !== "reset" && (!quizId || String(a.quizId) === String(quizId)); });
  return { hs: hs, list: list };
}

function attemptState_(a) {
  if (!a) return "none";
  if (a.status === "in_progress") return "in_progress";
  if (a.status === "cancelled") return "cancelled";
  return "done";
}

/** একটা চেষ্টার নম্বর হিসাব (সার্ভারে) — qmap: প্রশ্ন-আইডি → প্রশ্ন */
function scoreAttempt_(a, quiz, qmap) {
  const order = pj_(a.orderJson, []);
  const answers = pj_(a.answersJson, {});
  let correct = 0, wrong = 0, unanswered = 0;
  const detail = [];
  order.forEach(function (it) {
    const q = qmap[it.q];
    const ans = answers[it.q];
    if (!ans) {
      unanswered++;
    } else if (q && ans.o === q.correct) {
      correct++;
    } else {
      wrong++;
    }
    detail.push({ it: it, q: q, ans: ans });
  });
  const marks = quiz.marksPerQuestion;
  let score = correct * marks - (quiz.negative ? wrong * marks * NEGATIVE_FRACTION : 0);
  score = Math.round(score * 100) / 100;
  return { correct: correct, wrong: wrong, unanswered: unanswered, score: score, detail: detail };
}

function finalizeAttempt_(ctx, quiz, status, reason, qmap) {
  const a = ctx.a;
  if (a.status !== "in_progress") return;
  const now = Date.now();
  const s = scoreAttempt_(a, quiz, qmap || questionMap_());
  a.status = status;
  a.submitReason = reason || "";
  a.submittedAtMs = status === "timeout" ? Math.min(now, +a.deadlineMs) : now;
  a.timeMs = Math.max(0, a.submittedAtMs - +a.startedAtMs);
  a.score = s.score;
  a.correct = s.correct;
  a.wrong = s.wrong;
  a.unanswered = s.unanswered;
  saveAttempt_(ctx);
}

/** সময় পার হয়ে যাওয়া সব চলমান চেষ্টা জমা করে দেয় */
function finalizeExpired_(quizId) {
  const now = Date.now();
  const data = allAttempts_(quizId);
  const due = data.list.filter(function (a) { return a.status === "in_progress" && now > +a.deadlineMs + SUBMIT_GRACE_MS; });
  if (!due.length) return;
  const qmap = questionMap_();
  const quizzes = {};
  due.forEach(function (a) {
    if (!quizzes[a.quizId]) quizzes[a.quizId] = quizById_(a.quizId);
    const quiz = quizzes[a.quizId];
    if (!quiz) return;
    finalizeAttempt_({ row: a._row, hs: data.hs, a: a }, quiz, "timeout", "timeout", qmap);
  });
}

/** সিঙ্ক/জমার সময় উত্তর ও ইভেন্ট মিলিয়ে নেয় */
function applySync_(ctx, quiz, body, now) {
  const a = ctx.a;
  const order = pj_(a.orderJson, []);
  const answers = pj_(a.answersJson, {});
  const byQ = {};
  order.forEach(function (it) { byQ[it.q] = it; });

  if (now <= +a.deadlineMs + SUBMIT_GRACE_MS) {
    const incoming = body.answers || {};
    Object.keys(incoming).forEach(function (qid) {
      if (answers[qid] || !byQ[qid]) return; // একবার দেওয়া উত্তর বদলানো যাবে না
      const d = parseInt(incoming[qid], 10);
      const perm = byQ[qid].p;
      if (isNaN(d) || d < 0 || d >= perm.length) return;
      answers[qid] = { d: d, o: perm[d], t: now };
    });
  }
  a.answersJson = JSON.stringify(answers);
  a.answered = Object.keys(answers).length;

  const events = pj_(a.eventsJson, []);
  (body.events || []).slice(0, 40).forEach(function (ev) {
    const type = String(ev.type || "");
    const t = typeof ev.t === "number" && Math.abs(ev.t - now) < 3600000 ? ev.t : now;
    if (EVENT_COUNTERS[type]) a[EVENT_COUNTERS[type]] = (+a[EVENT_COUNTERS[type]] || 0) + 1;
    events.push({ t: t, type: type.slice(0, 20), detail: String(ev.detail || "").slice(0, 40) });
  });
  a.eventsJson = JSON.stringify(events.slice(-120));
  a.lastSeenMs = now;
  if (body.currentIndex !== undefined) a.currentIndex = Math.max(0, parseInt(body.currentIndex, 10) || 0);
  return +a.tab >= quiz.maxTabSwitches;
}

function buildQuestionsForClient_(order, qmap) {
  const out = [];
  order.forEach(function (it) {
    const q = qmap[it.q];
    if (!q) return;
    out.push({ id: q.id, text: q.text, imageUrl: q.imageUrl, options: it.p.map(function (i) { return q.options[i]; }) });
  });
  return out;
}

function answersForClient_(a) {
  const ans = pj_(a.answersJson, {});
  const out = {};
  Object.keys(ans).forEach(function (k) { out[k] = ans[k].d; });
  return out;
}

/* ---------- শিক্ষার্থীর কাজ ---------- */

function studentMe_(reg) {
  const now = Date.now();
  const mine = attemptsForReg_(reg.id);
  const byQuiz = {};
  mine.forEach(function (c) { byQuiz[c.a.quizId] = c.a; });
  const quizzes = allQuizzes_()
    .filter(function (q) {
      if (q.status !== "published") return false;
      const start = new Date(q.startAt).getTime();
      return now <= quizEndMs_(q) + 3600000 || (byQuiz[q.id] && now - start < 3 * 86400000);
    })
    .sort(function (a, b) { return new Date(a.startAt) - new Date(b.startAt); })
    .map(function (q) {
      return {
        id: q.id, title: q.title, startAt: q.startAt, durationMin: q.durationMin, questionCount: q.questionCount,
        entryWindowMin: q.entryWindowMin, myState: attemptState_(byQuiz[q.id]),
      };
    });
  const certs = [];
  allQuizzes_().forEach(function (q) {
    const a = byQuiz[q.id];
    if (!q.certPublished || !a || DONE_STATUSES.indexOf(a.status) < 0) return;
    certs.push({ quizId: q.id, title: q.title, startAt: q.startAt, winnerRank: q.certWinners ? winnersMap_(q, false)[a.id] || 0 : 0 });
  });
  const results = [];
  allQuizzes_().forEach(function (q) {
    const a = byQuiz[q.id];
    if (!q.resultPublished || !a || DONE_STATUSES.indexOf(a.status) < 0) return;
    results.push(Object.assign({ quizId: q.id, title: q.title, startAt: q.startAt, negative: q.negative, negativePct: q.negativePct }, resultOf_(a, q)));
  });
  return {
    serverNow: now,
    certs: certs,
    results: results,
    profile: { name: reg.name, className: reg.className, institution: reg.institution, status: reg.status, note: reg.note },
    notices: listActiveNotices_(),
    quizzes: quizzes,
  };
}

function quizInfo_(reg, quizId) {
  const quiz = quizById_(quizId);
  if (!quiz || quiz.status !== "published") return { error: "কুইজটি পাওয়া যায়নি।" };
  const mine = attemptsForReg_(reg.id).filter(function (c) { return String(c.a.quizId) === String(quizId); })[0];
  const can = reg.status === "confirmed";
  return {
    serverNow: Date.now(),
    quiz: quiz,
    myState: attemptState_(mine && mine.a),
    canParticipate: can,
    blockMessage: can ? "" : reg.status === "rejected" ? "আপনার নিবন্ধন রিজেক্ট করা হয়েছে, তাই অংশ নেওয়া যাবে না।" : "আপনার নিবন্ধন এখনো কনফার্ম হয়নি, তাই অংশ নেওয়া যাবে না।",
  };
}

function startQuiz_(reg, quizId) {
  if (reg.status !== "confirmed") return { error: "আপনার নিবন্ধন কনফার্ম না হওয়ায় অংশ নেওয়া যাবে না।", code: "NOT_CONFIRMED" };
  const quiz = quizById_(quizId);
  if (!quiz || quiz.status !== "published") return { error: "কুইজটি পাওয়া যায়নি।", code: "NOT_FOUND" };
  const now = Date.now();
  const startMs = new Date(quiz.startAt).getTime();
  if (now < startMs) return { error: "কুইজ এখনো শুরু হয়নি।", code: "NOT_STARTED" };

  const qmap = questionMap_();
  let ctx = attemptsForReg_(reg.id).filter(function (c) { return String(c.a.quizId) === String(quizId); })[0];

  if (ctx) {
    const st = ctx.a.status;
    if (st === "cancelled") return { error: "আপনার পরীক্ষা বাতিল করা হয়েছে।", code: "CANCELLED" };
    if (st !== "in_progress") return { error: "আপনি ইতিমধ্যে এই কুইজে অংশ নিয়েছেন।", code: "DONE" };
    if (now > +ctx.a.deadlineMs + SUBMIT_GRACE_MS) {
      finalizeAttempt_(ctx, quiz, "timeout", "timeout", qmap);
      return { error: "আপনার পরীক্ষার সময় শেষ হয়ে গেছে।", code: "DONE" };
    }
    // পুনঃপ্রবেশ — নতুন ডিভাইস-টোকেন (আগের ডিভাইস/ট্যাব বন্ধ হয়ে যাবে)
    const a = ctx.a;
    a.deviceToken = uuid_();
    a.resumes = (+a.resumes || 0) + 1;
    const events = pj_(a.eventsJson, []);
    events.push({ t: now, type: "resume", detail: "" });
    a.eventsJson = JSON.stringify(events.slice(-120));
    a.lastSeenMs = now;
    saveAttempt_(ctx);
  } else {
    if (now > startMs + quiz.entryWindowMin * 60000) return { error: "এই কুইজে প্রবেশের সময়সীমা শেষ হয়ে গেছে।", code: "CLOSED" };

    const pool = Object.keys(qmap).map(function (k) { return qmap[k]; }).filter(function (q) { return q.active && q.options.length >= 2; });
    if (!pool.length) return { error: "কুইজের প্রশ্ন প্রস্তুত নেই, আয়োজকদের জানান।", code: "NO_QUESTIONS" };
    const order = buildOrder_(pool, quiz.questionCount);

    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      ctx = attemptsForReg_(reg.id).filter(function (c) { return String(c.a.quizId) === String(quizId); })[0];
      if (!ctx) {
        const startedAt = Date.now();
        const a = {
          id: uuid_(), quizId: quizId, registrationId: reg.id, name: reg.name, className: reg.className, institution: reg.institution,
          phone: reg.phone, status: "in_progress", startedAtMs: startedAt, submittedAtMs: "", deadlineMs: startedAt + quiz.durationMin * 60000,
          orderJson: JSON.stringify(order), answersJson: "{}", answered: 0, tab: 0, shot: 0, fsexit: 0, devtools: 0, copy: 0, rightclick: 0,
          resumes: 0, deviceToken: uuid_(), lastSeenMs: startedAt, currentIndex: 0, eventsJson: "[]", createdAt: new Date().toISOString(),
        };
        appendByHeaders_(getSheet_("Attempts"), a, true);
        ctx = loadAttempt_(a.id);
      }
    } finally {
      lock.releaseLock();
    }
  }

  const a = ctx.a;
  const order = pj_(a.orderJson, []);
  return {
    attemptId: a.id, deviceToken: a.deviceToken, endsAtMs: +a.deadlineMs, serverNow: Date.now(), title: quiz.title,
    questions: buildQuestionsForClient_(order, qmap), answers: answersForClient_(a), currentIndex: +a.currentIndex || 0,
    maxTabSwitches: quiz.maxTabSwitches, syncSeconds: syncSeconds_(), tabSwitches: +a.tab || 0,
    annNow: annMax_(annList_(quizId)), announcements: annList_(quizId).filter(function (x) { return x.t > Date.now() - 20 * 60000; }).slice(-3),
    student: { name: reg.name, phone: reg.phone },
  };
}

/** sync/submit-এর সাধারণ অংশ */
function attemptForClient_(reg, body) {
  const ctx = loadAttempt_(body.attemptId);
  if (!ctx || String(ctx.a.registrationId) !== String(reg.id)) return { error: "পরীক্ষার তথ্য পাওয়া যায়নি।", code: "NOT_FOUND" };
  return { ctx: ctx };
}

function syncQuiz_(reg, body, isSubmit) {
  const r = attemptForClient_(reg, body);
  if (r.error) return r;
  const ctx = r.ctx;
  const a = ctx.a;
  const now = Date.now();
  if (a.status !== "in_progress") return { status: a.status, serverNow: now };
  if (String(a.deviceToken) !== String(body.deviceToken)) return { error: "superseded", code: "SUPERSEDED" };

  const quiz = quizById_(a.quizId);
  if (!quiz) return { error: "কুইজ পাওয়া যায়নি", code: "NOT_FOUND" };

  const tooManyTabs = applySync_(ctx, quiz, body, now);

  if (isSubmit) {
    const reason = String(body.reason || "manual");
    const status = reason === "timeout" ? "timeout" : reason === "violation" ? "auto_submitted" : "submitted";
    finalizeAttempt_(ctx, quiz, status, reason);
    return { status: ctx.a.status, serverNow: Date.now() };
  }
  if (tooManyTabs) {
    finalizeAttempt_(ctx, quiz, "auto_submitted", "tab", questionMap_());
    return { status: "auto_submitted", serverNow: Date.now() };
  }
  if (now > +a.deadlineMs + SUBMIT_GRACE_MS) {
    finalizeAttempt_(ctx, quiz, "timeout", "timeout", questionMap_());
    return { status: "timeout", serverNow: Date.now() };
  }
  saveAttempt_(ctx);
  const since = +body.annSince || 0;
  return {
    status: "in_progress", serverNow: now, remainingMs: Math.max(0, +a.deadlineMs - now), endsAtMs: +a.deadlineMs,
    annNow: annMax_(annList_(a.quizId)), announcements: annList_(a.quizId).filter(function (x) { return x.t > since; }).slice(-3),
  };
}

/* =====================================================================
 * ইমেইল (MailApp) — ব্যর্থ হলেও মূল কাজ থামে না
 * ===================================================================== */

const BN_D = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
const BN_MONTHS = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];

function bnDigits_(s) {
  return String(s).replace(/[0-9]/g, function (d) { return BN_D[+d]; });
}

/** ISO → "১৬ ডিসেম্বর ২০২৬, সকাল ১০:০০" (ঢাকার সময়) */
function bnDateTime_(iso) {
  const t = new Date(iso).getTime();
  if (isNaN(t)) return "";
  const d = new Date(t + 6 * 3600000);
  const h = d.getUTCHours();
  const m = d.getUTCMinutes();
  const period = h < 4 ? "রাত" : h < 6 ? "ভোর" : h < 12 ? "সকাল" : h < 15 ? "দুপুর" : h < 18 ? "বিকাল" : h < 20 ? "সন্ধ্যা" : "রাত";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return bnDigits_(d.getUTCDate()) + " " + BN_MONTHS[d.getUTCMonth()] + " " + bnDigits_(d.getUTCFullYear()) + ", " + period + " " + bnDigits_(h12 + ":" + ("0" + m).slice(-2));
}

/* ---- ইমেইল পাঠানো: আগে মূল অ্যাকাউন্ট (দিনে ~১০০টি), শেষ হলে একে একে "রিলে" অ্যাকাউন্টগুলো ---- */

const QUOTA_ERR = /too many times|limit|quota|exceeded/i;

function loadRelays_() {
  return pj_(getSettings_().mailRelays, []).filter(function (r) { return r && r.url && r.secret; });
}

function saveRelays_(list) {
  const sh = getSheet_("Settings");
  const row = findRow_(sh, "mailRelays", 1);
  putSetting_(sh, row > 0 ? row : 0, "mailRelays", JSON.stringify(list));
  cacheDrop_(["settings_v1", "relayq"]);
}

/** অন্য Google অ্যাকাউন্টের MailRelay ওয়েব অ্যাপে অনুরোধ পাঠায় */
function relayCall_(relay, payload) {
  try {
    const resp = UrlFetchApp.fetch(relay.url, {
      method: "post", contentType: "text/plain;charset=utf-8", muteHttpExceptions: true, followRedirects: true,
      payload: JSON.stringify(Object.assign({ secret: relay.secret }, payload)),
    });
    return pj_(resp.getContentText(), null) || { ok: false, code: "BAD", message: "রিলে থেকে সঠিক উত্তর আসেনি (URL বা ‘Who has access: Anyone’ দেখুন)" };
  } catch (e) {
    return { ok: false, code: "NET", message: String(e) };
  }
}

function relayKey_(r) { return "rx_" + hashPw_(r.url).slice(0, 16); }

function ownerEmail_() {
  try { return Session.getEffectiveUser().getEmail(); } catch (e) { return ""; }
}

/** fetchQuota=true হলে প্রতিটি রিলের আজকের বাকি কোটা আগে জেনে নেয় (বাল্ক পাঠানোর জন্য) */
function makeMailer_(fetchQuota) {
  let local = MailApp.getRemainingDailyQuota();
  const replyTo = ownerEmail_();
  const relays = loadRelays_().map(function (r) { return { url: r.url, secret: r.secret, label: r.label || "", remaining: null, dead: false }; });
  relays.forEach(function (r) {
    if (cacheGet_(relayKey_(r))) { r.remaining = 0; return; } // আজ কোটা শেষ বলে ক্যাশে আছে
    if (fetchQuota) {
      const q = relayCall_(r, { action: "quota" });
      if (q.ok) r.remaining = +q.remaining || 0; else r.dead = true;
    }
  });
  return {
    remaining: function () {
      return local + relays.reduce(function (sum, r) { return sum + (r.dead ? 0 : r.remaining === null ? 1 : r.remaining); }, 0);
    },
    send: function (to, subject, html) {
      if (!to) return false;
      if (local > 0) {
        try {
          MailApp.sendEmail({ to: String(to), subject: subject, htmlBody: html, name: MAIL_NAME });
          local--;
          return true;
        } catch (e) {
          if (!QUOTA_ERR.test(String(e))) { Logger.log("ইমেইল পাঠানো যায়নি: " + e); return false; } // ঠিকানা ভুল ইত্যাদি
          local = 0;
        }
      }
      for (let i = 0; i < relays.length; i++) {
        const r = relays[i];
        if (r.dead || r.remaining === 0) continue;
        const j = relayCall_(r, { action: "send", to: String(to), subject: subject, html: html, name: MAIL_NAME, replyTo: replyTo });
        if (j.ok) { r.remaining = j.remaining === undefined ? null : +j.remaining; return true; }
        if (j.code === "QUOTA") { r.remaining = 0; cachePut_(relayKey_(r), 1, 1800); continue; }
        if (j.code === "MAIL") return false; // ঠিকানা ভুল
        r.dead = true; // সংযোগ/সিক্রেট সমস্যা — এই রিলে বাদ
      }
      return false;
    },
  };
}

function sendMailSafe_(to, subject, html) {
  if (!to) return false;
  try {
    if (MailApp.getRemainingDailyQuota() > 0) {
      MailApp.sendEmail({ to: String(to), subject: subject, htmlBody: html, name: MAIL_NAME });
      return true;
    }
  } catch (e) {
    if (!QUOTA_ERR.test(String(e))) { Logger.log("ইমেইল পাঠানো যায়নি: " + e); return false; }
  }
  return makeMailer_(false).send(to, subject, html);
}

/** তালিকার সবাইকে একে একে পাঠায়; সময়/কোটা শেষ হলে থেমে nextFrom জানায় (সেখান থেকে আবার শুরু করা যায়, কাউকে দুবার যায় না) */
function sendList_(list, from, buildMail) {
  const mailer = makeMailer_(true);
  const t0 = Date.now();
  let sent = 0, failed = 0, i = Math.max(0, +from || 0);
  for (; i < list.length; i++) {
    if (mailer.remaining() <= 0 || Date.now() - t0 > 240000) break;
    const m = buildMail(list[i]);
    if (mailer.send(list[i].email, m.subject, m.html)) sent++;
    else if (mailer.remaining() <= 0) break;
    else failed++;
  }
  return { sent: sent, failed: failed, total: list.length, nextFrom: i < list.length ? i : null, remaining: mailer.remaining() };
}

/** সব অ্যাকাউন্ট মিলিয়ে আজ আর কয়টি ইমেইল পাঠানো যাবে (রিলের সংখ্যা ২ মিনিট ক্যাশে থাকে) */
function totalMailQuota_() {
  const c = cacheGet_("relayq");
  if (c) return c;
  let total = MailApp.getRemainingDailyQuota();
  loadRelays_().forEach(function (r) {
    const q = relayCall_(r, { action: "quota" });
    if (q.ok) total += +q.remaining || 0;
  });
  cachePut_("relayq", total, 120);
  return total;
}

function mailLayout_(title, lines, withLink) {
  const site = String(getSettings_().siteUrl || "").replace(/\/$/, "");
  const link = site && withLink ? '<p><a href="' + site + '/student/login" style="background:#064b36;color:#fff;padding:11px 20px;border-radius:8px;text-decoration:none;font-weight:bold">লগইন করুন</a></p>' : "";
  return (
    '<div style="font-family:Arial,sans-serif;max-width:540px;margin:auto;border:1px solid #e5d8b8;border-radius:12px;overflow:hidden">' +
    '<div style="background:#064b36;color:#fff;padding:14px 20px;border-bottom:4px solid #c8102e"><b style="font-size:18px">বিজয় কুইজ-২০২৬</b><div style="color:#e9a820;font-size:12px">অগ্রদূত-এর আয়োজনে</div></div>' +
    '<div style="padding:18px 20px"><h2 style="color:#064b36;margin:0 0 10px">' + title + "</h2>" +
    lines.map(function (l) { return '<p style="line-height:1.6;margin:8px 0">' + l + "</p>"; }).join("") + link +
    '<p style="color:#888;font-size:12px;margin-top:18px">— অগ্রদূত · বিজয় কুইজ-২০২৬</p></div></div>'
  );
}

function nextQuiz_() {
  const now = Date.now();
  const list = allQuizzes_()
    .filter(function (q) { return q.status === "published" && now <= new Date(q.startAt).getTime() + q.entryWindowMin * 60000; })
    .sort(function (a, b) { return new Date(a.startAt) - new Date(b.startAt); });
  return list[0] || null;
}

/** ১) নিবন্ধন সম্পন্ন হলে */
function notifyRegistered_(reg) {
  sendMailSafe_(
    reg.email,
    "বিজয় কুইজ-২০২৬ — আপনার নিবন্ধন গ্রহণ করা হয়েছে",
    mailLayout_("ধন্যবাদ, " + reg.name + "!", [
      "বিজয় কুইজ-২০২৬-এ আপনার নিবন্ধনের আবেদন পেয়েছি। বর্তমান অবস্থা: <b>পেন্ডিং</b>।",
      "আপনার পাঠানো নিবন্ধন ফি যাচাই করে আমরা নিবন্ধন কনফার্ম করব — কনফার্ম হলে আরেকটি ইমেইল পাবেন।",
      "নিবন্ধনের অবস্থা সাইটের ‘নিবন্ধন স্ট্যাটাস’ পেইজ থেকেও দেখতে পারবেন।",
    ], false)
  );
}

/** ২) নিবন্ধন কনফার্ম হলে */
function notifyConfirmed_(reg) {
  const lines = [
    "অভিনন্দন! বিজয় কুইজ-২০২৬-এ আপনার নিবন্ধন <b>কনফার্ম</b> হয়েছে।",
    "নিবন্ধনের সময় দেওয়া ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করলে ‘লাইভ কুইজ দিন’ বাটন দেখতে পাবেন।",
  ];
  const q = nextQuiz_();
  if (q) lines.push("পরবর্তী লাইভ কুইজ: <b>" + q.title + "</b> — " + bnDateTime_(q.startAt) + " (সময় " + bnDigits_(q.durationMin) + " মিনিট)।");
  sendMailSafe_(reg.email, "বিজয় কুইজ-২০২৬ — আপনার নিবন্ধন কনফার্ম হয়েছে ✓", mailLayout_("কনফার্মেশন, " + reg.name, lines, true));
}

/** ৩) লাইভ কুইজের তারিখ ঠিক হলে */
function quizScheduledMail_(reg, quiz) {
  return {
    subject: "বিজয় কুইজ-২০২৬ — লাইভ কুইজের তারিখ ঠিক হয়েছে",
    html: mailLayout_("লাইভ কুইজের সময়সূচি", [
      "প্রিয় " + reg.name + ", আপনার জন্য সুখবর! লাইভ কুইজের সময় নির্ধারিত হয়েছে:",
      "<b>" + quiz.title + "</b><br>তারিখ ও সময়: <b>" + bnDateTime_(quiz.startAt) + "</b><br>প্রশ্ন: " + bnDigits_(quiz.questionCount) + "টি · সময়: " + bnDigits_(quiz.durationMin) + " মিনিট",
      "নির্ধারিত সময়ে লগইন করে ‘লাইভ কুইজ দিন’ বাটনে ক্লিক করুন। শুরুর আগে নিয়মগুলো ভালো করে পড়ে নেবেন।",
    ], true),
  };
}

function sendQuizEmails_(quiz, from) {
  const regs = sheetObjects_(getSheet_("Registrations")).filter(function (r) { return r.status === "confirmed"; });
  const res = sendList_(regs, from, function (r) { return quizScheduledMail_(r, quiz); });
  if (res.sent > 0) {
    const sh = getSheet_("Quizzes");
    const row = findRow_(sh, quiz.id);
    if (row > 0) sh.getRange(row, QUIZ_HEADERS.indexOf("mailSentAt") + 1).setValue(new Date().toISOString());
  }
  cacheDrop_(["relayq"]);
  return res;
}

function notifyCancelled_(regId, quizTitle) {
  const sh = getSheet_("Registrations");
  const row = findRow_(sh, regId);
  if (row < 0) return;
  const hs = headers_(sh);
  const reg = rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]);
  sendMailSafe_(
    reg.email,
    "বিজয় কুইজ-২০২৬ — আপনার পরীক্ষা বাতিল করা হয়েছে",
    mailLayout_("পরীক্ষা বাতিল", [
      "প্রিয় " + reg.name + ", ‘" + quizTitle + "’ কুইজে সন্দেহজনক কার্যকলাপ শনাক্ত হওয়ায় আয়োজকরা আপনার পরীক্ষা বাতিল করেছেন।",
      "এ বিষয়ে কিছু জানার থাকলে সাইটের ‘যোগাযোগ’ পেইজ থেকে আমাদের জানান।",
    ], false)
  );
}

/* =====================================================================
 * সনদপত্র (সার্টিফিকেট): স্বাক্ষরকারী, কনফিগ, শিক্ষার্থী/অ্যাডমিনের ডেটা, যাচাই
 * ===================================================================== */

function sigFolder_() {
  const it = DriveApp.getFoldersByName(SIG_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(SIG_FOLDER);
}

/** স্বাক্ষরের ছবি Drive থেকে পড়ে data: URL বানায় (ব্রাউজারে ক্যানভাসে আঁকতে CORS ঝামেলা এড়াতে) */
function sigImageData_(sig) {
  if (!sig || !sig.fileId) return "";
  const key = "sigimg_" + sig.id + "_" + String(sig.fileId).slice(-6);
  const c = cacheGet_(key);
  if (c && c.d) return c.d;
  try {
    const blob = DriveApp.getFileById(sig.fileId).getBlob();
    const d = "data:" + blob.getContentType() + ";base64," + Utilities.base64Encode(blob.getBytes());
    if (d.length < 90000) cachePut_(key, { d: d }, 21600);
    return d;
  } catch (e) {
    Logger.log("sig image: " + e);
    return "";
  }
}

function allSignatories_() {
  return sheetObjects_(getSheet_("Signatories")).map(function (o) { return { id: o.id, name: String(o.name), designation: String(o.designation || ""), fileId: String(o.fileId || ""), _row: o._row }; });
}

function listSignatories_() {
  return allSignatories_().map(function (s) { return { id: s.id, name: s.name, designation: s.designation, imageData: sigImageData_(s) }; });
}

function saveSignatory_(b) {
  const name = safeText_(b.name, 60);
  const designation = safeText_(b.designation, 80);
  if (name.length < 2) return { error: "স্বাক্ষরকারীর নাম দিন" };
  if (designation.length < 2) return { error: "পদবি/পরিচয় দিন (যেমনঃ সভাপতি, অগ্রদূত)" };
  const sh = getSheet_("Signatories");
  ensureHeaders_(sh, ["id", "name", "designation", "fileId", "createdAt"]);
  const hasImg = !!b.imageData;
  if (hasImg && (!/^data:image\/png;base64,[A-Za-z0-9+\/=]+$/.test(String(b.imageData)) || String(b.imageData).length > 260000)) return { error: "স্বাক্ষরের ছবি PNG হতে হবে এবং ১৮০ KB-এর ছোট হতে হবে" };
  const row = b.id ? findRow_(sh, b.id) : -1;
  if (row < 0 && !hasImg) return { error: "স্বাক্ষরের PNG ছবি দিন" };
  if (row < 0 && allSignatories_().length >= 3) return { error: "সর্বোচ্চ ৩টি স্বাক্ষর যোগ করা যায় — আগে একটি মুছুন" };
  let fileId = "";
  let old = null;
  if (row > 0) {
    const hs = headers_(sh);
    old = rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]);
    fileId = String(old.fileId || "");
  }
  if (hasImg) {
    const bytes = Utilities.base64Decode(String(b.imageData).split(",")[1]);
    const blob = Utilities.newBlob(bytes, "image/png", "sig_" + Date.now() + ".png");
    const file = sigFolder_().createFile(blob);
    if (old && old.fileId) { try { DriveApp.getFileById(String(old.fileId)).setTrashed(true); } catch (e) { /* ignore */ } }
    fileId = file.getId();
  }
  const obj = { id: old ? old.id : uuid_(), name: name, designation: designation, fileId: fileId, createdAt: old ? old.createdAt : new Date().toISOString() };
  if (row > 0) writeRow_(sh, row, headers_(sh), obj);
  else appendByHeaders_(sh, obj);
  return { id: obj.id };
}

function deleteSignatory_(id) {
  const sh = getSheet_("Signatories");
  const row = findRow_(sh, id);
  if (row < 0) return "স্বাক্ষরকারী পাওয়া যায়নি";
  const hs = headers_(sh);
  const o = rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]);
  if (o.fileId) { try { DriveApp.getFileById(String(o.fileId)).setTrashed(true); } catch (e) { /* ignore */ } }
  sh.deleteRow(row);
  // কুইজগুলোর তালিকা থেকেও সরানো
  const qs = getSheet_("Quizzes");
  const qh = headers_(qs);
  const col = qh.indexOf("certSigners") + 1;
  if (col > 0) {
    sheetObjects_(qs).forEach(function (q) {
      const ids = pj_(q.certSigners, []);
      if (ids.indexOf(id) >= 0) qs.getRange(q._row, col).setValue(JSON.stringify(ids.filter(function (x) { return x !== id; })));
    });
  }
  return "";
}

function saveCertConfig_(b) {
  const sh = getSheet_("Quizzes");
  ensureHeaders_(sh, QUIZ_HEADERS);
  const row = findRow_(sh, b.quizId);
  if (row < 0) return "কুইজ পাওয়া যায়নি";
  const winners = Math.floor(+b.certWinners);
  if (!(winners >= 0 && winners <= 100)) return "বিজয়ীর সংখ্যা ০ থেকে ১০০-এর মধ্যে দিন";
  const valid = {};
  allSignatories_().forEach(function (s) { valid[s.id] = 1; });
  const ids = (Array.isArray(b.certSigners) ? b.certSigners : []).filter(function (x, i, a) { return valid[x] && a.indexOf(x) === i; }).slice(0, 3);
  const hs = headers_(sh);
  const set = function (k, v) { sh.getRange(row, hs.indexOf(k) + 1).setValue(v); };
  set("certPublished", b.certPublished ? "TRUE" : "FALSE");
  set("certWinners", winners);
  set("certSigners", JSON.stringify(ids));
  set("certAuto", b.certAuto ? "TRUE" : "FALSE");
  cacheDrop_(["win_" + b.quizId]);
  return "";
}

/** বিজয়ীদের র‍্যাঙ্ক: { attemptId: rank } (শুধু প্রথম N জন)। fresh=false হলে ক্যাশ ব্যবহার করে */
function winnersMap_(quiz, fresh) {
  const n = quiz.certWinners;
  if (!n) return {};
  const key = "win_" + quiz.id;
  if (!fresh) {
    const c = cacheGet_(key);
    if (c && c.n === n) return c.m;
  }
  const data = allAttempts_(quiz.id);
  const done = data.list.filter(function (a) { return DONE_STATUSES.indexOf(a.status) >= 0; })
    .sort(function (x, y) { return (+y.score || 0) - (+x.score || 0) || (+x.timeMs || 0) - (+y.timeMs || 0) || (+x.startedAtMs || 0) - (+y.startedAtMs || 0); });
  const m = {};
  done.slice(0, n).forEach(function (a, i) { m[a.id] = i + 1; });
  cachePut_(key, { n: n, m: m }, 120);
  return m;
}

/** অ্যাডমিনের বদলানো সনদের লেখা (শুধু যেগুলো বদলানো হয়েছে; বাকিগুলো ডিফল্ট) */
function getCertText_() {
  const raw = pj_(getSettings_().certText, {});
  const out = {};
  CERT_TEXT_KEYS.forEach(function (k) { if (typeof raw[k] === "string" && raw[k].trim()) out[k] = raw[k]; });
  return out;
}

function saveCertText_(texts) {
  const out = {};
  CERT_TEXT_KEYS.forEach(function (k) {
    const v = String((texts || {})[k] === undefined ? "" : texts[k]).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 400);
    if (v) out[k] = v;
  });
  const sh = getSheet_("Settings");
  const row = findRow_(sh, "certText", 1);
  putSetting_(sh, row > 0 ? row : 0, "certText", JSON.stringify(out));
  cacheDrop_(["settings_v1"]);
  return out;
}

function certSerial_(attemptId) {
  return "BQ26-" + String(attemptId).replace(/-/g, "").slice(0, 8).toUpperCase();
}

/** সনদের জন্য একসাথে ডেটা: স্বাক্ষরকারী (ছবিসহ) একবার, আর প্রাপকদের তালিকা */
function certPayload_(quiz, attempts, kind, winMap) {
  const sigs = allSignatories_();
  const signers = quiz.certSigners
    .map(function (id) { return sigs.filter(function (s) { return s.id === id; })[0]; })
    .filter(Boolean)
    .map(function (s) { return { name: s.name, designation: s.designation, imageData: sigImageData_(s) }; });
  return {
    kind: kind,
    quiz: { id: quiz.id, title: quiz.title, startAt: quiz.startAt },
    siteUrl: String(getSettings_().siteUrl || ""),
    texts: getCertText_(),
    signers: signers,
    items: attempts.map(function (a) {
      return { id: a.id, name: String(a.name), className: String(a.className), institution: String(a.institution), rank: winMap[a.id] || 0, serial: certSerial_(a.id) };
    }),
  };
}

function isDone_(a) { return DONE_STATUSES.indexOf(a.status) >= 0; }

/** শিক্ষার্থী নিজের সনদ চায় */
function studentCertificate_(reg, quizId, kind) {
  const quiz = quizById_(quizId);
  if (!quiz || !quiz.certPublished) return { error: "এই কুইজের সনদ এখনো প্রকাশ করা হয়নি।", code: "NOT_PUBLISHED" };
  const mine = attemptsForReg_(reg.id).filter(function (c) { return String(c.a.quizId) === String(quizId); })[0];
  if (!mine || !isDone_(mine.a)) return { error: "সনদ শুধু যারা পরীক্ষায় অংশ নিয়েছে তাদের জন্য।", code: "NOT_ELIGIBLE" };
  const winMap = winnersMap_(quiz, false);
  if (kind === "winner" && !winMap[mine.a.id]) return { error: "আপনি বিজয়ীদের তালিকায় নেই।", code: "NOT_WINNER" };
  if (kind !== "winner" && kind !== "participation") return { error: "সনদের ধরন ঠিক নেই" };
  return certPayload_(quiz, [mine.a], kind, winMap);
}

/** অ্যাডমিনের জন্য: ids দিলে শুধু ওই চেষ্টাগুলো, নইলে ধরন অনুযায়ী সবাই */
function adminCertificateBatch_(b) {
  const quiz = quizById_(b.quizId);
  if (!quiz) return { error: "কুইজ পাওয়া যায়নি" };
  const kind = b.kind === "winner" ? "winner" : "participation";
  finalizeExpired_(b.quizId);
  const winMap = winnersMap_(quiz, true);
  let list = allAttempts_(b.quizId).list.filter(isDone_);
  if (Array.isArray(b.ids) && b.ids.length) {
    const want = {};
    b.ids.forEach(function (i) { want[i] = 1; });
    list = list.filter(function (a) { return want[a.id]; });
  }
  if (kind === "winner") list = list.filter(function (a) { return winMap[a.id]; }).sort(function (x, y) { return winMap[x.id] - winMap[y.id]; });
  else list = list.sort(function (x, y) { return String(x.name).localeCompare(String(y.name)); });
  if (!list.length) return { error: kind === "winner" ? "বিজয়ী নেই — ‘বিজয়ীর সংখ্যা’ দিয়েছেন কি?" : "কোনো অংশগ্রহণকারী নেই" };
  return certPayload_(quiz, list.slice(0, 400), kind, winMap);
}

/** সনদ নম্বর দিয়ে বৈধতা যাচাই (সবার জন্য খোলা) */
function verifyCertificate_(code) {
  const gk = "vf_global";
  const g = cacheGet_(gk) || { n: 0 };
  if (g.n >= 60) return { error: "এখন অনেক অনুরোধ — কিছুক্ষণ পরে চেষ্টা করুন।" };
  cachePut_(gk, { n: g.n + 1 }, 600);
  const c = String(code || "").toUpperCase().replace(/^BQ26-?/, "").replace(/[^0-9A-F]/g, "");
  if (c.length < 8) return { error: "সনদ নম্বর সঠিক নয় (যেমনঃ BQ26-3F9A12CD)" };
  const a = allAttempts_("").list.filter(function (x) { return String(x.id).replace(/-/g, "").slice(0, 8).toUpperCase() === c.slice(0, 8) && isDone_(x); })[0];
  if (!a) return { valid: false };
  const quiz = quizById_(a.quizId);
  if (!quiz || !quiz.certPublished) return { valid: false };
  const win = winnersMap_(quiz, false)[a.id] || 0;
  return { valid: true, name: String(a.name), className: String(a.className), institution: String(a.institution), quizTitle: quiz.title, quizDate: quiz.startAt, winnerRank: win };
}

/** সনদ তৈরির ইমেইল: অংশগ্রহণকারী সবাইকে (বিজয়ীদের জন্য আলাদা বার্তা) */
function certMail_(r, quiz) {
  const win = r.rank > 0;
  return {
    subject: win ? "অভিনন্দন! বিজয় কুইজ-২০২৬ — আপনার সম্মাননা সনদ প্রস্তুত 🏆" : "বিজয় কুইজ-২০২৬ — আপনার অংশগ্রহণ সনদ প্রস্তুত",
    html: mailLayout_(win ? "অভিনন্দন, " + escHtml_(r.name) + "!" : "ধন্যবাদ, " + escHtml_(r.name) + "!", win
      ? [
          "‘" + escHtml_(quiz.title) + "’ কুইজে আপনি <b>" + bnDigits_(r.rank) + " নম্বর</b> স্থান অর্জন করেছেন! আপনার <b>সম্মাননা সনদ</b> ও <b>অংশগ্রহণ সনদ</b> — দুটোই প্রস্তুত।",
          "লগইন করে ‘আমার সনদপত্র’ অংশ থেকে PDF ডাউনলোড করুন।",
        ]
      : [
          "‘" + escHtml_(quiz.title) + "’ কুইজে অংশগ্রহণের জন্য আন্তরিক ধন্যবাদ। আপনার <b>অংশগ্রহণ সনদ</b> প্রস্তুত হয়েছে।",
          "লগইন করে ‘আমার সনদপত্র’ অংশ থেকে PDF ডাউনলোড করুন।",
        ], true),
  };
}

function sendCertEmails_(quiz, from) {
  finalizeExpired_(quiz.id);
  const winMap = winnersMap_(quiz, true);
  const regMap = {};
  sheetObjects_(getSheet_("Registrations")).forEach(function (r) { regMap[r.id] = r; });
  const list = allAttempts_(quiz.id).list.filter(isDone_).map(function (a) {
    const r = regMap[a.registrationId];
    return r ? { email: r.email, name: r.name, rank: winMap[a.id] || 0 } : null;
  }).filter(Boolean);
  const res = sendList_(list, from, function (r) { return certMail_(r, quiz); });
  const sh = getSheet_("Quizzes");
  ensureHeaders_(sh, QUIZ_HEADERS);
  const row = findRow_(sh, quiz.id);
  const hs = headers_(sh);
  if (row > 0) {
    sh.getRange(row, hs.indexOf("certMailNext") + 1).setValue(res.nextFrom === null ? 0 : res.nextFrom);
    if (res.nextFrom === null) sh.getRange(row, hs.indexOf("certMailedAt") + 1).setValue(new Date().toISOString());
  }
  cacheDrop_(["relayq"]);
  return res;
}

/** প্রতি ৫ মিনিটে: ‘অটো’ চালু কুইজের পরীক্ষা শেষ হলে সনদ প্রকাশ করে ইমেইল পাঠায় (কোটা শেষ হলে পরের বারে বাকিদের) */
/** কুইজ শুরুর ১ ঘণ্টার মধ্যে থাকলে কনফার্মড সবাইকে একবার "শীঘ্রই শুরু" রিমাইন্ডার */
function reminderTick_() {
  const now = Date.now();
  allQuizzes_().forEach(function (q) {
    const start = new Date(q.startAt).getTime();
    if (q.status !== "published" || q.remindMailedAt || now >= start || start - now > 3600000) return;
    const regs = sheetObjects_(getSheet_("Registrations")).filter(function (r) { return r.status === "confirmed"; });
    const from = +cacheGet_("remind_" + q.id) || 0;
    const res = sendList_(regs, from, function (r) {
      return {
        subject: "⏰ বিজয় কুইজ-২০২৬ — আর ১ ঘণ্টার মধ্যে শুরু!",
        html: mailLayout_("কুইজ শীঘ্রই শুরু ⏰", ["প্রিয় " + escHtml_(r.name) + ", ‘" + escHtml_(q.title) + "’ শুরু হবে <b>" + bnDateTime_(q.startAt) + "</b>।", "এখনই লগইন করে ইন্টারনেট ও ডিভাইস ঠিক আছে কিনা দেখে নিন; শুরুর সময় ‘লাইভ কুইজ দিন’ বাটন চালু হবে।"], true),
      };
    });
    if (res.nextFrom === null) {
      const sh = getSheet_("Quizzes");
      ensureHeaders_(sh, QUIZ_HEADERS);
      const row = findRow_(sh, q.id);
      if (row > 0) sh.getRange(row, headers_(sh).indexOf("remindMailedAt") + 1).setValue(new Date().toISOString());
    } else cachePut_("remind_" + q.id, res.nextFrom, 3600);
  });
}

function certAutoTick_() {
  const now = Date.now();
  allQuizzes_().forEach(function (q) {
    if (!q.certAuto || q.status !== "published" || q.certMailedAt) return;
    if (now < quizEndMs_(q) + 90000) return; // সবার সময় শেষ ও জমা হওয়ার জন্য একটু অপেক্ষা
    const sh = getSheet_("Quizzes");
    const hs = headers_(sh);
    const row = findRow_(sh, q.id);
    if (row < 0) return;
    if (!q.certPublished) {
      sh.getRange(row, hs.indexOf("certPublished") + 1).setValue("TRUE");
      q.certPublished = true;
      cacheDrop_(["win_" + q.id, "public_v1"]);
      audit_("সিস্টেম", "সনদ অটো-প্রকাশ", q.title);
    }
    sendCertEmails_(q, q.certMailNext);
  });
}

/* =====================================================================
 * ফলাফল প্রকাশ: অ্যাডমিন চাইলে প্রত্যেক শিক্ষার্থী শুধু নিজের নম্বর দেখতে পায়
 * ===================================================================== */

function resultOf_(a, quiz) {
  const total = pj_(a.orderJson, []).length * quiz.marksPerQuestion;
  return { score: +a.score || 0, total: Math.round(total * 100) / 100, correct: +a.correct || 0, wrong: +a.wrong || 0, unanswered: +a.unanswered || 0 };
}

function resultMail_(x, quiz) {
  return {
    subject: "বিজয় কুইজ-২০২৬ — আপনার ফলাফল প্রকাশিত হয়েছে",
    html: mailLayout_("ফলাফল প্রকাশিত হয়েছে 📊", [
      "প্রিয় " + escHtml_(x.name) + ", ‘" + escHtml_(quiz.title) + "’ কুইজের ফলাফল প্রকাশ করা হয়েছে।",
      '<span style="display:block;text-align:center;font-size:30px;font-weight:bold;color:#064b36;background:#fbf4e4;border:2px dashed #e9a820;padding:12px;border-radius:8px">আপনার প্রাপ্ত নম্বর: ' + bnDigits_(x.score) + " / " + bnDigits_(x.total) + "</span>",
      "সঠিক " + bnDigits_(x.correct) + "টি · ভুল " + bnDigits_(x.wrong) + "টি · উত্তর না দেওয়া " + bnDigits_(x.unanswered) + "টি" + (quiz.negative ? " (নেগেটিভ মার্কিং প্রযোজ্য)" : ""),
      "লগইন করে প্রোফাইলের ‘আমার ফলাফল’ অংশেও দেখতে পারবেন। ফলাফলে অন্য কারও নম্বর দেখানো হয় না।",
    ], true),
  };
}

function sendResultEmails_(quiz, from) {
  const regMap = {};
  sheetObjects_(getSheet_("Registrations")).forEach(function (r) { regMap[r.id] = r; });
  const list = allAttempts_(quiz.id).list.filter(isDone_).map(function (a) {
    const r = regMap[a.registrationId];
    return r ? Object.assign({ email: r.email, name: r.name }, resultOf_(a, quiz)) : null;
  }).filter(Boolean);
  const res = sendList_(list, from, function (x) { return resultMail_(x, quiz); });
  const sh = getSheet_("Quizzes");
  ensureHeaders_(sh, QUIZ_HEADERS);
  const row = findRow_(sh, quiz.id);
  const hs = headers_(sh);
  if (row > 0) {
    sh.getRange(row, hs.indexOf("resultMailNext") + 1).setValue(res.nextFrom === null ? 0 : res.nextFrom);
    if (res.nextFrom === null) sh.getRange(row, hs.indexOf("resultMailedAt") + 1).setValue(new Date().toISOString());
  }
  cacheDrop_(["relayq"]);
  return res;
}

/** ফলাফল প্রকাশ/অপ্রকাশ। প্রকাশ করতে হলে সব পরীক্ষা শেষ ও জমা হতে হবে। */
function publishResult_(b) {
  const quiz = quizById_(b.quizId);
  if (!quiz) return { error: "কুইজ পাওয়া যায়নি" };
  const sh = getSheet_("Quizzes");
  ensureHeaders_(sh, QUIZ_HEADERS);
  const row = findRow_(sh, b.quizId);
  const hs = headers_(sh);
  const publish = !!b.publish;
  if (publish) {
    finalizeExpired_(b.quizId);
    const list = allAttempts_(b.quizId).list;
    const running = list.filter(function (a) { return a.status === "in_progress"; }).length;
    if (running) return { error: "এখনো " + running + " জন পরীক্ষা দিচ্ছে — সবার সময় শেষ হলে ফলাফল প্রকাশ করুন।" };
    if (!list.filter(isDone_).length) return { error: "এই কুইজে কেউ অংশ নেয়নি" };
  }
  sh.getRange(row, hs.indexOf("resultPublished") + 1).setValue(publish ? "TRUE" : "FALSE");
  let mail = null;
  if (publish && b.sendEmail && !quiz.resultMailedAt) mail = sendResultEmails_(Object.assign({}, quiz, { resultPublished: true }), 0);
  return { published: publish, mail: mail };
}

/* =====================================================================
 * লাইভ ঘোষণা, সময় বাড়ানো, দ্রুত-উত্তর শনাক্ত, ব্যাকআপ
 * ===================================================================== */

/** কুইজের ঘোষণাগুলো (ক্যাশে — প্রতি সিঙ্কে শিট পড়তে হয় না) */
function annList_(quizId) {
  const key = "ann_" + quizId;
  let list = cacheGet_(key);
  if (!list) {
    const cutoff = Date.now() - 6 * 3600000;
    list = sheetObjects_(getSheet_("Announcements"))
      .filter(function (a) { return String(a.quizId) === String(quizId) && +a.createdAtMs > cutoff; })
      .map(function (a) { return { id: a.id, message: String(a.message), t: +a.createdAtMs }; })
      .slice(-20);
    cachePut_(key, list, 600);
  }
  return list;
}

/** ঘোষণা-তালিকার সবচেয়ে বড় সময় (০ হলে কিছু নেই) — ক্লায়েন্ট এটাই "এ পর্যন্ত দেখেছি" হিসেবে ফেরত পাঠায়; ঘড়ির ওপর নির্ভর নেই */
function annMax_(list) {
  return list.reduce(function (m, x) { return Math.max(m, x.t); }, 0);
}

function announce_(quizId, message) {
  message = String(message || "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (!message) return "ঘোষণার লেখা দিন";
  if (!quizById_(quizId)) return "কুইজ পাওয়া যায়নি";
  appendByHeaders_(getSheet_("Announcements"), { id: uuid_(), quizId: quizId, message: message, createdAtMs: Date.now() });
  cacheDrop_(["ann_" + quizId]);
  return "";
}

/** একজনের (attemptId) বা কুইজের সব চলমান পরীক্ষার্থীর (quizId) সময় বাড়ায় */
function extendTime_(b) {
  const min = Math.floor(+b.minutes);
  if (!(min >= 1 && min <= 120)) return { error: "১ থেকে ১২০ মিনিটের মধ্যে দিন" };
  const add = min * 60000;
  const data = b.attemptId ? null : allAttempts_(b.quizId);
  let count = 0;
  if (b.attemptId) {
    const ctx = loadAttempt_(b.attemptId);
    if (!ctx) return { error: "চেষ্টাটি পাওয়া যায়নি" };
    if (ctx.a.status !== "in_progress") return { error: "এই পরীক্ষা এখন আর চলছে না" };
    ctx.a.deadlineMs = Math.max(+ctx.a.deadlineMs, Date.now()) + add;
    const ev = pj_(ctx.a.eventsJson, []);
    ev.push({ t: Date.now(), type: "extended", detail: "+" + min + " মিনিট" });
    ctx.a.eventsJson = JSON.stringify(ev.slice(-120));
    saveAttempt_(ctx);
    count = 1;
  } else {
    data.list.filter(function (a) { return a.status === "in_progress"; }).forEach(function (a) {
      a.deadlineMs = Math.max(+a.deadlineMs, Date.now()) + add;
      writeRow_(getSheet_("Attempts"), a._row, data.hs, a);
      count++;
    });
  }
  return { count: count };
}

/** উত্তরগুলোর সময় থেকে গড় উত্তর-সময়; অস্বাভাবিক দ্রুত হলে সন্দেহজনক (বট/অন্যের কাছ থেকে দেখে দ্রুত টুকে দেওয়া) */
function answerPace_(a) {
  const ans = pj_(a.answersJson, {});
  const ts = Object.keys(ans).map(function (k) { return +ans[k].t || 0; }).filter(Boolean);
  if (!ts.length) return { count: 0, avgSec: 0, fast: false };
  const last = Math.max.apply(null, ts);
  const avgSec = Math.max(0, (last - +a.startedAtMs) / ts.length / 1000);
  return { count: ts.length, avgSec: Math.round(avgSec * 10) / 10, fast: ts.length >= 8 && avgSec < 3 };
}

function backupNow_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const it = DriveApp.getFoldersByName(BACKUP_FOLDER);
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder(BACKUP_FOLDER);
  const name = "Backup " + Utilities.formatDate(new Date(), "Asia/Dhaka", "yyyy-MM-dd HHmm") + " — " + ss.getName();
  const copy = DriveApp.getFileById(ss.getId()).makeCopy(name, folder);
  const files = [];
  const fi = folder.getFiles();
  while (fi.hasNext()) { const f = fi.next(); files.push({ f: f, t: f.getDateCreated().getTime() }); }
  files.sort(function (x, y) { return y.t - x.t; });
  files.slice(10).forEach(function (x) { x.f.setTrashed(true); }); // শেষ ১০টি ব্যাকআপ রাখা হয়
  return { name: name, url: copy.getUrl(), kept: Math.min(files.length, 10) };
}

function backupTick() {
  try { backupNow_(); } catch (e) { Logger.log("backup: " + e); }
}

/* =====================================================================
 * অ্যাডমিন: মনিটর, বিস্তারিত, ফলাফল
 * ===================================================================== */

function flagged_(a) {
  return answerPace_(a).fast || (+a.tab || 0) > 0 || (+a.shot || 0) > 0 || (+a.devtools || 0) > 0 || (+a.copy || 0) >= 3 || (+a.resumes || 0) >= 2 || (+a.fsexit || 0) >= 3 || a.status === "auto_submitted";
}

function monitor_(quizId) {
  const quiz = quizById_(quizId);
  if (!quiz) return { error: "কুইজ পাওয়া যায়নি" };
  finalizeExpired_(quizId);
  const data = allAttempts_(quizId);
  const confirmed = sheetObjects_(getSheet_("Registrations")).filter(function (r) { return r.status === "confirmed"; });
  const started = {};
  data.list.forEach(function (a) { started[a.registrationId] = 1; });

  const rows = data.list.map(function (a) {
    const total = pj_(a.orderJson, []).length;
    return {
      id: a.id, name: a.name, className: a.className, institution: a.institution, phone: normPhone_(a.phone), status: a.status,
      answered: +a.answered || 0, total: total, startedAt: +a.startedAtMs || 0, endsAt: +a.deadlineMs || 0, submittedAt: +a.submittedAtMs || 0,
      tab: +a.tab || 0, shot: +a.shot || 0, fsexit: +a.fsexit || 0, devtools: +a.devtools || 0, copy: +a.copy || 0, rightclick: +a.rightclick || 0,
      resumes: +a.resumes || 0, lastSeen: +a.lastSeenMs || 0, currentIndex: +a.currentIndex || 0, flags: flagged_(a), pace: answerPace_(a),
    };
  }).sort(function (x, y) {
    if ((x.status === "in_progress") !== (y.status === "in_progress")) return x.status === "in_progress" ? -1 : 1;
    return y.startedAt - x.startedAt;
  });

  const count = function (fn) { return rows.filter(fn).length; };
  return {
    serverNow: Date.now(), syncSeconds: syncSeconds_(),
    quiz: quiz,
    counts: {
      confirmed: confirmed.length, started: rows.length,
      inProgress: count(function (r) { return r.status === "in_progress"; }),
      submitted: count(function (r) { return DONE_STATUSES.indexOf(r.status) >= 0; }),
      cancelled: count(function (r) { return r.status === "cancelled"; }),
      suspicious: count(function (r) { return r.flags; }),
      notStarted: confirmed.filter(function (r) { return !started[r.id]; }).length,
    },
    rows: rows,
    notStarted: confirmed.filter(function (r) { return !started[r.id]; }).slice(0, 300).map(function (r) { return { name: r.name, phone: normPhone_(r.phone), className: r.className }; }),
  };
}

function attemptDetail_(attemptId) {
  const ctx = loadAttempt_(attemptId);
  if (!ctx) return { error: "চেষ্টাটি পাওয়া যায়নি" };
  const quiz = quizById_(ctx.a.quizId);
  if (!quiz) return { error: "কুইজ পাওয়া যায়নি" };
  const s = scoreAttempt_(ctx.a, quiz, questionMap_());
  const questions = s.detail.filter(function (d) { return d.q; }).map(function (d) {
    return {
      text: d.q.text, options: d.it.p.map(function (i) { return d.q.options[i]; }),
      chosen: d.ans ? d.ans.d : null, correct: d.it.p.indexOf(d.q.correct),
    };
  });
  return {
    questions: questions,
    events: pj_(ctx.a.eventsJson, []),
    summary: { correct: s.correct, wrong: s.wrong, unanswered: s.unanswered, score: s.score, timeMs: +ctx.a.timeMs || 0, avgSec: answerPace_(ctx.a).avgSec, fast: answerPace_(ctx.a).fast },
  };
}

const STATUS_BN = { in_progress: "পরীক্ষা দিচ্ছে", submitted: "জমা দিয়েছে", auto_submitted: "স্বয়ংক্রিয় জমা (নিয়ম ভঙ্গ)", timeout: "সময় শেষে জমা", cancelled: "বাতিল" };

function quizResults_(quizId) {
  const quiz = quizById_(quizId);
  if (!quiz) return { error: "কুইজ পাওয়া যায়নি" };
  finalizeExpired_(quizId);
  const qmap = questionMap_();
  const data = allAttempts_(quizId);
  const rows = data.list.map(function (a) {
    let c = +a.correct || 0, w = +a.wrong || 0, u = +a.unanswered || 0, sc = +a.score || 0;
    if (DONE_STATUSES.indexOf(a.status) < 0) {
      const s = scoreAttempt_(a, quiz, qmap);
      c = s.correct; w = s.wrong; u = s.unanswered; sc = s.score;
    }
    const finished = DONE_STATUSES.indexOf(a.status) >= 0;
    return {
      id: a.id, name: a.name, className: a.className, institution: a.institution, phone: normPhone_(a.phone),
      correct: c, wrong: w, unanswered: u, score: sc, timeMs: finished ? +a.timeMs || 0 : null,
      status: a.status, statusLabel: STATUS_BN[a.status] || a.status, flags: flagged_(a), startedAt: +a.startedAtMs || 0, rank: 0,
    };
  });
  const ranked = rows.filter(function (r) { return DONE_STATUSES.indexOf(r.status) >= 0; })
    .sort(function (x, y) { return y.score - x.score || x.timeMs - y.timeMs || x.startedAt - y.startedAt; });
  ranked.forEach(function (r, i) { r.rank = i + 1; });
  const rest = rows.filter(function (r) { return !r.rank; }).sort(function (x, y) { return y.startedAt - x.startedAt; });
  return { quiz: quiz, rows: ranked.concat(rest) };
}

function overview_() {
  const regs = sheetObjects_(getSheet_("Registrations"));
  const c = { total: regs.length, confirmed: 0, pending: 0, rejected: 0 };
  regs.forEach(function (r) { c[r.status] = (c[r.status] || 0) + 1; });
  return {
    registrations: c,
    activeQuestions: allQuestions_().filter(function (q) { return q.active; }).length,
    mailQuota: totalMailQuota_(),
  };
}


/* =====================================================================
 * অ্যাডমিন: সবাইকে একসাথে ইমেইল
 * ===================================================================== */

function escHtml_(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** সাধারণ লেখা → ইমেইলের HTML: লাইন-ভাঙা, https:// লিংক নিজে নিজে ক্লিকযোগ্য,
 *  আর [লেখা](https://লিংক) লিখলে ওই লেখাটাই লিংক হয়ে যায়। */
function messageToHtml_(text) {
  const esc = escHtml_(text);
  const html = esc.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<]+)/g, function (m, label, url1, url2) {
    if (url1) return '<a href="' + url1 + '" style="color:#c8102e;font-weight:bold">' + label + "</a>";
    let url = url2, tail = "";
    const t = /[.,;:!?)\u0964]+$/.exec(url);
    if (t) { tail = t[0]; url = url.slice(0, -tail.length); }
    return '<a href="' + url + '" style="color:#c8102e;font-weight:bold">' + url + "</a>" + tail;
  });
  return html.replace(/\r?\n/g, "<br>");
}

function bulkRecipients_(audience) {
  const regs = sheetObjects_(getSheet_("Registrations"));
  if (audience === "all") return regs;
  if (["confirmed", "pending", "rejected"].indexOf(audience) >= 0) return regs.filter(function (r) { return r.status === audience; });
  const m = /^(participants|notstarted):(.+)$/.exec(String(audience));
  if (m) {
    const ids = {};
    allAttempts_(m[2]).list.forEach(function (a) { ids[a.registrationId] = 1; });
    return regs.filter(function (r) {
      return m[1] === "participants" ? ids[r.id] : r.status === "confirmed" && !ids[r.id];
    });
  }
  return [];
}

function sendBulkEmail_(b) {
  const subject = String(b.subject || "").trim();
  const message = String(b.message || "").trim();
  if (!subject || !message) return { error: "বিষয় ও বার্তা — দুটোই লিখুন" };
  const site = String(getSettings_().siteUrl || "").replace(/\/$/, "");
  const usesLink = /\{(login|register)\}/.test(message);
  if (usesLink && !site) return { error: "বার্তায় {login}/{register} লিখেছেন, কিন্তু ‘নোটিশ ও সেটিংস’-এ ‘সাইটের লিংক’ দেওয়া নেই — আগে সেটা সংরক্ষণ করুন।" };
  const button = function (label, path, bg) {
    return '<a href="' + site + path + '" style="display:inline-block;background:' + bg + ';color:#ffffff;padding:11px 22px;border-radius:8px;text-decoration:none;font-weight:bold">' + label + "</a>";
  };
  const render = function (name) {
    let html = messageToHtml_(message.replace(/\{name\}/g, name || ""));
    // {login} → লগইন বাটন, {register} → নিবন্ধন বাটন (HTML তৈরির পরে বসানো হয়, তাই নিরাপদ)
    html = html.replace(/\{login\}/g, button("লগইন করুন", "/student/login", "#064b36")).replace(/\{register\}/g, button("নিবন্ধন করুন", "/register", "#c8102e"));
    return mailLayout_(escHtml_(subject), ["প্রিয় " + escHtml_(name || "অংশগ্রহণকারী") + ",", html], false);
  };
  if (b.testTo) {
    const okSent = sendMailSafe_(String(b.testTo).trim(), "[টেস্ট] " + subject, render("আপনার নাম"));
    return okSent ? { sent: 1, failed: 0, total: 1, nextFrom: null, remaining: totalMailQuota_(), test: true } : { error: "টেস্ট ইমেইল পাঠানো যায়নি — ঠিকানা ঠিক আছে কি দেখুন" };
  }
  const list = bulkRecipients_(b.audience);
  if (!list.length) return { error: "এই তালিকায় কেউ নেই" };
  const res = sendList_(list, b.from, function (r) { return { subject: subject, html: render(r.name) }; });
  cacheDrop_(["relayq"]);
  return res;
}

/* ---- ইমেইল রিলে ব্যবস্থাপনা ---- */
function listRelays_() {
  const relays = loadRelays_();
  return {
    mainEmail: ownerEmail_(),
    mainRemaining: MailApp.getRemainingDailyQuota(),
    relays: relays.map(function (r, i) {
      const q = relayCall_(r, { action: "quota" });
      return { index: i, label: r.label || "রিলে " + (i + 1), host: String(r.url).replace(/^https:\/\/script\.google\.com\/macros\/s\//, "").slice(0, 14) + "…", ok: !!q.ok, remaining: q.ok ? +q.remaining : 0, error: q.ok ? "" : q.message || q.code || "" };
    }),
  };
}

function addRelay_(b) {
  const url = String(b.url || "").trim();
  const secret = String(b.secret || "").trim();
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[^\s]+\/exec$/.test(url)) return "URL সঠিক নয় — ‘https://script.google.com/macros/s/…/exec’ আকারের হতে হবে";
  if (!secret) return "গোপন কোড (সিক্রেট) দিন";
  const list = loadRelays_();
  if (list.length >= 15) return "সর্বোচ্চ ১৫টি রিলে যোগ করা যায়";
  if (list.some(function (r) { return r.url === url; })) return "এই রিলে আগেই যোগ করা আছে";
  const q = relayCall_({ url: url, secret: secret }, { action: "quota" });
  if (!q.ok) return q.code === "AUTH" ? "গোপন কোড (সিক্রেট) মেলেনি — রিলের RELAY_SECRET আর এখানকার কোড একই হতে হবে" : "রিলের সাথে যোগাযোগ হয়নি: " + (q.message || q.code || "");
  list.push({ label: String(b.label || "").trim() || "রিলে " + (list.length + 1), url: url, secret: secret });
  saveRelays_(list);
  return "";
}

function deleteRelay_(index) {
  const list = loadRelays_();
  if (index < 0 || index >= list.length) return "রিলে পাওয়া যায়নি";
  list.splice(index, 1);
  saveRelays_(list);
  return "";
}

function testRelay_(index, to) {
  const r = loadRelays_()[index];
  if (!r) return "রিলে পাওয়া যায়নি";
  const j = relayCall_(r, { action: "send", to: String(to || "").trim(), subject: "[টেস্ট] বিজয় কুইজ-২০২৬ — ইমেইল রিলে", html: mailLayout_("রিলে ঠিকমতো কাজ করছে ✓", ["এই ইমেইলটি অতিরিক্ত Google অ্যাকাউন্ট (রিলে) থেকে এসেছে।"], false), name: MAIL_NAME, replyTo: ownerEmail_() });
  return j.ok ? "" : j.message || j.code || "পাঠানো যায়নি";
}

/* =====================================================================
 * HTTP এন্ট্রি পয়েন্ট
 * ===================================================================== */

function res_(r) {
  if (r && r.error) return fail_(r.error, r.code);
  return ok_(r);
}

function doGet(e) {
  try {
    if (e.parameter.action === "getSettings") return ok_(publicSettings_());
    return fail_("অজানা action");
  } catch (err) {
    return fail_(String(err));
  }
}

function doPost(e) {
  let b;
  try {
    b = JSON.parse(e.postData.contents);
  } catch (err) {
    return fail_("ভুল রিকোয়েস্ট ফরম্যাট");
  }
  const action = b.action;

  try {
    /* ---------- অ্যাডমিন (adminLogin বাদে সবকিছুর আগে টোকেন যাচাই) ---------- */
    let adminName = "";
    if (String(action).indexOf("admin") === 0 && action !== "adminLogin") {
      adminName = checkAdmin_(b.token);
      if (!adminName) return fail_("Unauthorized", "AUTH");
    }
    const A = function (act, detail) { audit_(adminName, act, detail); };

    /* ---------- শিক্ষার্থী (যাচাইসহ) ---------- */
    const studentActions = ["studentMe", "quizInfo", "startQuiz", "syncQuiz", "submitQuiz", "studentCertificate"];
    let reg = null;
    if (studentActions.indexOf(action) >= 0) {
      reg = studentAuth_(b.token, action === "startQuiz");
      if (!reg) return fail_("লগইনের মেয়াদ শেষ — আবার লগইন করুন।", "AUTH");
    }

    switch (action) {
      /* ---- পাবলিক ---- */
      case "register": {
        if (b.hp) return ok_({}); // হানিপট ঘর ভরা — বট; চুপচাপ সফল দেখিয়ে বাদ দেওয়া
        if (typeof b.t !== "number" || b.t < 4000) return fail_("ফর্ম খুব দ্রুত জমা হয়েছে — পেইজ রিফ্রেশ করে ভালোভাবে পূরণ করে আবার চেষ্টা করুন।");
        const err = registerStudent_(b);
        return err ? fail_(err) : ok_({});
      }
      case "checkStatus": {
        const r = findRegByContact_(b.phone, b.email);
        if (!r) return fail_("কোনো নিবন্ধন পাওয়া যায়নি। মোবাইল নম্বর ও ইমেইল দুটোই সঠিকভাবে দিন।");
        return ok_({ name: r.name, className: r.className, institution: r.institution, division: r.division, status: r.status, note: r.note });
      }
      case "submitContact": {
        if (!b.email || !b.message) return fail_("ইমেইল ও মেসেজ দিন");
        appendByHeaders_(getSheet_("Contacts"), { id: uuid_(), email: b.email, phone: b.phone || "", message: String(b.message).slice(0, 2000), status: "new", createdAt: new Date().toISOString() });
        return ok_({});
      }

      /* ---- শিক্ষার্থী ---- */
      case "requestPasswordReset": return res_(requestPasswordReset_(b.email));
      case "confirmPasswordReset": return res_(confirmPasswordReset_(b.email, b.code, b.newPassword));
      case "studentLogin": {
        const key = String(b.email || "").trim().toLowerCase();
        if (isLocked_("stu", key)) return fail_("অনেকবার ভুল পাসওয়ার্ড দেওয়া হয়েছে — ১৫ মিনিট পরে আবার চেষ্টা করুন, অথবা ‘পাসওয়ার্ড ভুলে গেছেন?’ ব্যবহার করুন।");
        const token = studentLogin_(b.email, b.password);
        if (!token) { noteFail_("stu", key); return fail_("ভুল ইমেইল বা পাসওয়ার্ড।"); }
        clearFails_("stu", key);
        return ok_({ token: token });
      }
      case "studentMe": return ok_(studentMe_(reg));
      case "quizInfo": return res_(quizInfo_(reg, b.quizId));
      case "startQuiz": return res_(startQuiz_(reg, b.quizId));
      case "studentCertificate": return res_(studentCertificate_(reg, b.quizId, b.kind));
      case "verifyCertificate": return res_(verifyCertificate_(b.code));
      case "syncQuiz": return res_(syncQuiz_(reg, b, false));
      case "submitQuiz": return res_(syncQuiz_(reg, b, true));

      /* ---- অ্যাডমিন ---- */
      case "adminLogin": {
        const key = String(b.username || "").trim().toLowerCase();
        if (isLocked_("adm", key, 5) || isLocked_("admg", "all", 30)) return fail_("অনেকবার ভুল চেষ্টা হয়েছে — ১৫ মিনিট পরে আবার চেষ্টা করুন।");
        const token = adminLogin_(b.username, b.password);
        if (!token) { noteFail_("adm", key); noteFail_("admg", "all"); audit_(key || "?", "লগইন ব্যর্থ", ""); return fail_("ভুল ইউজারনেম বা পাসওয়ার্ড।"); }
        clearFails_("adm", key);
        audit_(key, "লগইন", "");
        return ok_({ token: token });
      }
      case "adminChangePassword": {
        const err = adminChangePassword_(b.token, b.oldPassword, b.newPassword);
        return err ? fail_(err) : ok_({});
      }
      case "adminListAdmins": return ok_(listAdmins_(b.token));
      case "adminAddAdmin": { const e = addAdmin_(b.username, b.password); if (!e) A("অ্যাডমিন যোগ", b.username); return e ? fail_(e) : ok_({}); }
      case "adminDeleteAdmin": { const e = deleteAdmin_(b.token, b.username); if (!e) A("অ্যাডমিন মোছা", b.username); return e ? fail_(e) : ok_({}); }
      case "adminOverview": return ok_(overview_());

      case "adminListRegistrations": {
        const rows = sheetObjects_(getSheet_("Registrations"));
        const cnt = {};
        const norm = function (v) { return String(v || "").trim().toUpperCase(); };
        rows.forEach(function (r) { const k = norm(r.transactionId); if (k) cnt[k] = (cnt[k] || 0) + 1; });
        return ok_(rows.map(function (r) {
          const o = regFromRow_(r);
          o.bkashSender = normPhone_(r.bkashSender);
          o.transactionId = String(r.transactionId || "");
          o.createdAt = toIso_(r.createdAt);
          o.duplicateTrx = !!norm(r.transactionId) && cnt[norm(r.transactionId)] > 1;
          delete o._row;
          return o;
        }));
      }
      case "adminUpdateRegistrationStatus": {
        const sh = getSheet_("Registrations");
        const hs = headers_(sh);
        const row = findRow_(sh, b.id);
        if (row < 0) return fail_("নিবন্ধন পাওয়া যায়নি");
        const old = rowToObj_(hs, sh.getRange(row, 1, 1, hs.length).getValues()[0]);
        if (["pending", "confirmed", "rejected"].indexOf(b.status) < 0) return fail_("ভুল স্ট্যাটাস");
        sh.getRange(row, hs.indexOf("status") + 1).setValue(b.status);
        sh.getRange(row, hs.indexOf("note") + 1).setValue(b.status === "rejected" ? String(b.note || "") : "");
        if (old.studentToken) cacheDrop_(["st_" + old.studentToken]);
        if (b.status === "confirmed" && old.status !== "confirmed") notifyConfirmed_(old);
        A("নিবন্ধন স্ট্যাটাস", old.name + " → " + b.status);
        return ok_({});
      }
      case "adminUpdateSettings": setSettings_(b); A("সেটিংস বদল", Object.keys(b).filter(function (k) { return ["action", "token"].indexOf(k) < 0; }).join(", ")); return ok_({});
      case "adminAddNotice":
        appendByHeaders_(getSheet_("Notices"), { id: uuid_(), message: String(b.message || "").slice(0, 500), active: "TRUE", createdAt: new Date().toISOString() });
        return ok_({});
      case "adminListNotices":
        return ok_(sheetObjects_(getSheet_("Notices")).filter(function (n) { return isTrue_(n.active); }).map(function (n) { return { id: n.id, message: n.message }; }));
      case "adminDeleteNotice": {
        const sh = getSheet_("Notices");
        const row = findRow_(sh, b.id);
        if (row > 0) sh.deleteRow(row);
        return ok_({});
      }
      case "adminListContacts":
        return ok_(sheetObjects_(getSheet_("Contacts")).map(function (c) { return { id: c.id, email: c.email, phone: normPhone_(c.phone), message: c.message, status: c.status, createdAt: toIso_(c.createdAt) }; }));
      case "adminMarkContactDone": {
        const sh = getSheet_("Contacts");
        const row = findRow_(sh, b.id);
        if (row > 0) sh.getRange(row, CONTACT_HEADERS.indexOf("status") + 1).setValue(b.status);
        return ok_({});
      }

      /* ---- প্রশ্ন ব্যাংক ---- */
      case "adminListQuestions": return ok_(allQuestions_());
      case "adminSaveQuestion": return res_(saveQuestion_(b));
      case "adminDeleteQuestion": {
        const sh = getSheet_("Questions");
        const row = findRow_(sh, b.id);
        if (row > 0) sh.deleteRow(row);
        return ok_({});
      }
      case "adminToggleQuestion": {
        const sh = getSheet_("Questions");
        const row = findRow_(sh, b.id);
        if (row > 0) sh.getRange(row, QUESTION_HEADERS.indexOf("active") + 1).setValue(b.active ? "TRUE" : "FALSE");
        return ok_({});
      }
      case "adminImportQuestions": {
        let added = 0;
        (b.items || []).slice(0, 500).forEach(function (q) {
          if (!validateQuestion_(q)) { saveQuestion_({ text: q.text, options: q.options, correct: q.correct, active: true, fixedOrder: false }); added++; }
        });
        return ok_({ added: added });
      }

      /* ---- কুইজ ---- */
      case "adminListQuizzes": {
        const list = allQuizzes_().sort(function (x, y) { return new Date(y.startAt) - new Date(x.startAt); });
        return ok_({ quizzes: list, activeQuestions: allQuestions_().filter(function (q) { return q.active; }).length });
      }
      case "adminSaveQuiz": {
        const r = saveQuiz_(b);
        if (r.error) return fail_(r.error);
        let mail = null;
        if (b.sendEmail && b.status === "published") mail = sendQuizEmails_(quizById_(r.id));
        A("কুইজ সংরক্ষণ", b.title + " (" + b.status + ")");
        return ok_({ id: r.id, mail: mail });
      }
      case "adminDeleteQuiz": {
        const sh = getSheet_("Quizzes");
        const row = findRow_(sh, b.id);
        if (row > 0) sh.deleteRow(row);
        const at = getSheet_("Attempts");
        const hs = headers_(at);
        const col = hs.indexOf("quizId") + 1;
        const last = at.getLastRow();
        if (last >= 2) {
          const vals = at.getRange(2, col, last - 1, 1).getValues();
          for (let i = vals.length - 1; i >= 0; i--) if (String(vals[i][0]) === String(b.id)) at.deleteRow(i + 2);
        }
        cacheDrop_(["public_v1"]);
        A("কুইজ মোছা", b.id);
        return ok_({});
      }
      case "adminSendQuizEmails": {
        const q = quizById_(b.id);
        if (!q) return fail_("কুইজ পাওয়া যায়নি");
        return ok_(sendQuizEmails_(q, b.from));
      }

      /* ---- মনিটর ও ফলাফল ---- */
      case "adminMonitor": return res_(monitor_(b.quizId));
      case "adminAttemptDetail": return res_(attemptDetail_(b.attemptId));
      case "adminCancelAttempt": {
        const ctx = loadAttempt_(b.attemptId);
        if (!ctx) return fail_("চেষ্টাটি পাওয়া যায়নি");
        if (ctx.a.status !== "in_progress") return fail_("এই পরীক্ষা এখন আর চলছে না — শুধু চলমান পরীক্ষা বাতিল করা যায়।");
        ctx.a.status = "cancelled";
        ctx.a.cancelReason = String(b.reason || "");
        ctx.a.submittedAtMs = Date.now();
        saveAttempt_(ctx);
        const quiz = quizById_(ctx.a.quizId);
        notifyCancelled_(ctx.a.registrationId, quiz ? quiz.title : "");
        A("পরীক্ষা বাতিল", ctx.a.name + " — " + String(b.reason || ""));
        return ok_({});
      }
      case "adminResetAttempt": {
        const ctx = loadAttempt_(b.attemptId);
        if (!ctx) return fail_("চেষ্টাটি পাওয়া যায়নি");
        ctx.a.status = "reset";
        saveAttempt_(ctx);
        A("পরীক্ষা রিসেট", ctx.a.name);
        return ok_({});
      }
      case "adminListRelays": return ok_(listRelays_());
      case "adminAddRelay": { const e = addRelay_(b); return e ? fail_(e) : ok_({}); }
      case "adminDeleteRelay": { const e = deleteRelay_(+b.index); return e ? fail_(e) : ok_({}); }
      case "adminTestRelay": { const e = testRelay_(+b.index, b.to); return e ? fail_(e) : ok_({}); }
      case "adminSendBulkEmail": { const r = sendBulkEmail_(b); if (!r.error && !r.test) A("বাল্ক ইমেইল", b.audience + " — " + String(b.subject).slice(0, 60) + " (" + r.sent + " জন)"); return res_(r); }
      case "adminAuditLog": return ok_(auditList_());
      case "adminListSignatories": return ok_(listSignatories_());
      case "adminSaveSignatory": { const r = saveSignatory_(b); if (!r.error) A("স্বাক্ষরকারী সংরক্ষণ", b.name); return res_(r); }
      case "adminDeleteSignatory": { const e = deleteSignatory_(b.id); if (!e) A("স্বাক্ষরকারী মোছা", b.id); return e ? fail_(e) : ok_({}); }
      case "adminGetCertText": return ok_(getCertText_());
      case "adminSaveCertText": { const r = saveCertText_(b.texts); A("সনদের লেখা বদল", Object.keys(r).join(", ") || "ডিফল্টে ফেরত"); return ok_(r); }
      case "adminSaveCertConfig": {
        const e = saveCertConfig_(b);
        if (e) return fail_(e);
        A("সনদ কনফিগ", (b.certPublished ? "প্রকাশিত" : "অপ্রকাশিত") + ", বিজয়ী " + b.certWinners + (b.certAuto ? ", অটো" : ""));
        return ok_({});
      }
      case "adminPublishResult": { const r = publishResult_(b); if (!r.error) A(r.published ? "ফলাফল প্রকাশ" : "ফলাফল অপ্রকাশ", String(b.quizId) + (r.mail ? " — ইমেইল " + r.mail.sent + " জন" : "")); return res_(r); }
      case "adminSendResultEmails": { const q = quizById_(b.quizId); if (!q) return fail_("কুইজ পাওয়া যায়নি"); if (!q.resultPublished) return fail_("আগে ফলাফল ‘প্রকাশ’ করুন"); const r = sendResultEmails_(q, b.from); A("ফলাফলের ইমেইল", q.title + " (" + r.sent + " জন)"); return ok_(r); }
      case "adminSendCertEmails": {
        const q = quizById_(b.quizId);
        if (!q) return fail_("কুইজ পাওয়া যায়নি");
        if (!q.certPublished) return fail_("আগে সনদ ‘প্রকাশিত’ করে সংরক্ষণ করুন, তারপর ইমেইল পাঠান।");
        const r = sendCertEmails_(q, b.from);
        A("সনদের ইমেইল", q.title + " (" + r.sent + " জন)");
        return ok_(r);
      }
      case "adminCertificateBatch": return res_(adminCertificateBatch_(b));
      case "adminAnnounce": { const e = announce_(b.quizId, b.message); if (!e) A("লাইভ ঘোষণা", String(b.message).slice(0, 80)); return e ? fail_(e) : ok_({}); }
      case "adminExtendTime": { const r = extendTime_(b); if (!r.error) A("সময় বাড়ানো", "+" + b.minutes + " মিনিট — " + (b.attemptId ? "একজন" : r.count + " জন")); return res_(r); }
      case "adminBackupNow": { const r = backupNow_(); A("ব্যাকআপ", r.name); return ok_(r); }
      case "adminQuizResults": return res_(quizResults_(b.quizId));

      default:
        return fail_("অজানা action");
    }
  } catch (err) {
    return fail_("সার্ভারে ত্রুটি: " + String(err));
  }
}
