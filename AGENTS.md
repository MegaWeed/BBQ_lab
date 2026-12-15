# AGENTS.md：给 AI 开发助手的项目说明

> 本文件写给接手本项目的 AI agent（Claude Code、Codex、Cursor 等）以及使用它的同事。
> 动手前请完整读一遍。**第 6 节「PR 规则」是硬性要求。**

---

## 1. 项目是什么

**大川家 Home BBQ Lab**（烧烤店，Richmond BC）内部用的「盘货订货」网页，员工用手机/iPad 打开：

- 盘点各部门的食材，勾出今天要订的货，填数量和单位，一键复制成文字发微信给供应商。
- 单独一个「烤串库存」页，盘烧烤食材的已穿/未穿数量，算出还要穿多少串。

线上地址（GitHub Pages，`main` 分支根目录）：<https://megaweed.github.io/BBQ_lab/>

**技术栈：纯静态 HTML + CSS + 原生 JS。** 没有构建步骤、没有 npm、没有框架、没有后端。
这是刻意的选择：店里的人要能直接双击 `index.html` 打开，也要能自己改 `data/items.js` 加食材。
**不要**引入打包工具、TypeScript、React/Vue、npm 依赖或后端，除非仓库主人明确要求。

用户界面全是中文，面向不懂技术的厨房员工：按钮要大、字要少、操作要少。

---

## 2. 文件结构

```
index.html              订货页（主页面）
skewer.html             烤串库存页
hours.html              工时计算页
pos.html                点单 / 结账页
css/style.css           订货页样式（含 iPad 布局、深色模式）
css/skewer.css          烤串库存页样式（在 style.css 之上追加）
css/hours.css           工时页样式（在 style.css 之上追加）
css/pos.css             点单页样式（在 style.css 之上追加）
js/search.js            模糊搜索（全局对象 Fuzzy），两个页面共用
js/app.js               订货页全部逻辑（IIFE，暴露 window.App）
js/skewer.js            烤串库存页全部逻辑（IIFE）
js/hours.js             工时页全部逻辑（IIFE，不依赖食材数据）
js/pos.js               点单页全部逻辑（IIFE，暴露 window.POS）
js/textprint.js         订货页、烤串页共用：把文字通过 Star PassPRNT 打到 INV_PRINTER（window.TextPrint）
data/config.js          部门标签、单位、换日时间、烧烤小分类
data/items.js           食材数据
data/menu.js            点单菜单、价格、桌号、税率、付款方式
img/                    图标（icon.svg / icon-180/192/512.png），食材图片也放这里
manifest.webmanifest    添加到主屏幕用
.nojekyll               让 GitHub Pages 不走 Jekyll，别删
README.md               给店里人看的使用说明（中文）
AGENTS.md               本文件
```

脚本加载顺序（两个页面都一样，不要打乱）：
`data/config.js` → `data/items.js` → `js/search.js` → `js/app.js` 或 `js/skewer.js`（工时页只加载 `js/hours.js`）。
`index.html` 末尾还异步加载了 jsdelivr 上的 `pinyin-pro`，只给没填 `py` 的食材兜底生成拼音；离线也要能正常用。

---

## 3. 数据格式

### 3.1 `data/items.js`

用 `window.ITEMS = [...]` 而不是 `.json` 文件，是为了**双击本地文件也能打开**（`file://` 下 fetch JSON 会被浏览器拦）。**不要改成 fetch JSON。**

每行一种食材，内容是合法 JSON 对象：

```js
{"id": "lc04", "name": "粉丝", "aliases": ["龙口粉丝", "细粉"], "tags": ["凉菜", "烧烤"], "unit": "袋", "stock": null, "image": "", "py": "fen si", "cat": "海鲜", "skewer": false},
```

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `id` | 是 | 唯一编号。前缀：凉菜 `lc`、铁板 `tb`、炒锅 `cg`、烧烤 `sk`。**已有 id 永远不要改、不要复用**，localStorage 里的记录按 id 存，改了历史就对不上。删食材就删整行，新食材取新编号。 |
| `name` | 是 | 显示名称 |
| `aliases` | 否 | 别名，**只用于搜索，界面上不显示** |
| `tags` | 是 | 所属部门，可多个，必须是 `config.js` 里 `TAGS` 的名字（没列的会自动补一个颜色，但应该去 config 里加上） |
| `type` | 是 | 菜品类型（第二种分类），必须是 `config.js` 里 `TYPES` 的名字，一样食材只填一个；缺省按「其他」 |
| `unit` | 是 | 默认订货单位 |
| `stock` | 否 | 预留，目前填 `null` |
| `image` | 否 | 图片路径如 `"img/xxx.jpg"`，空字符串则显示首字 |
| `py` | 否 | 拼音，空格分隔，ü 写 `v`，用于拼音/首字母搜索 |
| `cat` | 否 | 只对烧烤：羊肉/牛肉/猪肉/鸡肉/素菜/海鲜。**只用来排序，界面上不显示**（这是店主明确要求的） |
| `skewer` | 否 | 只对烧烤：`true` 要穿串（记已穿+未穿），`false` 不穿串（只记一个库存） |

数组里的顺序就是界面上的顺序（烧烤页先按 `cat` 再按数组顺序）。

### 3.2 `data/config.js`

- `window.TAGS`：部门列表 `{name, color}`，顺序决定筛选栏和订货单分组顺序。目前：凉菜、烧烤、炒锅、铁板、通用。
- `window.TYPES`：菜品类型 `{name, color}`（肉类、海鲜、蔬菜、豆制品、面制品、速冻小吃、蛋奶、调料、干货、其他），顺序决定类型筛选和按类型分组的顺序。
- `window.DAY_CUTOFF_HOUR = 5`：凌晨 5 点前都算前一天（店里下班晚）。
- `window.UNITS`：订货弹框里的可选单位。
- `window.BBQ_CATS`：烧烤小分类的排序顺序。

### 3.3 浏览器本地存储（localStorage）

数据只存在各自手机的浏览器里，没有服务器同步。

| key | 页面 | 结构 |
| --- | --- | --- |
| `bbq-inv-v1` | 订货页 | `{ days: { "YYYY-MM-DD": { items: { [id]: { s: "add"\|"skip"\|"hold", q, u } }, note } }, prefs: {...}, last: { [id]: { q, u } } }`，保留最近 30 天 |
| `bbq-hours-v1` | 工时页 | `{ weeks: { "周一的日期 YYYY-MM-DD": { "0"~"6"(周一~周日): { in: "HH:MM", out: "HH:MM" } } }, who: 名字 }`，保留最近 26 周 |
| `bbq-pos-v1` | 点单页 | `{ open: { 桌号: { items: [{ n 名称, o 口味, p 单价(分), a 是否酒, q 份数 }], note, t0 } }, days: { "YYYY-MM-DD": [{ no, t 桌号, t0, t1, items, note, pay, sub, gst, pst, total }] } }`，金额单位是分，保留最近 120 天 |
| `bbq-skewer-v1` | 烤串页 | `{ days: { "YYYY-MM-DD": { [id]: { a: 已穿, r: 未穿, s: 库存 } } }, targets: { [id]: 目标（单位同已穿） }, units: { "id:字段": 改过的单位 }, prefs }` |

烤串页的「订」按钮会直接读写 `bbq-inv-v1`，两个页面共用一张订货单。

**改存储结构要向后兼容**：旧数据要能读（缺字段给默认值），不要随便改 key 名。真要做不兼容的改动，换新 key（如 `-v2`）并写迁移代码，PR 里写清楚。

---

## 4. 已有功能和产品决定（改之前先了解）

订货页 `index.html`：
- **滑卡模式**：一次一张卡，右滑订货、左滑跳过、上滑待定，可撤销。**这里不填数量。**
- **列表模式**：每行一个「订」开关；第二排筛选 全部/未订/已订。
- **部门标签**多选筛选，两种模式共用。
- **两种分类**：标签栏最前面的「区域 | 类型」切换按区域（`tags`）还是按菜品类型（`type`）筛选，订货单和复制文本也按当前方式分组。`prefs.by` = `"tag"`/`"type"`，`prefs.types` 记类型多选。
- **搜索**：名称、别名、拼音全拼、拼音首字母、错别字容错（见 `js/search.js`）。
- **订货单**：按部门分组；数量只在这里的大弹框里填（数量快捷键 + 单位快捷键 + 自定义单位），记住每个食材上次的数量单位；待定项可转订货；备注；「复制文本」（待定项不复制）；「历史」看最近 30 天。
- 店主明确**不要**的东西：卡片上显示别名、「今日库存」、「分享」按钮。列表里跳过按钮文字是「过」。

烤串库存页 `skewer.html`：
- 只列 `tags` 含「烧烤」的食材，按 `cat` 排序但**不显示分类**。
- 穿串食材记「已穿」和「未穿」；不穿串的只记「库存」。默认单位是「盒」（`config.js` 的 `SKEWER_UNIT`），弹框里可按食材、按字段改单位并记在 `units` 里。
- 点数字弹大框，「下一个 ›」连续盘点；可「沿用上次的数」；点名字设目标（单位同已穿），显示「还要穿 N 盒」，有「要穿」筛选。
- 底部「复制盘点」和「汇总」。汇总页分「要串」（目标 − 已穿）、「要进」（穿串的：目标 − 已穿 − 未穿，两者单位不同时未穿为 0 才按要串数算；不穿串的：目标 − 库存）和「够了」，要进的可直接「订」。不穿串的食材也能设目标。

工时页 `hours.html`：
- 周一到周日七行，每天「来」「走」两个时间（原生时间选择器盖在自定义显示上），自动算当天小时数和本周合计；走 ≤ 来 时按跨夜加 24 小时。
- 可翻上一周/下一周；顶部可填名字；「复制」整周文字；「清空本周」要点两下。
- 订货页顶栏有「工时」入口。

布局：手机优先；`min-width: 768px` 和 `1100px` 两档是 iPad/平板布局；支持深色模式和 iPhone 安全区。**任何 UI 改动都要在手机竖屏宽度（约 375px）和 iPad 宽度（约 820px / 1180px）下都看一遍。**

---

## 5. 开发约定

- 原生 ES2020+，不加依赖。每个页面的 JS 是一个 IIFE，`"use strict"`。
- 代码注释、界面文案、提交说明用中文均可；变量名用英文。
- 跟随现有风格：2 空格缩进、双引号、紧凑写法。不要整文件重新格式化（会让 diff 巨大、无法 cherry-pick）。
- 插入 HTML 的用户数据要经过 `esc()` 转义。
- 改了 `items.js` 后检查：是合法 JS、`id` 不重复、`tags` 都在 `TAGS` 里。可用：
  ```bash
  node -e 'global.window={};require("./data/config.js");require("./data/items.js");const ids=window.ITEMS.map(x=>x.id);const d=ids.filter((x,i)=>ids.indexOf(x)!==i);const tags=new Set(window.TAGS.map(t=>t.name));const bad=window.ITEMS.filter(x=>!(x.tags||[]).every(t=>tags.has(t)));console.log(window.ITEMS.length,"items; dup ids:",d,"; unknown tags:",bad.map(x=>x.id))'
  ```
- 面向店里人的用法变化要同步更新 `README.md`。

### 测试

没有自动化测试。改完必须手动验证：

1. 本地起个静态服务器：`python3 -m http.server 8000`，打开 `http://localhost:8000/` 和 `/skewer.html`。也要确认双击 `index.html`（`file://`）能用。
2. 浏览器开发者工具切到手机视图（iPhone 宽度）和 iPad 视图各看一遍，控制台不能有报错。
3. 走一遍受影响的流程（滑卡/列表/搜索/订货单/复制/烤串页盘点等）。
4. 涉及存储的改动：带着旧的 localStorage 数据刷新一次，确认不报错、不丢数据。

有 Playwright 的话可以用无头浏览器截图自查，但不要把测试框架或 `node_modules` 提交进仓库。

### 部署

GitHub Pages 从 `main` 分支根目录自动发布，合并到 `main` 后一两分钟生效。**合并即上线**，所以不要往 `main` 直接推，一律走 PR。

---

## 6. PR 规则（必须遵守）

店主会**按需挑选（cherry-pick）PR** 合并或回滚，所以每个 PR 必须分类清楚、小而独立。

### 6.1 一个 PR 只做一件事

- **一个 PR = 一个功能 / 一个 bug 修复 / 一批同类数据修改**。不要把新功能和 bug 修复、重构、改数据混在一起。
- 做功能时顺手发现了别的 bug：另开分支、另开 PR，别塞进当前 PR。
- 不做和本 PR 无关的格式化、改名、挪文件。
- 尽量小。大功能拆成几个可以各自独立合并的 PR（每个 PR 合进去后网站都要能正常用）。

### 6.2 每个 PR 都能单独 cherry-pick

- 分支**从最新的 `main` 拉出**，命名 `<类型>/<简短英文描述>`，如 `feat/order-export-csv`、`fix/swipe-undo-crash`。
- **不依赖其他未合并的 PR**。实在必须依赖，在 PR 描述里写明「依赖 #编号，需先合并」，并尽量避免。
- 合并前**rebase 到最新的 `main`**，解决冲突；不要把 `main` merge 进功能分支。
- 提交保持干净：一个 PR 最好整理成 1 个（最多几个逻辑清楚的）commit，不要留 “wip”、“fix typo” 这种碎提交。仓库主人可能用 squash merge，也可能直接 cherry-pick commit，两种都要能用。
- 每个 commit 自身都应让网站可以正常运行。

### 6.3 分类：标题前缀 + 标签

PR 标题格式：`<类型>: <中文简述>`，例如 `feat: 订货单支持按供应商分组`、`fix: iPad 横屏滑卡按钮被遮挡`。
同时给 PR 打上对应的 GitHub 标签：

| 类型前缀 | 含义 | 标签 |
| --- | --- | --- |
| `feat` | 新功能 | `enhancement` |
| `fix` | bug 修复 | `bug` |
| `data` | 只改食材数据 / 配置（`data/` 下） | `data` |
| `style` | 只改样式、布局，不改行为 | `style` |
| `refactor` | 重构，不改行为 | `refactor` |
| `docs` | 只改文档（README、AGENTS.md） | `documentation` |
| `chore` | 其他杂项（图标、manifest、仓库配置等） | `chore` |

commit 信息也用同样的前缀（`feat: ...`、`fix: ...`）。一个 PR 只能有**一个**类型；如果觉得需要两个类型，说明该拆成两个 PR。

### 6.4 PR 描述要写清楚

用仓库里的 PR 模板（`.github/pull_request_template.md`），至少包含：

- **类型**：上表之一
- **做了什么 / 为什么**：店主能看懂的中文
- **影响范围**：改了哪些文件，影响订货页还是烤串页
- **是否改了 localStorage 结构**：如果是，旧数据怎么兼容
- **怎么验证的**：手机宽度、iPad 宽度各测了什么；有截图更好
- **依赖**：是否依赖其他 PR（应该是「无」）

### 6.5 其他

- 不要直接推 `main`，不要 force-push `main`。
- 不要合并自己的 PR，由仓库主人审核合并。
- 不要提交密钥、个人信息、`node_modules`、编辑器配置、截图文件。

---

## 7. 常见任务速查

- **加/改食材**：只改 `data/items.js`（必要时 `config.js`），类型 `data`。新 id 接着该前缀最大编号往后排。
- **加部门**：`config.js` 的 `TAGS` 加一项，食材 `tags` 里引用它。类型 `data`。
- **改界面文字**：在对应 `.html` 或 JS 模板字符串里找。
- **改换日时间**：`config.js` 的 `DAY_CUTOFF_HOUR`。
- **拿不准店主想要什么**：先问，别猜着做一大堆。店主不在线时，做最小、最容易回滚的版本，并在 PR 里写清楚你的理解。
