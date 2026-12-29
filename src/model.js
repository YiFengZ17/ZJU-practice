export const types = {
  tf: "判断题",
  mc: "单选题",
  multi: "多选题",
  fill: "程序填空题",
  func: "函数题",
  prog: "编程题",
  code: "代码补全",
  written: "主观题",
};

export const typeOrder = [
  "判断题",
  "单选题",
  "多选题",
  "结果填空题",
  "填空题",
  "程序填空题",
  "代码改错题",
  "函数题",
  "编程题",
  "代码补全",
  "主观题",
];

export function isCodeType(type) {
  return type === "func" || type === "prog" || type === "code";
}

export function questionCategory(q) {
  if (q.category) return q.category;
  if (q.type === "written") {
    const label = String(q.title || q.stem || "");
    if (/写出输出|写出程序输出|阅读程序/.test(label)) return "结果填空题";
    if (/改错|指出错误|划去/.test(label)) return "代码改错题";
    if (/^5-|程序填空|补全/.test(label)) return "程序填空题";
    if (/^函数题/.test(label)) return "函数题";
    if (/^编程题/.test(label)) return "编程题";
    return "主观题";
  }
  return types[q.type] || "主观题";
}

export function adapt(exams, lectures) {
  return [...exams, ...lectures].map((e) => ({
    id: e.id || "lecture-" + e.no,
    kind: e.no ? "章节练习" : e.kind === "midterm" ? "期中" : "期末",
    title: e.label || "第 " + e.no + " 讲 · " + e.title_zh,
    note: e.class_name || "",
    source: e.source || "",
    questions: e.questions.map((q) => ({
      id: q.id,
      type: q.type,
      title: q.title,
      label: q.label,
      author: q.author,
      score: q.score,
      html: q.stem_html,
      options: q.options_html || [],
      blanks: q.blanks || null,
      answer: q.reference_code || q.answer,
      reference_code: q.reference_code || "",
      explanation: q.explanation || "",
      inferred: q.answer_source === "reference",
      ungraded: !!q.ungraded,
    })),
  }));
}

export function normCpp(s) {
  return String(s ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\s*([=+\-*/%<>!&|^~?:,;()[\]{}.])\s*/g, "$1");
}

export function blankMatch(expected, actual) {
  const a = String(actual ?? "").trim();
  if (!a) return false;
  const alts = Array.isArray(expected) ? expected : [expected];
  return alts.some((exp) => {
    const e = String(exp ?? "").trim();
    if (!e || e === "?") return false;
    return a === e || normCpp(a) === normCpp(e);
  });
}

export function grade(q, value) {
  if (q.ungraded || !["tf", "mc", "multi", "fill"].includes(q.type))
    return null;
  if (q.type === "fill") {
    if (!Array.isArray(q.answer) || !q.answer.length) return null;
    if (q.answer.every((a) => String(a ?? "").trim() === "?")) return null;
    return q.answer.every((a, i) => blankMatch(a, value?.[i]));
  }
  if (!q.answer || q.answer === "?") return null;
  return value === q.answer;
}

export function gradeDetail(q, value) {
  const max = typeof q.score === "number" ? q.score : 0;
  const res = grade(q, value);
  if (res === null) return { result: null, got: 0, max, blankResults: null };
  if (q.type === "fill" && Array.isArray(q.answer)) {
    const blankResults = q.answer.map((a, i) => blankMatch(a, value?.[i]));
    let got = 0;
    if (max > 0) {
      const weights =
        Array.isArray(q.blanks) && q.blanks.length === q.answer.length
          ? q.blanks.map((b) => Number(b?.score) || max / q.answer.length)
          : q.answer.map(() => max / q.answer.length);
      blankResults.forEach((ok, i) => {
        if (ok) got += weights[i];
      });
      got = Math.round(got * 10) / 10;
    }
    return {
      result: res,
      partial: !res && blankResults.some(Boolean),
      got,
      max,
      blankResults,
    };
  }
  return { result: res, partial: false, got: res ? max : 0, max, blankResults: null };
}

export function answered(value) {
  return Array.isArray(value)
    ? value.length > 0 && value.every((x) => String(x ?? "").trim())
    : !!String(value ?? "").trim();
}

export function hasProgress(value) {
  return Array.isArray(value)
    ? value.some((x) => String(x ?? "").trim())
    : !!String(value ?? "").trim();
}
