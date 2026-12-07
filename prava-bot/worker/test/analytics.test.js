import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import * as An from '../src/analytics.js';

const DAY = 86400;
const T = 1_780_000_000;   // "hozir"

// Durable Object'dagi ctx.storage.sql.exec ga o'xshash adapter
function makeSql() {
  const db = new DatabaseSync(':memory:');
  const sql = {
    exec(q, ...args) {
      const rows = db.prepare(q).all(...args).map(r => ({ ...r }));
      return { toArray: () => rows, [Symbol.iterator]: () => rows[Symbol.iterator]() };
    },
  };
  sql.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, username TEXT, paid INTEGER DEFAULT 0, paid_at INTEGER, gift INTEGER DEFAULT 0,
    created_at INTEGER, last_seen INTEGER, blocked INTEGER DEFAULT 0, banned INTEGER DEFAULT 0, consent_at INTEGER)`);
  An.initEvents(sql);
  An.initEvents(sql);   // ikkinchi marta ham xatosiz (deploy'dan keyin har safar ishga tushadi)
  return sql;
}
const addUser = (sql, id, created, extra = {}) => {
  sql.exec('INSERT INTO users (id, name, created_at, last_seen) VALUES (?, ?, ?, ?)', id, 'U' + id, created, created);
  for (const [k, v] of Object.entries(extra)) sql.exec(`UPDATE users SET ${k} = ? WHERE id = ?`, v, id);
};
const ev = (sql, uid, ts, list) => An.insertEvents(sql, uid, list.map(([e, p = '']) => ({ ev: e, p, ts })));

test('sanitize keeps only known client events, trims params and fixes bad timestamps', () => {
  const out = An.sanitize([
    ['open', 'insta', T * 1000],
    ['paid', '', T * 1000],                          // faqat server yozadi
    ['tab', '<script>learn</script>', (T - 10) * 1000],
    ['screen', 'x'.repeat(100), 0],                  // noto'g'ri vaqt → server vaqti
    'junk', ['nope'],
  ], T);
  assert.deepEqual(out.map(e => e.ev), ['open', 'tab', 'screen']);
  assert.equal(out[1].p, 'scriptlearn/script');
  assert.equal(out[1].ts, T - 10);
  assert.equal(out[2].p.length, 40);
  assert.equal(out[2].ts, T);
  assert.equal(An.sanitize(Array(100).fill(['open', '', T * 1000]), T).length, An.MAX_BATCH);
  assert.deepEqual(An.sanitize('x', T), []);
});

test('insertEvents remembers the last real step (not leave/resume)', () => {
  const sql = makeSql();
  addUser(sql, 1, T - DAY);
  ev(sql, 1, T - 100, [['open'], ['tab', 'practice'], ['drive_start', 'full:gentra'], ['drive_fail', 'park'], ['leave', 'drive']]);
  const u = sql.exec('SELECT last_ev, last_ev_at FROM users WHERE id = 1').toArray()[0];
  assert.equal(u.last_ev, 'drive_fail:park');
  assert.equal(u.last_ev_at, T - 100);
  assert.equal(sql.exec('SELECT COUNT(*) n FROM events').toArray()[0].n, 5);
  An.botEvent(sql, 1, 'remind', '', T);          // eslatma — foydalanuvchi harakati emas
  assert.equal(sql.exec('SELECT last_ev FROM users WHERE id = 1').toArray()[0].last_ev, 'drive_fail:park');
  An.botEvent(sql, 1, 'hack', '', T);            // noma'lum hodisa yozilmaydi
  assert.equal(sql.exec("SELECT COUNT(*) n FROM events WHERE ev = 'hack'").toArray()[0].n, 0);
});

test('setBlocked records the block date once and logs bot_block / bot_unblock', () => {
  const sql = makeSql();
  addUser(sql, 1, T - DAY);
  assert.equal(An.setBlocked(sql, 1, true, T, 'kicked'), true);
  assert.equal(An.setBlocked(sql, 1, true, T + 5, 'remind'), false);    // allaqachon bloklangan
  assert.deepEqual({ ...sql.exec('SELECT blocked, blocked_at FROM users WHERE id = 1').toArray()[0] }, { blocked: 1, blocked_at: T });
  assert.equal(An.setBlocked(sql, 99, true, T), false);                 // bazada yo'q
  assert.equal(An.setBlocked(sql, 1, false, T + 9, 'member'), true);
  assert.deepEqual(sql.exec('SELECT ev FROM events ORDER BY id').toArray().map(r => r.ev), ['bot_block', 'bot_unblock']);
});

test('funnel counts new users per step with drop percentages', () => {
  const sql = makeSql();
  for (let id = 1; id <= 10; id++) addUser(sql, id, T - 2 * DAY);
  addUser(sql, 50, T - 40 * DAY);                                       // davrdan tashqarida
  for (let id = 1; id <= 8; id++) ev(sql, id, T - DAY, [['open']]);
  for (let id = 1; id <= 6; id++) sql.exec('UPDATE users SET consent_at = ? WHERE id = ?', T - DAY, id);
  for (let id = 1; id <= 4; id++) ev(sql, id, T - DAY, [['lesson_start', 'k1']]);
  for (let id = 1; id <= 2; id++) ev(sql, id, T - DAY, [['drive_start'], ['drive_pass']]);
  ev(sql, 1, T - DAY, [['buy_click', 'profile']]);
  sql.exec('UPDATE users SET paid_at = ?, src = ? WHERE id = 1', T, 'insta');
  ev(sql, 50, T - DAY, [['open']]);
  const f = An.funnel(sql, 7, T);
  assert.equal(f.total, 10);
  assert.deepEqual(f.steps.map(s => s.n), [10, 8, 6, 4, 2, 2, 1, 1]);
  assert.equal(f.steps[1].drop, 20);
  assert.equal(f.steps[3].pct, 40);
  assert.equal(f.steps[5].drop, 0);
  assert.equal(f.sources[0].n, 9);           // manbasiz
  assert.ok(f.sources.some(s => s.s === 'insta' && s.n === 1));
});

test('dropoff ranks the last step of quiet and blocked users', () => {
  const sql = makeSql();
  for (let id = 1; id <= 5; id++) addUser(sql, id, T - 20 * DAY);
  addUser(sql, 6, T - 8 * DAY);                                         // kuzatuvdan oldingi foydalanuvchi: hodisasi yo'q
  addUser(sql, 7, T - 60 * DAY);                                        // ancha oldin jim bo'lgan — davrga kirmaydi
  ev(sql, 1, T - 5 * DAY, [['tab', 'learn']]);
  ev(sql, 2, T - 6 * DAY, [['tab', 'learn']]);
  ev(sql, 3, T - 4 * DAY, [['drive_fail', 'park']]);
  ev(sql, 4, T - DAY, [['tab', 'learn']]);                              // hali faol
  ev(sql, 5, T - 5 * DAY, [['paywall', 'lesson']]);
  An.setBlocked(sql, 5, true, T - 2 * DAY, 'kicked');
  const d = An.dropoff(sql, 7, T);
  assert.equal(d.quiet.total, 4);                                       // 1, 2, 3 va ma'lumotsiz 6
  assert.equal(d.quiet.unknown, 1);
  assert.deepEqual(d.quiet.top[0], { ev: 'tab:learn', n: 2 });
  assert.deepEqual(d.blocked.top, [{ ev: 'paywall:lesson', n: 1 }]);
  const list = An.blockedList(sql);
  assert.equal(list[0].id, 5);
  assert.equal(list[0].blocked_at, T - 2 * DAY);
});

test('retention groups users by signup week', () => {
  const sql = makeSql();
  addUser(sql, 1, T - 40 * DAY); sql.exec('UPDATE users SET last_ev_at = ? WHERE id = 1', T - 5 * DAY);   // 35 kun qaytgan
  addUser(sql, 2, T - 40 * DAY);                                                                          // qaytmagan
  addUser(sql, 3, T - 2 * DAY); sql.exec('UPDATE users SET last_ev_at = ? WHERE id = 3', T - DAY + 60);    // D1 ha
  const r = An.retention(sql, T);
  const old = r.find(x => x.n === 2), fresh = r.find(x => x.n === 1);
  assert.deepEqual([old.d1, old.d7, old.d30], [50, 50, 50]);
  assert.deepEqual([fresh.d1, fresh.d7, fresh.d30], [100, null, null]);  // 7/30 kun hali o'tmagan
  assert.ok(new Date((fresh.week + 18000) * 1000).getUTCDay() === 1);     // hafta dushanbadan
});

test('prune deletes events older than the retention window', () => {
  const sql = makeSql();
  addUser(sql, 1, T - 200 * DAY);
  ev(sql, 1, T - 100 * DAY, [['open']]);
  ev(sql, 1, T - DAY, [['open']]);
  An.prune(sql, T);
  assert.equal(sql.exec('SELECT COUNT(*) n FROM events').toArray()[0].n, 1);
  const rep = An.report(sql, 30, T);
  assert.equal(rep.days, 30);
  assert.equal(rep.events, 1);
});
