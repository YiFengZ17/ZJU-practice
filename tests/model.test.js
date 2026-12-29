import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { adapt, grade, answered, types } from "../src/model.js";
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
test("多选、填空和自评", () => {
  assert.equal(grade({ type: "multi", answer: "AC" }, "A"), false);
  assert.equal(grade({ type: "fill", answer: ["x", "y"] }, [" x", "y"]), true);
  assert.equal(grade({ type: "prog" }, "a"), null);
  assert.equal(grade({ type: "tf", answer: "F" }), false);
  assert.equal(answered(["x", ""]), false);
});
function validate(sets) {
  assert.equal(new Set(sets.map((s) => s.id)).size, sets.length);
  for (const s of sets) {
    assert.ok(s.id && s.title && s.kind && s.questions.length);
    for (const q of s.questions) {
      assert.ok(types[q.type] && (q.stem || q.html));
      if (q.ungraded) continue;
      if (["mc", "multi"].includes(q.type)) {
        assert.ok(q.options.length >= 2 && q.answer.length);
        for (const a of q.answer)
          assert.ok(
            "ABCDEFGHIJKLMNOPQRSTUVWXYZ".slice(0, q.options.length).includes(a),
          );
      }
      if (q.type === "tf") assert.ok(["T", "F"].includes(q.answer));
      if (q.type === "fill")
        assert.ok(Array.isArray(q.answer) && q.answer.length);
      if (grade(q, q.answer) !== null) assert.equal(grade(q, q.answer), true);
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
test("本地 ADS 题库与配图", { skip: !existsSync("private/exams.json") }, () => {
  const sets = adapt(read("private/exams.json"), read("private/pintia.json"));
  validate(sets);
  const qs = sets.flatMap((s) => s.questions);
  assert.equal(qs.length, 912);
  for (const q of qs) {
    for (const [, file] of [q.html, ...q.options]
      .join("")
      .matchAll(/src="(assets\/[^"]+)"/g))
      assert.ok(existsSync("private/" + file), file);
  }
});
