# 浙大刷题台 · ZJU Practice

本地多课程练习站，使用 Vite、原生 JavaScript、KaTeX 和 DOMPurify。无需账号，无后端，不连接 PTA。本站独立实现，未引入原站应用代码。

## 启动

在 WSL2 中进入 ~/projects/zju-practice，运行 ./start.sh，再访问 http://localhost:5173/ 。脚本使用 nvm 的 Node 24。当前机器已安装依赖，新环境先执行 nvm install 24 和 npm ci。固定使用同一浏览器和地址，切换域名、端口或清除站点数据会影响进度。

## 添加课程与题集

- 原始 PDF、截图、文档可放 private/inbox/ 等待整理。不会自动识别。
- 私人题库写入 private/courses.json，顶层是课程数组。相同课程 id 追加题集，其他 id 新增课程。修改后刷新。
- 可随项目发布的课程放 banks/，每个 JSON 文件是一个课程对象。详见 banks/oop.json，其中包含五种题型的完整示例。
- 课程 id 和同一课程内题集 id 必须唯一。作答使用课程、题集和题目顺序定位，已有试卷改顺序时请更换题集 id。

例如向本地 OOP 追加一组题目：

```json
[
  {
    "id": "OOP",
    "name": "面向对象程序设计",
    "sets": [{
      "id": "oop-review-01",
      "kind": "章节练习",
      "title": "继承与多态",
      "questions": [{
        "type": "tf",
        "stem": "C++ 构造函数可以是虚函数。",
        "answer": "F",
        "explanation": "构造函数不能声明为 virtual。"
      }]
    }]
  }
]
```

题干 stem 使用纯文本，可含 LaTeX。tf 填 T 或 F。mc、multi 提供 options 数组，答案使用按字母升序排列的选项，如 BD。fill 在题干标出 [1]、[2]，answer 填字符串数组，逐空去首尾空格后全部匹配才记对。prog、func、code 以字符串提供参考解，学生自行核对。缺答案可设置 ungraded 为 true。按答对题数统计，不折算原卷分值。

## 数据与测试

本机 private/exams.json、private/pintia.json 和 private/assets/ 来自 [escape-Victor 的公开 ADS 题库](https://github.com/escape-Victor/zju-ads-practice)，仅供个人复习。题目与解析归课程组和原作者所有。部分答案是整理者推导的，部分原卷缺题或缺图。未逐题校订。私有文件只在本地开发时读取，勿将开发端口公开或直接发布整个目录。默认构建 npm run build 只发布 dist/，含原创样例。Git 忽略 private/，换机器需另行备份。

- npm test 校验题库结构、判分和配图路径。
- 启动开发站后运行 node tests/browser.mjs 验证交互，node tests/render.mjs 批量检查本地 ADS 题面。新环境先运行 npx playwright install chromium --only-shell。
- src/model.js 负责 ADS 数据适配和判分，src/content.js 渲染富文本，src/main.js 管理界面和本地记录。

## 开发计划

1. 用首批 OOP 资料验证题库格式，标记来源、年份、知识点和答案可信度。建立稳定题目 ID 与进度迁移，加入导入前校验。
2. 增加错题重练、收藏、题集随机抽题、限时模拟、按原卷分值计分和记录导出。
3. 按真实题目评估 C++ 测试用例与隔离执行方案，再接入代码判题。当前不执行任何学生代码。

## 本地 OOP 资料

访问 http://localhost:5173/#OOP 。原卷副本与索引位于 private/oop/，题面和解析分开存放在 private/assets/oop/。private/courses.json 中 source 为 oop-pdfs 的记录在本地取代示例题集。补充新题时追加独立课程对象或题集，不覆盖已有数据。written 类型支持原卷图片、草稿及自评。原卷资料不随公开构建发布。
