# 图元清单（inventory.mjs 生成）

图纸逻辑尺寸 1920×1080；每张图纸 = 背景 + 页头 + 页脚 + 27 个传感器 + 页面内容（同 main.ts 的 buildPage）。

| 页面 | 图元总数 | 内置形状 | 自定义图元 | 绑定数据点的图元 | 用到的数据点 | 触发器 | 点击事件 | 重复 id |
|---|---|---|---|---|---|---|---|---|
| 驾驶舱（cockpit） | 87 | 69 | 18 | 41 | 27 | 3 | 4 | 0 |
| 轮速（wheels） | 75 | 54 | 21 | 41 | 27 | 0 | 4 | 0 |
| 趋势曲线（trends） | 61 | 54 | 7 | 28 | 27 | 0 | 4 | 0 |
| G-G 图（gg） | 84 | 70 | 14 | 31 | 27 | 0 | 4 | 0 |

## 驾驶舱（cockpit）

按类型：
- rectangle：61
- circle：8
- glassPanel：6（自定义）
- statTile：4（自定义）
- arcGauge：2（自定义）
- backdrop：1（自定义）
- pedalBars：1（自定义）
- carTop：1（自定义）
- ggDiagram：1（自定义）
- rpmStrip：1（自定义）
- traceChart：1（自定义）

绑定关系（图元 id（类型）：属性←数据点）：
- hdr-phase（rectangle）：text←phase
- sig:seq（rectangle）：value←seq
- sig:t（rectangle）：value←t
- sig:v（rectangle）：value←v
- sig:rpm（rectangle）：value←rpm
- sig:gear（rectangle）：value←gear
- sig:thr（rectangle）：value←thr
- sig:brk（rectangle）：value←brk
- sig:steer（rectangle）：value←steer
- sig:ax（rectangle）：value←ax
- sig:ay（rectangle）：value←ay
- sig:yaw（rectangle）：value←yaw
- sig:wFL（rectangle）：value←wFL
- sig:wFR（rectangle）：value←wFR
- sig:wRL（rectangle）：value←wRL
- sig:wRR（rectangle）：value←wRR
- sig:sFL（rectangle）：value←sFL
- sig:sFR（rectangle）：value←sFR
- sig:sRL（rectangle）：value←sRL
- sig:sRR（rectangle）：value←sRR
- sig:tbFL（rectangle）：value←tbFL
- sig:tbFR（rectangle）：value←tbFR
- sig:tbRL（rectangle）：value←tbRL
- sig:tbRR（rectangle）：value←tbRR
- sig:abs（rectangle）：value←abs
- sig:esp（rectangle）：value←esp
- sig:tc（rectangle）：value←tc
- sig:phase（rectangle）：value←phase
- g-speed（arcGauge）：value←v
- pedals（pedalBars）：thr←thr，brk←brk
- g-steer（arcGauge）：value←steer
- car（carTop）：steer←steer，brk←brk，abs←abs，esp←esp，tc←tc，wFL←wFL，sFL←sFL，tbFL←tbFL，wFR←wFR，sFR←sFR，tbFR←tbFR，wRL←wRL，sRL←sRL，tbRL←tbRL，wRR←wRR，sRR←sRR，tbRR←tbRR
- t-ax（statTile）：value←ax
- t-ay（statTile）：value←ay
- t-yaw（statTile）：value←yaw
- t-steer（statTile）：value←steer
- gg（ggDiagram）：ax←ax，ay←ay
- lamp-abs（circle）：lampOn←abs
- lamp-esp（circle）：lampOn←esp
- lamp-tc（circle）：lampOn←tc
- rpm（rpmStrip）：rpm←rpm，gear←gear，t←t

没有被这张图纸的图元绑定、因此不会被分发的数据点：无

带触发器的图元：lamp-abs（1 个），lamp-esp（1 个），lamp-tc（1 个）

带点击事件的图元：nav:cockpit → nav:cockpit，nav:wheels → nav:wheels，nav:trends → nav:trends，nav:gg → nav:gg

## 轮速（wheels）

按类型：
- rectangle：49
- glassPanel：6（自定义）
- circle：5
- hBar：5（自定义）
- arcGauge：4（自定义）
- heatBar：4（自定义）
- backdrop：1（自定义）
- traceChart：1（自定义）

绑定关系（图元 id（类型）：属性←数据点）：
- hdr-phase（rectangle）：text←phase
- sig:seq（rectangle）：value←seq
- sig:t（rectangle）：value←t
- sig:v（rectangle）：value←v
- sig:rpm（rectangle）：value←rpm
- sig:gear（rectangle）：value←gear
- sig:thr（rectangle）：value←thr
- sig:brk（rectangle）：value←brk
- sig:steer（rectangle）：value←steer
- sig:ax（rectangle）：value←ax
- sig:ay（rectangle）：value←ay
- sig:yaw（rectangle）：value←yaw
- sig:wFL（rectangle）：value←wFL
- sig:wFR（rectangle）：value←wFR
- sig:wRL（rectangle）：value←wRL
- sig:wRR（rectangle）：value←wRR
- sig:sFL（rectangle）：value←sFL
- sig:sFR（rectangle）：value←sFR
- sig:sRL（rectangle）：value←sRL
- sig:sRR（rectangle）：value←sRR
- sig:tbFL（rectangle）：value←tbFL
- sig:tbFR（rectangle）：value←tbFR
- sig:tbRL（rectangle）：value←tbRL
- sig:tbRR（rectangle）：value←tbRR
- sig:abs（rectangle）：value←abs
- sig:esp（rectangle）：value←esp
- sig:tc（rectangle）：value←tc
- sig:phase（rectangle）：value←phase
- g-FL（arcGauge）：value←wFL
- tb-FL（heatBar）：value←tbFL
- g-FR（arcGauge）：value←wFR
- tb-FR（heatBar）：value←tbFR
- g-RL（arcGauge）：value←wRL
- tb-RL（heatBar）：value←tbRL
- g-RR（arcGauge）：value←wRR
- tb-RR（heatBar）：value←tbRR
- cmp-FL（hBar）：value←wFL
- cmp-FR（hBar）：value←wFR
- cmp-RL（hBar）：value←wRL
- cmp-RR（hBar）：value←wRR
- cmp-V（hBar）：value←v

没有被这张图纸的图元绑定、因此不会被分发的数据点：无

带点击事件的图元：nav:cockpit → nav:cockpit，nav:wheels → nav:wheels，nav:trends → nav:trends，nav:gg → nav:gg

## 趋势曲线（trends）

按类型：
- rectangle：49
- circle：5
- glassPanel：3（自定义）
- traceChart：3（自定义）
- backdrop：1（自定义）

绑定关系（图元 id（类型）：属性←数据点）：
- hdr-phase（rectangle）：text←phase
- sig:seq（rectangle）：value←seq
- sig:t（rectangle）：value←t
- sig:v（rectangle）：value←v
- sig:rpm（rectangle）：value←rpm
- sig:gear（rectangle）：value←gear
- sig:thr（rectangle）：value←thr
- sig:brk（rectangle）：value←brk
- sig:steer（rectangle）：value←steer
- sig:ax（rectangle）：value←ax
- sig:ay（rectangle）：value←ay
- sig:yaw（rectangle）：value←yaw
- sig:wFL（rectangle）：value←wFL
- sig:wFR（rectangle）：value←wFR
- sig:wRL（rectangle）：value←wRL
- sig:wRR（rectangle）：value←wRR
- sig:sFL（rectangle）：value←sFL
- sig:sFR（rectangle）：value←sFR
- sig:sRL（rectangle）：value←sRL
- sig:sRR（rectangle）：value←sRR
- sig:tbFL（rectangle）：value←tbFL
- sig:tbFR（rectangle）：value←tbFR
- sig:tbRL（rectangle）：value←tbRL
- sig:tbRR（rectangle）：value←tbRR
- sig:abs（rectangle）：value←abs
- sig:esp（rectangle）：value←esp
- sig:tc（rectangle）：value←tc
- sig:phase（rectangle）：value←phase

没有被这张图纸的图元绑定、因此不会被分发的数据点：无

带点击事件的图元：nav:cockpit → nav:cockpit，nav:wheels → nav:wheels，nav:trends → nav:trends，nav:gg → nav:gg

## G-G 图（gg）

按类型：
- rectangle：65
- statTile：8（自定义）
- circle：5
- glassPanel：3（自定义）
- backdrop：1（自定义）
- ggDiagram：1（自定义）
- traceChart：1（自定义）

绑定关系（图元 id（类型）：属性←数据点）：
- hdr-phase（rectangle）：text←phase
- sig:seq（rectangle）：value←seq
- sig:t（rectangle）：value←t
- sig:v（rectangle）：value←v
- sig:rpm（rectangle）：value←rpm
- sig:gear（rectangle）：value←gear
- sig:thr（rectangle）：value←thr
- sig:brk（rectangle）：value←brk
- sig:steer（rectangle）：value←steer
- sig:ax（rectangle）：value←ax
- sig:ay（rectangle）：value←ay
- sig:yaw（rectangle）：value←yaw
- sig:wFL（rectangle）：value←wFL
- sig:wFR（rectangle）：value←wFR
- sig:wRL（rectangle）：value←wRL
- sig:wRR（rectangle）：value←wRR
- sig:sFL（rectangle）：value←sFL
- sig:sFR（rectangle）：value←sFR
- sig:sRL（rectangle）：value←sRL
- sig:sRR（rectangle）：value←sRR
- sig:tbFL（rectangle）：value←tbFL
- sig:tbFR（rectangle）：value←tbFR
- sig:tbRL（rectangle）：value←tbRL
- sig:tbRR（rectangle）：value←tbRR
- sig:abs（rectangle）：value←abs
- sig:esp（rectangle）：value←esp
- sig:tc（rectangle）：value←tc
- sig:phase（rectangle）：value←phase
- gg-main（ggDiagram）：ax←ax，ay←ay
- s-ax（statTile）：value←ax
- s-ay（statTile）：value←ay

没有被这张图纸的图元绑定、因此不会被分发的数据点：无

带点击事件的图元：nav:cockpit → nav:cockpit，nav:wheels → nav:wheels，nav:trends → nav:trends，nav:gg → nav:gg

## 数据点表（signals.ts）

| key | 名称 | 类型 |
|---|---|---|
| seq | 帧序号 | float |
| t | 模拟时间 | float |
| v | 车速 | float |
| rpm | 发动机转速 | float |
| gear | 档位 | float |
| thr | 油门踏板 | float |
| brk | 刹车踏板 | float |
| steer | 方向盘转角 | float |
| ax | 纵向加速度 | float |
| ay | 横向加速度 | float |
| yaw | 横摆角速度 | float |
| wFL | 左前轮速 | float |
| wFR | 右前轮速 | float |
| wRL | 左后轮速 | float |
| wRR | 右后轮速 | float |
| sFL | 左前滑移率 | float |
| sFR | 右前滑移率 | float |
| sRL | 左后滑移率 | float |
| sRR | 右后滑移率 | float |
| tbFL | 左前刹车盘温度 | float |
| tbFR | 右前刹车盘温度 | float |
| tbRL | 左后刹车盘温度 | float |
| tbRR | 右后刹车盘温度 | float |
| abs | ABS 工作 | float |
| esp | ESP 工作 | float |
| tc | 牵引力控制工作 | float |
| phase | 当前工况 | string |

主线程留历史曲线的信号（HISTORY_KEYS）：v，wFL，wFR，wRL，wRR，ax，ay，thr，brk，steer
