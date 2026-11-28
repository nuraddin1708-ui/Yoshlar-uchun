import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { buildCourse } from '../src/course.js';

const assets = new URL('../../webapp/', import.meta.url);
const tickets = JSON.parse(readFileSync(new URL('avtotest/questions.json', assets), 'utf8'));

test('the imported PDF keeps ticket order, question numbers and answer keys', () => {
  const questions = tickets.flat();
  assert.equal(tickets.length, 139);
  assert.equal(questions.length, 1383);
  assert.equal(new Set(questions.map(q => q.id)).size, questions.length);
  for (const [index, ticket] of tickets.entries()) {
    assert.ok(ticket.length >= 7 && ticket.length <= 10);
    let previous = 0;
    for (const question of ticket) {
      assert.ok(Number.isInteger(question.number) && question.number > previous && question.number <= 10);
      previous = question.number;
      assert.equal(question.id, `CP-${String(index + 1).padStart(3, '0')}-${String(question.number).padStart(2, '0')}`);
      assert.ok(question.q.trim() && question.t.trim());
      assert.ok(question.page >= 2 && question.page <= 369);
      assert.ok(question.o.length >= 2 && question.o.length <= 5);
      assert.ok(question.o.every(answer => answer.trim()));
      assert.ok(Number.isInteger(question.a) && question.a >= 0 && question.a < question.o.length);
      assert.ok(!question.missingImage || !question.img);
    }
  }
  assert.deepEqual(tickets[125].map(q => q.number), [1, 2, 3, 4, 5, 6, 7, 9, 10]);
  assert.deepEqual(tickets[135].map(q => q.number), [2, 3, 4, 5, 6, 7, 8]);
  assert.equal(tickets[94][3].a, 2);
  assert.equal(questions.filter(q => q.missingImage).length, 24);
});

test('every illustrated question refers to an unmodified imported JPEG', () => {
  const illustrated = tickets.flat().filter(q => q.img);
  for (const { img, imageWidth, imageHeight } of illustrated) {
    assert.ok(Number.isInteger(imageWidth) && imageWidth > 0, img);
    assert.ok(Number.isInteger(imageHeight) && imageHeight > 0, img);
  }
  const paths = illustrated.map(q => q.img);
  const unique = new Set(paths);
  assert.equal(paths.length, 903);
  assert.equal(unique.size, 848);
  const names = readdirSync(new URL('avtotest/images/', assets));
  assert.deepEqual(new Set(names.map(name => 'avtotest/images/' + name)), unique);
  for (const path of unique) {
    const match = /^avtotest\/images\/([a-f0-9]{64})\.jpg$/.exec(path);
    assert.ok(match, path);
    const jpg = readFileSync(new URL(path, assets));
    assert.equal(jpg.readUInt16BE(), 0xffd8, path);
    assert.equal(createHash('sha256').update(jpg).digest('hex'), match[1], path);
  }
});

test('the imported questions have topics for practice and analysis', () => {
  const questions = tickets.flat();
  const topics = new Set(questions.map(q => q.t));
  assert.equal(topics.size, 30);
  assert.ok(!topics.has('Avtotest biletlari'));
  const byId = new Map(questions.map(q => [q.id, q.t]));
  assert.equal(byId.get('CP-001-05'), 'Svetofor va tartibga soluvchi ishoralari');
  assert.equal(byId.get('CP-001-09'), 'Birinchi yordam');
  assert.equal(byId.get('CP-095-06'), "To'xtash va to'xtab turish");
});

test('the active course covers the entire imported bank with free lessons', () => {
  const questions = tickets.flat();
  const course = buildCourse(questions, { keyPrefix: 'avtotest-', allFree: true });
  const lessons = course.flatMap(unit => unit.lessons);
  assert.equal(course.length, 8);
  assert.deepEqual(lessons.flatMap(lesson => lesson.ids).sort(), questions.map(q => q.id).sort());
  assert.equal(new Set(lessons.map(lesson => lesson.key)).size, lessons.length);
  assert.ok(lessons.every(lesson => lesson.free && lesson.key.startsWith('avtotest-')));
});
