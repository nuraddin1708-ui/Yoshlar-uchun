// "Yo'l qoidasi | Biz bilan osonroq" — Cloudflare Worker.
// Bir joyda: Telegram bot (webhook), Mini App API, admin panel API va foydalanuvchilar bazasi (Durable Object, SQLite).
// Mini App fayllarini (../webapp) Cloudflare o'zi beradi — wrangler.toml dagi [assets].
import { DurableObject } from "cloudflare:workers";
import AVTOTEST from "../../webapp/avtotest/questions.json";
import { buildCourse, PASS } from "./course.js";
import * as An from "./analytics.js";
import { aiAnswer } from "./ai.js";

const QUESTIONS = AVTOTEST.flat();
const COURSE = buildCourse(QUESTIONS, { keyPrefix: "avtotest-", allFree: true });
const LESSONS = new Map(COURSE.flatMap(u => u.lessons.map((l, i) => [l.key, { ...l, unit: u.id, idx: i }])));
const TICKETS = AVTOTEST.map(ticket => ticket.map(q => q.id));
const DAY_XP_CAP = 2000;              // bir kunda eng ko'p XP (reytingni sun'iy oshirishdan himoya)
const dayNo = () => Math.floor((Date.now() / 1000 + 5 * 3600) / 86400);   // Toshkent vaqti bo'yicha kun
const weekNo = d => Math.floor((d + 3) / 7);                               // dushanbadan boshlanadigan hafta
const BATCH = 25;                     // ommaviy xabar: bitta alarm'da nechta xabar (bepul tarif: 50 ta tashqi so'rov)
// Yangi alifbo (ö, ğ, ş, ç): bot xabarlari shu alifboda yuboriladi (Mini App'dagi standart bilan bir xil)
const ab = t => t.replace(/O[ʻ‘’']/g, "Ö").replace(/o[ʻ‘’']/g, "ö").replace(/G[ʻ‘’']/g, "Ğ").replace(/g[ʻ‘’']/g, "ğ")
  .replace(/SH/g, "Ş").replace(/S[hH]/g, "Ş").replace(/sh/g, "ş").replace(/CH/g, "Ç").replace(/C[hH]/g, "Ç").replace(/ch/g, "ç");
const enc = new TextEncoder();
const now = () => Math.floor(Date.now() / 1000);

// ---------- BAZA ----------
export class Store extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, name TEXT, paid INTEGER DEFAULT 0, paid_at INTEGER,
      charge_id TEXT, best_test INTEGER DEFAULT 0, best_drive INTEGER)`);
    // yangi ustunlar (eski bazaga ham qo'shiladi)
    for (const col of ["created_at INTEGER", "last_seen INTEGER", "paid_amount INTEGER", "username TEXT", "gift INTEGER DEFAULT 0", "blocked INTEGER DEFAULT 0", "banned INTEGER DEFAULT 0", "promo INTEGER DEFAULT 0", "xp INTEGER DEFAULT 0", "week INTEGER DEFAULT 0", "week_xp INTEGER DEFAULT 0", "day INTEGER DEFAULT 0", "day_xp INTEGER DEFAULT 0", "streak INTEGER DEFAULT 0", "last_day INTEGER DEFAULT 0", "remind INTEGER DEFAULT 1", "exam_date TEXT", "ref_by INTEGER", "refs INTEGER DEFAULT 0", "prem_until INTEGER DEFAULT 0", "consent_at INTEGER", "reminded INTEGER DEFAULT 0", "pending TEXT"])
      try { this.sql.exec(`ALTER TABLE users ADD COLUMN ${col}`); } catch (e) { /* allaqachon bor */ }
    this.sql.exec(`CREATE TABLE IF NOT EXISTS payments (charge_id TEXT PRIMARY KEY, user_id INTEGER, amount INTEGER, at INTEGER, refunded INTEGER DEFAULT 0)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS progress (user_id INTEGER, key TEXT, best INTEGER, total INTEGER, passed INTEGER DEFAULT 0, at INTEGER, PRIMARY KEY (user_id, key))`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS tickets (id INTEGER PRIMARY KEY, user_id INTEGER, name TEXT, username TEXT, kind TEXT, text TEXT, contact TEXT,
      at INTEGER, answered INTEGER DEFAULT 0, answer TEXT, answered_at INTEGER)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS qedit (id TEXT PRIMARY KEY, data TEXT, at INTEGER, admin INTEGER)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS ticket_msgs (chat_id INTEGER, message_id INTEGER, ticket_id INTEGER, PRIMARY KEY (chat_id, message_id))`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, at INTEGER, admin INTEGER, action TEXT, target INTEGER, info TEXT)`);
    this.hits = new Map();             // so'rovlar chastotasi (xotirada; Durable Object bitta nusxa bo'lgani uchun ishonchli)
    this.sql.exec(`CREATE TABLE IF NOT EXISTS broadcast (id INTEGER PRIMARY KEY, text TEXT, cursor INTEGER DEFAULT 0, sent INTEGER DEFAULT 0, failed INTEGER DEFAULT 0, total INTEGER, started INTEGER, done INTEGER DEFAULT 0)`);
    An.initEvents(this.sql);           // churn analitikasi: events jadvali (analytics.js)
    this.pruneDay = 0;
  }
  // --- churn analitikasi: Mini App hodisalari, bot hodisalari, botni bloklash ---
  track(id, name, username, list) {
    this.getUser(id, name, username);
    const evs = An.sanitize(list, now()); if (evs.length) An.insertEvents(this.sql, id, evs);
    if (this.pruneDay !== dayNo()) { An.prune(this.sql, now()); this.pruneDay = dayNo(); }   // kuniga bir marta: 90 kundan eski hodisalar
    return evs.length;
  }
  botEv(id, ev, p = "") {
    if (!this.sql.exec("SELECT id FROM users WHERE id = ?", id).toArray()[0]) return;
    An.botEvent(this.sql, id, ev, p, now());
    if (ev === "start") this.sql.exec("UPDATE users SET src = COALESCE(src, ?) WHERE id = ?", String(p || "").slice(0, 32), id);   // birinchi manba
  }
  setBlocked(id, on, how = "") { return An.setBlocked(this.sql, id, on, now(), how); }
  analytics(days) { return An.report(this.sql, days, now()); }
  row(r) { return { id: r.id, name: r.name, paid: !!r.paid, best_test: r.best_test, best_drive: r.best_drive, banned: !!r.banned,
    prem_until: r.prem_until || 0, remind: r.remind !== 0, exam_date: r.exam_date || null, refs: r.refs || 0, consent: !!r.consent_at }; }
  // key bo'yicha "win" soniya ichida "limit" tadan ko'p so'rov bo'lsa — false
  hit(key, limit, win = 60) {
    const t = Date.now(), arr = (this.hits.get(key) || []).filter(x => t - x < win * 1000);
    if (arr.length >= limit) { this.hits.set(key, arr); return false; }
    arr.push(t); this.hits.set(key, arr);
    if (this.hits.size > 20000) for (const [k, v] of this.hits) if (!v.length || t - v[v.length - 1] > win * 1000) this.hits.delete(k);
    return true;
  }
  getUser(id, name = "", username = "") {
    name = String(name || "").slice(0, 64); username = String(username || "").slice(0, 64);
    const r = this.sql.exec("SELECT id, name, paid, best_test, best_drive, banned, prem_until, remind, exam_date, refs, consent_at FROM users WHERE id = ?", id).toArray()[0];
    if (!r) {
      this.sql.exec("INSERT INTO users (id, name, username, created_at, last_seen) VALUES (?, ?, ?, ?, ?)", id, name, username, now(), now());
      return this.row({ id, name, paid: 0, best_test: 0, best_drive: null, banned: 0, remind: 1 });
    }
    this.sql.exec("UPDATE users SET last_seen = ?, name = COALESCE(NULLIF(?, ''), name), username = COALESCE(NULLIF(?, ''), username) WHERE id = ?", now(), name, username, id);
    return this.row(r);
  }
  setPaid(id, chargeId, amount = 0) {
    this.getUser(id);
    this.sql.exec("UPDATE users SET paid = 1, paid_at = ?, charge_id = ?, paid_amount = ?, gift = 0 WHERE id = ?", now(), chargeId, amount, id);
    if (chargeId) this.sql.exec("INSERT OR IGNORE INTO payments (charge_id, user_id, amount, at) VALUES (?, ?, ?, ?)", chargeId, id, amount, now());
    return this.getUser(id);
  }
  saveResult(id, kind, score, passed, time) {
    this.getUser(id);
    if (kind === "test") this.sql.exec("UPDATE users SET best_test = MAX(best_test, ?) WHERE id = ?", score, id);
    if (passed && (kind === "drive" || (kind === "test" && score >= 18))) this.addXp(id, 50);
    if (kind === "drive" && passed)
      this.sql.exec("UPDATE users SET best_drive = CASE WHEN best_drive IS NULL OR best_drive > ? THEN ? ELSE best_drive END WHERE id = ?", time, time, id);
    return this.getUser(id);
  }
  // --- sozlamalar ---
  getSetting(k) { return this.sql.exec("SELECT v FROM settings WHERE k = ?", k).toArray()[0]?.v ?? null; }
  setSetting(k, v) { this.sql.exec("INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", k, String(v)); return true; }
  // --- admin: statistika ---
  stats() {
    const one = (q, ...a) => this.sql.exec(q, ...a).toArray()[0] || {};
    const d1 = now() - 86400, d7 = now() - 7 * 86400;
    return {
      users: one("SELECT COUNT(*) n FROM users").n,
      paid: one("SELECT COUNT(*) n FROM users WHERE paid = 1 AND gift = 0").n,
      gift: one("SELECT COUNT(*) n FROM users WHERE paid = 1 AND gift = 1").n,
      new1: one("SELECT COUNT(*) n FROM users WHERE created_at >= ?", d1).n,
      new7: one("SELECT COUNT(*) n FROM users WHERE created_at >= ?", d7).n,
      active1: one("SELECT COUNT(*) n FROM users WHERE last_seen >= ?", d1).n,
      active7: one("SELECT COUNT(*) n FROM users WHERE last_seen >= ?", d7).n,
      stars: one("SELECT COALESCE(SUM(amount), 0) s FROM payments WHERE refunded = 0").s,
      stars7: one("SELECT COALESCE(SUM(amount), 0) s FROM payments WHERE refunded = 0 AND at >= ?", d7).s,
      pays7: one("SELECT COUNT(*) n FROM payments WHERE refunded = 0 AND at >= ?", d7).n,
      refunds: one("SELECT COUNT(*) n FROM payments WHERE refunded = 1").n,
      drivers: one("SELECT COUNT(*) n FROM users WHERE best_drive IS NOT NULL").n,
      avgTest: one("SELECT ROUND(AVG(best_test), 1) a FROM users WHERE best_test > 0").a,
      blocked: one("SELECT COUNT(*) n FROM users WHERE blocked = 1").n,
      banned: one("SELECT COUNT(*) n FROM users WHERE banned = 1").n,
      promoUsed: one("SELECT COUNT(*) n FROM users WHERE promo = 1").n,
      price: this.getSetting("price"),
      openTickets: one("SELECT COUNT(*) n FROM tickets WHERE answered = 0").n,
      broadcast: this.sql.exec("SELECT id, sent, failed, total, done, started FROM broadcast ORDER BY id DESC LIMIT 1").toArray()[0] || null,
    };
  }
  users(q = "", offset = 0, filter = "") {
    const like = `%${q}%`, w = [];
    const args = [];
    if (q) { w.push("(name LIKE ? OR username LIKE ? OR CAST(id AS TEXT) LIKE ?)"); args.push(like, like, like); }
    if (filter === "paid") w.push("paid = 1 AND gift = 0"); if (filter === "gift") w.push("paid = 1 AND gift = 1"); if (filter === "free") w.push("paid = 0"); if (filter === "banned") w.push("banned = 1"); if (filter === "promo") w.push("promo = 1");
    const where = w.length ? "WHERE " + w.join(" AND ") : "";
    const total = this.sql.exec(`SELECT COUNT(*) n FROM users ${where}`, ...args).toArray()[0].n;
    const rows = this.sql.exec(`SELECT id, name, username, paid, gift, paid_at, paid_amount, charge_id, best_test, best_drive, created_at, last_seen, blocked, banned, promo
      FROM users ${where} ORDER BY COALESCE(last_seen, created_at, 0) DESC LIMIT 30 OFFSET ?`, ...args, offset).toArray();
    return { total, rows };
  }
  grant(id, on) {
    this.getUser(id);
    if (on) this.sql.exec("UPDATE users SET paid = 1, gift = 1, paid_at = ? WHERE id = ?", now(), id);
    else this.sql.exec("UPDATE users SET paid = 0, gift = 0 WHERE id = ?", id);
    return this.sql.exec("SELECT id, paid, gift FROM users WHERE id = ?", id).toArray()[0];
  }
  // --- murojaatlar: savollar va tijorat takliflari ---
  addTicket(uid, name, username, kind, text, contact = "") {
    this.sql.exec("INSERT INTO tickets (user_id, name, username, kind, text, contact, at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      uid, String(name || "").slice(0, 64), String(username || "").slice(0, 64), kind, String(text).slice(0, 3000), String(contact || "").slice(0, 200), now());
    return this.sql.exec("SELECT last_insert_rowid() id").toArray()[0].id;
  }
  linkMsg(chat, msg, tid) { this.sql.exec("INSERT OR REPLACE INTO ticket_msgs (chat_id, message_id, ticket_id) VALUES (?, ?, ?)", chat, msg, tid); }
  ticketByMsg(chat, msg) { const r = this.sql.exec("SELECT ticket_id FROM ticket_msgs WHERE chat_id = ? AND message_id = ?", chat, msg).toArray()[0]; return r ? this.ticket(r.ticket_id) : null; }
  ticket(id) { return this.sql.exec("SELECT * FROM tickets WHERE id = ?", id).toArray()[0] || null; }
  answerTicket(id, answer) { this.sql.exec("UPDATE tickets SET answered = 1, answer = ?, answered_at = ? WHERE id = ?", String(answer).slice(0, 3000), now(), id); return this.ticket(id); }
  // AI javoblari (kind = "ai"): kunlik limit va suhbat davomi uchun
  aiCount(uid, since) { return this.sql.exec(`SELECT COUNT(*) n FROM tickets WHERE kind = 'ai' AND at >= ? ${uid ? "AND user_id = ?" : ""}`, ...(uid ? [since, uid] : [since])).toArray()[0].n; }
  aiHistory(uid, since) { return this.sql.exec("SELECT text q, answer a FROM tickets WHERE kind = 'ai' AND user_id = ? AND at >= ? AND answered = 1 ORDER BY id DESC LIMIT 2", uid, since).toArray().reverse(); }
  tickets(filter) { return this.sql.exec(`SELECT * FROM tickets ${filter === "open" ? "WHERE answered = 0" : ""} ORDER BY id DESC LIMIT 40`).toArray(); }
  // admin tuzatgan savollar: asl savol ustiga yoziladi (asl fayl o'zgarmaydi)
  qEdits() { const m = {}; for (const r of this.sql.exec("SELECT id, data FROM qedit")) { try { m[r.id] = JSON.parse(r.data); } catch (e) {} } return m; }
  setQEdit(id, data, admin) { if (data) this.sql.exec("INSERT OR REPLACE INTO qedit (id, data, at, admin) VALUES (?, ?, ?, ?)", id, JSON.stringify(data), now(), admin);
    else this.sql.exec("DELETE FROM qedit WHERE id = ?", id); return true; }
  setPending(id, v) { this.getUser(id); this.sql.exec("UPDATE users SET pending = ? WHERE id = ?", v, id); }
  takePending(id) { const r = this.sql.exec("SELECT pending FROM users WHERE id = ?", id).toArray()[0]; if (r && r.pending) this.sql.exec("UPDATE users SET pending = NULL WHERE id = ?", id); return r ? r.pending : null; }
  userCount() { return this.sql.exec("SELECT COUNT(*) n FROM users").toArray()[0].n; }
  // --- sozlamalar, rozilik, profilni o'chirish ---
  setPrefs(id, p) {
    this.getUser(id);
    if ("remind" in p) this.sql.exec("UPDATE users SET remind = ? WHERE id = ?", p.remind ? 1 : 0, id);
    if ("exam_date" in p) this.sql.exec("UPDATE users SET exam_date = ? WHERE id = ?", p.exam_date, id);
    if (p.consent) this.sql.exec("UPDATE users SET consent_at = COALESCE(consent_at, ?) WHERE id = ?", now(), id);
    return this.getUser(id);
  }
  deleteUser(id) {
    // to'lov yozuvlari (moliyaviy hisob uchun) qoladi, qolgan shaxsiy ma'lumotlar o'chiriladi
    this.sql.exec("DELETE FROM progress WHERE user_id = ?", id);
    this.sql.exec("DELETE FROM events WHERE uid = ?", id);
    this.sql.exec("DELETE FROM users WHERE id = ?", id);
    return { ok: true };
  }
  // --- do'stni taklif qilish: yangi foydalanuvchi ham, taklif qilgan ham 3 kun Premium oladi (taklif qiluvchiga ko'pi bilan 10 marta) ---
  addPremDays(id, days) {
    const u = this.sql.exec("SELECT prem_until FROM users WHERE id = ?", id).toArray()[0]; if (!u) return 0;
    const until = Math.max(u.prem_until || 0, now()) + days * 86400;
    this.sql.exec("UPDATE users SET prem_until = ? WHERE id = ?", until, id); return until;
  }
  registerRef(id, name, username, refId) {
    if (this.sql.exec("SELECT id FROM users WHERE id = ?", id).toArray()[0]) return null;       // faqat yangi foydalanuvchi
    this.getUser(id, name, username);
    const r = this.sql.exec("SELECT id, refs, banned FROM users WHERE id = ?", refId).toArray()[0];
    if (!r || r.banned || refId === id) return null;
    this.sql.exec("UPDATE users SET ref_by = ? WHERE id = ?", refId, id);
    this.addPremDays(id, 3);
    let rewarded = false;
    if ((r.refs || 0) < 10) { this.addPremDays(refId, 3); rewarded = true; }
    this.sql.exec("UPDATE users SET refs = refs + 1 WHERE id = ?", refId);
    return { refId, rewarded };
  }
  // --- kunlik eslatma (har kuni 20:00 Toshkent): bugun dars o'tmaganlarga, partiyalab ---
  async startRemind() {
    if (this.getSetting("remind_day") === String(dayNo())) return { skip: true };
    this.setSetting("remind_day", dayNo()); this.setSetting("remind_cursor", 0);
    await this.ctx.storage.setAlarm(Date.now() + 500); return { ok: true };
  }
  remindBatch() {
    const d = dayNo(), cur = parseInt(this.getSetting("remind_cursor") || "0", 10), since = now() - 21 * 86400;
    const list = this.sql.exec(`SELECT id, name, streak, last_day, exam_date FROM users WHERE id > ? AND remind = 1 AND blocked = 0 AND banned = 0
      AND last_day < ? AND last_seen >= ? ORDER BY id LIMIT ?`, cur, d, since, BATCH).toArray();
    return list;
  }

  addXp(id, amount) {
    const d = dayNo(), w = weekNo(d);
    const u = this.sql.exec("SELECT xp, week, week_xp, day, day_xp, streak, last_day FROM users WHERE id = ?", id).toArray()[0]; if (!u) return null;
    let dayXp = u.day === d ? u.day_xp : 0, weekXp = u.week === w ? u.week_xp : 0;
    const add = Math.max(0, Math.min(amount, DAY_XP_CAP - dayXp));
    let streak = u.streak, last = u.last_day;
    if (u.last_day !== d) { streak = u.last_day === d - 1 ? u.streak + 1 : 1; last = d; }
    this.sql.exec("UPDATE users SET xp = xp + ?, week = ?, week_xp = ?, day = ?, day_xp = ?, streak = ?, last_day = ? WHERE id = ?",
      add, w, weekXp + add, d, dayXp + add, streak, last, id);
    return { gained: add, xp: u.xp + add, streak };
  }
  game(id) {
    const d = dayNo(), u = this.sql.exec("SELECT xp, week, week_xp, streak, last_day FROM users WHERE id = ?", id).toArray()[0] || {};
    const streak = u.last_day >= d - 1 ? u.streak || 0 : 0;          // kecha ham o'qimagan bo'lsa — zanjir uzilgan
    const prog = {};
    for (const r of this.sql.exec("SELECT key, best, total, passed FROM progress WHERE user_id = ?", id)) {
      if (LESSONS.has(r.key)) prog[r.key] = [r.best, r.total, r.passed];
    }
    return { xp: u.xp || 0, week_xp: u.week === weekNo(d) ? u.week_xp : 0, streak, today: u.last_day === d, progress: prog };
  }
  saveLesson(id, key, correct, total) {
    this.getUser(id);
    const old = this.sql.exec("SELECT best, passed FROM progress WHERE user_id = ? AND key = ?", id, key).toArray()[0];
    const passed = correct / total >= PASS ? 1 : 0, first = passed && !(old && old.passed);
    this.sql.exec(`INSERT INTO progress (user_id, key, best, total, passed, at) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, key) DO UPDATE SET best = MAX(best, excluded.best), total = excluded.total, passed = MAX(passed, excluded.passed), at = excluded.at`,
      id, key, correct, total, passed, now());
    const x = this.addXp(id, first ? correct * 10 + 20 : correct * 3);   // takrorlash ham foydali, lekin kamroq XP
    return { passed: !!passed, first: !!first, gained: x.gained, ...this.game(id) };
  }
  rating(id) {
    const w = weekNo(dayNo());
    const top = this.sql.exec("SELECT id, name, week_xp FROM users WHERE week = ? AND week_xp > 0 AND banned = 0 ORDER BY week_xp DESC, id LIMIT 50", w).toArray()
      .map(r => ({ id: r.id, name: String(r.name || "—").split(/\s+/)[0].slice(0, 20), xp: r.week_xp }));
    const me = this.sql.exec("SELECT week, week_xp FROM users WHERE id = ?", id).toArray()[0];
    const myXp = me && me.week === w ? me.week_xp : 0;
    const rank = myXp > 0 ? this.sql.exec("SELECT COUNT(*) n FROM users WHERE week = ? AND week_xp > ? AND banned = 0", w, myXp).toArray()[0].n + 1 : null;
    return { top, me: { xp: myXp, rank } };
  }
  // kanal aksiyasi: birinchi N kishiga Premium (bir marta, atomar — Durable Object ichida)
  promoCount() { return this.sql.exec("SELECT COUNT(*) n FROM users WHERE promo = 1").toArray()[0].n; }
  claimPromo(id, limit) {
    this.getUser(id);
    const u = this.sql.exec("SELECT paid, promo FROM users WHERE id = ?", id).toArray()[0];
    if (u.promo) return { ok: true, already: true };
    if (u.paid) return { ok: true, paid: true };
    if (this.promoCount() >= limit) return { ok: false, full: true };
    this.sql.exec("UPDATE users SET paid = 1, gift = 1, promo = 1, paid_at = ? WHERE id = ?", now(), id);
    return { ok: true, left: limit - this.promoCount() };
  }
  ban(id, on) { this.getUser(id); this.sql.exec("UPDATE users SET banned = ? WHERE id = ?", on ? 1 : 0, id); return { id, banned: !!on }; }
  isBanned(id) { return !!this.sql.exec("SELECT banned FROM users WHERE id = ?", id).toArray()[0]?.banned; }
  log(admin, action, target = null, info = "") {
    this.sql.exec("INSERT INTO audit (at, admin, action, target, info) VALUES (?, ?, ?, ?, ?)", now(), admin, action, target, String(info).slice(0, 200));
    this.sql.exec("DELETE FROM audit WHERE id <= (SELECT MAX(id) - 500 FROM audit)");
  }
  auditList() { return this.sql.exec("SELECT at, admin, action, target, info FROM audit ORDER BY id DESC LIMIT 30").toArray(); }
  chargeOf(id) { return this.sql.exec("SELECT charge_id, paid_amount FROM users WHERE id = ?", id).toArray()[0] || null; }
  markRefunded(id, chargeId) {
    this.sql.exec("UPDATE users SET paid = 0, gift = 0 WHERE id = ?", id);
    this.sql.exec("UPDATE payments SET refunded = 1 WHERE charge_id = ?", chargeId); return true;
  }
  // --- ommaviy xabar: partiyalab, Durable Object alarm orqali ---
  async startBroadcast(text) {
    const cur = this.sql.exec("SELECT id FROM broadcast WHERE done = 0").toArray()[0];
    if (cur) return { error: "Oldingi xabar hali yuborilmoqda" };
    const total = this.sql.exec("SELECT COUNT(*) n FROM users WHERE blocked = 0 AND banned = 0").toArray()[0].n;
    this.sql.exec("INSERT INTO broadcast (text, total, started) VALUES (?, ?, ?)", text, total, now());
    await this.ctx.storage.setAlarm(Date.now() + 500);
    return { ok: true, total };
  }
  async alarm() {
    const b = this.sql.exec("SELECT * FROM broadcast WHERE done = 0 ORDER BY id LIMIT 1").toArray()[0];
    if (!b) return this.remindAlarm();
    const list = this.sql.exec("SELECT id FROM users WHERE blocked = 0 AND banned = 0 AND id > ? ORDER BY id LIMIT ?", b.cursor, BATCH).toArray();
    let sent = 0, failed = 0, last = b.cursor;
    for (const u of list) {
      const r = await tg(this.env, "sendMessage", { chat_id: u.id, text: b.text, disable_web_page_preview: true });
      if (r.ok) sent++; else { failed++; if (r.error_code === 403) this.setBlocked(u.id, true, "broadcast"); }
      last = u.id;
    }
    const done = list.length < BATCH ? 1 : 0;
    this.sql.exec("UPDATE broadcast SET cursor = ?, sent = sent + ?, failed = failed + ?, done = ? WHERE id = ?", last, sent, failed, done, b.id);
    if (!done) await this.ctx.storage.setAlarm(Date.now() + 1500);
    else if (this.getSetting("remind_day") === String(dayNo()) && this.getSetting("remind_cursor") !== "done") await this.ctx.storage.setAlarm(Date.now() + 1500);
  }
  async remindAlarm() {
    if (this.getSetting("remind_day") !== String(dayNo()) || this.getSetting("remind_cursor") === "done") return;
    const list = this.remindBatch(), d = dayNo(), origin = this.getSetting("origin");
    for (const u of list) {
      const left = u.exam_date ? Math.ceil((Date.parse(u.exam_date + "T00:00:00+05:00") / 1000 - now()) / 86400) : null;
      const exam = left !== null && left >= 0 ? `📅 Imtihongacha ${left} kun qoldi.\n` : "";
      const fire = u.last_day === d - 1 && u.streak > 0 ? `🔥 ${u.streak} kunlik zanjiringiz bugun uzilib qolmasin!` : "📚 Bugun hali dars o'tmadingiz.";
      const r = await tg(this.env, "sendMessage", { chat_id: u.id, text: ab(`${fire}\n${exam}Atigi 1 ta dars — 5 daqiqa. Boshlaymizmi?`),
        reply_markup: origin ? { inline_keyboard: [[{ text: ab("▶️ Darsni boshlash"), web_app: { url: origin + "/" } }], [{ text: ab("🔕 Eslatmani o'chirish"), callback_data: "remind_off" }]] } : undefined });
      if (r.ok) An.botEvent(this.sql, u.id, "remind", "", now());
      else if (r.error_code === 403) this.setBlocked(u.id, true, "remind");
    }
    if (list.length < BATCH) this.setSetting("remind_cursor", "done");
    else { this.setSetting("remind_cursor", list[list.length - 1].id); await this.ctx.storage.setAlarm(Date.now() + 1500); }
  }
}
const store = env => env.STORE.get(env.STORE.idFromName("main"));

// ---------- YORDAMCHILAR ----------
// Xavfsizlik sarlavhalari: brauzer faylni boshqa turda talqin qilmasin, sahifani faqat Telegram ichiga joylash mumkin bo'lsin
const SEC = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Strict-Transport-Security": "max-age=31536000",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "Content-Security-Policy": "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org; object-src 'none'; base-uri 'self'",
};
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...SEC } });
const text = (t, status = 200) => new Response(t, { status, headers: { "content-type": "text/plain; charset=utf-8", ...SEC } });
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
async function hmac(key, msg) {
  const k = await crypto.subtle.importKey("raw", typeof key === "string" ? enc.encode(key) : key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", k, enc.encode(msg));
}
const safeEqual = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
async function price(env) { const p = parseInt(await store(env).getSetting("price"), 10); return p > 0 ? p : parseInt(env.PRICE_STARS || "25", 10); }
// To'lov rejimi (admin panelda): "required" — to'liq versiya pullik; "optional" — hammasi bepul, to'lov ixtiyoriy (qo'llab-quvvatlash)
async function payMode(env) { return (await store(env).getSetting("paymode")) === "optional" ? "optional" : "required"; }
// Kanal aksiyasi sozlamalari (admin panelda): kanal @username, limit (standart 1000), yoqilgan/o'chirilgan
async function promo(env) {
  const s = store(env), ch = (await s.getSetting("promo_channel")) || "", lim = parseInt(await s.getSetting("promo_limit"), 10) || 1000;
  const on = (await s.getSetting("promo_on")) === "1" && !!ch, used = await s.promoCount();
  return { on, channel: ch, limit: lim, used, left: Math.max(0, lim - used) };
}
// foydalanuvchi kanalga a'zomi? (bot kanalda admin bo'lishi shart)
async function isMember(env, channel, uid) {
  const r = await tg(env, "getChatMember", { chat_id: channel, user_id: uid });
  if (!r.ok) return { error: r.description || "tekshirib bo'lmadi" };
  return { member: ["member", "administrator", "creator"].includes(r.result.status) || (r.result.status === "restricted" && r.result.is_member) };
}
async function tryPromo(env, uid) {
  const P = await promo(env);
  if (!P.on) return { ok: false, msg: "Aksiya hozir faol emas." };
  if (P.left <= 0) return { ok: false, msg: "Afsuski, 1000 ta joy tugadi." };
  const m = await isMember(env, P.channel, uid);
  if (m.error) return { ok: false, msg: "Hozir tekshirib bo'lmadi. Birozdan keyin qayta urinib ko'ring." };
  if (!m.member) return { ok: false, notMember: true, msg: `Avval ${P.channel} kanaliga a'zo bo'ling, keyin "Tekshirish"ni bosing.` };
  const r = await store(env).claimPromo(uid, P.limit);
  if (r.full) return { ok: false, msg: "Afsuski, joylar tugadi." };
  return { ok: true, msg: r.paid ? "Sizda Premium allaqachon bor." : "🎉 Tabriklaymiz! Premium bepul ochildi." };
}
// Tijorat taklifi matni (admin panelda o'zgartiriladi); foydalanuvchilar soni bazadan olinadi
async function bizText(env) {
  const s = store(env), custom = await s.getSetting("biz_text"), n = await s.userCount();
  return custom || ab(`🤝 Hamkorlik va reklama\n\n"Yo'l qoidasi | Biz bilan osonroq" — prava imtihoniga tayyorlanayotganlar uchun Telegram ilova: darslar, biletlar, 3D avtodrom va vaziyatli savollar. Hozirgi foydalanuvchilar soni: ${n}.\n\n` +
    `Quyidagi yo'nalishlarda hamkorlik qilamiz:\n• Avtomaktablar — o'quvchilaringiz uchun guruh bo'lib to'liq versiya\n• Reklama — avtomaktab, sug'urta, avtoservis va avtosalonlar uchun\n• Homiylik — challenj va sovg'alar\n• Boshqa takliflar\n\nTaklifingizni yozing: kompaniya nomi, taklif mazmuni va bog'lanish uchun telefon yoki @username.`);
}
// savollarga admin tuzatishlarini qo'llash
const QBYID = new Map(QUESTIONS.map(q => [String(q.id), q]));
async function withEdits(env, list) { const E = await store(env).qEdits(); return Object.keys(E).length ? list.map(q => E[String(q.id)] ? { ...q, ...E[String(q.id)] } : q) : list; }
const admins = env => String(env.ADMIN_IDS || "").split(/[\s,]+/).filter(Boolean);
// yangi murojaatni adminlarga yuborish; admin shu xabarga "Reply" qilsa — javob foydalanuvchiga boradi
async function notifyTicket(env, id) {
  const s = store(env), t = await s.ticket(id); if (!t) return;
  const head = t.kind === "biz" ? "🤝 Tijorat taklifi" : t.kind === "err" ? "⚠️ Savoldagi xato" : "📩 Savol";
  const body = `${head} #${t.id}\n👤 ${t.name || ""}${t.username ? " @" + t.username : ""} (ID ${t.user_id})${t.contact ? "\n📞 " + t.contact : ""}\n\n${t.text}\n\n↩️ Javob berish uchun shu xabarga "Reply" qilib yozing.`;
  for (const a of admins(env)) { const r = await tg(env, "sendMessage", { chat_id: a, text: body.slice(0, 4000) }); if (r.ok) await s.linkMsg(Number(a), r.result.message_id, t.id); }
}
async function newTicket(env, from, kind, text, contact) {
  const s = store(env);
  if (!(await s.hit("tk:" + from.id, 5, 600))) return { error: "Juda ko'p xabar. 10 daqiqadan keyin yozing." };
  const id = await s.addTicket(from.id, from.first_name || "", from.username || "", kind, text, contact);
  await notifyTicket(env, id); return { ok: true, id };
}
// AI javobi. false qaytarsa — savol odatdagidek adminga boradi (limit tugagan yoki AI ishlamadi)
async function aiReply(env, m, body) {
  const s = store(env), day = now() - 86400;
  if (!(await s.hit("ai:" + m.from.id, 4, 60))) { await tg(env, "sendMessage", { chat_id: m.chat.id, text: ab("Biroz sekinroq 🙂 Bir daqiqadan keyin yozing.") }); return true; }
  if (await s.aiCount(m.from.id, day) >= Number(env.AI_USER_DAILY || 30)) return false;
  if (await s.aiCount(0, day) >= Number(env.AI_DAILY || 250)) return false;
  await tg(env, "sendChatAction", { chat_id: m.chat.id, action: "typing" });
  let answer = null;
  try { answer = await aiAnswer(env, QUESTIONS, body, await s.aiHistory(m.from.id, now() - 1800)); } catch (e) { console.log("AI xato:", e?.message || e); }
  if (!answer) return false;
  const id = await s.addTicket(m.from.id, m.from.first_name || "", m.from.username || "", "ai", body, "");
  await s.answerTicket(id, answer);
  await s.botEv(m.from.id, "msg", "ai");
  await tg(env, "sendMessage", { chat_id: m.chat.id, reply_to_message_id: m.message_id, text: ab(answer),
    reply_markup: { inline_keyboard: [[{ text: ab("👤 Javob yetarli emas — adminga yuborish"), callback_data: "ai_esc:" + id }]] } });
  return true;
}
async function sendAnswer(env, t, answer) {
  const r = await tg(env, "sendMessage", { chat_id: t.user_id, text: ab(`💬 Javob (${t.kind === "biz" ? "taklifingiz" : "savolingiz"} #${t.id} bo'yicha):`) + `\n\n${answer}` });
  if (r.ok) await store(env).answerTicket(t.id, answer);
  return r;
}
const chanUrl = ch => "https://t.me/" + ch.replace(/^@/, "");
const webhookSecret = async env => hex(await crypto.subtle.digest("SHA-256", enc.encode("webhook:" + env.BOT_TOKEN))).slice(0, 48);
// Adminlar: Cloudflare'da ADMIN_IDS (Telegram ID'lar, vergul bilan)
const isAdmin = (env, id) => String(env.ADMIN_IDS || "").split(/[\s,]+/).filter(Boolean).includes(String(id)) || (env.DEV === "1" && id === 1);

// Mini App'dan kelgan initData imzosini tekshirish (Telegram hujjatidagi algoritm)
async function verifyInitData(initData, token, maxAge = 86400) {
  if (!initData || !token) return null;
  const p = new URLSearchParams(initData), hash = p.get("hash");
  if (!hash) return null;
  p.delete("hash");
  const check = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const secret = await hmac("WebAppData", token);
  if (!safeEqual(hex(await hmac(secret, check)), hash)) return null;
  if (Date.now() / 1000 - parseInt(p.get("auth_date") || "0", 10) > maxAge) return null;
  try { return JSON.parse(p.get("user") || "{}"); } catch { return null; }
}
async function auth(req, env, fallback = "") {
  const init = req.headers.get("X-Init-Data") || fallback;
  if (env.DEV === "1" && init === "dev") return { id: 1, first_name: "Sinov" };   // faqat lokal sinov
  const u = await verifyInitData(init, env.BOT_TOKEN);
  return u && u.id ? u : null;
}

async function tg(env, method, body) {
  try {
    const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json();
    if (!d.ok) console.error(method, d.description);
    return d;
  } catch (e) {                       // tarmoq uzilsa ham webhook yiqilmasin
    console.error(method, String(e));
    return { ok: false, description: String(e) };
  }
}
const invoice = async (env, uid) => (await payMode(env)) === "optional" ? {
  title: ab("Loyihani qo'llab-quvvatlash"),
  description: ab("Bot bepul. Xohlasangiz, loyihani rivojlantirishga hissa qo'shing — rahmat!"),
  payload: `full:${uid}`, currency: "XTR", prices: [{ label: ab("Qo'llab-quvvatlash"), amount: await price(env) }],
} : {
  title: ab("Yo'l qoidasi — to'liq versiya"),
  description: ab("Barcha 3D vaziyatlar, jumladan Video bo'limidagi 3D mashqlar."),
  payload: `full:${uid}`, currency: "XTR", prices: [{ label: ab("To'liq versiya"), amount: await price(env) }],
};
async function menu(env, origin, u) {
  const rows = [[{ text: "🚗 Avtodrom va test", web_app: { url: origin + "/" } }]];
  const mode = await payMode(env), p = await price(env);
  if (mode === "optional") rows.push([{ text: ab(`⭐ Qo'llab-quvvatlash — ${p}`) + " Stars", callback_data: "buy" }]);
  else if (!u.paid) {
    const P = await promo(env);
    if (P.on && P.left > 0) rows.push([{ text: ab(`🎁 Premium bepul (${P.left} ta joy qoldi)`), callback_data: "promo" }]);
    rows.push([{ text: ab(`⭐ To'liq versiya — ${p}`) + " Stars", callback_data: "buy" }]);
  }
  return { inline_keyboard: rows };
}

// ---------- TELEGRAM BOT (webhook) ----------
async function onUpdate(env, origin, up) {
  if (up.pre_checkout_query) {          // 10 soniya ichida javob kerak — webhook javobining o'zida qaytaramiz
    const q = up.pre_checkout_query, p = await price(env);
    let err = "";
    if (q.invoice_payload !== `full:${q.from.id}`) err = "To'lovni faqat o'zingiz uchun qilishingiz mumkin.";
    else if (q.currency !== "XTR" || q.total_amount !== p) err = "Narx o'zgargan. Iltimos, to'lov tugmasini qaytadan bosing.";
    return json({ method: "answerPreCheckoutQuery", pre_checkout_query_id: q.id, ok: !err, ...(err ? { error_message: ab(err) } : {}) });
  }
  // foydalanuvchi botni bloklasa ("kicked") yoki blokdan chiqarsa ("member") — Telegram my_chat_member yuboradi (setup'da allowed_updates)
  if (up.my_chat_member) {
    const c = up.my_chat_member, st = c.new_chat_member?.status;
    if (c.chat?.type === "private" && c.from?.id) {
      if (st === "kicked") await store(env).setBlocked(c.from.id, true, "kicked");
      else if (st === "member") await store(env).setBlocked(c.from.id, false, "member");
    }
    return new Response("ok");
  }
  const from = up.callback_query?.from || up.message?.from;
  // to'lov xabaridan boshqa hamma narsa: bloklanganlar va juda tez yozuvchilar (spam) e'tiborsiz qoldiriladi
  if (from && !up.message?.successful_payment) {
    const s = store(env);
    if (!(await s.hit("bot:" + from.id, 20, 60)) || (await s.isBanned(from.id))) return new Response("ok");
  }
  if (up.callback_query) {
    const c = up.callback_query;
    await tg(env, "answerCallbackQuery", { callback_query_id: c.id });
    // analitika: faqat tugma nomi (buy, promo, ...), matn saqlanmaydi
    await store(env).botEv(c.from.id, c.data === "buy" ? "buy_click" : "msg", c.data === "buy" ? "bot" : "cb_" + String(c.data || "").slice(0, 20));
    if (c.data === "buy") await tg(env, "sendInvoice", { chat_id: c.from.id, ...(await invoice(env, c.from.id)) });
    if (String(c.data || "").startsWith("ai_esc:")) {
      const t = await store(env).ticket(Number(c.data.slice(7)));
      if (t && t.user_id === c.from.id && t.kind === "ai") {
        const r = await newTicket(env, c.from, "q", t.text, "");
        if (c.message) await tg(env, "editMessageReplyMarkup", { chat_id: c.message.chat.id, message_id: c.message.message_id, reply_markup: { inline_keyboard: [] } });
        await tg(env, "sendMessage", { chat_id: c.from.id, text: ab(r.error || "✅ Savolingiz adminga yuborildi. Javob shu yerga keladi.") });
      }
    }
    if (c.data === "remind_off") {
      await store(env).setPrefs(c.from.id, { remind: false });
      await tg(env, "sendMessage", { chat_id: c.from.id, text: ab("🔕 Kunlik eslatma o'chirildi. Ilovadagi Profil bo'limida qayta yoqishingiz mumkin.") });
    }
    if (c.data === "promo") {
      const P = await promo(env);
      if (P.on) await tg(env, "sendMessage", { chat_id: c.from.id, text: ab(`🎁 Birinchi ${P.limit} kishiga Premium bepul! Qolgan joylar: ${P.left}.\n\n1) Kanalimizga a'zo bo'ling\n2) "Tekshirish" tugmasini bosing`),
        reply_markup: { inline_keyboard: [[{ text: ab("📢 Kanalga a'zo bo'lish"), url: chanUrl(P.channel) }], [{ text: ab("✅ Tekshirish"), callback_data: "promo_check" }]] } });
    }
    if (c.data === "promo_check") {
      const r = await tryPromo(env, c.from.id);
      await tg(env, "sendMessage", { chat_id: c.from.id, text: ab(r.msg), ...(r.ok ? { reply_markup: { inline_keyboard: [[{ text: "🚗 Avtodrom va test", web_app: { url: origin + "/" } }]] } } : {}) });
    }
    return new Response("ok");
  }
  const m = up.message;
  if (!m || !m.from) return new Response("ok");
  if (m.successful_payment) {
    const sp = m.successful_payment;
    if (sp.currency !== "XTR" || sp.invoice_payload !== `full:${m.from.id}`) { console.error("shubhali to'lov", JSON.stringify(sp)); return new Response("ok"); }
    const u = await store(env).setPaid(m.from.id, sp.telegram_payment_charge_id, sp.total_amount || 0);
    await store(env).botEv(m.from.id, "paid", String(sp.total_amount || 0));
    const thanks = (await payMode(env)) === "optional" ? "🎉 Katta rahmat! Qo'llab-quvvatlaganingiz uchun minnatdormiz." : "🎉 Rahmat! To'liq versiya ochildi.";
    await tg(env, "sendMessage", { chat_id: m.chat.id, text: ab(thanks), reply_markup: await menu(env, origin, u) });
    // adminlarga xabar
    for (const a of String(env.ADMIN_IDS || "").split(/[\s,]+/).filter(Boolean))
      await tg(env, "sendMessage", { chat_id: a, text: `💰 Yangi to'lov: ${sp.total_amount} ⭐ — ${m.from.first_name || ""} (${m.from.id})` });
    return new Response("ok");
  }
  const text = (m.text || "").trim(), cmd = text.split(/[\s@]/)[0];
  // analitika: buyruq nomi yoki "text"/"media" — xabar matni saqlanmaydi
  if (cmd !== "/start") await store(env).botEv(m.from.id, cmd === "/buy" ? "buy_click" : "msg", cmd === "/buy" ? "bot" : cmd.startsWith("/") ? cmd.slice(0, 20) : m.text ? "text" : "media");
  else await store(env).setBlocked(m.from.id, false, "start");
  if (cmd === "/start") {
    const arg = text.split(/\s+/)[1] || "", refId = /^ref_\d+$/.test(arg) ? parseInt(arg.slice(4), 10) : 0;
    if (refId) {
      const r = await store(env).registerRef(m.from.id, m.from.first_name || "", m.from.username || "", refId);
      if (r) {
        await tg(env, "sendMessage", { chat_id: m.chat.id, text: ab("🎁 Do'stingiz taklifi bilan keldingiz — sizga 3 kunlik Premium sovg'a!") });
        if (r.rewarded) await tg(env, "sendMessage", { chat_id: r.refId, text: ab(`🎉 ${m.from.first_name || "Do'stingiz"} taklifingiz bilan qo'shildi! Sizga +3 kun Premium.`) });
      }
    }
    const u = await store(env).getUser(m.from.id, m.from.first_name || "", m.from.username || "");
    // analitika: qayerdan keldi (t.me/bot?start=PARAM) — ref_123 → "ref", boshqa parametr o'zi, bo'sh — "direct"
    await store(env).botEv(m.from.id, "start", refId ? "ref" : arg ? arg.replace(/[^\w-]/g, "").slice(0, 32) : "direct");
    const status =(await payMode(env)) === "optional" ? "✅ Barcha bo'limlar bepul ochiq." : u.paid ? "✅ To'liq versiya ochilgan." :
      `Bepul: ${QUESTIONS.length} ta avtotest savoli, darslar, biletlar, nazariy imtihon mashqi, avtodrom va 3 ta 3D vaziyat.\nTo'liq versiya: barcha 3D vaziyatlar.`;
    await tg(env, "sendMessage", { chat_id: m.chat.id, reply_markup: await menu(env, origin, u),
      text: `Assalomu alaykum, ${m.from.first_name || ""}! 👋\n` + ab(`🚦 Yo'l qoidasi — biz bilan osonroq!\n\n` +
        `Prava imtihoniga tayyorlaning: avtodromda mashina haydang va testlarni yeching.\n\n${status}`) });
  } else if (cmd === "/buy") {
    await tg(env, "sendInvoice", { chat_id: m.chat.id, ...(await invoice(env, m.from.id)) });
  } else if (cmd === "/paysupport") {
    await tg(env, "sendMessage", { chat_id: m.chat.id, text: ab("To'lov bo'yicha savollar bo'lsa, shu yerga yozing — javob beramiz.") });
  } else if (cmd === "/myid") {
    await tg(env, "sendMessage", { chat_id: m.chat.id, text: `Sizning Telegram ID: ${m.from.id}` });
  } else if (cmd === "/hamkorlik") {
    await store(env).setPending(m.from.id, "biz");
    await tg(env, "sendMessage", { chat_id: m.chat.id, text: await bizText(env) });
  } else if (cmd === "/savol" || cmd === "/yordam") {
    await store(env).setPending(m.from.id, "q");
    await tg(env, "sendMessage", { chat_id: m.chat.id, text: ab("💬 Savolingizni bitta xabarda yozing — darhol javob beramiz.") });
  } else if (cmd === "/admin") {
    if (isAdmin(env, m.from.id)) await tg(env, "sendMessage", { chat_id: m.chat.id, text: "🛠 Admin panel", reply_markup: { inline_keyboard: [[{ text: "🛠 Admin panelni ochish", web_app: { url: origin + "/#admin" } }]] } });
    else await tg(env, "sendMessage", { chat_id: m.chat.id, text: `Siz admin emassiz. ID: ${m.from.id}` });
  } else if (!cmd.startsWith("/")) {
    const body = (m.text || m.caption || "").trim();
    // admin: murojaat xabariga "Reply" qilsa — javob foydalanuvchiga
    if (isAdmin(env, m.from.id) && m.reply_to_message) {
      const t = await store(env).ticketByMsg(m.chat.id, m.reply_to_message.message_id);
      if (!t) return new Response("ok");
      if (!body) { await tg(env, "sendMessage", { chat_id: m.chat.id, text: "Javobni matn ko'rinishida yozing." }); return new Response("ok"); }
      const r = await sendAnswer(env, t, body);
      await tg(env, "sendMessage", { chat_id: m.chat.id, reply_to_message_id: m.message_id, text: r.ok ? `✅ Javob yuborildi (#${t.id})` : `❌ Yuborilmadi: ${r.description || ""}` });
      return new Response("ok");
    }
    if (isAdmin(env, m.from.id)) return new Response("ok");
    if (!body) { await tg(env, "sendMessage", { chat_id: m.chat.id, text: ab("Iltimos, savolingizni matn ko'rinishida yozing.") }); return new Response("ok"); }
    const kind = (await store(env).takePending(m.from.id)) === "biz" ? "biz" : "q";
    // savollarga AI avtomatik javob beradi (hamkorlik takliflari — adminga)
    if (kind === "q" && env.AI && env.AI_OFF !== "1" && await aiReply(env, m, body)) return new Response("ok");
    const r = await newTicket(env, m.from, kind, body, "");
    await tg(env, "sendMessage", { chat_id: m.chat.id, reply_to_message_id: m.message_id,
      text: ab(r.error || (kind === "biz" ? "✅ Taklifingiz qabul qilindi. Tez orada siz bilan bog'lanamiz." : "✅ Savolingiz qabul qilindi. Javob shu yerga keladi.")) });
  }
  return new Response("ok");
}

// Bir marta ochiladi: webhook, menyu tugmasi va buyruqlarni o'rnatadi
async function setup(env, origin) {
  const res = {};
  // Begona odam /setup ni ochsa ham zarar yo'q: hammasi shu Worker manziliga o'rnatiladi, kutilayotgan xabarlar o'chirilmaydi
  res.webhook = await tg(env, "setWebhook", { url: origin + "/tg", secret_token: await webhookSecret(env),
    allowed_updates: ["message", "callback_query", "pre_checkout_query", "my_chat_member"], drop_pending_updates: false, max_connections: 40 });
  res.menu = await tg(env, "setChatMenuButton", { menu_button: { type: "web_app", text: ab("Ochish"), web_app: { url: origin + "/" } } });
  res.commands = await tg(env, "setMyCommands", { commands: [
    { command: "start", description: ab("Boshlash") }, { command: "buy", description: ab("To'liq versiyani ochish") },
    { command: "savol", description: ab("Savol yuborish") }, { command: "hamkorlik", description: ab("Hamkorlik va reklama") },
    { command: "paysupport", description: ab("To'lov bo'yicha yordam") }] });
  const me = await tg(env, "getMe", {});
  await store(env).setSetting("origin", origin); if (me.ok) await store(env).setSetting("bot_username", me.result.username);
  const ok = res.webhook.ok && res.menu.ok && res.commands.ok;
  const body = ok
    ? `✅ Tayyor! Bot ulandi: @${me.result?.username}\nMini App: ${origin}/\n\nTelegram'da botga /start yozing.`
    : `❌ Xato:\n${Object.entries(res).filter(([, v]) => !v.ok).map(([k, v]) => `${k}: ${v.description}`).join("\n")}`;
  return text(body, ok ? 200 : 500);
}

// ---------- ADMIN API ----------
async function adminApi(req, env, url, admin) {
  const s = store(env), p = url.pathname.slice("/api/admin/".length), body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
  const log = (action, target, info) => s.log(admin.id, action, target, info);
  if (p === "stats") return json({ ...(await s.stats()), price: await price(env), paymode: await payMode(env), promo: await promo(env), questions: QUESTIONS.length,
    owner: (await s.getSetting("owner")) || "", contact: (await s.getSetting("contact")) || "",
    biz_text: (await s.getSetting("biz_text")) || "" });
  if (p === "audit") return json(await s.auditList());
  if (p === "analytics") return json(await s.analytics(parseInt(url.searchParams.get("d"), 10) === 30 ? 30 : 7));
  if (p === "paymode" && req.method === "POST") {
    const m = body.mode === "optional" ? "optional" : "required";
    await s.setSetting("paymode", m); await log("paymode", null, m); return json({ ok: true, paymode: m });
  }
  if (p === "promo" && req.method === "POST") {
    const ch = String(body.channel || "").trim();
    if (ch && !/^@[A-Za-z0-9_]{5,32}$/.test(ch)) return json({ error: "Kanal @username ko'rinishida bo'lsin (masalan @yolqoidasi_uz)" }, 400);
    const lim = parseInt(body.limit, 10); if (!(lim >= 1 && lim <= 1000000)) return json({ error: "Limit 1 dan katta bo'lsin" }, 400);
    await s.setSetting("promo_channel", ch); await s.setSetting("promo_limit", lim); await s.setSetting("promo_on", body.on && ch ? "1" : "0");
    let check = null;
    if (body.on && ch) { const r = await tg(env, "getChatMember", { chat_id: ch, user_id: admin.id }); check = r.ok ? "ok" : (r.description || "xato"); }
    await log("promo", null, `${body.on ? "on" : "off"} ${ch} ${lim}`); return json({ ok: true, check, promo: await promo(env) });
  }
  if (p === "question" && req.method === "GET") {
    const id = String(url.searchParams.get("id") || ""), orig = QBYID.get(id); if (!orig) return json({ error: "Bunday ID li savol yo'q" }, 404);
    return json({ orig, edit: (await s.qEdits())[id] || null });
  }
  if (p === "question" && req.method === "POST") {
    const id = String(body.id || ""); if (!QBYID.has(id)) return json({ error: "Bunday ID li savol yo'q" }, 404);
    if (body.reset) { await s.setQEdit(id, null, admin.id); await log("qreset", null, id); return json({ ok: true }); }
    const o = Array.isArray(body.o) ? body.o.map(x => String(x).trim()).filter(Boolean).slice(0, 6) : [], a = parseInt(body.a, 10), q = String(body.q || "").trim(), e = String(body.e || "").trim();
    if (q.length < 5 || o.length < 2 || !(a >= 0 && a < o.length)) return json({ error: "Savol, kamida 2 ta javob va to'g'ri javob raqami kerak" }, 400);
    await s.setQEdit(id, { q: q.slice(0, 1000), o: o.map(x => x.slice(0, 300)), a, e: e.slice(0, 2000) }, admin.id); await log("qedit", null, id);
    return json({ ok: true });
  }
  if (p === "tickets") return json(await s.tickets(url.searchParams.get("f") === "open" ? "open" : "all"));
  if (p === "reply" && req.method === "POST") {
    const t = await s.ticket(parseInt(body.id, 10)), a = String(body.text || "").trim();
    if (!t || !a) return json({ error: "Murojaat yoki matn topilmadi" }, 400);
    const r = await sendAnswer(env, t, a.slice(0, 3000)); if (!r.ok) return json({ error: r.description || "Yuborilmadi" }, 502);
    await log("reply", t.user_id, `#${t.id}`); return json({ ok: true });
  }
  if (p === "biztext" && req.method === "POST") { await s.setSetting("biz_text", String(body.text || "").trim().slice(0, 3500)); await log("biztext", null, ""); return json({ ok: true }); }
  if (p === "legal" && req.method === "POST") {
    await s.setSetting("owner", String(body.owner || "").trim().slice(0, 200)); await s.setSetting("contact", String(body.contact || "").trim().slice(0, 200));
    await log("legal", null, String(body.owner || "").slice(0, 60)); return json({ ok: true });
  }
  if (p === "ban" && req.method === "POST") {
    const id = parseInt(body.id, 10); if (!id) return json({ error: "ID noto'g'ri" }, 400);
    if (isAdmin(env, id)) return json({ error: "Adminni bloklab bo'lmaydi" }, 400);
    const r = await s.ban(id, !!body.on); await log(body.on ? "ban" : "unban", id); return json(r);
  }
  if (p === "users") return json(await s.users((url.searchParams.get("q") || "").slice(0, 60), Math.max(0, Math.min(1e6, parseInt(url.searchParams.get("o") || "0", 10) || 0)), String(url.searchParams.get("f") || "").slice(0, 10)));
  if (p === "grant" && req.method === "POST") {
    const id = parseInt(body.id, 10); if (!id) return json({ error: "ID noto'g'ri" }, 400);
    const r = await s.grant(id, !!body.on); await log(body.on ? "gift" : "ungift", id);
    if (body.notify && body.on) await tg(env, "sendMessage", { chat_id: id, text: ab("🎁 Sizga to'liq versiya sovg'a qilindi! Ilovani oching.") });
    return json(r);
  }
  if (p === "refund" && req.method === "POST") {
    const id = parseInt(body.id, 10), c = await s.chargeOf(id);
    if (!c || !c.charge_id) return json({ error: "Bu foydalanuvchida Stars to'lovi yo'q" }, 400);
    const r = await tg(env, "refundStarPayment", { user_id: id, telegram_payment_charge_id: c.charge_id });
    if (!r.ok) return json({ error: r.description || "Telegram xatosi" }, 502);
    await s.markRefunded(id, c.charge_id); await log("refund", id, `${c.paid_amount || 0} ⭐`); return json({ ok: true });
  }
  if (p === "price" && req.method === "POST") {
    const v = parseInt(body.price, 10); if (!(v >= 1 && v <= 10000)) return json({ error: "Narx 1–10000 Stars oralig'ida bo'lsin" }, 400);
    await s.setSetting("price", v); await log("price", null, v); return json({ ok: true, price: v });
  }
  if (p === "broadcast" && req.method === "POST") {
    const t = String(body.text || "").trim(); if (!t || t.length > 3500) return json({ error: "Matn 1–3500 belgi bo'lsin" }, 400);
    const r = await s.startBroadcast(t); if (r.ok) await log("broadcast", null, t.slice(0, 80)); return json(r);
  }
  if (p === "message" && req.method === "POST") {
    const id = parseInt(body.id, 10), t = String(body.text || "").trim(); if (!id || !t || t.length > 4000) return json({ error: "ID va matn (4000 belgigacha) kerak" }, 400);
    const r = await tg(env, "sendMessage", { chat_id: id, text: t }); if (r.ok) await log("message", id, t.slice(0, 80));
    return r.ok ? json({ ok: true }) : json({ error: r.description }, 502);
  }
  return new Response("not found", { status: 404 });
}

export default {
  // har kuni 15:00 UTC = 20:00 Toshkent — kunlik eslatma (wrangler.toml [triggers])
  async scheduled(event, env, ctx) { ctx.waitUntil(store(env).startRemind()); },
  async fetch(req, env) {
    try { return await route(req, env); }
    catch (e) { console.error("xato", e && e.stack || String(e)); return text("Server xatosi", 500); }   // ichki tafsilotlar tashqariga chiqmaydi
  },
};

async function route(req, env) {
    const url = new URL(req.url), origin = url.origin;
    if (!env.BOT_TOKEN && env.DEV !== "1")
      return text("BOT_TOKEN qo'shilmagan: Cloudflare → Worker → Settings → Variables and Secrets → Add → Secret, nomi BOT_TOKEN.", 500);

    if (url.pathname === "/setup") {
      if (!(await store(env).hit("setup", 5, 600))) return text("Juda ko'p urinish. 10 daqiqadan keyin qayta oching.", 429);
      return setup(env, origin);
    }
    if (url.pathname === "/tg") {
      if (req.method !== "POST") return text("method", 405);
      if (!safeEqual(req.headers.get("X-Telegram-Bot-Api-Secret-Token") || "", await webhookSecret(env))) return text("forbidden", 403);
      return onUpdate(env, origin, await req.json());
    }
    // churn analitikasi: Mini App hodisalari partiyasi. navigator.sendBeacon sarlavha qo'sha olmaydi — initData tanada ("i") ham kelishi mumkin
    if (url.pathname === "/api/ev") {
      if (req.method !== "POST") return text("method", 405);
      const raw = await req.text(); if (raw.length > 8000) return json({ error: "katta" }, 413);
      let d; try { d = JSON.parse(raw); } catch (e) { return json({ error: "json" }, 400); }
      const user = await auth(req, env, typeof d.i === "string" ? d.i : "");
      if (!user) return json({ error: "initData noto'g'ri" }, 401);
      const s = store(env);
      if (!(await s.hit("ev:" + user.id, 30, 60))) return json({ error: "Juda ko'p" }, 429);
      if (await s.isBanned(user.id)) return json({ error: "Hisobingiz bloklangan" }, 403);
      return json({ ok: true, n: await s.track(user.id, user.first_name || "", user.username || "", d.e) });
    }
    if (url.pathname.startsWith("/api/")) {
      const user = await auth(req, env);
      if (!user) return json({ error: "initData noto'g'ri" }, 401);
      const s = store(env);
      if (!(await s.hit("api:" + user.id, 120, 60))) return json({ error: "Juda ko'p so'rov. Bir daqiqadan keyin urinib ko'ring." }, 429);
      if (url.pathname.startsWith("/api/admin/")) return isAdmin(env, user.id) ? adminApi(req, env, url, user) : json({ error: "forbidden" }, 403);
      const u = await s.getUser(user.id, user.first_name || "", user.username || "");
      if (u.banned) return json({ error: "Hisobingiz bloklangan" }, 403);
      const mode = await payMode(env), access = u.paid || mode === "optional" || u.prem_until > now();
      if (url.pathname === "/api/me") { const P = await promo(env);
        let bot = await s.getSetting("bot_username");
        if (!bot && !env.DEV) { const me = await tg(env, "getMe", {}); if (me.ok) { bot = me.result.username; await s.setSetting("bot_username", bot); } }
        if (!(await s.getSetting("origin"))) await s.setSetting("origin", origin);
        return json({ ...u, ...(await s.game(user.id)), paid: access, bot: bot || null, ref_link: bot ? `https://t.me/${bot}?start=ref_${user.id}` : null, donor: u.paid, paymode: mode, admin: isAdmin(env, user.id), price: await price(env),
          promo: P.on && P.left > 0 ? { channel: P.channel, url: chanUrl(P.channel), left: P.left, limit: P.limit } : null }); }
      if (url.pathname === "/api/promo" && req.method === "POST") {
        if (!(await s.hit("promo:" + user.id, 6, 60))) return json({ ok: false, msg: "Biroz kuting va qayta urinib ko'ring." }, 429);
        return json(await tryPromo(env, user.id));
      }
      if (url.pathname === "/api/questions")
        return json({ paid: access, total: QUESTIONS.length, free: QUESTIONS.length, questions: await withEdits(env, QUESTIONS), course: COURSE, tickets: TICKETS });
      if (url.pathname === "/api/prefs" && req.method === "POST") {
        const d = await req.json().catch(() => ({})), p = {};
        if ("remind" in d) p.remind = !!d.remind;
        if ("exam_date" in d) { const v = String(d.exam_date || ""); if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return json({ error: "Sana noto'g'ri" }, 400); p.exam_date = v || null; }
        if (d.consent) p.consent = true;
        return json(await s.setPrefs(user.id, p));
      }
      if (url.pathname === "/api/delete" && req.method === "POST") {
        if (isAdmin(env, user.id)) return json({ error: "Admin profilini o'chirib bo'lmaydi" }, 400);
        return json(await s.deleteUser(user.id));
      }
      if (url.pathname === "/api/biz") return json({ text: await bizText(env) });
      if (url.pathname === "/api/contact" && req.method === "POST") {
        const d = await req.json().catch(() => ({})), t = String(d.text || "").trim();
        if (t.length < 3) return json({ error: "Xabar juda qisqa" }, 400);
        const kind = d.kind === "biz" ? "biz" : d.kind === "err" ? "err" : "q";
        const r = await newTicket(env, { id: user.id, first_name: user.first_name, username: user.username }, kind, t.slice(0, 3000), kind === "err" ? String(d.qid || "").slice(0, 20) : String(d.contact || ""));
        return r.error ? json(r, 429) : json(r);
      }
      if (url.pathname === "/api/legal") return json({ owner: (await s.getSetting("owner")) || "", contact: (await s.getSetting("contact")) || "" });
      if (url.pathname === "/api/game") return json(await s.game(user.id));
      if (url.pathname === "/api/rating") return json(await s.rating(user.id));
      if (url.pathname === "/api/lesson" && req.method === "POST") {
        if (!(await s.hit("lesson:" + user.id, 20, 60))) return json({ error: "Juda tez. Biroz kuting." }, 429);
        const d = await req.json().catch(() => ({})), L = LESSONS.get(String(d.key || ""));
        if (!L) return json({ error: "Dars topilmadi" }, 400);
        if (!L.free && !access) return json({ error: "Bu dars to'liq versiyada" }, 403);
        const total = L.ids.length, correct = Math.max(0, Math.min(total, parseInt(d.correct, 10) || 0));
        return json(await s.saveLesson(user.id, L.key, correct, total));
      }
      if (url.pathname === "/api/result" && req.method === "POST") {
        const d = await req.json().catch(() => ({}));
        // natijalar chegarasi: test 0–20 ball, avtodrom 30 soniya – 15 daqiqa
        const kind = d.kind === "drive" ? "drive" : d.kind === "test" ? "test" : null;
        if (!kind) return json({ error: "kind" }, 400);
        const score = Math.max(0, Math.min(20, parseInt(d.score, 10) || 0)), time = parseInt(d.time, 10) || 0;
        const passed = !!d.passed && (kind === "drive" ? time >= 30 && time <= 900 : score >= 18);
        const r = await s.saveResult(user.id, kind, score, passed, time);
        return json({ ...r, paid: access, donor: r.paid, paymode: mode, admin: isAdmin(env, user.id) });
      }
      if (url.pathname === "/api/invoice" && req.method === "POST") {
        if (!(await s.hit("inv:" + user.id, 10, 600))) return json({ error: "Juda ko'p urinish" }, 429);
        const r = await tg(env, "createInvoiceLink", await invoice(env, user.id));
        return r.ok ? json({ link: r.result }) : json({ error: r.description }, 502);
      }
      return json({ error: "not found" }, 404);
    }
    const res = await env.ASSETS.fetch(req), h = new Headers(res.headers);
    for (const [k, v] of Object.entries(SEC)) h.set(k, v);
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}
