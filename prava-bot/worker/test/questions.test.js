import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { buildTickets } from '../src/tickets.js';
import { buildCourse } from '../src/course.js';

const questions = JSON.parse(readFileSync(new URL('../../questions.json', import.meta.url), 'utf8'));
const ids = questions.map(q => String(q.id));

test('every question has a unique ID, valid answer, explanation and source', () => {
  assert.equal(new Set(ids).size, questions.length);
  for (const q of questions) {
    assert.ok(q.q?.trim() && q.t?.trim(), String(q.id));
    assert.ok(Array.isArray(q.o) && q.o.length >= 2, String(q.id));
    assert.ok(q.o.every(o => typeof o === 'string' && o.trim()), String(q.id));
    assert.ok(Number.isInteger(q.a) && q.a >= 0 && q.a < q.o.length, String(q.id));
    assert.ok(q.e?.trim() && q.src?.trim(), String(q.id));
  }
});

test('all referenced question images exist', () => {
  for (const q of questions.filter(q => q.img)) {
    assert.ok(existsSync(new URL('../../webapp/' + q.img, import.meta.url)), `${q.id}: ${q.img}`);
  }
});

test('all tickets contain 20 unique valid questions, with complete coverage', () => {
  const tickets = buildTickets(questions);
  const known = new Set(ids);
  assert.deepEqual(buildTickets(questions), tickets);
  for (const ticket of tickets) {
    assert.equal(ticket.length, 20);
    assert.equal(new Set(ticket).size, 20);
    assert.ok(ticket.every(id => known.has(id)));
  }
  assert.deepEqual(new Set(tickets.flat()), known);
});

test('previous ticket contents and numbering remain unchanged', () => {
  const legacy = ids.filter(id => !id.startsWith('R-'));
  const n = Math.floor(legacy.length / 20);
  const old = Array.from({length: n}, (_, k) => legacy.slice(Math.round(k * legacy.length / n), Math.round((k + 1) * legacy.length / n)).slice(0, 20));
  assert.deepEqual(buildTickets(questions).slice(0, n), old);
});

test('course covers every question exactly once', () => {
  const courseIds = buildCourse(questions).flatMap(unit => unit.lessons.flatMap(l => l.ids));
  assert.equal(courseIds.length, questions.length);
  assert.deepEqual(new Set(courseIds), new Set(ids));
});
