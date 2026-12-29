import { adapt, answered, grade, types } from "./model.js";
import { escapeText as esc, rich, math } from "./content.js";
import "./style.css";

const courses = Object.values(
  import.meta.glob("../banks/*.json", { eager: true, import: "default" }),
);
const ads = courses.find((c) => c.id === "ADS");
let local = false;
if (import.meta.env.DEV && ads) {
  try {
    const data = await Promise.all(
      ["exams", "pintia"].map(async (file) => {
        const res = await fetch("/private/" + file + ".json");
        return res.json();
      }),
    );
    ads.sets = [...adapt(...data), ...ads.sets.filter((s) => s.id !== "intro")];
    local = true;
  } catch {
    console.info("使用示例题库");
  }
}
if (import.meta.env.DEV) {
  try {
    const res = await fetch("/private/courses.json");
    if (res.headers.get("content-type")?.includes("application/json")) {
      for (const extra of await res.json()) {
        const match = courses.find((c) => c.id === extra.id);
        if (match && extra.source === "oop-pdfs")
          match.sets = [
            ...extra.sets,
            ...match.sets.filter((s) => s.id !== "basics"),
          ];
        else if (match) match.sets.push(...extra.sets);
        else courses.push(extra);
      }
    }
  } catch (error) {
    console.error("本地补充题库加载失败", error);
  }
}
const app = document.querySelector("#app");
const key = "zju-practice:v1";
const records = JSON.parse(localStorage.getItem(key) || "{}");
function save() {
  localStorage.setItem(key, JSON.stringify(records));
}
let course =
  courses.find((c) => "#" + c.id === location.hash) ||
  courses.find((c) => c.id === localStorage.getItem("course")) ||
  ads ||
  courses[0];
let filter = "全部",
  search = "",
  set,
  index;
const state = (s) =>
  (records[course.id + "/" + s.id] ??= {
    draft: {},
    checked: {},
    history: [],
    index: 0,
  });
const count = (s) => Object.values(state(s).draft).filter(answered).length;
const total = (c) => c.sets.reduce((n, s) => n + s.questions.length, 0);

const btn = (action, label, cls = "", value = "") =>
  `<button data-action="${action}" data-value="${esc(value)}" class="${cls}">${label}</button>`;
import {
  createElement,
  Gauge,
  List,
  History,
  ChartColumn,
  Settings,
  ArrowLeft,
  PanelLeft,
  Info,
  BookOpen,
  CodeXml,
  CheckSquare,
  SquarePen,
  CircleDot,
  Search,
  ClipboardList,
  Save,
  CheckCheck,
  Files,
} from "lucide";
function icon(name, size = 18) {
  const el = createElement(name);
  el.setAttribute("width", size);
  el.setAttribute("height", size);
  el.setAttribute("stroke-width", "1.7");
  el.setAttribute("aria-hidden", "true");
  return el.outerHTML;
}
let page = "home",
  compact = false,
  focus = false;
const settings = JSON.parse(
  localStorage.getItem("practice-settings") || '{"size":16,"clock":true}',
);
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && focus && !app.querySelector("dialog[open]")) {
    focus = false;
    app.classList.remove("focus");
  }
});
const nav = [
  ["home", "概览", Gauge],
  ["list", "题目列表", List],
  ["records", "提交列表", History],
  ["grades", "成绩", ChartColumn],
];
function frame(content, side = "", screen = "home") {
  page = screen;
  app.oninput = null;
  if (matchMedia("(max-width:900px)").matches) compact = false;
  app.className = [
    side ? "hasSide" : "",
    compact ? "compact" : "",
    focus && screen === "paper" ? "focus" : "",
  ].join(" ");
  document.documentElement.style.setProperty("--size", settings.size + "px");
  const name = set ? set.title : "浙江大学《" + course.name + "》";
  document.title = name + " - 本地练习";
  app.innerHTML = `<header>${btn(set ? "home" : "courses", icon(ArrowLeft), "round")}<div class="title">${esc(name)}</div>
 <div class="tools">${set && settings.clock ? '<span id="clock"></span>' : ""}
 ${btn("courses", icon(ClipboardList), "round desktop")}${btn("settings", icon(Settings), "round")}
 ${set ? btn(state(set).done ? "summary" : "finish", state(set).done ? "查看成绩" : "交卷", "border") : courses.map((c) => btn("course", esc(c.id), c === course ? "border" : "", c.id)).join("")}</div></header>
 <main><nav>${nav.map(([action, label, glyph]) => btn(action, icon(glyph, 22) + label, action === screen || (action === "list" && screen === "paper") ? "active" : "")).join("")}</nav>
 ${side ? "<aside>" + side + "</aside>" : ""}
 <article>${side ? '<div class="fold">' + btn("toggle", icon(PanelLeft, 16)) + "</div>" : ""}${content}</article></main>
 <dialog></dialog><output role="status"></output>`;
  for (const [action, title] of Object.entries({
    home: "返回概览",
    courses: "切换课程",
    toggle: "展开或收起题目总览",
    settings: "设置",
  }))
    app
      .querySelectorAll('[data-action="' + action + '"]')
      .forEach((el) => (el.title = title));
  updateClock();
  window.scrollTo(0, 0);
}
function updateClock() {
  const node = document.querySelector("#clock");
  if (!node || !set) return;
  const t = state(set).elapsed || 0;
  node.textContent = [Math.floor(t / 3600), Math.floor(t / 60) % 60, t % 60]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
}
setInterval(() => {
  if (page !== "paper" || !set || document.hidden || state(set).done) return;
  const r = state(set);
  r.elapsed = (r.elapsed || 0) + 1;
  updateClock();
  if (r.elapsed % 10 === 0) save();
}, 1000);
window.addEventListener("pagehide", save);
function modal(title, content) {
  const dialog = app.querySelector("dialog");
  dialog.innerHTML = `<div class="line"><strong>${title}</strong>${btn("close", "×")}</div>${content}`;
  dialog.showModal();
}
function home() {
  set = null;
  focus = false;
  const groups = ["全部", ...new Set(course.sets.map((s) => s.kind))];
  const side = `<div class="line heading">题集总览<span>作答 / 题数</span></div>${groups
    .map((k) => {
      const sets = course.sets.filter((s) => k === "全部" || s.kind === k);
      return btn(
        "filter",
        icon(
          k === "全部"
            ? Files
            : k === "期末" || k === "期中"
              ? ClipboardList
              : BookOpen,
          16,
        ) +
          esc(k) +
          "<small>" +
          sets.reduce((n, s) => n + count(s), 0) +
          " / " +
          sets.reduce((n, s) => n + s.questions.length, 0) +
          "</small>",
        filter === k ? "group on" : "group",
        k,
      );
    })
    .join(
      "",
    )}<div class="deck">课程</div>${courses.map((c) => btn("course", icon(BookOpen, 16) + esc(c.name), c === course ? "group on" : "group", c.id)).join("")}`;
  frame(
    `<div class="toolbar"><strong>题目集</strong><span>共 ${course.sets.length} 个题集，${total(course)} 道题</span><label>${icon(Search, 16)}<input id="search" type="search" placeholder="搜索题目集" value="${esc(search)}"></label></div>
 <div id="rows"></div>
 <footer>本地练习 · 作答记录保存在当前浏览器 ${course === ads && local ? ' · <a href="https://github.com/escape-Victor/zju-ads-practice">ADS 题库来源</a> · 仅供个人复习，题目及解析归课程组与原作者所有。' : ""}</footer>`,
    side,
  );
  rows();
  document.querySelector("#search").oninput = (e) => {
    search = e.target.value;
    rows();
  };
}
const table = (cols, rows) =>
  `<table class="data"><thead><tr>${cols.map((c) => "<th>" + c + "</th>").join("")}</tr></thead><tbody>${rows.map((row) => '<tr class="row">' + row.map((v) => "<td>" + v + "</td>").join("") + "</tr>").join("")}</tbody></table>${rows.length ? "" : '<div class="empty">暂无记录</div>'}`;
function progress(s) {
  const n = count(s),
    len = s.questions.length,
    p = Math.round((100 * n) / len);
  return `<div class="line">${n}/${len} <span class="rate">${p}%</span></div><div class="bar"><div style="width:${p}%"></div></div>`;
}
function rows() {
  const items = course.sets.filter(
    (s) =>
      (filter === "全部" || s.kind === filter) &&
      s.title.toLowerCase().includes(search.trim().toLowerCase()),
  );
  document.querySelector("#rows").innerHTML = table(
    ["类型", "题目集名称", "题数", "作答进度", "状态"],
    items.map((s) => [
      esc(s.kind),
      btn("open", esc(s.title), "link", s.id) +
        (s.note ? '<small class="note">' + esc(s.note) + "</small>" : ""),
      s.questions.length,
      progress(s),
      state(s).done ? "已交卷" : count(s) ? "作答中" : "未作答",
    ]),
  );
}
function recordsPage(grades) {
  if (!grades) {
    const entries = course.sets
      .flatMap((s) => {
        const r = state(s);
        return [
          ...(r.submissions || []).map((h) => ({ ...h, s })),
          ...r.history.map((h) => ({ ...h, s })),
        ];
      })
      .sort((a, b) => (b.at || 0) - (a.at || 0));
    frame(
      '<div class="toolbar"><strong>提交列表</strong></div>' +
        table(
          ["提交时间", "题目集", "题目", "结果"],
          entries.map((h) => [
            esc(h.time),
            btn("open", esc(h.s.title), "link", h.s.id),
            h.item != null
              ? btn(
                  "submission",
                  "第 " + (h.item + 1) + " 题",
                  "link",
                  JSON.stringify([h.s.id, h.item]),
                )
              : "整卷",
            h.item != null
              ? esc(h.result)
              : h.auto
                ? h.correct + " / " + h.auto
                : "自评",
          ]),
        ),
      "",
      "records",
    );
    return;
  }
  const items = course.sets.map((s) => {
    const v = state(s).history.at(-1);
    return [
      btn("open", esc(s.title), "link", s.id),
      esc(v?.time || "—"),
      v ? (v.auto ? v.correct + " / " + v.auto : "自评") : "—",
      v?.auto ? Math.round((v.correct * 100) / v.auto) + "%" : "—",
    ];
  });
  frame(
    '<div class="toolbar"><strong>成绩</strong></div>' +
      table(["题目集", "最近交卷", "答对 / 可判题数", "正确率"], items),
    "",
    "grades",
  );
}
function kind(q) {
  if (q.type !== "written") return types[q.type];
  if (/写出输出|写出程序输出/.test(q.stem)) return "结果填空题";
  if (/改错|指出错误|划去/.test(q.stem)) return "代码改错题";
  if (/^5-|程序填空|补全/.test(q.stem)) return "程序填空题";
  if (/^函数题/.test(q.stem)) return "函数题";
  if (/^编程题/.test(q.stem)) return "编程题";
  return "主观题";
}
const groups = () => [...new Set(set.questions.map(kind))];
const members = (k) =>
  set.questions.map((q, j) => (kind(q) === k ? j : -1)).filter((j) => j >= 0);
const status = (j) => {
  const r = state(set),
    v = r.draft[j];
  return r.checked[j]
    ? { true: "right", false: "wrong", null: "self" }[
        grade(set.questions[j], v)
      ]
    : answered(v)
      ? "filled"
      : "";
};
function panel(i) {
  const curr = kind(set.questions[i]),
    r = state(set);
  return `<div class="line heading">题目总览<span>作答 / 题数</span></div>${groups()
    .map((k) => {
      const ids = members(k),
        glyph =
          {
            判断题: CheckSquare,
            单选题: CircleDot,
            多选题: CheckCheck,
            编程题: CodeXml,
          }[k] || SquarePen;
      return btn(
        "group",
        icon(glyph, 16) +
          esc(k) +
          "<small>" +
          ids.filter((j) => answered(r.draft[j])).length +
          " / " +
          ids.length +
          "</small>",
        k === curr ? "group on" : "group",
        ids[0],
      );
    })
    .join(
      "",
    )}<div class="deck line">${curr}${btn("legend", icon(Info, 16) + " 图例")}</div>
 <div class="numbers">${members(curr)
   .map((j, n) =>
     btn(
       "jump",
       n + 1,
       status(j) + (j === i && page === "paper" ? " current" : ""),
       j,
     ),
   )
   .join("")}</div>`;
}
function questionTitle(i) {
  const q = set.questions[i],
    k = kind(q);
  const no =
    q.label || groups().indexOf(k) + 1 + "-" + (members(k).indexOf(i) + 1);
  return esc(
    q.title ? no + " " + q.title : q.stem && q.images ? q.stem : no + " " + k,
  );
}
function list(i = index) {
  index = i;
  page = "list";
  const k = kind(set.questions[i]);
  frame(
    table(
      ["标号", "标题", "分数", "作答状态"],
      members(k).map((j, n) => {
        const q = set.questions[j];
        return [
          esc(q.label || n + 1),
          btn("jump", q.title ? esc(q.title) : questionTitle(j), "link", j),
          esc(q.score ?? "—"),
          {
            filled: "已作答",
            right: "答案正确",
            wrong: "答案错误",
            self: "自评",
          }[status(j)] || "未作答",
        ];
      }),
    ),
    panel(i),
    "list",
  );
}

function scans(paths, caption) {
  return (paths || [])
    .filter((path) => /^assets\/oop\/[a-z0-9-]+\.webp$/.test(path))
    .map(
      (path, j) =>
        `<a class="scan" href="/private/${path}" target="_blank" rel="noopener" title="点击看大图"><img alt="${caption} ${j + 1}" src="/private/${path}"></a>`,
    )
    .join("");
}
function show(i) {
  index = i;
  const r = state(set),
    q = set.questions[i],
    v = r.draft[i],
    locked = r.checked[i],
    result = grade(q, v);
  r.index = i;
  save();
  const options = q.type === "tf" ? ["正确", "错误"] : q.options || [];
  const answer = Array.isArray(q.answer)
    ? q.answer.map((a, j) => "[" + (j + 1) + "] " + a).join("\n")
    : q.answer;
  const controls = options.length
    ? options
        .map((o, j) => {
          const letter = (
            q.type === "tf" ? "TF" : "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
          )[j];
          return btn(
            "pick",
            `<i>${letter}</i><div>${q.html ? rich(o) : esc(o)}</div>`,
            "option " + (v?.includes(letter) ? "chosen" : ""),
            letter,
          );
        })
        .join("")
    : q.type === "fill"
      ? "<small>按参考文本比对，等价写法请自行核对。</small>" +
        q.answer
          .map(
            (_, j) =>
              `<label>[${j + 1}] <input data-fill="${j}" value="${esc(v?.[j])}" ${locked ? "readonly" : ""}></label>`,
          )
          .join("")
      : `<textarea placeholder="输入作答或草稿，提交后自评" ${locked ? "readonly" : ""}>${esc(v)}</textarea>`;
  page = "paper";
  const title = questionTitle(i),
    k = kind(q);
  frame(
    `<div class="pager">${btn("group", "‹　" + k, "link", i)}<strong>${title}</strong><div>${i ? btn("jump", "‹ 上一题", "link", i - 1) : "<span>‹ 上一题</span>"} ${i + 1 < set.questions.length ? btn("jump", "下一题 ›", "link", i + 1) : "<span>下一题 ›</span>"}</div></div>
 <div class="tabs"><span>题目描述</span></div>
 <div class="problem"><h1>${title} ${q.score != null ? "<small>分数 " + esc(q.score) + "</small>" : ""}</h1>
 <div class="metadata">${btn("focus", focus ? "退出全屏" : "全屏浏览")}${btn("toggle", "切换布局")}<span>${q.sourcePages ? "原卷第 " + q.sourcePages.join("、") + " 页" : q.author ? "作者　" + esc(q.author) : ""}</span></div>
 <div class="stem">${q.html ? rich(q.html) : q.images ? scans(q.images, "题面") : esc(q.stem)}</div>
 <div class="controls ${q.type === "multi" ? "multi" : ""} ${q.images && options.length ? "paper-options" : ""}">${controls}</div>
 ${locked ? `<div class="review ${result === false ? "bad" : ""}"><b>${result === null ? "请自评" : result ? "答案正确" : "答案错误"}${q.inferred ? " · 答案由整理者推导" : ""}</b><pre>参考答案　${esc(answer === "?" ? "暂无" : answer)}</pre>${esc(q.explanation)}${scans(q.refs, "解析")}</div>` : ""}
 </div><div class="actions">${btn("save", icon(Save, 16) + "保存", "border")}${locked && !r.done ? btn("retry", "重新作答", "border") : !locked ? btn("check", "提交本题", "primary") : btn("summary", "查看成绩", "primary")}<span>${locked ? "已提交" : "单题作答"}</span></div>`,
    panel(i),
    "paper",
  );
  if (q.type === "tf")
    document.querySelectorAll(".option div").forEach((el) => el.remove());
  document
    .querySelectorAll(".option")
    .forEach((b) =>
      b.setAttribute("aria-pressed", b.classList.contains("chosen")),
    );

  math(document.querySelector(".problem"));
  document.querySelectorAll(".option").forEach((b) => (b.disabled = !!locked));
  if (q.type === "fill") {
    const gaps = app.querySelectorAll(".gap"),
      inputs = app.querySelectorAll("[data-fill]");
    if (gaps.length === inputs.length)
      gaps.forEach((gap, n) => {
        const input = inputs[n],
          label = input.parentElement;
        input.placeholder = "(" + (n + 1) + ")";
        input.setAttribute("aria-label", "第" + (n + 1) + "空");
        gap.replaceWith(input);
        label.remove();
      });
  }
  app.oninput = (e) => {
    const el = e.target;
    if (el.matches("textarea")) r.draft[i] = el.value;
    else if (el.hasAttribute("data-fill"))
      (r.draft[i] ??= q.answer.map(() => ""))[el.dataset.fill] = el.value;
    else return;
    save();
    const pane = app.querySelector("aside");
    pane.innerHTML = panel(i);
  };
}
function summary() {
  focus = false;
  const r = state(set),
    last = r.history.at(-1);
  frame(
    `<div class="crumb">${btn("home", "← 题集列表")} / ${esc(set.title)}</div><section class="panel problem">
 <small>整卷结果 · 按题统计</small><h1>${last.auto ? "答对 " + last.correct + " / " + last.auto + " 题" : "已交卷 · 请对照原卷自评"}</h1><p>另有 ${set.questions.length - last.auto} 题需自评，未答的自动批改题计错。</p>
 <div class="numbers">${set.questions.map((q, i) => btn("jump", i + 1, grade(q, r.draft[i]) === null ? "self" : grade(q, r.draft[i]) ? "right" : "wrong", i)).join("")}</div>
 <p>点击题号查看解析　 · 　绿色正确，红色错误，灰色自评</p>
 ${btn("restart", "重新练习", "primary")}<h4>历次交卷</h4>${r.history
   .slice()
   .reverse()
   .map(
     (h) =>
       `<p>${esc(h.time)}　 ${h.auto ? h.correct + " / " + h.auto + " 题正确" : "自评"}</p>`,
   )
   .join("")}</section>`,
    "",
    "grades",
  );
}
app.onclick = (e) => {
  const b = e.target.closest("button[data-action]");
  if (!b) return;
  const { action, value } = b.dataset,
    r = set && state(set),
    q = set?.questions[index];
  switch (action) {
    case "save":
      save();
      app.querySelector("output").textContent = "保存成功";
      setTimeout(() => {
        app.querySelector("output").textContent = "";
      }, 1500);
      break;
    case "toggle":
      compact = !compact;
      app.classList.toggle("compact", compact);
      break;
    case "focus":
      focus = !focus;
      app.classList.toggle("focus", focus);
      break;
    case "courses":
      modal(
        "切换课程",
        courses
          .map((c) => btn("course", esc(c.id + "　" + c.name), "group", c.id))
          .join(""),
      );
      break;
    case "close":
      app.querySelector("dialog").close();
      break;
    case "legend":
      modal(
        "图例",
        '<div class="legend">' +
          ["未作答", "已作答", "答案正确", "答案错误", "已提交自评"]
            .map(
              (t, i) =>
                '<span class="' +
                ["", "filled", "right", "wrong", "self"][i] +
                '">' +
                t +
                "</span>",
            )
            .join("") +
          "</div>",
      );
      break;
    case "settings":
      modal(
        "设置",
        `<label>题目字号 <select id="size">${[14, 16, 18, 20, 22].map((v) => "<option " + (v === settings.size ? "selected" : "") + ">" + v + "</option>").join("")}</select></label><label><input id="timer" type="checkbox" ${settings.clock ? "checked" : ""}> 显示用时</label>${btn("apply", "确定", "primary")}`,
      );
      break;
    case "apply":
      settings.size = Number(document.querySelector("#size").value);
      settings.clock = document.querySelector("#timer").checked;
      localStorage.setItem("practice-settings", JSON.stringify(settings));
      document.documentElement.style.setProperty(
        "--size",
        settings.size + "px",
      );
      app.querySelector("dialog").close();
      if (page === "paper") show(index);
      break;
    case "group":
      list(+value);
      break;
    case "list":
      if (!set) {
        modal(
          "选择题目集",
          course.sets
            .map((s) => btn("choose", esc(s.title), "group", s.id))
            .join(""),
        );
        break;
      }
      list();
      break;
    case "choose":
      set = course.sets.find((s) => s.id === value);
      list(state(set).index);
      break;
    case "records":
    case "grades":
      recordsPage(action === "grades");
      break;

    case "course":
      course = courses.find((c) => c.id === value);
      localStorage.setItem("course", course.id);
      history.replaceState(null, "", "#" + course.id);
      filter = "全部";
      search = "";
      home();
      break;
    case "home":
      home();
      break;
    case "filter":
      filter = value;
      home();
      break;
    case "open":
      set = course.sets.find((s) => s.id === value);
      state(set).done ? summary() : show(state(set).index);
      break;
    case "jump":
      show(+value);
      break;
    case "pick": {
      if (r.checked[index]) return;
      const old = r.draft[index] || "";
      r.draft[index] =
        q.type === "multi"
          ? old.includes(value)
            ? old.replace(value, "")
            : [...old, value].sort().join("")
          : value;
      const y = scrollY;
      show(index);
      window.scrollTo(0, y);
      break;
    }
    case "submission": {
      const [id, n] = JSON.parse(value);
      set = course.sets.find((s) => s.id === id);
      show(n);
      break;
    }
    case "check":
      if (r.checked[index]) return;
      (r.submissions ??= []).push({
        at: Date.now(),
        time: new Date().toLocaleString(),
        item: index,
        result: { true: "答案正确", false: "答案错误", null: "自评" }[
          grade(q, r.draft[index])
        ],
      });
      r.checked[index] = true;
      show(index);
      document.querySelector(".review").scrollIntoView({ block: "nearest" });
      break;
    case "retry":
      delete r.checked[index];
      show(index);
      break;
    case "finish": {
      if (
        !confirm(
          "还有 " + (set.questions.length - count(set)) + " 题未答，确认交卷？",
        )
      )
        return;
      const results = set.questions.map((item, i) => {
        r.checked[i] = true;
        return grade(item, r.draft[i]);
      });
      r.history.push({
        at: Date.now(),
        time: new Date().toLocaleString(),
        correct: results.filter(Boolean).length,
        auto: results.filter((x) => x !== null).length,
      });
      r.done = true;
      save();
      summary();
      break;
    }
    case "summary":
      summary();
      break;
    case "restart":
      if (confirm("保留历次成绩并清空本次作答？")) {
        Object.assign(r, { checked: {}, draft: {}, done: false });
        show(0);
      }
      break;
  }
};
home();
