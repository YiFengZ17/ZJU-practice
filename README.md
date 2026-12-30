# 浙大刷题台 · ZJU Practice

纯前端多课程刷题平台（仿 PTA 组织与交互风格），基于 Vite、原生 JavaScript、KaTeX 与 DOMPurify，零后端、无需账号，作答进度与成绩保存在当前浏览器 `localStorage`。

- **在线体验（GitHub Pages）**：[https://yifengz17.github.io/ZJU-practice/](https://yifengz17.github.io/ZJU-practice/)
  - 面向对象程序设计（OOP）：`https://yifengz17.github.io/ZJU-practice/#OOP`（21 套题集，325 题）
  - 高级数据结构与算法分析（ADS）：`https://yifengz17.github.io/ZJU-practice/#ADS`（42 套题集，900 题）
  - [数值分析（NA）](https://yifengz17.github.io/ZJU-practice/#NA)（3 套期末重建卷，44 题）
  - [计算机系统原理（CO）](https://yifengz17.github.io/ZJU-practice/#CO)（7 套 RISC-V 复习卷，149 题）

## 特性

- **PTA 风格组织方式**：
  - 判断题 / 单选题 / 多选题 / 结果填空题 / 程序填空题 / 代码改错题按题型整组平铺滚动展示，左侧题号网格支持平滑定位。
  - 函数题 / 编程题 / 代码补全进入左右分栏代码工作区（支持上下布局切换、拖拽调宽、行号同步与 Tab 缩进）。
- **代码行内填空与自动判分**：
  - 带行号和 C++ 语法高亮的 `[ C++ ]` 代码卡片，程序填空题输入框直接嵌入对应代码行内，支持单空分值角标、部分得分及等价写法容错。
  - 支持「即时批改」与「整卷模拟」两种作答模式。

## 本地运行

```bash
nvm use 24 # 或安装 Node 24
npm ci
./start.sh # 启动于 http://localhost:5173/
```

## 测试与构建

```bash
npm test               # 校验公开与静态题库结构、判分与配图路径
npm run build          # 构建静态产物至 dist/
node tests/render.mjs  # 批量校验 ADS 与 OOP 全部题目的 HTML 与 KaTeX 渲染
node tests/browser.mjs # Playwright 端到端交互校验（需先启动开发服务）
```

## 题库与版权说明

- ADS 题库数据与配图源自公开项目 [escape-Victor/zju-ads-practice](https://github.com/escape-Victor/zju-ads-practice)，仅供个人复习交流，题目与解析版权归课程组及原作者所有。
- OOP 题库包含 6 套基于课内展示代码整理的「专题训练」、4 套随堂练习与 11 套历年期中/期末真题（均已提取为纯文本与 C++ 代码，原卷 PDF 与扫描图仅保留在本地 `private/` 目录，不随公开仓库分发）。
- NA 收录 2022–2023 至 2024–2025 秋冬学期的期末重建卷。解答为整理者推导，非官方答案。CO 收录期中、期末、复习样卷与回忆卷，按配套参考答案整理。两门课均仅发布结构化题目与解答，不上传源 PDF 或个人批注。证明、计算和汇编等开放题交卷后对照参考解答自评。
- 仓库推送至 `main` 分支后，通过 `.github/workflows/deploy.yml` 自动测试、构建并部署至 GitHub Pages。

## 回归测试和性能

构建后运行 `npm run test:ui`，首次使用需执行 `npx playwright install chromium`。测试会自行启动和关闭本地服务。运行 `npm run bench` 测量编辑器连续输入和保存。详见[不变量、证明范围与反例](INVARIANTS.md)。
