import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { adapt, answered, blankMatch, gradeDetail, hasProgress, scorePaper } from "../src/model.js";
import { questionKey, remap } from "../src/progress.js";

const bank = (name) => JSON.parse(readFileSync("public/data/" + name + ".json"));
const sets = [...adapt(bank("exams"), bank("pintia")), ...[...bank("courses"), ...bank("papers")].flatMap((c) => c.sets)];
const leaked = new Set([
  "2100121644972277760",
  "2101572333522403330",
  "2114299092355112966",
  "2116898938595196937",
  "2127305028480307209",
  "2129830851609284613",
  "2131932837775724549",
  "2131932837775724554",
  "2131932837775724555",
  "2134593375039508486",
  "2134593375039508496",
  "2121791893657911338",
]);

function sample(q) {
  const text = q.html.replace(/<[^>]*>|&nbsp;|\s/g, "");
  return leaked.has(q.id) || /这是一个.{0,12}样例|样例[。.]答案为/.test(text);
}

test("bb9b902: no original or reformatted PTA placeholders in any published set", () => {
  for (const s of sets) {
    assert.equal(new Set(s.questions.map(questionKey)).size, s.questions.length, s.id);
    for (const q of s.questions) assert.ok(!sample(q), s.id + " " + questionKey(q));
  }
  for (const id of leaked) assert.ok(sample({ id, html: "" }));
  for (const type of ["判断题", "单选题", "多选题"])
    for (const separator of [" ", "\n", "&nbsp;", "<br>", "<b></b>"])
      assert.ok(sample({ html: [...("这是一个" + type + "的样例。答案为C")].join(separator) }));
});

function* arrangements(ids) {
  yield [];
  for (const first of ids)
    for (const rest of arrangements(ids.filter((x) => x !== first))) yield [first, ...rest];
}

test("all insertions, deletions and permutations of up to four unique IDs preserve identity", () => {
  const layouts = [...arrangements(["a", "b", "c", "d"])];
  for (const from of layouts) {
    const record = { draft: {}, checked: {}, notes: {}, submissions: [], index: 1 };
    from.forEach((id, i) => {
      record.draft[i] = record.notes[i] = id;
      record.checked[i] = true;
      record.submissions.push({ item: i, id });
    });
    for (const to of layouts) {
      const moved = remap(record, to, from);
      for (const [i, id] of to.entries()) {
        assert.equal(moved.draft[i], from.includes(id) ? id : undefined);
        assert.equal(moved.notes[i], moved.draft[i]);
        assert.equal(moved.checked[i], from.includes(id) || undefined);
      }
      assert.equal(moved.index, Math.max(0, to.indexOf(from[1])));
      assert.deepEqual(
        moved.submissions.map((s) => to[s.item]),
        from.filter((id) => to.includes(id)),
      );
    }
  }
});

test("all correctness masks through 8 blanks: bounded, monotone, complete, self-assessment neutral", () => {
  for (let n = 1; n <= 8; n++) {
    const answer = Array(n).fill("x");
    for (const score of [0, 1, 3, 10]) {
      const q = { type: "fill", answer, score };
      for (let m = 0; m < 2 ** n; m++) {
        const v = answer.map((x, i) => (m & (1 << i) ? x : ""));
        const d = gradeDetail(q, v);
        assert.equal(answered(v), m === 2 ** n - 1);
        assert.equal(hasProgress(v), !!m);
        assert.equal(d.result, answered(v));
        assert.equal(d.partial, !!m && !answered(v));
        assert.ok(d.got >= 0 && d.got <= score);
        assert.equal(d.got, Math.round((10 * score * v.filter(Boolean).length) / n) / 10);
        for (let i = 0; i < n; i++) assert.ok(gradeDetail(q, v.with(i, "x")).got >= d.got);
        assert.deepEqual(scorePaper([q, { ...q, ungraded: true }], [v, v]), scorePaper([q], [v]));
      }
    }
  }
});

test("every public paper reaches exactly its auto-gradable maximum", () => {
  for (const { id, questions } of sets) {
    const values = questions.map((q) =>
      q.type === "fill" ? q.answer.map((a) => (Array.isArray(a) ? a[0] : a)) : q.answer,
    );
    const d = scorePaper(questions, values);
    assert.equal(d.got, d.max, id);
    assert.equal(d.correct, d.auto, id);
    assert.equal(scorePaper(questions, []).got, 0, id);
  }
});

test("C++ operator boundaries and quoted whitespace survive normalization", () => {
  for (const op of ["+", "-"])
    for (const pad of [" ", "  ", "\t", "\n"]) {
      assert.ok(blankMatch("a" + op + "b", "a" + pad + op + pad + "b"));
      assert.ok(!blankMatch("a" + op + op + pad + op + "b", "a" + op + pad + op + op + "b"));
      assert.ok(!blankMatch('"a' + pad + op + 'b"', '"a' + op + 'b"'));
    }
});

test("invalid weights cannot inflate credit or break monotonicity", () => {
  for (const a of [-1, 0, 1, 2, 3, Infinity, undefined]) {
    for (const b of [-1, 0, 1, 2, 3, Infinity, undefined]) {
      const q = {
        type: "fill",
        score: 2,
        answer: ["a", "b"],
        blanks: [{ score: a }, { score: b }],
      };
      const scores = [
        ["", ""],
        ["a", ""],
        ["", "b"],
        ["a", "b"],
      ].map((v) => gradeDetail(q, v).got);
      assert.equal(scores[0], 0);
      assert.equal(scores[3], 2);
      assert.equal(scores[1] + scores[2], 2);
      assert.ok(scores.every((x) => x >= 0 && x <= 2));
    }
  }
});
