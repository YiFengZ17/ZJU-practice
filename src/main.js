import {
  adapt,
  answered,
  grade,
  gradeDetail,
  hasProgress,
  isCodeType,
  questionCategory,
  typeOrder,
} from "./model.js";
import {
  buildCodeCardHtml,
  cleanTitle,
  enhanceStem,
  escapeText as esc,
  math,
  plainToHtml,
  rich,
} from "./content.js";
import "./style.css";
import {
  ArrowLeft,
  BookOpen,
  ChartColumn,
  CheckCheck,
  CheckSquare,
  CircleDot,
  ClipboardList,
  Clock,
  CodeXml,
  Files,
  Gauge,
  History,
  Info,
  List,
  PanelLeft,
  Save,
  Search,
  Settings,
  SquarePen,
} from "lucide";
import { createElement } from "lucide";

const courses = Object.values(
  import.meta.glob("../banks/*.json", { eager: true, import: "default" }),
);
const baseUrl = (import.meta.env.BASE_URL || "./").replace(/\/?$/, "/");
const ads = courses.find((c) => c.id === "ADS");
let local = false;
if (ads) {
  try {
    const data = await Promise.all(
      ["exams", "pintia"].map(async (file) => {
        const res = await fetch(baseUrl + "data/" + file + ".json");
        if (!res.ok) throw new Error(res.statusText);
        return res.json();
      }),
    );
    ads.sets = [...adapt(...data), ...ads.sets.filter((s) => s.id !== "intro")];
    local = true;
  } catch {
    console.info("使用示例题库");
  }
}
try {
  let extra = null;
  if (import.meta.env.DEV) {
    try {
      const devRes = await fetch("/private/courses.json");
      if (devRes.ok && devRes.headers.get("content-type")?.includes("application/json")) {
        extra = await devRes.json();
      }
    } catch {
      /* fallback to public data */
    }
  }
  if (!extra) {
    const pubRes = await fetch(baseUrl + "data/courses.json");
    if (pubRes.ok && pubRes.headers.get("content-type")?.includes("application/json")) {
      extra = await pubRes.json();
    }
  }
  if (Array.isArray(extra)) {
    for (const item of extra) {
      const match = courses.find((c) => c.id === item.id);
      if (match && item.source === "oop-pdfs")
        match.sets = [
          ...item.sets,
          ...match.sets.filter((s) => s.id !== "basics"),
        ];
      else if (match) match.sets.push(...item.sets);
      else courses.push(item);
    }
  }
} catch (error) {
  console.error("补充题库加载失败", error);
}

const app = document.querySelector("#app");
const key = "zju-practice:v1";
const records = JSON.parse(localStorage.getItem(key) || "{}");
function save() {
  localStorage.setItem(key, JSON.stringify(records));
}

const settings = JSON.parse(
  localStorage.getItem("practice-settings") ||
    '{"size":15,"clock":true,"instant":true,"single":false}',
);
if (settings.instant === undefined) settings.instant = true;
if (settings.single === undefined) settings.single = false;
function saveSettings() {
  localStorage.setItem("practice-settings", JSON.stringify(settings));
}

let course =
  courses.find((c) => "#" + c.id === location.hash) ||
  courses.find((c) => c.id === localStorage.getItem("course")) ||
  ads ||
  courses[0];
let filter = "全部",
  search = "",
  set = null,
  index = 0,
  page = "home",
  compact = false,
  focus = false,
  stackedLayout = false,
  workspaceTab = "desc",
  drawerCollapsed = true,
  splitPct = 48;

const state = (s) =>
  (records[course.id + "/" + s.id] ??= {
    draft: {},
    checked: {},
    notes: {},
    history: [],
    index: 0,
  });
const count = (s) => Object.values(state(s).draft).filter(answered).length;
const total = (c) => c.sets.reduce((n, s) => n + s.questions.length, 0);

const btn = (action, label, cls = "", value = "") =>
  `<button type="button" data-action="${action}" data-value="${esc(value)}" class="${cls}">${label}</button>`;

function icon(name, size = 18) {
  const el = createElement(name);
  el.setAttribute("width", size);
  el.setAttribute("height", size);
  el.setAttribute("stroke-width", "1.7");
  el.setAttribute("aria-hidden", "true");
  return el.outerHTML;
}

function categoryIcon(cat) {
  if (cat === "判断题")
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9l2.5 2.5L11 7"/><path d="M5 19L19 5"/><path d="M14 14l5 5m0-5l-5 5"/></svg>';
  if (cat === "单选题") return '<span class="type-badge">A.</span>';
  if (cat === "多选题") return icon(CheckCheck, 16);
  if (cat === "程序填空题") return icon(CodeXml, 16);
  if (cat === "函数题") return '<span class="type-badge">fn</span>';
  if (cat === "编程题" || cat === "代码补全") return '<span class="type-badge">&lt;/&gt;</span>';
  return icon(SquarePen, 16);
}

function groups(s = set) {
  const seen = [...new Set(s.questions.map(questionCategory))];
  return seen.sort((a, b) => {
    const ia = typeOrder.indexOf(a),
      ib = typeOrder.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
}

function members(cat, s = set) {
  return s.questions
    .map((q, j) => (questionCategory(q) === cat ? j : -1))
    .filter((j) => j >= 0);
}

function statusOf(j, s = set) {
  const r = state(s),
    q = s.questions[j],
    v = r.draft[j];
  if (r.checked[j]) {
    const d = gradeDetail(q, v);
    if (d.result === true) return "right";
    if (d.partial) return "partial";
    if (d.result === false) return "wrong";
    return "self";
  }
  return hasProgress(v) ? "filled" : "";
}

function setScoreInfo(s) {
  const max = s.questions.reduce(
    (sum, q) => sum + (typeof q.score === "number" ? q.score : 0),
    0,
  );
  return max;
}

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    const fullCode = app.querySelector(".pta-code-card.is-full");
    if (fullCode) {
      fullCode.classList.remove("is-full");
      return;
    }
    if (focus && !app.querySelector("dialog[open]")) {
      focus = false;
      app.classList.remove("focus");
    }
  }
});

const nav = [
  ["overview", "概览", Gauge],
  ["list", "题目列表", List],
  ["records", "提交列表", History],
  ["grades", "成绩", ChartColumn],
];

function toast(msg) {
  const out = app.querySelector("output");
  if (!out) return;
  out.textContent = msg;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => {
    out.textContent = "";
  }, 1600);
}

function frame(content, side = "", screen = "home", extraClass = "") {
  page = screen;
  app.oninput = null;
  if (matchMedia("(max-width:960px)").matches) compact = false;
  app.className = [
    side ? "hasSide" : "",
    compact ? "compact" : "",
    focus && (screen === "paper" || screen === "workspace") ? "focus" : "",
    extraClass,
  ]
    .filter(Boolean)
    .join(" ");
  document.documentElement.style.setProperty("--size", settings.size + "px");
  const name = set ? set.title : "浙江大学《" + course.name + "》";
  document.title = name + " - 浙大刷题台";
  const r = set ? state(set) : null;
  const activeNav =
    screen === "home" || screen === "exam-overview"
      ? "overview"
      : screen === "paper" || screen === "workspace" || screen === "list"
        ? "list"
        : screen;
  app.innerHTML = `<header>
    ${btn(set ? "home" : "courses", icon(ArrowLeft), "round")}
    <div class="title">${esc(name)}</div>
    <div class="tools">
      ${set ? `<span class="status-pill ${r.done ? "done" : ""}">${r.done ? "已交卷" : "答题中"}</span>` : ""}
      ${set && settings.clock ? `<span id="clock">${icon(Clock, 14)}<b>00:00:00</b></span>` : ""}
      ${set ? btn("toggle-mode", settings.instant ? "即时批改" : "整卷模拟", "mode-btn" + (settings.instant ? " on" : "")) : ""}
      ${btn("courses", icon(ClipboardList), "round desktop")}
      ${btn("settings", icon(Settings), "round")}
      ${
        set
          ? btn(
              r.done ? "summary" : "finish",
              r.done ? "查看成绩" : "交卷",
              r.done ? "border" : "border",
            )
          : courses
              .map((c) =>
                btn("course", esc(c.id), c === course ? "border" : "border subtle", c.id),
              )
              .join("")
      }
    </div>
  </header>
  <main>
    <nav>${nav
      .map(([action, label, glyph]) =>
        btn(action, icon(glyph, 20) + label, action === activeNav ? "active" : ""),
      )
      .join("")}</nav>
    ${side ? "<aside>" + side + "</aside>" : ""}
    <article>${content}</article>
  </main>
  <dialog></dialog><output role="status" aria-live="polite"></output>`;

  for (const [action, title] of Object.entries({
    home: "返回题目集列表",
    courses: "切换课程",
    toggle: "展开或收起题目总览",
    settings: "设置",
    "toggle-mode": "切换即时批改 / 整卷模拟",
  }))
    app
      .querySelectorAll('[data-action="' + action + '"]')
      .forEach((el) => (el.title = title));
  updateClock();
}

function updateClock() {
  const node = document.querySelector("#clock b");
  if (!node || !set) return;
  const t = state(set).elapsed || 0;
  node.textContent = [Math.floor(t / 3600), Math.floor(t / 60) % 60, t % 60]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
}
setInterval(() => {
  if (
    (page !== "paper" && page !== "workspace") ||
    !set ||
    document.hidden ||
    state(set).done
  )
    return;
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

const table = (cols, rowsHtml) =>
  `<table class="data"><thead><tr>${cols.map((c) => "<th>" + c + "</th>").join("")}</tr></thead><tbody>${rowsHtml.map((row) => '<tr class="row">' + row.map((v) => "<td>" + v + "</td>").join("") + "</tr>").join("")}</tbody></table>${rowsHtml.length ? "" : '<div class="empty">暂无记录</div>'}`;

function progress(s) {
  const n = count(s),
    len = s.questions.length,
    p = len ? Math.round((100 * n) / len) : 0;
  return `<div class="line">${n}/${len} <span class="rate">${p}%</span></div><div class="bar"><div style="width:${p}%"></div></div>`;
}

/* ---------- Home (Course Sets List) ---------- */
function home() {
  set = null;
  focus = false;
  const kinds = ["全部", ...new Set(course.sets.map((s) => s.kind))];
  const side = `<div class="side-scroll">
    <div class="line heading">题集总览<span>作答 / 题数</span></div>
    ${kinds
      .map((k) => {
        const sets = course.sets.filter((s) => k === "全部" || s.kind === k);
        return btn(
          "filter",
          icon(
            k === "全部"
              ? Files
              : k === "期末" || k === "期中"
                ? ClipboardList
                : k === "专题训练"
                  ? CodeXml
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
      .join("")}
    <div class="deck">课程</div>
    ${courses
      .map((c) =>
        btn(
          "course",
          icon(BookOpen, 16) + esc(c.name),
          c === course ? "group on" : "group",
          c.id,
        ),
      )
      .join("")}
  </div>
  <div class="side-footer"><span>共 ${course.sets.length} 个题集</span><span>${total(course)} 题</span></div>`;

  frame(
    `<div class="fold-bar">
      <div class="fold-bar-left">${btn("toggle", icon(PanelLeft, 16), "fold-btn")}<span class="fold-meta">${esc(course.name)}</span></div>
    </div>
    <div class="toolbar"><strong>题目集</strong><span>共 ${course.sets.length} 个题集，${total(course)} 道题</span><label>${icon(Search, 16)}<input id="search" type="search" placeholder="搜索题目集" value="${esc(search)}"></label></div>
    <div id="rows"></div>
    <footer>浙大刷题台 · 作答记录保存在当前浏览器 ${course === ads && local ? ' · <a href="https://github.com/escape-Victor/zju-ads-practice" target="_blank" rel="noopener">ADS 题库来源</a> · 仅供个人复习，题目及解析归课程组与原作者所有。' : ""}</footer>`,
    side,
    "home",
  );
  rows();
  document.querySelector("#search").oninput = (e) => {
    search = e.target.value;
    rows();
  };
  window.scrollTo(0, 0);
}

function rows() {
  const items = course.sets.filter(
    (s) =>
      (filter === "全部" || s.kind === filter) &&
      s.title.toLowerCase().includes(search.trim().toLowerCase()),
  );
  document.querySelector("#rows").innerHTML = table(
    ["类型", "题目集名称", "题数", "作答进度", "状态"],
    items.map((s) => {
      const r = state(s);
      const last = r.history.at(-1);
      const tagCls =
        s.kind === "期末" || s.kind === "期中"
          ? "exam"
          : s.kind === "专题训练"
            ? "topic"
            : "";
      const statusText = r.done
        ? last?.auto
          ? `已交卷 · ${last.correct}/${last.auto}`
          : "已交卷"
        : count(s)
          ? "答题中"
          : "未作答";
      return [
        `<span class="kind-tag ${tagCls}">${esc(s.kind)}</span>`,
        btn("open", esc(s.title), "link", s.id) +
          (s.note ? '<small class="note">' + esc(s.note) + "</small>" : ""),
        s.questions.length,
        progress(s),
        esc(statusText),
      ];
    }),
  );
}

/* ---------- Exam Overview (inside a set when clicking 概览) ---------- */
function examOverview() {
  if (!set) return home();
  const r = state(set);
  const cats = groups();
  const maxScore = setScoreInfo(set);
  const answeredCount = count(set);
  const catRows = cats.map((cat) => {
    const ids = members(cat);
    const doneCnt = ids.filter((j) => hasProgress(r.draft[j])).length;
    const catScore = ids.reduce(
      (sum, j) => sum + (typeof set.questions[j].score === "number" ? set.questions[j].score : 0),
      0,
    );
    return [
      btn("switch-cat", esc(cat), "link", cat),
      ids.length,
      catScore ? `${catScore} 分` : "—",
      `${doneCnt} / ${ids.length}`,
    ];
  });
  frame(
    `<div class="exam-overview">
      <div class="crumb">${btn("home", "← 返回题目集列表")} / <span>${esc(set.title)}</span></div>
      <div class="exam-card">
        <h1>${esc(set.title)}</h1>
        ${set.note ? `<p class="muted" style="margin-top:4px">${esc(set.note)}</p>` : ""}
        <div class="exam-stats">
          <div class="exam-stat"><small>题目总数</small><strong>${set.questions.length} 题</strong></div>
          <div class="exam-stat"><small>总分</small><strong>${maxScore ? maxScore + " 分" : "未标分"}</strong></div>
          <div class="exam-stat"><small>已作答</small><strong>${answeredCount} / ${set.questions.length}</strong></div>
          <div class="exam-stat"><small>当前状态</small><strong>${r.done ? "已交卷" : answeredCount ? "答题中" : "未开始"}</strong></div>
        </div>
        <div style="display:flex;gap:12px;margin-top:16px">
          ${btn("jump", r.done ? "回顾试卷" : answeredCount ? "继续答题" : "开始答题", "primary", r.index || 0)}
          ${r.done ? btn("summary", "查看成绩报告", "border") : ""}
        </div>
      </div>
      <div class="exam-card">
        <h3 style="margin-bottom:12px">题型分布</h3>
        ${table(["题型", "题数", "分值", "已答 / 题数"], catRows)}
      </div>
    </div>`,
    "",
    "exam-overview",
  );
  window.scrollTo(0, 0);
}

/* ---------- Sidebar (题目总览 — Matches Screenshots 1-5!) ---------- */
function panel(i) {
  const curr = questionCategory(set.questions[i]),
    r = state(set),
    cats = groups(),
    ids = members(curr);
  const catScore = ids.reduce(
    (sum, j) => sum + (typeof set.questions[j].score === "number" ? set.questions[j].score : 0),
    0,
  );
  return `<div class="side-scroll">
    <div class="line heading">题目总览<span>作答 / 题数</span></div>
    ${cats
      .map((cat) => {
        const cIds = members(cat);
        const ansCnt = cIds.filter((j) => hasProgress(r.draft[j])).length;
        return btn(
          "switch-cat",
          categoryIcon(cat) +
            `<span>${esc(cat)}</span><small>${ansCnt} / ${cIds.length}</small>`,
          cat === curr ? "group on" : "group",
          cat,
        );
      })
      .join("")}
    <div class="deck line"><span>${esc(curr)}</span>${btn("legend", icon(Info, 15) + "图例")}</div>
    <div class="numbers">
      ${ids
        .map((j, n) => {
          const st = statusOf(j);
          const mark =
            st === "right"
              ? '<span class="num-mark">✓</span>'
              : st === "wrong"
                ? '<span class="num-mark">×</span>'
                : "";
          const isCurr =
            j === i && (page === "paper" || page === "workspace");
          return btn(
            "jump",
            `${n + 1}${mark}`,
            `${st}${isCurr ? " current" : ""}`,
            j,
          );
        })
        .join("")}
    </div>
  </div>
  <div class="side-footer">
    <span>当前 1 - ${ids.length} 项，共 ${ids.length} 项</span>
    ${catScore ? `<span>共 ${catScore} 分</span>` : ""}
  </div>`;
}

function updateSidebar(i = index) {
  const aside = app.querySelector("aside");
  if (aside && set) aside.innerHTML = panel(i);
}

function questionLabel(j) {
  const q = set.questions[j],
    cat = questionCategory(q);
  if (q.label) return q.label;
  return groups().indexOf(cat) + 1 + "-" + (members(cat).indexOf(j) + 1);
}

function questionTitle(j) {
  const q = set.questions[j],
    no = questionLabel(j);
  const cleaned = cleanTitle(q.title);
  if (cleaned) return no + " " + cleaned;
  const plain = String(q.html || q.stem || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (plain) return no + " " + plain.slice(0, 48) + (plain.length > 48 ? "…" : "");
  return no + " " + questionCategory(q);
}

/* ---------- Problem List Table (list view) ---------- */
function list(i = index) {
  index = i;
  const cat = questionCategory(set.questions[i]);
  const ids = members(cat);
  frame(
    `<div class="fold-bar">
      <div class="fold-bar-left">${btn("toggle", icon(PanelLeft, 16), "fold-btn")}<span class="fold-meta">${esc(cat)} · 题目列表</span></div>
      <div class="fold-bar-right">${btn("jump", "进入答题视图 ›", "view-toggle", ids[0] ?? i)}</div>
    </div>` +
      table(
        ["标号", "标题", "分数", "作答状态"],
        ids.map((j) => {
          const q = set.questions[j];
          const st = statusOf(j);
          const stText =
            {
              filled: "已作答",
              right: "答案正确",
              partial: "部分正确",
              wrong: "答案错误",
              self: "已提交 · 自评",
            }[st] || "未作答";
          const displayTitle = cleanTitle(q.title) || questionTitle(j).replace(/^[^\s]+\s+/, "");
          return [
            esc(questionLabel(j)),
            btn("jump", esc(displayTitle), "link", j),
            q.score != null ? esc(q.score) : "—",
            esc(stText),
          ];
        }),
      ),
    panel(i),
    "list",
  );
  const tbl = app.querySelector("table.data");
  if (tbl) math(tbl, { inlineOnly: true });
  window.scrollTo(0, 0);
}

/* ---------- Question Rendering Helpers ---------- */
function scansHtml(paths, caption) {
  if (!import.meta.env.DEV) return "";
  const valid = (paths || []).filter((p) =>
    /^assets\/oop\/[a-z0-9-]+\.webp$/.test(p),
  );
  if (!valid.length) return "";
  return valid
    .map(
      (path, k) =>
        `<a class="scan" href="/private/${path}" target="_blank" rel="noopener" title="点击看大图"><img alt="${caption} ${k + 1}" src="/private/${path}" loading="lazy"></a>`,
    )
    .join("");
}

function optionColsClass(options, isHtml) {
  if (!options.length) return "cols-1";
  const plainLens = options.map((o) => {
    const s = isHtml ? String(o).replace(/<[^>]+>/g, "").trim() : String(o).trim();
    const hasBlock = isHtml && /<pre|<table|<ul|<ol|<img/.test(o);
    return hasBlock ? 999 : s.length;
  });
  const maxLen = Math.max(...plainLens);
  if (options.length <= 4 && maxLen <= 14) return "cols-4";
  if (options.length <= 4 && maxLen <= 46) return "cols-2";
  return "cols-1";
}

function renderReviewHtml(q, v, locked) {
  if (!locked) return "";
  const d = gradeDetail(q, v);
  const verdictLabel =
    d.result === true
      ? "答案正确"
      : d.partial
        ? "部分正确"
        : d.result === false
          ? "答案错误"
          : "请自评";
  const verdictCls =
    d.result === true
      ? "ok"
      : d.partial
        ? "partial"
        : d.result === false
          ? "bad"
          : "self";
  const answerText = Array.isArray(q.answer)
    ? q.answer
        .map((a, k) => `[${k + 1}] ${Array.isArray(a) ? a.join(" / ") : a}`)
        .join("\n")
    : String(q.answer ?? "");
  const hasRefCode = Boolean(q.reference_code && q.reference_code.trim());
  const refScans = scansHtml(q.refs, "解析");
  const origRefScans = scansHtml(q.origRefs, "原卷解析");
  return `<div class="review ${d.result === false ? "bad" : ""}">
    <div class="verdict-grid">
      <span class="verdict-k">评测结果</span>
      <span class="verdict-v ${verdictCls}">${verdictLabel}${q.inferred ? '<span class="inferred-tag">整理者推导</span>' : ""}</span>
      ${d.max > 0 ? `<span class="verdict-k">得分</span><span class="verdict-v">${d.result === null ? "— / " + d.max + " 分（自评）" : d.got + " 分"}</span>` : ""}
    </div>
    <div class="review-body">
      <div class="verdict-k" style="margin-bottom:4px">参考答案</div>
      ${
        hasRefCode
          ? buildCodeCardHtml(q.reference_code, "C++")
          : `<div class="review-ans">${esc(answerText === "?" || !answerText ? "暂无标准答案" : answerText)}</div>`
      }
      ${q.explanation ? `<div class="verdict-k" style="margin:8px 0 4px">解析</div><div class="review-explain">${formatExplain(q.explanation)}</div>` : ""}
      ${refScans}
      ${origRefScans ? `<details class="orig-scans"><summary>查看原卷参考解析扫描</summary>${origRefScans}</details>` : ""}
    </div>
  </div>`;
}

function formatExplain(text) {
  // Escape HTML, then render inline `code` nicely while keeping LaTeX intact
  return esc(text).replace(/`([^`\n]+)`/g, "<code>$1</code>");
}

function renderQuestionCard(j) {
  const r = state(set),
    q = set.questions[j],
    v = r.draft[j],
    locked = !!r.checked[j],
    d = gradeDetail(q, v);

  const label = questionLabel(j);
  const rightMeta = [
    q.author ? `作者 ${esc(q.author)}` : "",
    q.author ? "单位 浙江大学" : "",
    !q.author && q.sourcePages ? `原卷第 ${q.sourcePages.join("、")} 页` : "",
  ]
    .filter(Boolean)
    .join("　");

  const stemContent = q.html
    ? rich(q.html)
    : q.images
      ? scansHtml(q.images, "题面")
      : plainToHtml(q.stem, q.type === "fill");

  let controlsHtml = "";
  if (q.type === "tf") {
    controlsHtml = `<div class="controls opts-tf">
      ${["T", "F"]
        .map((letter) => {
          const chosen = v === letter;
          const cls = [
            "option",
            chosen ? "chosen" : "",
            locked && q.answer === letter ? "opt-right" : "",
            locked && chosen && q.answer !== letter ? "opt-wrong" : "",
          ]
            .filter(Boolean)
            .join(" ");
          return `<button type="button" data-action="pick" data-q="${j}" data-value="${letter}" class="${cls}" aria-pressed="${chosen}" ${locked ? "disabled" : ""}><i>${letter}</i></button>`;
        })
        .join("")}
    </div>`;
  } else if (q.type === "mc" || q.type === "multi") {
    const opts = q.options || [];
    const gridCls = optionColsClass(opts, !!q.html);
    controlsHtml = `<div class="controls opts-grid ${gridCls} ${q.type === "multi" ? "multi" : ""}">
      ${opts
        .map((o, k) => {
          const letter = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[k];
          const chosen = String(v || "").includes(letter);
          const isRight = locked && String(q.answer || "").includes(letter);
          const cls = [
            "option",
            chosen ? "chosen" : "",
            isRight ? "opt-right" : "",
            locked && chosen && !isRight ? "opt-wrong" : "",
          ]
            .filter(Boolean)
            .join(" ");
          return `<button type="button" data-action="pick" data-q="${j}" data-value="${letter}" class="${cls}" aria-pressed="${chosen}" ${locked ? "disabled" : ""}><i>${letter}.</i><div class="option-body">${q.html ? rich(o) : esc(o)}</div></button>`;
        })
        .join("")}
    </div>`;
  } else if (q.type === "fill") {
    // Inline inputs will be hydrated inside .stem; add a hidden marker if fallback needed
    controlsHtml = `<div class="controls fill-fallback" data-fill-fallback="${j}"></div>`;
  } else {
    controlsHtml = `<div class="controls">
      <textarea data-q="${j}" placeholder="输入作答或草稿，提交后对照参考解析自评…" ${locked ? "readonly" : ""}>${esc(v || "")}</textarea>
    </div>`;
  }

  const origScanToggle =
    import.meta.env.DEV && q.origImages && q.origImages.length
      ? `<details class="orig-scans"><summary>查看原卷扫描对照</summary>${scansHtml(q.origImages, "原卷")}</details>`
      : "";

  const showInstantCheckBtn =
    !locked && (!settings.instant || (q.type !== "tf" && q.type !== "mc"));
  const perQActions =
    showInstantCheckBtn || (locked && !r.done)
      ? `<div class="q-foot">
    ${
      showInstantCheckBtn
        ? `<button type="button" class="mini-btn primary-mini" data-action="check-one" data-q="${j}">核对本题</button>`
        : `<button type="button" class="mini-btn" data-action="retry-one" data-q="${j}">重新作答</button>`
    }
  </div>`
      : "";

  const showHeaderTitle =
    q.type !== "tf" && q.type !== "mc" && q.type !== "multi" && cleanTitle(q.title);

  return `<section class="q-card" id="q-${j}" data-q-index="${j}">
    <div class="q-head">
      <div class="q-head-left">
        <span class="q-label">${esc(label)}</span>
        ${q.score != null ? `<span class="q-score">分数 ${esc(q.score)}</span>` : ""}
        ${showHeaderTitle ? `<span class="q-title">${esc(showHeaderTitle)}</span>` : ""}
      </div>
      ${rightMeta ? `<div class="q-head-right">${rightMeta}</div>` : ""}
    </div>
    <div class="stem">${stemContent}</div>
    ${controlsHtml}
    ${perQActions}
    ${renderReviewHtml(q, v, locked)}
    ${origScanToggle}
  </section>`;
}

function hydrateQuestionCard(cardEl, j) {
  const r = state(set),
    q = set.questions[j],
    v = r.draft[j],
    locked = !!r.checked[j],
    d = gradeDetail(q, v);
  const stem = cardEl.querySelector(".stem");
  if (stem) {
    enhanceStem(stem, q, j, v, locked, d);
  }
  // If fill question has no inline .pta-blank-input in stem, render clean labeled inputs in fallback container
  if (q.type === "fill" && Array.isArray(q.answer)) {
    const inlineInputs = cardEl.querySelectorAll(".pta-blank-input");
    const fb = cardEl.querySelector(`[data-fill-fallback="${j}"]`);
    if (inlineInputs.length === 0 && fb) {
      fb.innerHTML =
        '<div class="fallback-fill"><small>按参考文本比对，等价写法请自行核对。</small>' +
        q.answer
          .map((_, k) => {
            const val = Array.isArray(v) ? (v[k] ?? "") : "";
            const ok = d.blankResults?.[k];
            const stCls =
              locked && ok === true
                ? " is-right"
                : locked && ok === false
                  ? " is-wrong"
                  : "";
            return `<label><span>[${k + 1}]</span><span class="pta-blank-wrap${stCls}"><input type="text" class="pta-blank-input" data-q="${j}" data-fill="${k}" value="${esc(val)}" placeholder="填空 ${k + 1}" style="width:28ch" ${locked ? "readonly" : ""}></span></label>`;
          })
          .join("") +
        "</div>";
    }
  }
  const qHead = cardEl.querySelector(".q-head");
  if (qHead) math(qHead, { inlineOnly: true });
  const stemEl = cardEl.querySelector(".stem");
  if (stemEl) math(stemEl);
  const ctrlEl = cardEl.querySelector(".controls");
  if (ctrlEl) math(ctrlEl, { inlineOnly: true });
  const revEl = cardEl.querySelector(".review");
  if (revEl) math(revEl);
}

function refreshQuestionCard(j) {
  const existing = app.querySelector(`#q-${j}`);
  if (!existing) return;
  const tmp = document.createElement("div");
  tmp.innerHTML = renderQuestionCard(j);
  const next = tmp.firstElementChild;
  existing.replaceWith(next);
  hydrateQuestionCard(next, j);
  updateSidebar(j);
}

/* ---------- Main Paper View (Batch Scroll vs Split Code Workspace!) ---------- */
function show(i, opts = {}) {
  index = Math.max(0, Math.min(i, set.questions.length - 1));
  const r = state(set),
    q = set.questions[index];
  r.index = index;
  save();

  if (isCodeType(q.type)) {
    showCodeWorkspace(index);
    return;
  }

  const cat = questionCategory(q);
  const ids = members(cat);
  const showIds = settings.single ? [index] : ids;
  const posInCat = ids.indexOf(index);

  const cardsHtml = showIds.map((j) => renderQuestionCard(j)).join("");
  const allChecked = ids.every((j) => r.checked[j]);

  frame(
    `<div class="fold-bar">
      <div class="fold-bar-left">
        ${btn("toggle", icon(PanelLeft, 16), "fold-btn")}
        <span class="fold-meta">${esc(cat)}（${ids.length} 题${settings.single ? ` · 第 ${posInCat + 1} 题` : ""}）</span>
      </div>
      <div class="fold-bar-right">
        ${btn("toggle-single", settings.single ? "切换整组平铺" : "切换单题模式", "view-toggle")}
        ${btn("focus", focus ? "退出全屏" : "全屏浏览", "view-toggle")}
      </div>
    </div>
    <div class="paper-stream">${cardsHtml}</div>
    <div class="actions">
      ${btn("save", icon(Save, 15) + "保存", "primary")}
      ${!r.done && !allChecked ? btn("check-cat", "核对本组全部", "border") : ""}
      ${!r.done ? btn("finish", "交卷", "border subtle") : btn("summary", "查看成绩", "border")}
    </div>`,
    panel(index),
    "paper",
  );

  for (const j of showIds) {
    const el = app.querySelector(`#q-${j}`);
    if (el) hydrateQuestionCard(el, j);
  }

  bindPaperInputs();

  if (!settings.single && opts.scrollTo !== false) {
    const target = app.querySelector(`#q-${index}`);
    if (target) {
      if (posInCat === 0 && !opts.forceScroll) {
        window.scrollTo(0, 0);
      } else {
        target.scrollIntoView({ behavior: opts.smooth ? "smooth" : "auto", block: "start" });
        if (opts.pulse) {
          target.classList.add("highlight");
          setTimeout(() => target.classList.remove("highlight"), 1100);
        }
      }
    }
  } else {
    window.scrollTo(0, 0);
  }
}

/* ---------- Split-Pane Code Workspace (func / prog / code — Matches Screenshot 5!) ---------- */
function syncLineNumbers(textarea, gutter) {
  if (!textarea || !gutter) return;
  const lineCount = Math.max(1, textarea.value.split("\n").length);
  let text = "";
  for (let n = 1; n <= lineCount; n++) text += n + "\n";
  gutter.textContent = text;
  gutter.scrollTop = textarea.scrollTop;
}

function showCodeWorkspace(i) {
  index = i;
  const r = state(set),
    q = set.questions[i],
    v = r.draft[i] || "",
    locked = !!r.checked[i],
    cat = questionCategory(q),
    ids = members(cat),
    pos = ids.indexOf(i);

  const label = questionLabel(i);
  const cleanedTitle = cleanTitle(q.title);
  const title = cleanedTitle ? `${label} ${cleanedTitle}` : label + " " + cat;
  const prevIdx = pos > 0 ? ids[pos - 1] : null;
  const nextIdx = pos + 1 < ids.length ? ids[pos + 1] : null;
  const stemContent = q.html
    ? rich(q.html)
    : q.images
      ? scansHtml(q.images, "题面")
      : plainToHtml(q.stem, false);
  const note = (r.notes && r.notes[i]) || "";
  const rightMeta = [
    q.author ? `作者 ${esc(q.author)}` : "",
    q.author ? "单位 浙江大学" : "",
    !q.author && q.sourcePages ? `原卷第 ${q.sourcePages.join("、")} 页` : "",
  ]
    .filter(Boolean)
    .join("　");

  frame(
    `<div class="pager">
      <div style="display:flex;align-items:center;gap:8px">
        ${btn("toggle", icon(PanelLeft, 16), "fold-btn")}
        ${btn("group-list", "‹ " + esc(cat), "link", i)}
      </div>
      <strong>${esc(title)}</strong>
      <div style="display:flex;gap:12px">
        ${prevIdx !== null ? btn("jump", "‹ 上一题", "link", prevIdx) : "<span>‹ 上一题</span>"}
        ${nextIdx !== null ? btn("jump", "下一题 ›", "link", nextIdx) : "<span>下一题 ›</span>"}
      </div>
    </div>
    <div class="pta-split ${stackedLayout ? "stacked" : ""}" style="--split-pct:${splitPct}%">
      <div class="pta-pane-left">
        <div class="tabs">
          <button type="button" data-action="ws-tab" data-value="desc" class="${workspaceTab === "desc" ? "on" : ""}">题目描述</button>
          <button type="button" data-action="ws-tab" data-value="ref" class="${workspaceTab === "ref" ? "on" : ""}">参考解析${locked ? " ✓" : ""}</button>
          <button type="button" data-action="ws-tab" data-value="note" class="${workspaceTab === "note" ? "on" : ""}">笔记</button>
        </div>
        <div class="pta-pane-scroll" id="wsLeftScroll">
          ${
            workspaceTab === "desc"
              ? `<h1>${esc(title)} ${q.score != null ? `<span class="q-score">分数 ${esc(q.score)}</span>` : ""}</h1>
                <div class="metadata">
                  ${btn("focus", focus ? "退出全屏" : "全屏浏览")}
                  ${btn("toggle-layout", "切换布局")}
                  <span>${rightMeta}</span>
                </div>
                <div class="stem">${stemContent}</div>
                ${import.meta.env.DEV && q.origImages?.length ? `<details class="orig-scans"><summary>查看原卷扫描对照</summary>${scansHtml(q.origImages, "原卷")}</details>` : ""}`
              : workspaceTab === "ref"
                ? locked
                  ? renderReviewHtml(q, v, true)
                  : `<div class="empty"><p style="margin-bottom:12px">提交本题后即可查看参考答案与解析，也可以直接展开核对。</p>${btn("check-one-ws", "提交并查看参考解析", "primary")}</div>`
                : `<div style="margin-bottom:8px;color:var(--muted);font-size:13px">本地思路笔记（自动保存在当前浏览器）</div>
                   <textarea id="wsNote" style="width:100%;min-height:260px;border:1px solid #d5dae2;border-radius:5px;padding:12px;font-family:var(--mono);font-size:13.5px" placeholder="记录解题思路、边界条件、易错点…">${esc(note)}</textarea>`
          }
        </div>
      </div>
      <div class="pta-resizer" id="wsResizer" title="拖动调整左右宽度"></div>
      <div class="pta-pane-right">
        <div class="editor-bar">
          <span class="lang-pill">C++ (g++)</span>
          <div class="editor-bar-tools">
            ${btn("copy-editor", "复制代码")}
            ${btn("clear-editor", "清空")}
            ${btn("focus", focus ? "退出全屏" : "全屏")}
          </div>
        </div>
        <div class="code-editor-wrap">
          <div class="code-gutter" id="codeGutter">1</div>
          <textarea id="codeEditor" class="code-editor-area" data-q="${i}" spellcheck="false" placeholder="// 在此处编写 C++ 代码，Tab 键自动缩进 4 空格…" ${locked && r.done ? "readonly" : ""}>${esc(v)}</textarea>
        </div>
        <div class="editor-drawer ${drawerCollapsed ? "collapsed" : ""}" id="editorDrawer">
          <div class="editor-drawer-head" data-action="toggle-drawer">
            <span>参考答案 / 自评对照</span>
            <span>${drawerCollapsed ? "▲ 展开" : "▼ 收起"}</span>
          </div>
          <div class="editor-drawer-body">
            ${locked ? renderReviewHtml(q, v, true) : '<p style="color:var(--muted);font-size:13px">点击下方「提交本题作答」后可在此对照参考答案与解析。</p>'}
          </div>
        </div>
      </div>
    </div>
    <div class="actions">
      ${btn("save", icon(Save, 15) + "保存", "border")}
      ${locked && !r.done ? btn("retry-one-ws", "重新作答", "border subtle") : ""}
      ${btn("check-one-ws", locked ? "已提交 · 查看解析" : "提交本题作答", "primary")}
    </div>`,
    panel(i),
    "workspace",
    "is-workspace",
  );

  const leftScroll = document.querySelector("#wsLeftScroll");
  if (leftScroll) {
    const stem = leftScroll.querySelector(".stem");
    if (stem) enhanceStem(stem, q, i, v, locked, gradeDetail(q, v));
    math(leftScroll);
  }
  const drawerBody = document.querySelector(".editor-drawer-body");
  if (drawerBody) math(drawerBody);

  const editor = document.querySelector("#codeEditor");
  const gutter = document.querySelector("#codeGutter");
  if (editor && gutter) {
    syncLineNumbers(editor, gutter);
    editor.addEventListener("scroll", () => {
      gutter.scrollTop = editor.scrollTop;
    });
    editor.addEventListener("input", () => {
      r.draft[i] = editor.value;
      save();
      syncLineNumbers(editor, gutter);
      updateSidebar(i);
    });
    editor.addEventListener("keydown", (e) => {
      if (e.key === "Tab") {
        e.preventDefault();
        const start = editor.selectionStart,
          end = editor.selectionEnd;
        editor.value =
          editor.value.slice(0, start) + "    " + editor.value.slice(end);
        editor.selectionStart = editor.selectionEnd = start + 4;
        r.draft[i] = editor.value;
        save();
        syncLineNumbers(editor, gutter);
        updateSidebar(i);
      }
    });
  }
  const noteEl = document.querySelector("#wsNote");
  if (noteEl) {
    noteEl.addEventListener("input", () => {
      (r.notes ??= {})[i] = noteEl.value;
      save();
    });
  }

  // Draggable splitter
  const resizer = document.querySelector("#wsResizer");
  const splitEl = document.querySelector(".pta-split");
  if (resizer && splitEl) {
    resizer.addEventListener("mousedown", (ev) => {
      if (stackedLayout) return;
      ev.preventDefault();
      const rect = splitEl.getBoundingClientRect();
      const onMove = (m) => {
        const pct = Math.max(
          25,
          Math.min(75, ((m.clientX - rect.left) / rect.width) * 100),
        );
        splitPct = Math.round(pct);
        splitEl.style.setProperty("--split-pct", splitPct + "%");
      };
      const onUp = () => {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    });
  }
}

function bindPaperInputs() {
  const r = state(set);
  app.oninput = (e) => {
    const el = e.target;
    const qIdx = el.dataset.q != null ? Number(el.dataset.q) : index;
    const q = set.questions[qIdx];
    if (!q) return;
    if (el.matches("textarea")) {
      r.draft[qIdx] = el.value;
    } else if (el.hasAttribute("data-fill")) {
      const len = Array.isArray(q.answer) ? q.answer.length : 1;
      const arr = Array.isArray(r.draft[qIdx])
        ? [...r.draft[qIdx]]
        : Array(len).fill("");
      arr[Number(el.dataset.fill)] = el.value;
      r.draft[qIdx] = arr;
      // Auto-grow inline blank input width smoothly
      el.style.width = Math.max(14, Math.min(54, el.value.length + 4)) + "ch";
    } else return;
    save();
    updateSidebar(qIdx);
  };
}

/* ---------- Records & Grades & Summary ---------- */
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
    window.scrollTo(0, 0);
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
  window.scrollTo(0, 0);
}

function summary() {
  focus = false;
  const r = state(set),
    last = r.history.at(-1);
  const totalMax = setScoreInfo(set);
  const scoreGot = set.questions.reduce(
    (sum, q, i) => sum + gradeDetail(q, r.draft[i]).got,
    0,
  );
  frame(
    `<div class="crumb">${btn("home", "← 题集列表")} / ${esc(set.title)}</div>
    <section class="summary-card">
      <small style="color:var(--muted)">整卷结果 · 按题统计${totalMax ? ` · 自动判分得分 ${Math.round(scoreGot * 10) / 10} / ${totalMax} 分` : ""}</small>
      <h1 style="margin:8px 0">${last?.auto ? "答对 " + last.correct + " / " + last.auto + " 题" : "已交卷 · 请对照参考解析自评"}</h1>
      <p style="color:var(--muted)">另有 ${set.questions.length - (last?.auto || 0)} 题需对照参考解析自评，未答的自动批改题计错。</p>
      <div class="numbers">${set.questions
        .map((q, i) => {
          const st = statusOf(i);
          return btn("jump", i + 1, st || "self", i);
        })
        .join("")}</div>
      <p style="color:var(--muted);font-size:13px">点击题号直接跳转到该题查看解析 · 绿色正确，橙色部分正确，红色错误，灰色自评</p>
      <div style="display:flex;gap:12px;margin-top:16px">
        ${btn("restart", "重新练习", "primary")}
        ${btn("jump", "回顾试卷", "border", 0)}
      </div>
      <h4>历次交卷</h4>
      ${r.history
        .slice()
        .reverse()
        .map(
          (h) =>
            `<p>${esc(h.time)}　 ${h.auto ? h.correct + " / " + h.auto + " 题正确" : "自评"}</p>`,
        )
        .join("")}
    </section>`,
    "",
    "grades",
  );
  window.scrollTo(0, 0);
}

/* ---------- Code Card Toolbar Delegation + Global Click Handler ---------- */
function checkSingleQuestion(j) {
  const r = state(set),
    q = set.questions[j];
  if (!q || r.checked[j]) return;
  const d = gradeDetail(q, r.draft[j]);
  const resText =
    d.result === true
      ? "答案正确"
      : d.partial
        ? "部分正确"
        : d.result === false
          ? "答案错误"
          : "自评";
  (r.submissions ??= []).push({
    at: Date.now(),
    time: new Date().toLocaleString(),
    item: j,
    result: resText,
  });
  r.checked[j] = true;
  save();
}

app.onclick = (e) => {
  // Handle PTA code card actions (copy / wrap / fullscreen / fold)
  const codeBtn = e.target.closest("button[data-code-act]");
  if (codeBtn) {
    const card = codeBtn.closest(".pta-code-card");
    const act = codeBtn.dataset.codeAct;
    if (act === "copy") {
      const raw = card?.dataset.raw || "";
      navigator.clipboard?.writeText(raw).then(
        () => toast("已复制代码"),
        () => toast("复制失败"),
      );
    } else if (act === "wrap") {
      card?.classList.toggle("is-wrap");
    } else if (act === "fullscreen") {
      card?.classList.toggle("is-full");
      codeBtn.textContent = card?.classList.contains("is-full") ? "退出全屏" : "全屏";
    } else if (act === "fold") {
      card?.classList.toggle("is-folded");
      codeBtn.textContent = card?.classList.contains("is-folded") ? "展开" : "收起";
    }
    return;
  }

  const drawerToggle = e.target.closest('[data-action="toggle-drawer"]');
  if (drawerToggle) {
    drawerCollapsed = !drawerCollapsed;
    const dr = document.querySelector("#editorDrawer");
    if (dr) {
      dr.classList.toggle("collapsed", drawerCollapsed);
      const span = drawerToggle.querySelector("span:last-child");
      if (span) span.textContent = drawerCollapsed ? "▲ 展开" : "▼ 收起";
    }
    return;
  }

  const b = e.target.closest("button[data-action]");
  if (!b) return;
  const { action, value } = b.dataset,
    r = set && state(set);

  switch (action) {
    case "save":
      save();
      toast("保存成功");
      break;
    case "toggle":
      compact = !compact;
      app.classList.toggle("compact", compact);
      break;
    case "focus":
      focus = !focus;
      app.classList.toggle("focus", focus);
      if (page === "workspace") showCodeWorkspace(index);
      break;
    case "toggle-layout":
      stackedLayout = !stackedLayout;
      showCodeWorkspace(index);
      break;
    case "toggle-mode":
      settings.instant = !settings.instant;
      saveSettings();
      toast(settings.instant ? "已切换为即时批改模式" : "已切换为整卷模拟模式");
      if (page === "paper") show(index, { scrollTo: false });
      else if (page === "workspace") showCodeWorkspace(index);
      break;
    case "toggle-single":
      settings.single = !settings.single;
      saveSettings();
      show(index);
      break;
    case "ws-tab":
      workspaceTab = value;
      showCodeWorkspace(index);
      break;
    case "copy-editor": {
      const ed = document.querySelector("#codeEditor");
      if (ed)
        navigator.clipboard?.writeText(ed.value).then(
          () => toast("已复制代码"),
          () => toast("复制失败"),
        );
      break;
    }
    case "clear-editor": {
      const ed = document.querySelector("#codeEditor");
      if (ed && confirm("清空当前代码草稿？")) {
        ed.value = "";
        r.draft[index] = "";
        save();
        syncLineNumbers(ed, document.querySelector("#codeGutter"));
        updateSidebar(index);
      }
      break;
    }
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
          ["未作答", "已作答", "答案正确", "部分正确", "答案错误", "已提交自评"]
            .map(
              (t, i) =>
                '<span class="' +
                ["", "filled", "right", "partial", "wrong", "self"][i] +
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
        `<label><span>题目字号</span><select id="size">${[14, 15, 16, 18, 20].map((v) => "<option " + (v === settings.size ? "selected" : "") + ">" + v + "</option>").join("")}</select></label>
         <label><span>显示计时器</span><input id="timer" type="checkbox" ${settings.clock ? "checked" : ""}></label>
         <label><span>即时批改（选完判断/单选立即判分）</span><input id="instant" type="checkbox" ${settings.instant ? "checked" : ""}></label>
         <label><span>客观题单题模式（关闭则按 PTA 整组平铺）</span><input id="single" type="checkbox" ${settings.single ? "checked" : ""}></label>
         <div style="text-align:right;margin-top:16px">${btn("apply", "确定", "primary")}</div>`,
      );
      break;
    case "apply":
      settings.size = Number(document.querySelector("#size").value);
      settings.clock = document.querySelector("#timer").checked;
      settings.instant = document.querySelector("#instant").checked;
      settings.single = document.querySelector("#single").checked;
      saveSettings();
      document.documentElement.style.setProperty("--size", settings.size + "px");
      app.querySelector("dialog").close();
      if (page === "paper") show(index, { scrollTo: false });
      else if (page === "workspace") showCodeWorkspace(index);
      break;
    case "overview":
      set ? examOverview() : home();
      break;
    case "home":
      home();
      break;
    case "switch-cat": {
      const ids = members(value);
      if (ids.length) show(ids[0], { scrollTo: true });
      break;
    }
    case "group-list":
      list(+value);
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
      list(index);
      break;
    case "choose":
      set = course.sets.find((s) => s.id === value);
      show(state(set).index || 0);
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
    case "filter":
      filter = value;
      home();
      break;
    case "open":
      set = course.sets.find((s) => s.id === value);
      workspaceTab = "desc";
      state(set).done ? summary() : show(state(set).index || 0);
      break;
    case "jump": {
      const targetIdx = +value;
      const targetQ = set.questions[targetIdx];
      const sameCategoryBatch =
        page === "paper" &&
        !settings.single &&
        !isCodeType(targetQ.type) &&
        questionCategory(targetQ) === questionCategory(set.questions[index]);
      if (sameCategoryBatch) {
        index = targetIdx;
        r.index = targetIdx;
        save();
        updateSidebar(targetIdx);
        const card = app.querySelector(`#q-${targetIdx}`);
        if (card) {
          card.scrollIntoView({ behavior: "smooth", block: "start" });
          card.classList.add("highlight");
          setTimeout(() => card.classList.remove("highlight"), 1100);
        }
      } else {
        workspaceTab = "desc";
        show(targetIdx, { forceScroll: true, pulse: true });
      }
      break;
    }
    case "pick": {
      const qIdx = b.dataset.q != null ? Number(b.dataset.q) : index;
      const q = set.questions[qIdx];
      if (r.checked[qIdx]) return;
      const old = r.draft[qIdx] || "";
      r.draft[qIdx] =
        q.type === "multi"
          ? old.includes(value)
            ? old.replace(value, "")
            : [...old, value].sort().join("")
          : value;
      index = qIdx;
      r.index = qIdx;
      save();
      if (settings.instant && (q.type === "tf" || q.type === "mc")) {
        checkSingleQuestion(qIdx);
      }
      refreshQuestionCard(qIdx);
      break;
    }
    case "check-one": {
      const qIdx = Number(b.dataset.q);
      checkSingleQuestion(qIdx);
      refreshQuestionCard(qIdx);
      break;
    }
    case "retry-one": {
      const qIdx = Number(b.dataset.q);
      delete r.checked[qIdx];
      save();
      refreshQuestionCard(qIdx);
      break;
    }
    case "check-one-ws": {
      checkSingleQuestion(index);
      workspaceTab = "ref";
      drawerCollapsed = false;
      showCodeWorkspace(index);
      break;
    }
    case "retry-one-ws": {
      delete r.checked[index];
      save();
      workspaceTab = "desc";
      showCodeWorkspace(index);
      break;
    }
    case "check-cat": {
      const cat = questionCategory(set.questions[index]);
      for (const j of members(cat)) checkSingleQuestion(j);
      show(index, { scrollTo: false });
      toast("本组题目已全部核对");
      break;
    }
    case "submission": {
      const [id, n] = JSON.parse(value);
      set = course.sets.find((s) => s.id === id);
      show(n, { forceScroll: true, pulse: true });
      break;
    }
    case "finish": {
      const left = set.questions.length - count(set);
      if (
        !confirm(
          left > 0
            ? `还有 ${left} 题未完成，确认交卷？`
            : "确认交卷并查看成绩？",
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
        save();
        show(0);
      }
      break;
  }
};

window.addEventListener("hashchange", () => {
  const target = courses.find((c) => "#" + c.id === location.hash);
  if (target && target !== course) {
    course = target;
    localStorage.setItem("course", course.id);
    filter = "全部";
    search = "";
    home();
  }
});

home();
