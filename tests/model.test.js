import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import {
  adapt,
  grade,
  gradeDetail,
  answered,
  hasProgress,
  isCodeType,
  questionCategory,
  types,
} from "../src/model.js";

const read = (path) => JSON.parse(readFileSync(path, "utf8"));

test("多选、填空、部分得分和自评", () => {
  assert.equal(grade({ type: "multi", answer: "AC" }, "A"), false);
  assert.equal(grade({ type: "fill", answer: ["x", "y"] }, [" x", "y"]), true);
  assert.equal(
    grade({ type: "fill", answer: ["a + b", "delete[] p"] }, ["a+b", "delete[] p"]),
    true,
  );
  assert.equal(grade({ type: "prog" }, "a"), null);
  assert.equal(grade({ type: "tf", answer: "F" }), false);
  assert.equal(answered(["x", ""]), false);
  assert.equal(hasProgress(["x", ""]), true);
  const d = gradeDetail(
    { type: "fill", score: 6, answer: ["a", "b"], blanks: [{ score: 3 }, { score: 3 }] },
    ["a", "wrong"],
  );
  assert.equal(d.result, false);
  assert.equal(d.partial, true);
  assert.equal(d.got, 3);
  assert.deepEqual(d.blankResults, [true, false]);
  assert.equal(isCodeType("func"), true);
  assert.equal(isCodeType("prog"), true);
  assert.equal(isCodeType("fill"), false);
  assert.equal(questionCategory({ type: "fill", category: "结果填空题" }), "结果填空题");
});

function validate(sets) {
  assert.equal(new Set(sets.map((s) => s.id)).size, sets.length);
  for (const s of sets) {
    assert.ok(s.id && s.title && s.kind && s.questions.length, s.id);
    for (const q of s.questions) {
      assert.ok(types[q.type] && (q.stem || q.html), `${s.id} ${q.label || ""}`);
      if (q.ungraded) continue;
      if (["mc", "multi"].includes(q.type)) {
        assert.ok(q.options.length >= 2 && q.answer.length, `${s.id} ${q.label}`);
        for (const a of q.answer)
          assert.ok(
            "ABCDEFGHIJKLMNOPQRSTUVWXYZ".slice(0, q.options.length).includes(a),
            `${s.id} ${q.label} bad answer ${a}`,
          );
      }
      if (q.type === "tf") assert.ok(["T", "F"].includes(q.answer), `${s.id} ${q.label}`);
      if (q.type === "fill")
        assert.ok(Array.isArray(q.answer) && q.answer.length, `${s.id} ${q.label}`);
      const sampleAns =
        q.type === "fill"
          ? q.answer.map((a) => (Array.isArray(a) ? a[0] : a))
          : q.answer;
      if (grade(q, sampleAns) !== null)
        assert.equal(grade(q, sampleAns), true, `${s.id} ${q.label}`);
    }
  }
}

test("公开课程结构", () => {
  const courses = readdirSync("banks")
    .filter((path) => path.endsWith(".json"))
    .map((path) => read("banks/" + path));
  assert.equal(new Set(courses.map((c) => c.id)).size, courses.length);
  courses.forEach((c) => validate(c.sets));
});

test("公开静态 ADS 题库与配图", { skip: !existsSync("public/data/exams.json") }, () => {
  const sets = adapt(read("public/data/exams.json"), read("public/data/pintia.json"));
  validate(sets);
  const qs = sets.flatMap((s) => s.questions);
  assert.equal(qs.length, 900);
  for (const q of qs) {
    assert.equal(
      /这是一个.*样例|样例。答案为/.test(q.html || ""),
      false,
      `Dummy sample placeholder leaked: ${q.id}`,
    );
    for (const [, file] of [q.html, ...q.options]
      .join("")
      .matchAll(/src="(assets\/[^"]+)"/g))
      assert.ok(existsSync("public/" + file), file);
  }
});

test("公开静态 OOP 题库结构与行内填空校验", { skip: !existsSync("public/data/courses.json") }, () => {
  const extra = read("public/data/courses.json");
  const oop = extra.find((c) => c.id === "OOP");
  assert.ok(oop && oop.sets.length === 21);
  validate(oop.sets);
  for (const s of oop.sets) {
    for (const q of s.questions) {
      assert.ok(q.html && !q.html.includes("assets/oop/"), `${s.id} ${q.label}`);
      if (q.type === "fill") {
        const inputs = (q.html.match(/<input\b[^>]*>/g) || []).length;
        assert.equal(
          inputs,
          q.answer.length,
          `${s.id} ${q.label}: <input> count (${inputs}) !== answer.length (${q.answer.length})`,
        );
      }
    }
  }
});

test("公开静态 NA 与 CO 题库结构、分值与填空校验", () => {
  const papers = read("public/data/papers.json");
  assert.equal(new Set(papers.map((c) => c.id)).size, papers.length);
  const qIds = new Set();
  for (const [id, expectedSets] of [
    ["NA", 3],
    ["CO", 7],
  ]) {
    const course = papers.find((c) => c.id === id);
    assert.ok(course && course.name, `missing course ${id}`);
    assert.equal(course.sets.length, expectedSets, `${id} sets length`);
    validate(course.sets);
    for (const s of course.sets) {
      const totalScore = s.questions.reduce((sum, q) => sum + Number(q.score || 0), 0);
      assert.ok(
        Math.abs(totalScore - 100) < 1e-6,
        `${id} ${s.id}: total score (${totalScore}) !== 100`,
      );
      for (const q of s.questions) {
        assert.ok(q.id, `${id} ${s.id} ${q.label || ""}: missing id`);
        assert.ok(!qIds.has(q.id), `duplicate question id: ${q.id}`);
        qIds.add(q.id);
        if (q.type === "fill") {
          const inputs = (String(q.html || "").match(/<input\b[^>]*>/gi) || []).length;
          assert.equal(
            inputs,
            q.answer.length,
            `${s.id} ${q.label}: <input> count (${inputs}) !== answer.length (${q.answer.length})`,
          );
        }
      }
    }
  }
});
