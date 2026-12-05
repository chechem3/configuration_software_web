---
title: 组态软件平台化一期：可视化编辑器、图纸管理与移动端适配
summary: 把 CAN 遥测 demo 升级成小型组态平台——界面改用 Vue 3 实现：可视化编辑器、图纸保存与多端共享、手机端只读查看，数据继续用 demo 模拟器
status: Draft          # Idea / Draft / Locked / Done
class: L
type:
language: zh
packages: [web, simulator]
requirements: []
tracker: pending
mr:                   # gsw-ship 开完 MR/PR 后填链接
---

## Why

原话（2026-12-05，ZCode 会话）：

> git@github.com:chechem3/configuration_software_web.git 这个是我前两天调研的基于 Web 的组态软件，帮我clone 到本地，我们继续完善和开发

选型回答（同日，问"这一轮开发先做哪个方向"）：

> 数据的话还是 demo 数据。重点是在可视化编辑、组态平台化以及演示效果，还有一些在手机上的显示效果

补充原话（同日，看过第一版方案后）：

> 手机版的只能去查看，不能编辑，只能在电脑上编辑。

> 看一下方案是不是可以改成使用现成的web框架，比如说 VUE，而不是从头搓JavaScript，

背景：2026-12-03 的调研（[20261203_opensource_web_scada.md](20261203_opensource_web_scada.md)，research，Done）
选定 Meta2d.js 并做了 CAN 遥测 demo（模拟器 50 Hz WebSocket + 四个实时页面），"自定义数据流 → 实时显示"链路已验证。
调研结论指出的短板：Meta2d.js 只有内置基础编辑（拖动/缩放/增删），没有属性面板和图元库，页面靠代码生成；
工程细节（断线重连、容器尺寸等）要自己补。接真实 CAN 的落地路径本期不做，数据继续用模拟器。

## Ideas and options

这个人点名的方向（2026-12-05）：

- 可视化编辑——引擎只有内置基础编辑，要补面板
- 组态平台化——图纸管理、保存加载
- 演示效果——更好看的页面与控件
- 手机上的显示效果——手机端只查看，编辑只在电脑上做
- 数据继续用 demo 模拟器（真实 CAN 暂不接）
- 用现成的 web 框架（比如 Vue），不从头手写 JavaScript

方案备选（本计划里选定的写进 Decision）：

- 前端框架：Vue 3（选）／React／Svelte／原生 TypeScript + DOM（第一版的选择，这个人否了）
- Vue 的使用范围：Vue 做全部界面，画布与数据链路保持纯 TypeScript（选）／整个 web 端重写成 Vue 组件／只给新面板用 Vue、现有工具条继续手写
- 界面组件库：Naive UI（选）／Element Plus／不用组件库
- 图纸存储：工控机侧文件（选）／浏览器 localStorage（不跨设备）／独立后端服务（多一个进程）

## Decision

1. **一期范围** = 四件事：
   - **可视化编辑器**：编辑模式下出现图元库面板（左）、属性面板（右）、工具条（保存/撤销/重做/删除/适配）。
     图元可从库添加进画布；选中图元后在属性面板改位置尺寸、样式、数据点绑定、触发器、点击事件。
   - **图纸管理**：页面列表（内置页 + 用户图纸）、新建（空白或复制现有页起步）、保存到工控机、打开、
     重命名、删除；数据源地址与数据点在编辑器里可配置（可一键填入 demo 的 27 个信号）。
   - **手机端（只查看，不能编辑）**：手机浏览器自动打开「手机版图纸」（竖屏可读的驾驶舱精简版，
     代码生成的内置页）；单指点按页签可切换；运行模式下由宿主层补双指缩放/平移。
     **电脑之外的设备没有任何编辑入口**：不渲染编辑按钮、运行时的 `setEditing` 直接拒绝、
     编辑器代码在这些设备上根本不下载（懒加载，见 Detailed design）。
   - **演示效果**：用新编辑器从零搭一张新演示页作为验收演示（不写页面代码），
     证明"不懂代码的人也能配图"；此后加页面/控件都走编辑器。
2. **图纸存工控机侧**：simulator 进程加一组 HTTP API，图纸以 JSON 文件落 `drawings/` 目录。
   理由：部署拓扑是"工控机一台 + 局域网多端浏览器"，编辑在电脑、查看在手机，图纸必须跨设备共享；
   simulator 已有 http server，加只读写文件的接口成本最低。浏览器 localStorage 只做未保存草稿。
3. **界面用 Vue 3 实现，不再手写 DOM**（这个人 2026-12-05 提出，已实测可行）：
   - Vue 负责**全部界面**：应用壳、工具条、断线横幅、页面管理、编辑器面板、手机端提示。
   - **画布与数据链路保持纯 TypeScript**（开图纸、历史曲线、断线重连），不写成 Vue 组件；
     现有图纸"零件"（`views/`、`pens.ts`、`signals.ts`、`theme.ts`、`public/pens/`）原样不动——
     它们是数据和 Canvas 绘制，不是界面。
   - 两边只通过**一个响应式状态文件**（`store.ts`）相连：运行时写、界面读。
   - 理由：属性面板、页面列表正是"数据一变、界面跟着变"的表单型界面，交给框架最省事；
     而已验证的 50 Hz 数据链路不碰，回归风险最小。
   - 现有的工具条和断线横幅（`index.html` 里的标记、`main.ts` 里的事件处理、`style.css` 里的样式）
     随基座一起迁成 Vue 组件，迁完先过一遍现状回归再加功能。
4. **图纸格式沿用引擎的 `Meta2dData`**（已验证导出/导入无损），外面包一层信封（见 Modules and data）。
   内置页仍是代码模板页：不可覆盖、只可复制成用户图纸起步。
5. **一期单人不加锁**：并发保存以最后写入为准，接口幂等（工控场景单人编辑可接受，局限写在实现注释里）。
6. **界面组件库用 Naive UI，只在编辑器里用**：编辑器面板里的数字输入、下拉、颜色选择器、开关、页签、
   树、表格都用现成的，不自己画。入口部分（手机也会下载的工具条、横幅、页面列表）不用组件库，
   沿用现有样式——体积小、外观不变。编辑器整块"懒加载"：电脑上点"编辑模式"时才下载。
   备选 Element Plus：更流行，但样式要么整包带上（366 KB），要么逐个组件手工引，要么加自动导入插件；
   两者懒加载后的体积相当。换库只需动 `editor/` 一个目录。
7. **不引 Pinia 和 vue-router**：共用的状态一个文件就装下；整个应用只有一页画布，沿用 `?view=`、
   `?ws=` 地址参数。（查过版本：npm 上最新的 vue-router 5.6.1 声明依赖 Vite ^7.3.0 || ^8.0.0，
   本期的 Vite 6.4.6 不满足，也不值得为它升级 Vite。）
8. **验证方式**：构建命令 + 浏览器冒烟清单，暂不引 vitest。新增依赖四个：
   `vue`、`@vitejs/plugin-vue`、`vue-tsc`、`naive-ui`。

第 3 条里"哪些迁、哪些不动"的范围，以及第 2、4、6、7 条，是按建议答案先写的取舍，标**待确认**，
gsw-approve 评审时定案。

## Detailed design

### Tech stack

| 层面 | 选型 | 版本 | 用途 | 理由 |
|---|---|---|---|---|
| 运行时 | Node.js | 22.22.3（本机实测，engines ≥20.19） | 跑模拟器、构建、图纸 API | 项目已有要求，本机已装 |
| 组态引擎 | @meta2d/core | 2.0.1（现有） | 画布、数据点绑定、编辑模式 | 调研选定，链路已验证 |
| 前端构建 | Vite | 6.4.6（现有，package.json 范围 ^6.4.1） | 打包 web | 现有，不用升级 |
| 前端语言 | TypeScript | 5.9.3（现有，范围 ^5.7.3） | web 端全部代码 | 现有 |
| 前端框架 | Vue | 3.5.47（新增，需安装） | 应用壳与全部界面：工具条、断线横幅、页面管理、编辑器面板、手机端提示 | 这个人提出用现成框架；界面是"数据一变、面板跟着变"的表单型，框架省掉手动同步 DOM；le5le 官方的 Vue 示例也是 Vue 3。备选 React / Svelte：这里没有优势，且这个人点名了 Vue |
| Vue 构建插件 | @vitejs/plugin-vue | 6.1.1（新增） | 让 Vite 编译 `.vue` 文件 | Vite 官方插件；声明支持 Vite 5–8，与现有 6.4.6 兼容，不用升级 Vite |
| .vue 类型检查 | vue-tsc | 3.4.0（新增） | 检查 `.vue` 文件和 TS 的类型，替代 build 里的 tsc | Vue 官方工具，包着 tsc 跑，现有代码的检查力度不变（试验里抓到过类型错误） |
| 界面组件库 | Naive UI | 2.45.3（新增） | 编辑器面板的现成控件：数字输入、下拉、颜色选择器、开关、滑块、页签、折叠、树、表格 | 自带深色主题，可以直接改成现有配色；按需引入，不用加别的插件、不用引样式表。备选 Element Plus 2.14.9：更流行，但样式要么整包带上（366 KB），要么逐个组件手工引，要么加自动导入插件 |
| 共享状态 | Vue 自带的 reactive() | 随 Vue | 界面与运行时共用的少量状态 | 一个文件够用。备选 Pinia 4.1.0：本期没有跨页面的复杂状态 |
| 路由 | 不用 | — | — | 只有一页画布，沿用 `?view=` `?ws=` 地址参数；vue-router 5.6.1 要求 Vite ≥7.3 |
| 图纸存储 | simulator 内 HTTP API + JSON 文件 | —（用现有依赖 ws） | 图纸跨设备共享 | simulator 已有 http server，加只读写文件的接口成本最低。备选 localStorage（不跨设备）、独立后端（多一个进程） |
| 移动端 | 浏览器触屏 + 宿主层手势 | — | 手机查看 | 引擎 Run 模式没有触屏手势，宿主用 `meta2d.scale()` / `translateCanvas()` 补（API 已核实存在） |
| 测试 | 构建命令 + 浏览器冒烟清单 | — | 验收 | 一期不引 vitest；信封校验逻辑变多后再考虑 |

给没接触过的人：

- **Vue** 是目前最常用的前端界面框架之一：你声明"界面长什么样取决于哪些数据"，数据变了界面自动更新，
  不用自己一行行改 DOM。
- **`.vue` 文件**（单文件组件）把一个界面块的模板、逻辑、样式放在一个文件里。
- **`reactive()`** 是 Vue 里"能被界面追踪的数据"的写法。
- **懒加载（chunk）**：打包工具把"用到才下载"的代码单独切成一个文件，这里指编辑器。
- **Naive UI** 是一套配 Vue 3 的现成界面组件库，自带深色主题。
- **vue-tsc** 是 Vue 官方的类型检查器，包着 tsc 跑，能看懂 `.vue` 文件。
- **Meta2d.js** 是乐吾乐开源的组态引擎——页面是一张"图纸"，图纸里摆"图元"，
  图元通过"数据点绑定"自动吃 WebSocket 数据，不需要页面代码；**Vite** 是前端打包工具；
  **TypeScript** 是带类型的 JavaScript；**ws** 是 Node 的 WebSocket 库（模拟器广播信号用的就是它）。

本机实测（2026-12-05。仓库只读核对；构建试验在系统临时目录的一个最小工程里做，没有改仓库）：

- **版本**：仓库实际安装的是 Vite 6.4.6、TypeScript 5.9.3、@meta2d/core 2.0.1
  （`package.json` 里的范围是 `^6.4.1`、`^5.7.3`；第一版计划把范围当成了版本，已更正）。
- **兼容性**（npmmirror 查询）：vue 3.5.47；@vitejs/plugin-vue 6.1.1 声明支持 Vite 5–8；
  vue-tsc 3.4.0 要求 TypeScript ≥ 5.0；naive-ui 2.45.3、element-plus 2.14.9 都只要求 Vue 3。
  **不用升级 Vite 和 TypeScript。**
- **最小工程**（Vue 壳 + 引擎画布 + 懒加载的编辑器面板，结构同下面的 Architecture）：
  `npm install` 137 个包 46 秒；`vue-tsc --noEmit && vite build` 通过，10.1 秒；
  vue-tsc 还抓到试验代码里一个类型错误（把 `data` 写成了 `store`），检查力度和现在的 `tsc --noEmit` 一样。
- **体积**：入口 chunk 419.77 KB → 490.48 KB（+70.7 KB；gzip 129.4 KB → 157.9 KB）；
  除入口外的 4 个引擎 chunk 文件名哈希与现状完全相同（加 Vue 插件不影响引擎）；
  全部产物约 1.26 MB（现状 1.19 MB）。懒加载的编辑器 chunk：Naive UI 16 个组件 603.72 KB
  （gzip 165.70 KB）；Element Plus 19 个组件 + 整包样式 363.89 KB JS + 366.16 KB CSS。
- **运行**（无头 Edge 打开打包产物）：画布在 Vue 壳下正常渲染，`fitView` 的缩放与居中正确
  （scale = 1.796 = 808/450）；运行模式下 `setValue` 更新正常；进入编辑模式后懒加载的面板
  两种组件库都能弹出，都是深色主题、主色能改成现有的青色。
- **没测的**：真实浏览器窗口和手机上的观感；壳层覆盖在画布上时鼠标事件能否落到画布
  （页签点击、编辑模式拖拽）；50 Hz 数据下 Vue 界面的刷新开销。留到实现阶段用冒烟清单验证（见 A8）。

引擎侧核实（读 `@meta2d/core` 2.0.1 源码）：

- `Meta2d` 继承 HTMLElement，`createMeta2d()` 只定义一次 `<le5le-meta2d>` 自定义元素，不依赖任何框架。
- 元素一旦从文档移除，`disconnectedCallback` 在微任务里 `dispose()` 销毁 Worker 和画布状态
  ——所以画布元素不能放进 Vue 模板（`v-if` 切换、热更新重建都会把画布销毁）。
- 平移画布的 API 是 `translateCanvas(x, y)`，缩放是 `scale(scale, center?)`
  （第一版计划里写的 `translate()` 不存在，已更正）。`addPens / activePens / setValue / undo / redo /
  getData / open` 均在 `src/meta2d.d.ts` 里核实。
- 触屏手势只在 Edit 模式处理（`handleTouchstart/move/end` 开头的模式判断）；Run 模式不阻止默认行为，
  单指点按会走浏览器合成的鼠标事件。
- le5le 官方的 Vue 示例 `meta2d-vue-lib-demo`：Vue 3 + vue-router 4 + vuex 4 + meta2d-vue 1.0.1
  （较早的一套，Vite 还是 2.x），没有用界面组件库。官方 `extend.md` 没有 Vue 集成章节，接法以引擎源码为准。

### Architecture

组件与数据流向。实线是调用，虚线是读写共享状态，粗线是数据网络流：

```mermaid
flowchart TB
    subgraph Browser["浏览器"]
        subgraph VueLayer["Vue 应用（界面层，覆盖在画布上）"]
            Shell["App.vue + ui/<br/>应用壳、工具条、断线横幅、页面列表、手机提示"]
            Editor["editor/（懒加载，仅电脑）<br/>图元库、属性面板、图层列表"]
        end
        Draw["drawings/<br/>信封校验、HTTP client、内置页注册、草稿"]
        Store[("store.ts<br/>响应式状态 ui / link")]
        subgraph Runtime["runtime/（纯 TypeScript）"]
            RCanvas["canvas.ts<br/>持有 meta2d 实例，开图纸、模式、适配"]
            RTele["telemetry.ts<br/>历史曲线、页头页脚数值"]
            RLink["link.ts<br/>断线判定与重连"]
            RTouch["touch.ts<br/>运行模式双指手势"]
            RDevice["device.ts<br/>窄屏与可编辑判定"]
        end
        Pens["views/ + pens.ts + signals.ts + theme.ts<br/>图纸零件（现有，不动）"]
        Canvas["le5le-meta2d 画布<br/>index.html 里的静态元素"]
    end
    subgraph IPC["工控机"]
        Sim["simulator/index.mjs + drawings.mjs<br/>信号广播 + 图纸 API"]
        Files[("drawings/*.json")]
    end
    Local[("localStorage<br/>未保存草稿")]

    Shell -. "读写状态" .-> Store
    Editor -. "读写状态" .-> Store
    Runtime -. "写状态" .-> Store
    Shell -->|"boot / setEditing / openDrawing"| RCanvas
    Shell -->|"list / get / put / remove"| Draw
    Editor -->|"保存、读图纸"| Draw
    Editor -->|"addPens / activePens / setValue / undo / redo / getData"| RCanvas
    RTele -->|"setValue（曲线、页头页脚）"| RCanvas
    RLink -->|"startConnections"| RCanvas
    RTouch -->|"scale / translateCanvas"| RCanvas
    RCanvas -->|"open / setMode / setValue / resize / fitView"| Canvas
    Canvas -->|"事件回调（数据更新、尺寸变化、页签点击）"| RCanvas
    Pens -->|"图纸数据"| RCanvas
    Draw -->|"HTTP /drawings"| Sim
    Editor -->|"未保存时写、保存后清"| Local
    Sim ==>|"WebSocket 50 Hz 信号"| Canvas
    Sim --- Files
```

三条硬约束（都来自上面的核实）：

1. **画布元素是 `index.html` 里的静态元素**，不在任何 Vue 模板里。Vue 应用挂在与它同级的
   `<div id="app">` 上：铺满全屏但不拦截鼠标（`pointer-events: none`），只有工具条和面板自己接收事件。
   这样 Vue 不渲染、不移动、不重建画布，开发时改 `.vue` 文件的热更新也碰不到它；
   也不需要告诉 Vue 把这个标签当成自定义元素。
2. **`meta2d` 实例和图元对象不进 Vue 的响应式数据**。实例是 `runtime/canvas.ts` 的模块级导出，
   全局唯一。引擎靠 postMessage 把图元数据发给 Worker，被 Vue 包装过的对象不能直接克隆；
   80 多个图元逐个包装也会拖慢 50 Hz 刷新。
3. **入口代码不引用界面组件库**。组件库只在 `editor/` 里出现，打包时自然落到懒加载 chunk，
   手机和平板不下载。

依赖方向：界面 → store ← 运行时；界面要改画布或图纸时，调用 `runtime/`、`drawings/` 导出的函数。
编辑器面板是唯一直接使用引擎编辑 API 的界面模块，用的也是 `runtime/canvas.ts` 导出的同一个实例。
编辑模式下画布让出左右面板的宽度，做法与现在断线横幅让出顶部高度相同：改 CSS 尺寸 →
`meta2d.resize()` → `fitView()`。

启动与设备分流：

```mermaid
sequenceDiagram
    participant HTML as index.html
    participant RT as runtime/canvas
    participant M as le5le-meta2d 画布
    participant Shell as App.vue 壳
    HTML->>RT: 模块加载，createMeta2d() 定义画布元素
    RT->>M: 取到静态元素（同一份实例，之后不再变）
    HTML->>Shell: 创建 Vue 应用并挂载
    Shell->>RT: boot()
    RT->>RT: device 判定 窄屏 / 可编辑，写入 store.ui
    RT->>M: setMode(Edit) → register("/pens/index.js") → setMode(Run)
    RT->>M: open(默认图纸)
    Shell->>Shell: 按 store.ui 渲染工具条、页面列表、手机提示
    alt 手机或触屏设备（不可编辑）
        Shell->>Shell: 不渲染编辑按钮，编辑器 chunk 不下载
    else 电脑（可编辑）
        Shell->>Shell: 渲染编辑按钮，点击时才下载并挂载 editor
    end
    loop 每 250 ms
        RT->>Shell: 链路状态、频率写入 store.link，界面跟着刷新
    end
```

主流程（编辑 → 保存 → 多端查看）：

```mermaid
sequenceDiagram
    participant U as 使用者(电脑)
    participant Shell as App.vue 壳
    participant E as editor
    participant M as 画布
    participant D as drawings client
    participant S as simulator HTTP
    participant P as 手机浏览器
    U->>Shell: 点"编辑模式"
    Shell->>E: 首次进入时下载 editor chunk 并挂载
    Shell->>M: 画布让出面板宽度（resize + fitView），setMode(Edit)
    U->>E: 图元库添加数值块，属性面板绑定数据点 v
    E->>M: addPens / setValue
    E->>E: 图纸有改动，写 localStorage 草稿
    U->>E: 点保存
    E->>E: meta2d.getData() 套上信封
    E->>D: put(信封)
    D->>S: PUT /drawings/<id>
    alt 信封不合法（缺 data.pens 等）
        S-->>D: 400 + 出错字段
        D-->>E: 面板红字提示，不落盘
    else 覆盖内置模板页
        S-->>D: 403 拒绝
    else 成功
        S-->>D: 200，写 drawings/<id>.json
        E->>E: 清草稿
    end
    U->>Shell: 退出编辑，画布恢复全宽
    P->>S: GET /drawings 列表，GET /drawings/<id>
    S-->>P: 信封
    P->>P: open(图纸)，WebSocket 数据到了图元就动起来
```

失败恢复（后台巡检与断线重连、工控机不可达）：

```mermaid
sequenceDiagram
    participant Shell as App.vue 壳
    participant RT as runtime/link
    participant M as 画布
    participant D as drawings client
    participant S as simulator HTTP
    loop 每 250 ms 巡检
        RT->>RT: 超过 1.2 s 没收到报文，记为 offline
        Shell->>RT: 读到 offline，显示断线横幅，画布让出顶部高度（resize + fit）
        RT->>M: startConnections(true)，间隔 3 s → 6 s → 10 s
    end
    M-->>RT: 报文恢复，记为 online，横幅收起
    Shell->>D: 打开页面列表或点保存
    D->>S: GET 或 PUT /drawings
    alt 工控机不可达（模拟器没起）
        D-->>Shell: 提示"工控机不可达"
        Shell->>Shell: 内置页照常可用，编辑内容留在 localStorage 草稿
    else 请求成功
        S-->>D: 数据
        D-->>Shell: 刷新列表，保存成功则清草稿
    end
```

断线重连的节奏（3s → 6s → 10s，封顶 10s）和判定阈值（1.2 s）沿用现有 `main.ts`，只是搬进
`runtime/link.ts`，不因本次改动而变。

### Directory structure

已有项目，只列新增与改动：

```
web/
  index.html             改动：保留 <le5le-meta2d> 作静态画布元素，新增 <div id="app">；工具条、断线横幅的标记移进 Vue 组件
  package.json           改动：build 改为 vue-tsc --noEmit && vite build；新增 vue、@vitejs/plugin-vue、vue-tsc、naive-ui
  vite.config.ts         改动：plugins 加 vue()；/pens/ 中间件和 optimizeDeps 原样保留
  src/
    main.ts              改动：只剩创建并挂载 Vue 应用
    App.vue              新增：应用壳——按 store.ui 渲染下面的界面组件，并调用 runtime.boot()
    store.ts             新增：响应式状态 ui、link
    env.d.ts             新增：.vue 模块和 Vite 类型的声明
    ui/                  新增：Toolbar.vue、OfflineBanner.vue、PageList.vue、PhoneHint.vue（小组件，不用组件库）
    editor/              新增（懒加载）：Editor.vue、LibraryPanel.vue、PropertyPanel.vue、LayersPanel.vue（用 Naive UI）
    drawings/            新增（纯 TS）：envelope.ts、client.ts、builtin.ts、drafts.ts
    runtime/             新增（纯 TS）：canvas.ts、telemetry.ts、link.ts、touch.ts、device.ts——原 main.ts 的画布与数据链路逻辑搬到这里
    views/               改动：新增 mobileCockpit.ts；既有四页不动
    pens.ts signals.ts theme.ts public/pens/   不动
    style.css            改动：补壳层布局（#app 铺满不拦截事件、编辑模式让出面板宽度）
simulator/
  drawings.mjs           新增：/drawings HTTP API
drawings/                新增：图纸 JSON 存放处（运行数据，不进 git）
```

测试：一期以构建命令 + 浏览器冒烟清单为主，不单设测试目录；配置集中在 `web/vite.config.ts` 和
`web/tsconfig.json`；生成物 `web/dist` 与 `drawings/` 不进 git。

### Modules and data

| 模块 | 职责 | 对外接口 | 依赖谁 |
|---|---|---|---|
| web 应用壳 `App.vue` + `main.ts` | 创建并挂载 Vue 应用；按 `ui` 状态渲染界面组件；启动时调用 `runtime.boot()` | `App` 组件 | store、runtime、ui、editor、drawings |
| web/ui | 工具条（编辑/适配/导出/页面）、断线横幅、页面列表（新建、打开、重命名、删除）、手机提示；不用组件库 | `Toolbar` `OfflineBanner` `PageList` `PhoneHint` 组件 | store、runtime、drawings |
| web/editor（懒加载） | 编辑器壳 + 图元库 + 属性面板 + 图层列表；保存、撤销、重做、删除、适配；用 Naive UI | `Editor` 组件（应用壳用 `defineAsyncComponent` 引入） | store、runtime（meta2d 实例与动作）、drawings、Naive UI |
| web/drawings | 信封类型与校验、HTTP client、内置页注册表、localStorage 草稿 | `list / get / put / remove`、`builtin`、`loadDraft / saveDraft / clearDraft`、`validateEnvelope` | simulator 的 HTTP API、浏览器 localStorage |
| web/store | 响应式状态 `ui`、`link` | 两个 reactive 对象 | Vue |
| web/runtime | 纯 TS：canvas（持有 meta2d 实例、开图纸、模式切换、适配、导航事件）、telemetry（历史曲线、页头页脚数值）、link（断线判定、重连）、touch（运行模式双指手势）、device（窄屏与可编辑判定） | `boot()`、`openDrawing(id)`、`setEditing(on)`、`fit()`、导出的 `meta2d` | @meta2d/core、store、views、drawings/builtin |
| web/views + pens.ts + signals.ts + theme.ts（现有） | 内置桌面四页的图纸；新增手机版图纸 `mobileCockpit.ts` | 图纸函数 `() => Pen[]` | pens、theme、signals |
| simulator（index.mjs + drawings.mjs） | 信号广播（现有）+ `/drawings` API：信封校验、JSON 文件读写 | HTTP JSON API、`ws://…/can` | drawings/ 目录 |
| 画布元素 `<le5le-meta2d>` | 承载引擎（4 个 Worker 渲染），`index.html` 里的静态元素 | `open / setMode / setValue / addPens / undo / redo / getData / scale / translateCanvas` | @meta2d/core |

`web/public/pens/`（11 个自定义图元，引擎的 Worker 直接加载）不属于任何模块的依赖，保持原样。

关键数据结构：

- **图纸信封 `DrawingEnvelope`**（持久化单位，`drawings/<id>.json`）：
  `{ id, name, kind: 'desktop' | 'mobile', data: Meta2dData, updatedAt }`。
  id：内置页 `builtin:<view>`（代码里固定，不落盘）；用户图纸 `u_<6位随机>_<base36时间戳>`，
  创建后不变，改名不改 id。失效：删除即 404；引用被删图纸的导航事件退化为无操作
  （一期导航页签只指向内置页，风险低）。
- **Meta2dData**：引擎图纸格式（pens + datasources + 数据点），demo 已验证 44.7 KB 导出/导入无损。
- **HTTP API**：`GET /drawings` → 信封列表（不含 data）；`GET /drawings/<id>` → 信封；
  `PUT /drawings/<id>` body=信封 → 校验过 200、缺 data.pens 400、覆盖内置页 403；
  `DELETE /drawings/<id>` → 200。文件名即 id。
- **localStorage 草稿**：键 `draft:<图纸id>`，进入编辑时写入、保存成功即清；
  存的是信封原文，刷新页面后提示恢复。
- **`store.ts` 的两个响应式对象**（新增，只在内存里）：
  `ui = { mode: 'run' | 'edit', phoneLayout, canEdit, drawingId, drawings, dirty }`，
  `link = { status: 'waiting' | 'online' | 'offline', hz, retryText }`。
  模式、当前图纸、链路状态、设备判定这些由运行时负责的字段，只有 `runtime/` 的函数能改，界面只读；
  界面自己的状态（面板开合、选中的图元）放在组件内部，不进 store。
- **`meta2d` 实例**（新增）：`runtime/canvas.ts` 的模块级导出，全局唯一，从页面加载到关闭不变；
  不能放进 reactive/ref（见 Architecture 的约束 2）。
- **设备判定**（新增，刷新即重算，不保存）：
  `phoneLayout` = 触屏设备且视口最短边 < 720 CSS px（打开手机版图纸）；
  `canEdit` = 鼠标类指针（`pointer: fine` 且 `hover: hover`）且视口宽 ≥ 900 CSS px。
  两者独立：窄窗口的电脑仍可编辑，大屏平板只查看。监听 `matchMedia` 的变化事件，横竖屏切换时重算。

## Acceptance checks

| ID | 检查 | 期望结果 |
|---|---|---|
| A1 | `npm run build`（`vue-tsc --noEmit && vite build`） | 通过；入口 chunk ≤ 560 KB（现状 419.77 KB，试验 490.48 KB）；全部产物（JS+CSS+HTML，不含懒加载的编辑器 chunk）≤ 1.40 MB（现状 1.19 MB，试验 1.26 MB）；除入口外的 4 个引擎 chunk 文件名哈希与现状相同 |
| A2 | `npm run demo` 后电脑打开 → 编辑模式 → 从图元库添加一个数值块（拖入或点选）→ 属性面板绑定数据点 `v` → 回运行模式 | 数值块实时显示车速，刷新后绑定仍在（保存过的图纸） |
| A3 | 编辑器里保存图纸后 `curl -s http://localhost:8765/drawings`；再重启 `npm run demo` | 列表含新图纸；重启后列表仍在、可重新打开（持久化跨进程） |
| A4 | 手机（或 DevTools 模拟 iPhone 竖屏 390×844）打开首页 | 自动进手机版图纸，字号可读；单指点页签可切换；双指捏合可缩放画布；**不出现任何编辑入口**（没有编辑按钮，Network 里没有请求 editor chunk） |
| A5 | `curl -X PUT http://localhost:8765/drawings/builtin:cockpit -H "Content-Type: application/json" -d "{}"` | 403 拒绝（预期 FAIL 用例：内置模板页不可覆盖） |
| A6 | `curl -X PUT http://localhost:8765/drawings/u_bad -H "Content-Type: application/json" -d '{"id":"u_bad","name":"x","kind":"desktop","data":{}}'` | 400 拒绝（data 缺 pens）；页面端打开坏图纸显示明确报错而非白屏 |
| A7 | 全程不写页面代码：用编辑器从空白新建一页、放 3 种图元并绑定信号、保存 | 新页出现在页面列表；电脑与手机都能打开并看到实时数据 |
| A8 | 回归：四个内置页显示、停/启模拟器验证断线重连、导出组态 JSON；再点画布上的页签、在编辑模式拖拽图元 | 与现状行为一致（基线见调研文档 6.2/6.3 节）；页签点击和拖拽照常可用（壳层覆盖在画布上，鼠标事件要落到画布） |
| A9 | 电脑上打开首页，不进编辑模式，看 DevTools Network；再点"编辑模式" | 之前没有请求 editor chunk；点击后请求；编辑器 chunk（JS+CSS）合计 ≤ 1.0 MB（试验 604 KB） |
| A10 | 控制台执行 `window.__c = document.querySelector('le5le-meta2d')`；反复进出编辑模式 10 次、停/启模拟器让断线横幅出现又消失；再执行 `__c === document.querySelector('le5le-meta2d')` | `true`；页面仍有实时数据，控制台无报错（画布元素没有被重建） |

## Steps

1. **Vue 基座（只迁移，不加功能）**：装四个依赖；`index.html` 改成"静态画布 + `#app`"；把 `main.ts`
   拆进 `runtime/` 和 `store.ts`；工具条、断线横幅迁成 `ui/` 组件；build 改用 vue-tsc。
   过 A1（引擎 chunk 哈希不变）和 A8 才继续。
2. simulator 加 `drawings.mjs`（HTTP API + 目录 + 信封校验），`drawings/` 进 .gitignore。
3. web 加 `drawings/` 模块和 `ui/PageList.vue`（页面列表、新建、打开、重命名、删除）。
4. web 加 `editor/`（懒加载）：图元库、属性面板、图层列表、保存与草稿。
5. web 加手机端：`runtime/device.ts`、`runtime/touch.ts`、`views/mobileCockpit.ts`、`ui/PhoneHint.vue`；
   不可编辑的设备没有编辑入口。
6. 数据源配置进属性面板（地址 + 数据点，一键填入 demo 的 27 个信号）。
7. 用编辑器从零搭一张演示页（A7），整体回归（A1、A8、A9、A10），更新 README。

## Result

（待实现后填写）
