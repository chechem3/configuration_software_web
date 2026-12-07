---
title: 组态软件平台化一期：可视化编辑器、图纸管理与移动端适配
summary: 把 CAN 遥测 demo 升级成小型组态平台——界面改用 Vue 3 实现：可视化编辑器、图纸保存与多端共享、手机端只读查看，数据继续用 demo 模拟器
status: Done           # Idea / Draft / Locked / Done
class: L
type:
language: zh
packages: [web, simulator]
requirements: []
tracker: pending
mr: https://github.com/chechem3/configuration_software_web/pull/1   # gsw-ship 开完 MR/PR 后填链接
---

## Why

原话（2026-12-05，ZCode 会话）：

> git@github.com:chechem3/configuration_software_web.git 这个是我前两天调研的基于 Web 的组态软件，帮我clone 到本地，我们继续完善和开发

选型回答（同日，问"这一轮开发先做哪个方向"）：

> 数据的话还是 demo 数据。重点是在可视化编辑、组态平台化以及演示效果，还有一些在手机上的显示效果

补充原话（同日，看过第一版方案后）：

> 手机版的只能去查看，不能编辑，只能在电脑上编辑。

> 看一下方案是不是可以改成使用现成的web框架，比如说 VUE，而不是从头搓JavaScript，

补充原话（同日，评估完算力消耗后）：

> 一定需要能配置的，因为要尽可能的实时显示，所以是不是最好统一使用 UDP 的，而不是 TCP

> 是沿用 websocket 但是最好要使用 UDP 的 websocket，主要担心工控机会万一处理拥塞报文会有点卡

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
- 推送频率必须可配置；为了尽量实时，先提出统一用 UDP，后确定沿用 WebSocket，希望底层用 UDP，
  担心工控机处理拥塞报文会卡

方案备选（本计划里选定的写进 Decision）：

- 前端框架：Vue 3（选）／React／Svelte／原生 TypeScript + DOM（第一版的选择，这个人否了）
- Vue 的使用范围：Vue 做全部界面，画布与数据链路保持纯 TypeScript（选）／整个 web 端重写成 Vue 组件／只给新面板用 Vue、现有工具条继续手写
- 界面组件库：Naive UI（选）／Element Plus／不用组件库
- 图纸存储：工控机侧文件（选）／浏览器 localStorage（不跨设备）／独立后端服务（多一个进程）
- 推送频率：服务端上限 + 每个客户端可申请更低频率（选）／只有服务端一个全局频率（现在的 `--hz` 启动参数）
- 浏览器到工控机的传输：WebSocket over TCP（选，这个人确认沿用 WebSocket）／基于 UDP 的 WebSocket
  （RFC 9220，走 QUIC，浏览器和服务器都还没有可用实现）／WebTransport（HTTP/3，浏览器里唯一有
  "丢包就丢旧帧"语义的标准方式）／UDP 组播（浏览器用不了，只适合原生程序）
- 拥塞时保护工控机：积压就丢帧 + 卡死超时断开（选）／不加保护（现状）

## Decision

1. **一期范围** = 四件事：
   - **可视化编辑器**：编辑模式下出现图元库面板（左）、属性面板（右）、工具条（保存/撤销/重做/删除/适配）。
     图元可从库添加进画布；选中图元后在属性面板改位置尺寸、样式、数据点绑定、触发器、点击事件。
   - **图纸管理**：页面列表（内置页 + 用户图纸）、新建（空白或复制现有页起步）、保存到工控机、打开、
     重命名、删除；数据源地址、推送频率与数据点在编辑器里可配置（可一键填入 demo 的 27 个信号）。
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
9. **推送频率可配置**（这个人 2026-12-05 确认"一定需要能配置"）：
   - 分两层：服务端上限沿用现有 `--hz` 启动参数（5–200 Hz，默认 50）；客户端用地址参数申请更低的频率
     （如 `?hz=20`），工控机对每个连接"丢帧取最新"，电脑和手机各取所需。
   - 频率跟着信号自身的更新周期走：信号 20 ms 才更新一次，推得比 50 Hz 再快也没有新信息；
     推得越快客户端越费 CPU（实测驾驶舱页 50 Hz 占本机一个核心的 59%，20 Hz 44%，10 Hz 22%）。
   - 可选（待确认）：浏览器端的批处理间隔 `patchQueueDelay` 现在固定 16 ms，也做成可配置。调小更跟手，
     但客户端更费 CPU，具体代价没测。
   - 分层方式是建议答案，标待确认。
10. **沿用 WebSocket，在工控机一侧加"积压就丢帧"的保护**（沿用 WebSocket 这个人 2026-12-05 已确认；
    保护措施是建议答案，待确认）：
   - 浏览器里拿不到"基于 UDP 的 WebSocket"：WebSocket 只在 TCP 上跑。走 QUIC 的版本标准已有
     （RFC 9220），但据 websocket.org 的说法，2026 年初浏览器和主流服务器都还没有可用实现
     （没找到更权威的确认）；而且它仍是可靠有序的流，丢包时照样要等重传。
   - 担心的"拥塞时工控机会卡"实测过：客户端卡死时服务端 CPU 始终很低（试验把发送速率调到真实的
     六十多倍，也只占本机一个核心的 0.6%–4%）。会出问题的是内存——不设保护时积压无限增长
     （35 秒里进程内存 61 MB → 137 MB；按真实 50 Hz 折算，每个卡死的客户端每分钟约 0.8 MB），
     加了保护后积压稳定在 16 KB、内存不涨。
   - 保护做法：每条连接发送前检查积压字节数（`ws.bufferedAmount`），超过阈值（初定 16 KB）就丢掉
     这一帧、只留最新的；一条连接持续卡死超过 30 秒就断开，让它重新连接（浏览器端的自动重连已有）。
     几行代码，不改协议，工控机一侧就得到了"用 UDP"想要的那个好处：不替卡住的客户端攒旧数据。
   - 没有丢包时 WebSocket 与 UDP 没有可测出的差别（本机回环往返：两者中位都是 0.05–0.07 ms，
     99 分位 0.2–0.26 ms；`ws` 库已关闭 Nagle 算法）。实时的瓶颈不在传输：时间主要花在浏览器的
     批处理间隔（最长 16 ms）、等待屏幕刷新（60 Hz 屏最长 16.7 ms）和显示本身。
   - 保护解决不了的一点：客户端走 Wi-Fi 丢包时，客户端那一端要等重传，可能卡一下。客户端如果走 Wi-Fi
     且现场实测有这个问题，再加 WebTransport（HTTP/3 over QUIC；Chrome/Edge 97 起、Firefox 114 起、
     Safari 26.4 起支持）作为第二条通道。代价：工控机上要有 HTTP/3 服务（Node 官方二进制不带 QUIC，
     要自行编译或换 Go/Rust/C++ 实现）和 TLS 证书；引擎没有 WebTransport 数据源，数据点绑定要在
     页面里自己写。UDP 组播留给不是浏览器的程序（如果以后有）。

第 3 条里"哪些迁、哪些不动"的范围，第 9 条的分层方式和可选项，第 10 条的保护措施，以及第 2、4、6、7 条，
是按建议答案先写的取舍，标**待确认**，gsw-approve 评审时定案。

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
| 数据推送传输 | WebSocket | ws 8.23.1（现有依赖） | 工控机 → 浏览器的实时数据通道 | 这个人确认沿用；引擎内置支持，数据点绑定不用写页面代码；没有丢包时与 UDP 无差别（本机回环实测）；拥塞时靠服务端的积压丢帧保护（见 Decision 10） |
| 图纸存储 | simulator 内 HTTP API + JSON 文件 | — | 图纸跨设备共享 | simulator 已有 http server，加只读写文件的接口成本最低。备选 localStorage（不跨设备）、独立后端（多一个进程） |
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
- **积压（backlog）**：已经交给连接、但还没发到网络上的数据。网络卡住时它会越积越多。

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
- **算力**（同日第二轮，i7-13650HX + RTX 4070 Laptop，无头 Edge 走真实显卡）：
  - 服务端：模拟器 50 Hz 下 0 / 1 / 16 个客户端各占一个核心的 0.8% / 1.7% / 2.9%，
    每帧报文约 270 字节，进程内存约 60 MB。
  - 客户端：浏览器全部进程合计，驾驶舱页 50 Hz 59%、20 Hz 44%、10 Hz 22%；
    轮速 51%、趋势曲线 43%、G-G 图 42%（50 Hz）；空白页 9%。页面主线程只占 3%–4%，
    其余是引擎的工作线程和画布合成。
  - 换算到 1.5 GHz 的 ARMv7 是估算（服务端约占一个核心的 5%–20%），要在真机上用 `top` 验证。
- **传输延迟**（同日，本机回环、Node 对 Node、回声法各 15000 条）：WebSocket 与 UDP 的往返
  中位数都是 0.05–0.07 ms，99 分位 0.2–0.26 ms，最大 1–3 ms。没有经过交换机和 Wi-Fi。
- **拥塞试验**（同日，本机回环）：客户端连上 5 秒后停止读取，服务端把发送速率调到约 3000 帧/秒
  （真实的六十多倍，为了让现象在 40 秒内出现）。不设保护：积压涨到 32 MB，进程内存 61 MB → 137 MB，
  CPU 占一个核心的 0.6%–4%。积压超过 16 KB 就丢帧：积压稳定在 16 KB，内存 57–61 MB 不涨，
  CPU 0.3%–0.9%。
- **没测的**：真实浏览器窗口和手机上的观感；壳层覆盖在画布上时鼠标事件能否落到画布
  （页签点击、编辑模式拖拽）；Vue 界面在 50 Hz 数据下的刷新开销（现有原生界面实测主线程 3%–4%）；
  有线和 Wi-Fi 局域网上的延迟与丢包，丢包时客户端一端的表现；调小 `patchQueueDelay` 的 CPU 代价；
  真实 50 Hz 下积压增长的快慢（只有加速试验和外推）。

引擎侧核实（读 `@meta2d/core` 2.0.1 源码）：

- `Meta2d` 继承 HTMLElement，`createMeta2d()` 只定义一次 `<le5le-meta2d>` 自定义元素，不依赖任何框架。
- 元素一旦从文档移除，`disconnectedCallback` 在微任务里 `dispose()` 销毁 Worker 和画布状态
  ——所以画布元素不能放进 Vue 模板（`v-if` 切换、热更新重建都会把画布销毁）。
- 平移画布的 API 是 `translateCanvas(x, y)`，缩放是 `scale(scale, center?)`
  （第一版计划里写的 `translate()` 不存在，已更正）。`addPens / activePens / setValue / undo / redo /
  getData / open` 均在 `src/meta2d.d.ts` 里核实。
- 触屏手势只在 Edit 模式处理（`handleTouchstart/move/end` 开头的模式判断）；Run 模式不阻止默认行为，
  单指点按会走浏览器合成的鼠标事件。
- 引擎内置的数据通道只有 WebSocket、MQTT、HTTP、SSE（`workers/utility/communications/`），
  没有 UDP 或 WebTransport；公开接口里只有 `setValue` 能从页面代码往图元写值。
- le5le 官方的 Vue 示例 `meta2d-vue-lib-demo`：Vue 3 + vue-router 4 + vuex 4 + meta2d-vue 1.0.1
  （较早的一套，Vite 还是 2.x），没有用界面组件库。官方 `extend.md` 没有 Vue 集成章节，接法以引擎源码为准。

传输侧核实（读 `ws` 8.23.1 源码、查兼容性数据）：

- `ws` 在接管每条连接时调用 `socket.setNoDelay()`（`lib/websocket.js` 的 `setSocket`），
  Nagle 算法是关着的，小报文不会被攒着发。
- `ws.bufferedAmount` = 已排队但还没写进内核的字节数（`_writableState.length` + 发送器里未发出的字节），
  可以用它判断一条连接是否发不出去。
- 浏览器没有 UDP 接口。最接近 UDP 语义的是 WebTransport：MDN 兼容性数据记为 Chrome 97、
  Edge 97、Firefox 114、Safari 26.4 起支持。
- 走 QUIC 的 WebSocket（RFC 9220）是一条可靠有序的流；浏览器和服务器的实现情况只查到 websocket.org
  的一篇指南（称 2026 年初没有可用的产品级实现），没有更权威的确认。
- Node v22.22.3 里没有 `node:quic`（官方二进制不带 QUIC）。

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
    pens.ts              改动：数据源地址带上推送频率参数 hz
    signals.ts theme.ts public/pens/   不动
    style.css            改动：补壳层布局（#app 铺满不拦截事件、编辑模式让出面板宽度）
simulator/
  index.mjs              改动：连接级推送频率（地址参数 + 丢帧取最新的降采样）+ 积压丢帧 + 卡死超时断开
  drawings.mjs           新增：/drawings HTTP API
scripts/
  stalled-client.mjs     新增：连上后停止读取的测试客户端（验收 A12 用）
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
| web/views + pens.ts + signals.ts + theme.ts（现有） | 内置桌面四页的图纸；新增手机版图纸 `mobileCockpit.ts`；数据源定义带上推送频率参数 | 图纸函数 `() => Pen[]`、`datasource()` | pens、theme、signals |
| simulator（index.mjs + drawings.mjs） | 信号广播（现有，加连接级降采样、积压丢帧、卡死超时）+ `/drawings` API：信封校验、JSON 文件读写 | HTTP JSON API、`ws://…/can?hz=<n>`、`/status` 里的每连接积压字节数 | drawings/ 目录 |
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
- **推送频率参数**（新增）：连接地址 `ws://<ip>:8765/can?hz=<n>`。不写 = 服务端默认频率；
  `n` 大于服务端上限或不是正整数 → 按上限或默认处理，照常连接。每个连接只保留"最新的一帧"：
  到了该连接的发送间隔就发最新的一帧，中间的帧直接丢弃，不排队。
- **拥塞保护**（新增）：每条连接发送前检查 `ws.bufferedAmount`，超过 16 KB 就丢掉这一帧；
  积压持续 30 秒没有清零就关闭这条连接（浏览器端 3s → 6s → 10s 的自动重连已有）。
  `/status` 增加每条连接的积压字节数和进程内存，用来在现场确认保护是否生效。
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
| A11 | `npm run simulate -- --hz 100` 后，一台电脑打开 `http://<ip>:8080/?hz=20`，另一台不带参数；再试 `?hz=0`、`?hz=abc`、`?hz=9999` | 前两台页头频率分别约 20 Hz 和约 100 Hz；非法值按默认或上限处理，照常出数据、不崩 |
| A12 | `node scripts/stalled-client.mjs`（连上后停止读取的客户端）连 2 分钟，期间每 10 秒看一次 `curl -s http://localhost:8765/status`；另开一个正常浏览器确认不受影响 | 该连接的积压不超过约 16 KB，服务端内存增长 < 5 MB，正常客户端照常出数据；积压 30 秒后该连接被断开。对照（预期 FAIL）：在现在的模拟器上做同样的试验，积压和内存持续增长 |

## Steps

1. **Vue 基座（只迁移，不加功能）**：装四个依赖；`index.html` 改成"静态画布 + `#app`"；把 `main.ts`
   拆进 `runtime/` 和 `store.ts`；工具条、断线横幅迁成 `ui/` 组件；build 改用 vue-tsc。
   过 A1（引擎 chunk 哈希不变）和 A8 才继续。
2. simulator 加 `drawings.mjs`（HTTP API + 目录 + 信封校验），`drawings/` 进 .gitignore。
3. web 加 `drawings/` 模块和 `ui/PageList.vue`（页面列表、新建、打开、重命名、删除）。
4. web 加 `editor/`（懒加载）：图元库、属性面板、图层列表、保存与草稿。
5. web 加手机端：`runtime/device.ts`、`runtime/touch.ts`、`views/mobileCockpit.ts`、`ui/PhoneHint.vue`；
   不可编辑的设备没有编辑入口。
6. 模拟器加连接级推送频率（地址参数 + 降采样）和积压丢帧、卡死超时（附 `scripts/stalled-client.mjs`），
   页面把 `hz` 参数带进数据源地址（A11、A12）。
7. 数据源配置进属性面板（地址 + 数据点 + 推送频率，一键填入 demo 的 27 个信号）。
8. 用编辑器从零搭一张演示页（A7），整体回归（A1、A8–A12），更新 README。

## Result

2026-12-07 完成。PR #1：https://github.com/chechem3/configuration_software_web/pull/1（`feature/pending-scada-platform-m1` → `main`，待评审合并）。
验收检查 A1–A12 全过（开 PR 前逐个独立进程跑：`npm run build` 和 8 个验收脚本共 266 项；A12 在改动前模拟器上的对照也成立）。
已知限制：Windows 上 `--hz 100` 实测约 67 Hz（定时器步长约 15 ms，改动前就有），A11 的"约 100 Hz"在这类机器上观察不到。
