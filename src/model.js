export const types = {
  written: "原卷作答 · 自评",
  tf: "判断题",
  mc: "单选题",
  multi: "多选题",
  fill: "程序填空题",
  prog: "编程题",
  func: "函数题",
  code: "代码补全",
};
export function adapt(exams, lectures) {
  return [...exams, ...lectures].map((e) => ({
    id: e.id || "lecture-" + e.no,
    kind: e.no ? "章节练习" : e.kind === "midterm" ? "期中" : "期末",
    title: e.label || "第 " + e.no + " 讲 · " + e.title_zh,
    questions: e.questions.map((q) => ({
      type: q.type,
      title: q.title,
      label: q.label,
      author: q.author,
      score: q.score,
      html: q.stem_html,
      options: q.options_html || [],
      answer: q.reference_code || q.answer,
      explanation: q.explanation,
      inferred: q.answer_source === "reference",
      ungraded: q.ungraded,
    })),
  }));
}
export function grade(q, value) {
  if (q.ungraded || !["tf", "mc", "multi", "fill"].includes(q.type))
    return null;
  if (q.type === "fill")
    return q.answer.every((a, i) => String(a).trim() === value?.[i]?.trim());
  return value === q.answer;
}
export function answered(value) {
  return Array.isArray(value) ? value.every((x) => x.trim()) : !!value?.trim();
}
