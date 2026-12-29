// v1 did not record a bank revision. Only these ADS sets lost questions in bb9b902.
const removed = {
  "midterm-2026-cy": [16],
  "lecture-2": [16],
  "lecture-3": [9],
  "lecture-7": [11],
  "lecture-8": [11],
  "lecture-12": [14],
  "lecture-13": [7],
  "lecture-14": [2, 8, 9],
  "lecture-15": [8, 12],
};

export function questionKey(q) {
  if (q.id != null) return String(q.id);
  // OOP has duplicate labels. Match identical content across public and private banks.
  let hash = 2166136261;
  for (const ch of q.html || q.stem) hash = Math.imul(hash ^ ch.codePointAt(0), 16777619);
  return q.type + ":" + (hash >>> 0);
}

export function remap(record, ids, previous = ids) {
  if (!Array.isArray(previous)) previous = ids;
  const positions = new Map(ids.map((id, i) => [id, i]));
  const move = (i) => positions.get(previous[i]);
  const result = { ...record, ids, index: move(record.index) ?? 0 };
  for (const field of ["draft", "checked", "notes"]) {
    result[field] = {};
    for (const [i, value] of Object.entries(record[field] || {})) {
      if (move(i) != null) result[field][move(i)] = value;
    }
  }
  result.submissions = (Array.isArray(record.submissions) ? record.submissions : [])
    .filter((s) => s && move(s.item) != null)
    .map((s) => ({ ...s, item: move(s.item) }));
  result.history = Array.isArray(record.history) ? record.history.filter(Boolean) : [];
  if (ids.some((id) => !previous.includes(id))) result.done = false;
  return result;
}

export function read(key, fallback = {}) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    if (value && typeof value === "object" && !Array.isArray(value)) return value;
  } catch (error) {
    console.warn("无法读取本地记录", key, error);
  }
  return fallback;
}

export function write(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

let legacy;
const cache = new Map();
const prefix = "zju-practice:v2:";
const keyOf = (course, set) => prefix + course.id + "/" + set.id;

export function progress(course, set, active = false) {
  const key = keyOf(course, set);
  const cached = cache.get(key);
  if (cached && !(active && cached.ambiguous)) return cached.data;
  legacy ??= read("zju-practice:v1");
  const record = read(key, legacy[course.id + "/" + set.id] || {});
  const ids = set.questions.map(questionKey);
  let previous = record.ids;
  const deleted = course.id === "ADS" && removed[set.id];
  const ambiguous =
    !previous &&
    deleted &&
    (record.done ||
      record.index >= deleted[0] ||
      record.submissions?.length ||
      [record.draft, record.checked, record.notes].some((x) =>
        Object.keys(x || {}).some((i) => +i >= deleted[0]),
      ));
  if (
    ambiguous &&
    active &&
    confirm(
      set.title +
        " 有旧记录。作答时是否还包含 PTA 示例题？确定按删题前顺序恢复，取消按当前顺序恢复。原记录将保留。",
    )
  ) {
    previous = ids.slice();
    for (const i of deleted) previous.splice(i, 0, null);
  }
  const data = remap(record, ids, previous);
  cache.set(key, { data, ambiguous: ambiguous && !active, revision: record.revision });
  return data;
}

// Refuse a stale snapshot instead of overwriting another tab's newer answer.
export function persist(course, set) {
  const key = keyOf(course, set);
  const entry = cache.get(key);
  if (!entry || entry.revision !== read(key).revision)
    return "另一标签页已更新此题集，未覆盖。请复制当前答案并刷新";
  const revision = Date.now() + ":" + Math.random();
  if (!write(key, JSON.stringify({ ...entry.data, revision })))
    return "保存失败，请检查浏览器存储空间";
  entry.revision = revision;
}

export function invalidate(key, active) {
  if (key?.startsWith(prefix) && cache.get(key)?.data !== active) cache.delete(key);
}
