// Foydalanuvchilar qayerda to'xtab qolishini (churn) kuzatish: hodisalar jadvali va admin uchun hisobotlar.
// Faqat hodisa nomi va qisqa parametr saqlanadi (masalan "tab"/"learn") — xabar matnlari yozilmaydi.
// `sql` — Durable Object'dagi ctx.storage.sql (testlarda node:sqlite ustidagi xuddi shunday adapter).

export const KEEP_DAYS = 90;          // shundan eski hodisalar o'chiriladi
export const QUIET_DAYS = 3;          // shuncha kun faol bo'lmagan — "jim bo'lib qolgan"
export const MAX_BATCH = 30;          // bitta so'rovdagi eng ko'p hodisa
const DAY = 86400;

// Mini App yuborishi mumkin bo'lgan hodisalar
export const CLIENT_EVENTS = new Set(["open", "consent", "tab", "screen", "drive_start", "drive_pass", "drive_ok", "drive_fail", "drive_quit",
  "test_start", "test_finish", "ticket_start", "ticket_finish", "lesson_start", "lesson_finish", "paywall", "buy_click", "pay_status",
  "situation", "leave", "resume"]);
// faqat server (bot) yozadigan hodisalar
export const BOT_EVENTS = new Set(["start", "msg", "remind", "bot_block", "bot_unblock", "paid"]);
// "oxirgi qadam" hisoblanmaydigan hodisalar (foydalanuvchining o'z harakati emas yoki ilovadan chiqish belgisi)
const NOT_LAST = new Set(["leave", "resume", "remind", "bot_block", "bot_unblock"]);
// oxirgi qadamni guruhlashda parametri saqlanadigan hodisalar (qolganlarida parametr tashlab yuboriladi: dars kaliti, ball va h.k.)
const KEEP_P = new Set(["tab", "screen", "drive_fail", "drive_quit", "paywall", "pay_status", "test_start", "msg"]);

const cleanP = p => String(p ?? "").replace(/[^\w:./\- ]/g, "").slice(0, 40);
export const label = (ev, p) => ev + (KEEP_P.has(ev) && p ? ":" + String(p).split(":")[0] : "");

export function initEvents(sql) {
  sql.exec(`CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, uid INTEGER NOT NULL, ts INTEGER NOT NULL, ev TEXT NOT NULL, p TEXT)`);
  sql.exec(`CREATE INDEX IF NOT EXISTS events_uid ON events (uid, ts)`);
  sql.exec(`CREATE INDEX IF NOT EXISTS events_ev ON events (ev, ts)`);
  sql.exec(`CREATE INDEX IF NOT EXISTS events_ts ON events (ts)`);
  // users jadvaliga: oxirgi qadam, uning vaqti (faqat foydalanuvchining o'z harakati), botni bloklagan sana, birinchi /start manbasi
  for (const col of ["last_ev TEXT", "last_ev_at INTEGER", "blocked_at INTEGER", "src TEXT"])
    try { sql.exec(`ALTER TABLE users ADD COLUMN ${col}`); } catch (e) { /* allaqachon bor */ }
}

// Mini App'dan kelgan partiyani tekshirish: [[ev, p, tMs], ...] → [{ev, p, ts}]
export function sanitize(list, t) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const x of list.slice(0, MAX_BATCH)) {
    if (!Array.isArray(x)) continue;
    const ev = String(x[0] || "");
    if (!CLIENT_EVENTS.has(ev)) continue;
    let ts = Math.floor(Number(x[2]) / 1000);
    if (!(ts >= t - 3600 && ts <= t + 60)) ts = t;          // telefon soati noto'g'ri yoki eski partiya — server vaqti
    out.push({ ev, p: cleanP(x[1]), ts: Math.min(ts, t) });
  }
  return out;
}

// hodisalarni yozish va users.last_ev ni yangilash
export function insertEvents(sql, uid, events) {
  let last = null;
  for (const e of events) {
    sql.exec("INSERT INTO events (uid, ts, ev, p) VALUES (?, ?, ?, ?)", uid, e.ts, e.ev, e.p || null);
    if (!NOT_LAST.has(e.ev) && (!last || e.ts >= last.ts)) last = e;
  }
  if (last) sql.exec("UPDATE users SET last_ev = ?, last_ev_at = MAX(COALESCE(last_ev_at, 0), ?) WHERE id = ?", label(last.ev, last.p), last.ts, uid);
  return events.length;
}

export function botEvent(sql, uid, ev, p, t) {
  if (!BOT_EVENTS.has(ev) && !CLIENT_EVENTS.has(ev)) return;      // server o'zi yozadi — ikkala ro'yxat ham mumkin (masalan botdagi "buy" → buy_click)
  insertEvents(sql, uid, [{ ev, p: cleanP(p), ts: t }]);
}

// botni bloklash/blokdan chiqarish (my_chat_member yoki 403 xatosi)
export function setBlocked(sql, uid, on, t, how = "") {
  const u = sql.exec("SELECT blocked FROM users WHERE id = ?", uid).toArray()[0];
  if (!u || !!u.blocked === !!on) return false;
  sql.exec("UPDATE users SET blocked = ?, blocked_at = ? WHERE id = ?", on ? 1 : 0, on ? t : null, uid);
  sql.exec("INSERT INTO events (uid, ts, ev, p) VALUES (?, ?, ?, ?)", uid, t, on ? "bot_block" : "bot_unblock", cleanP(how) || null);
  return true;
}

export function prune(sql, t) {
  sql.exec("DELETE FROM events WHERE ts < ?", t - KEEP_DAYS * DAY);
}

// ---------- HISOBOTLAR (admin) ----------
const act = "COALESCE(last_ev_at, last_seen, created_at, 0)";   // oxirgi faollik

// Voronka: tanlangan davrda kelgan yangi foydalanuvchilar qaysi qadamgacha yetdi
export const FUNNEL = [
  ["start", "Yangi foydalanuvchi (/start yoki ilova)"],
  ["open", "Mini App'ni ochdi"],
  ["consent", "Rozilik berdi"],
  ["learn", "Birinchi test yoki dars"],
  ["drive_start", "Avtodromni boshladi"],
  ["drive_pass", "Avtodromni yakunladi (o'tdi)"],
  ["paywall", "To'lov oynasini ko'rdi"],
  ["paid", "To'ladi"],
];
const STEP_EVENTS = { open: ["open"], consent: ["consent"], learn: ["test_start", "lesson_start", "ticket_start"], drive_start: ["drive_start"],
  drive_pass: ["drive_pass"], paywall: ["paywall", "buy_click"], paid: ["paid"] };

export function funnel(sql, days, t) {
  const since = t - days * DAY;
  const users = sql.exec("SELECT id, consent_at, paid_at, gift FROM users WHERE created_at >= ?", since).toArray();
  const ids = new Set(users.map(u => u.id));
  const reached = {}; for (const [k] of FUNNEL) reached[k] = new Set();
  for (const u of users) {
    reached.start.add(u.id);                                             // har bir yangi foydalanuvchi — birinchi qadam
    if (u.consent_at) reached.consent.add(u.id);
    if (u.paid_at && !u.gift) reached.paid.add(u.id);
  }
  const map = {}; for (const [k, evs] of Object.entries(STEP_EVENTS)) for (const e of evs) map[e] = k;
  const evs = Object.keys(map);
  for (const r of sql.exec(`SELECT DISTINCT uid, ev FROM events WHERE ts >= ? AND ev IN (${evs.map(() => "?").join(",")})`, since, ...evs))
    if (ids.has(r.uid)) reached[map[r.ev]].add(r.uid);
  // har qadam: shu qadamga yetgan yangi foydalanuvchilar soni, umumiyga nisbatan % va oldingi qadamdan qancha kamaygani
  let before = users.length;
  const r1 = x => Math.round(x * 1000) / 10;
  const steps = FUNNEL.map(([k, name]) => {
    const n = reached[k].size, drop = before ? r1(Math.max(0, before - n) / before) : 0;
    before = n;
    return { key: k, name, n, pct: users.length ? r1(n / users.length) : 0, drop };
  });
  const sources = sql.exec(`SELECT COALESCE(NULLIF(src, ''), '—') s, COUNT(*) n FROM users WHERE created_at >= ? GROUP BY s ORDER BY n DESC LIMIT 8`, since).toArray();
  return { days, total: users.length, steps, sources };
}

// Qayerda chiqib ketishadi: jim bo'lib qolganlar va botni bloklaganlarning oxirgi qadami
export function dropoff(sql, days, t) {
  const quiet = t - QUIET_DAYS * DAY, from = t - (days + QUIET_DAYS) * DAY;
  const q = (where, ...a) => {
    const rows = sql.exec(`SELECT COALESCE(last_ev, '') ev, COUNT(*) n FROM users WHERE ${where} GROUP BY ev ORDER BY n DESC`, ...a).toArray();
    const total = rows.reduce((s, r) => s + r.n, 0), unknown = rows.find(r => !r.ev)?.n || 0;
    return { total, unknown, top: rows.filter(r => r.ev).slice(0, 20) };
  };
  return {
    quiet: q(`blocked = 0 AND banned = 0 AND ${act} < ? AND ${act} >= ?`, quiet, from),
    blocked: q("blocked = 1 AND COALESCE(blocked_at, ?) >= ?", t, t - days * DAY),
  };
}

// Retention: ro'yxatdan o'tgan haftasi bo'yicha (D1/D7/D30 — shuncha kundan keyin ham qaytib kelganlar ulushi)
export function retention(sql, t, weeks = 10) {
  const since = t - weeks * 7 * DAY;
  const rows = sql.exec(`SELECT ((created_at + 18000) / 86400 + 3) / 7 w, MIN(created_at) first, COUNT(*) n,
      SUM(created_at <= ? - 86400) e1, SUM(${act} >= created_at + 86400) d1,
      SUM(created_at <= ? - 604800) e7, SUM(${act} >= created_at + 604800) d7,
      SUM(created_at <= ? - 2592000) e30, SUM(${act} >= created_at + 2592000) d30
    FROM users WHERE created_at >= ? GROUP BY w ORDER BY w DESC`, t, t, t, since).toArray();
  const pct = (d, e) => e ? Math.round(d / e * 100) : null;
  return rows.map(r => ({ week: (r.w * 7 - 3) * DAY - 18000, n: r.n,                  // haftaning dushanbasi (Toshkent, unix)
    d1: pct(r.d1, r.e1), d7: pct(r.d7, r.e7), d30: pct(r.d30, r.e30) }));
}

export function blockedList(sql, limit = 50) {
  return sql.exec(`SELECT id, name, username, created_at, blocked_at, last_ev, ${act} last_act FROM users WHERE blocked = 1
    ORDER BY COALESCE(blocked_at, 0) DESC, id DESC LIMIT ?`, limit).toArray();
}

export function report(sql, days, t) {
  days = days === 30 ? 30 : 7;
  return { days, funnel: funnel(sql, days, t), dropoff: dropoff(sql, days, t), retention: retention(sql, t), blocked: blockedList(sql),
    events: sql.exec("SELECT COUNT(*) n FROM events").toArray()[0].n };
}
