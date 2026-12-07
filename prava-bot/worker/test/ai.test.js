import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { related, aiAnswer } from "../src/ai.js";

const QS = JSON.parse(fs.readFileSync(new URL("../../webapp/avtotest/questions.json", import.meta.url))).flat();

test("related: mavzuga mos avtotest savollarini topadi", () => {
  const r = related(QS, "Temir yo'l kesishmasida qayerda to'xtash kerak?");
  assert.ok(r.length > 0);
  assert.ok(r.some(q => /temir yo'l/i.test(q.q + " " + (q.t || ""))), r.map(q => q.q).join(" | "));
  const r2 = related(QS, "Chorrahada tramvay bilan kim birinchi o'tadi");
  assert.ok(r2.some(q => /chorraha/i.test(q.q)));
});

test("related: yangi alifbo (Ö, Ğ) bilan yozilgan savol ham ishlaydi", () => {
  const r = related(QS, "temir yöl kesişmasi");
  assert.ok(r.some(q => /temir yo'l/i.test(q.q + " " + (q.t || ""))));
});

test("aiAnswer: kontekst bilan modelga yuboradi va fikrlash qismini olib tashlaydi", async () => {
  let got;
  const env = { AI: { run: async (model, inp) => { got = { model, inp }; return { response: "<think>hmm</think>**Javob:** 2 m oldin to'xtang." }; } } };
  const a = await aiAnswer(env, QS, "temir yo'lda qayerda to'xtash kerak", [{ q: "salom", a: "Salom!" }]);
  assert.equal(a, "Javob: 2 m oldin to'xtang.");
  assert.match(got.inp.messages[0].content, /Bazadagi savollar/);
  assert.equal(got.inp.messages.at(-1).role, "user");
  assert.equal(got.inp.messages.length, 4);
});

test("aiAnswer: AI ulanmagan bo'lsa null", async () => {
  assert.equal(await aiAnswer({}, QS, "savol"), null);
});
