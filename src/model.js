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
  // Preserve quoted text and maximal-munch operators, including ++ and >>.
  const tokens = String(s ?? "").match(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[\w]+|>>=|<<=|<=>|->\*|\.\.\.|\+\+|--|->|\.\*|::|<<|>>|&&|\|\||[+\-*/%&|^!=<>]=|\/\/|\/\*|\*\/|\S/gu);
  return JSON.stringify(tokens || []);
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

export const grade = (q, value) => gradeDetail(q, value).result;

export function gradeDetail(q, value) {
  const max = Number.isFinite(q.score) && q.score > 0 ? q.score : 0;
  const self = { result: null, got: 0, max, blankResults: null };
  if (q.ungraded || !q.answer || q.answer === "?") return self;
  if (["tf","mc","multi"].includes(q.type)) {
    const result = value === q.answer;
    return { ...self, result, partial:false, got:result ? max : 0 };
  }
  if (q.type !== "fill" || !Array.isArray(q.answer) ||
      q.answer.every(a => String(a ?? "").trim() === "?")) return self;
  const blankResults = q.answer.map((a,i) => blankMatch(a, value?.[i]));
  const result = blankResults.every(Boolean);
  const weights = q.answer.map((_,i) => Number(q.blanks?.[i]?.score));
  const weighted = weights.every(w => Number.isFinite(w) && w >= 0) &&
    Math.abs(weights.reduce((a,b) => a+b,0) - max) < 1e-8;
  const sum = blankResults.reduce((n,ok,i) =>
    ok ? n + (weighted ? weights[i] : max / blankResults.length) : n, 0);
  return {
    result, partial: !result && blankResults.some(Boolean),
    got: result ? max : Math.min(max, Math.round(sum * 10) / 10),
    max, blankResults,
  };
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

export function scorePaper(questions, draft) {
  let auto = 0, correct = 0, got = 0, max = 0;
  questions.forEach((q, i) => {
    const d = gradeDetail(q, draft[i]);
    if (d.result === null) return;
    auto++;
    if (d.result) correct++;
    got += d.got;
    max += d.max;
  });
  return { auto, correct, got: Math.round(got * 10) / 10, max };
}
