---
title: 组态软件平台化一期：可视化编辑器、图纸管理与移动端适配
summary: 把 CAN 遥测 demo 升级成小型组态平台——可视化编辑器、图纸保存加载与多端共享、手机端查看，数据继续用 demo 模拟器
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

背景：2026-12-03 的调研（[20261203_opensource_web_scada.md](20261203_opensource_web_scada.md)，research，Done）
选定 Meta2d.js 并做了 CAN 遥测 demo（模拟器 50 Hz WebSocket + 四个实时页面），"自定义数据流 → 实时显示"链路已验证。
调研结论指出的短板：Meta2d.js 只有内置基础编辑（拖动/缩放/增删），没有属性面板和图元库，页面靠代码生成；
工程细节（断线重连、容器尺寸等）要自己补。接真实 CAN 的落地路径本期不做，数据继续用模拟器。

## Ideas and options

这个人点名的方向（2026-12-05）：

- 可视化编辑——引擎只有内置基础编辑，要补面板
- 组态平台化——图纸管理、保存加载
- 演示效果——更好看的页面与控件
- 手机上的显示效果——移动端查看
- 数据继续用 demo 模拟器（真实 CAN 暂不接）

方案备选（本计划里选定的写进 Decision）：

- 图纸存储：工控机侧文件（选）／浏览器 localStorage（不跨设备）／独立后端服务（多一个进程）
- 编辑器面板 UI：原生 TypeScript + DOM（选）／Vue3（le5le 官方示例用它，要多一套构建与心智负担）

## Decision

1. **一期范围** = 四件事：
   - **可视化编辑器**：编辑模式下出现图元库面板（左）、属性面板（右）、工具条（保存/撤销/重做/删除/适配）。
     图元可从库添加进画布；选中图元后在属性面板改位置尺寸、样式、数据点绑定、触发器、点击事件。
   - **图纸管理**：页面列表（内置 4 页 + 用户图纸）、新建（空白或复制现有页起步）、保存到工控机、打开、
     重命名、删除；数据源地址与数据点在编辑器里可配置（可一键填入 demo 的 27 个信号）。
   - **移动端适配（只查看，不能编辑）**：手机浏览器自动进「手机版图纸」（竖屏可读的驾驶舱精简版，
     代码生成的内置页）；单指点按页签可切换（靠浏览器合成鼠标事件，已核实可行）；运行模式下宿主层补
     双指缩放/平移（引擎只给 Edit 模式做了触屏手势，见 Detailed design 的核实记录）。
     **手机端不提供编辑入口**：编辑按钮隐藏、编辑模式 API 不暴露，图纸的编辑只在电脑上做
     （2026-12-05 明确要求）。
   - **演示效果**：用新编辑器从零搭一张新演示页作为验收演示（不写页面代码），
     证明"不懂代码的人也能配图"；此后加页面/控件都走编辑器。
2. **图纸存工控机侧**：simulator 进程加一组 HTTP API，图纸以 JSON 文件落 `drawings/` 目录。
   理由：部署拓扑是"工控机一台 + 局域网多端浏览器"，编辑在 PC、查看在手机，图纸必须跨设备共享；
   simulator 已有 http server，加只读写文件的接口成本最低。浏览器 localStorage 只做未保存草稿。
3. **编辑器面板用原生 TypeScript + DOM，不引框架**：web 端现有约 2,700 行 vanilla TS，一期的面板复杂度
   可控；为面板引入 Vue3 不值，面板失控时再立新计划。
4. **图纸格式沿用引擎的 `Meta2dData`**（已验证导出/导入无损），外面包一层信封（见 Modules and data）。
   内置四页仍是代码模板页：不可覆盖、只可复制成用户图纸起步。
5. **一期单人不加锁**：并发保存以最后写入为准，接口幂等（工控场景单人编辑可接受，局限写在实现注释里）。
6. **不加新 npm 依赖**；验证以可运行命令 + 浏览器冒烟清单为准，暂不引 vitest。

以上 2、3、4 是按建议答案先写的取舍，标**待确认**，gsw-approve 评审时定案。

## Detailed design

### Tech stack

| 层面 | 选型 | 版本 | 用途 | 理由 |
|---|---|---|---|---|
| 运行时 | Node.js | 22.22.3（本机实测，engines ≥20.19） | 跑模拟器、构建、图纸 API | 项目已有要求，本机已装 |
| 组态引擎 | @meta2d/core | 2.0.1（现有） | 画布、数据点绑定、编辑模式 | 调研选定，链路已验证 |
| 前端构建 | Vite | 6.4.1（现有） | 打包 web | 现有 |
| 前端语言 | TypeScript | 5.7.3（现有） | web 端全部代码 | 现有 |
| 编辑器面板 UI | 原生 DOM + CSS | — | 图元库/属性面板/工具条/页面管理 | 不加框架；备选 Vue3（官方示例用它），面板复杂度失控再引 |
| 图纸存储 | simulator 内 HTTP API + JSON 文件 | ws（现有依赖） | 图纸跨设备共享 | simulator 已有 http server；备选 localStorage（不跨设备）、独立后端（多一个进程） |
| 移动端 | 浏览器触屏 + 宿主层手势 | — | 手机查看 | 引擎 Run 模式无触屏手势，宿主用 `meta2d.scale()/translate()` 补（API 已核实存在） |
| 测试 | 构建命令 + 浏览器冒烟清单 | — | 验收 | 一期不引 vitest；信封校验逻辑变多后再考虑 |

给没接触过的人：Meta2d.js 是乐吾乐开源的组态引擎——页面是一张"图纸"，图纸里摆"图元"，
图元通过"数据点绑定"自动吃 WebSocket 数据，不需要页面代码；Vite 是前端打包工具；
TypeScript 是带类型的 JavaScript；ws 是 Node 的 WebSocket 库（模拟器广播信号用的就是它）。

本机实测（2026-12-05）：`npm install`（npmmirror）67 个包 4 秒；`npm run build`（tsc --noEmit + vite build）2.5 秒通过；
产物约 1.19 MB。引擎 API `addPens/activePens/setValue/undo/redo/getData/open/scale/translate` 在
`@meta2d/core` 2.0.1 的 `src/meta2d.d.ts` 里核实存在；触屏手势守卫在 `src/meta2d-mouse.js` 的
`handleTouchstart/move/end`（仅 Edit 模式处理，Run 模式不 preventDefault，单指点按会走浏览器合成鼠标事件）。

### Architecture

组件与数据流向（实线 = 调用/网络，虚线 = 读写文件）：

```mermaid
flowchart LR
    subgraph IPC["工控机（一台）"]
        Sim["simulator<br/>信号广播 + 图纸 API"]
        Draw[(drawings/*.json)]
    end
    subgraph PC["PC 浏览器（编辑 + 查看）"]
        Host["宿主 main.ts<br/>运行模式：开图纸、历史曲线、断线重连"]
        Ed["editor<br/>图元库/属性面板/工具条"]
        Dm["drawings<br/>信封 schema + HTTP client + 页面管理"]
        Mob["mobile<br/>窄屏检测 + 宿主层双指缩放"]
    end
    subgraph Phone["手机浏览器（查看）"]
        Mv["mobile 版图纸 + 宿主层手势"]
    end
    Eng["Meta2d 引擎<br/>画布/Worker/数据源线程"]

    Ed -->|"getData/open/setValue/addPens"| Eng
    Host --> Eng
    Mv --> Eng
    Eng -->|"50Hz 信号值 → 图元属性"| Host
    Dm -->|"GET/PUT/DELETE /drawings"| Sim
    Sim -.-> Draw
```

主流程（编辑 → 保存 → 多端查看）：

```mermaid
sequenceDiagram
    participant U as 使用者(PC)
    participant E as editor
    participant D as drawings client
    participant S as simulator HTTP
    participant P as 手机浏览器
    U->>E: 编辑模式：从图元库添加图元、属性面板改绑定
    U->>E: 点保存
    E->>E: meta2d.getData() 套上信封
    E->>D: PUT /drawings/<id>
    D->>S: PUT
    alt 信封不合法（缺 data.pens 等）
        S-->>D: 400 + 出错字段
        D-->>E: 面板红字提示，不落盘
    else 改内置模板页
        S-->>D: 403 拒绝
    else 成功
        S-->>D: 200，写 drawings/<id>.json
    end
    P->>S: GET /drawings 列表 → GET /drawings/<id>
    S-->>P: 信封
    P->>P: meta2d.open(图纸) → WebSocket 数据 → 图元动起来
```

失败恢复：图纸 API 不可达（模拟器没起）时，页面管理器显示"工控机不可达"，编辑中的图纸留在
localStorage 草稿，恢复后可再存；运行数据链路的断线重连沿用 main.ts 已有逻辑（3s→6s→10s 退避），
不因图纸功能改动而变化。

### Directory structure

已有项目，只列新增与改动：

```
web/src/
  editor/         新增：编辑器壳（进/出编辑模式、工具条）、图元库面板、属性面板
  drawings/       新增：图纸信封类型与校验、HTTP client、页面列表与管理 UI、内置页注册
  mobile/         新增：窄屏检测、手机版驾驶舱图纸、Run 模式宿主层双指缩放/平移
  views/          改动：新增手机版图纸函数；既有四个桌面页不动
  main.ts         改动：统一"内置页/用户图纸"的 open 流程，挂接编辑器与手机端
simulator/
  drawings.mjs    新增：/drawings HTTP API（挂到现有 http server 上）
drawings/         新增：图纸 JSON 存放处（运行数据，gitignore，不进 git）
```

测试：一期以构建命令 + 浏览器冒烟清单为主，不单设测试目录；配置仍集中在 web/vite.config.ts；
生成物 web/dist 与 drawings/ 不进 git。

### Modules and data

| 模块 | 职责 | 对外接口 | 依赖谁 |
|---|---|---|---|
| web/editor | 编辑模式壳：进/出编辑、图元库面板（点选或拖放添加图元）、属性面板（位置尺寸/样式/数据点绑定/触发器/点击事件）、工具条（保存、撤销、重做、删除、适配窗口） | `enterEditing() / exitEditing()`；面板 DOM 自治，经事件通知宿主 | Meta2d API（addPens/activePens/setValue/undo/redo）、web/drawings |
| web/drawings | 信封 schema 与校验、HTTP client、页面列表与管理 UI、内置四页注册为模板（含手机版） | `list() / get(id) / put(env) / remove(id)`、`builtinViews` | simulator 的 HTTP API；localStorage（草稿） |
| web/mobile | 窄屏检测、自动进手机版图纸、Run 模式下双指缩放/平移（宿主监听 touch，调 `meta2d.scale/translate`）、横竖屏提示条、隐藏一切编辑入口（手机只查看） | `isPhone() / enableRuntimeTouch()` | Meta2d API |
| web/views（现有） | 内置桌面四页；新增手机版驾驶舱图纸函数 | `BUILDERS` 注册表 | web/pens |
| simulator/drawings.mjs | GET /drawings、GET/PUT/DELETE /drawings/:id，信封校验，JSON 文件读写 | HTTP JSON API | drawings/ 目录 |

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

## Acceptance checks

| ID | 检查 | 期望结果 |
|---|---|---|
| A1 | `npm run build` | 通过（tsc --noEmit + vite build）；产物总大小比现状约 1.19 MB 增加不超过 30% |
| A2 | `npm run demo` 后 PC 打开 → 编辑模式 → 从图元库添加一个数值块（拖入或点选）→ 属性面板绑定数据点 `v` → 回运行模式 | 数值块实时显示车速，刷新后绑定仍在（保存过的图纸） |
| A3 | 编辑器里保存图纸后 `curl -s http://localhost:8765/drawings`；再重启 `npm run demo` | 列表含新图纸；重启后列表仍在、可重新打开（持久化跨进程） |
| A4 | DevTools 模拟 iPhone 竖屏（390×844）打开首页 | 自动进手机版图纸，字号可读；单指点页签可切换；双指捏合可缩放画布；**不出现任何编辑入口**（编辑模式按钮隐藏，`?edit=1` 之类的 URL 参数也进不去） |
| A5 | `curl -X PUT http://localhost:8765/drawings/builtin:cockpit -H "Content-Type: application/json" -d "{}"` | 403 拒绝（预期 FAIL 用例：内置模板页不可覆盖） |
| A6 | `curl -X PUT http://localhost:8765/drawings/u_bad -H "Content-Type: application/json" -d '{"id":"u_bad","name":"x","kind":"desktop","data":{}}'` | 400 拒绝（data 缺 pens）；页面端打开坏图纸显示明确报错而非白屏 |
| A7 | 全程不写页面代码：用编辑器从空白新建一页、放 3 种图元并绑定信号、保存 | 新页出现在页面列表；PC 与手机都能打开并看到实时数据 |
| A8 | 回归：四个内置页显示、停/启模拟器验证断线重连、导出组态 JSON | 与现状行为一致（基线见调研文档 6.2/6.3 节） |

## Steps

1. simulator 加 `drawings.mjs`（HTTP API + 目录 + 信封校验），`drawings/` 进 .gitignore。
2. web 加 `drawings/` 模块（信封、client、页面管理 UI），main.ts 统一 open 流程。
3. web 加 `editor/` 模块（工具条、图元库、属性面板、保存与草稿）。
4. web 加 `mobile/` 模块（检测、手机版驾驶舱图纸、Run 模式双指缩放）。
5. 数据源配置进属性面板（地址 + 数据点，可一键填入 demo 的 27 个信号）。
6. 用编辑器从零搭一张演示页（A7），整体回归（A8），更新 README。

## Result

（待实现后填写）
