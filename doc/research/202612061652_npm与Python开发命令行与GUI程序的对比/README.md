# 附件说明

调研文档：[npm与Python开发命令行与GUI程序的对比](../202612061652_npm与Python开发命令行与GUI程序的对比.md)。
所有实测都在系统临时目录里做，没有改动仓库的产品代码；这里只保留脚本、输出和引用的原文行，
不留可执行文件、数据文件、下载的网页和第三方包。

## 根目录

| 文件 | 内容 |
|---|---|
| `env.txt` | 实测机器与环境（CPU、内存、系统、Node、Python、各包版本、编译器、杀毒软件状态） |
| `registry_facts.txt` / `.json` | npm、PyPI 的版本、发布日期、许可证、周下载量，GitHub 仓库状态，Node.js 各版本发布了哪些架构的构建 |
| `pack/out/web_facts.txt` | 结构化数据：Node.js 发布日程、各版本 arm 构建、`BUILDING.md` 的 armv7 行、unofficial-builds、Electron 安装包大小、python-build-standalone 的 armv7 构建、仓库状态 |
| `pack/out/web_quotes.txt` | 文档里引用的官方页面原文行（每个来源一块：编号、网址、访问日期、行号和原文） |

## `bench/`：文件处理基准

| 文件 | 内容 |
|---|---|
| `gen.mjs`、`gen_output.txt` | 生成三份输入：`data.csv`（500 万行，255 MB）、`data.bin`（2000 万条 12 字节记录，240 MB）、`data.json`（100 万个对象，83 MB） |
| `csv_*`、`bin_*`、`binrange*`、`json_*` | 各实现。Node 与 Python 对同一份输入做同样的计算，输出同一个校验串；`binrange*` 是单路和并行共用的二进制处理代码 |
| `benchutil.mjs` / `.py` | 计时、内存、校验串的公共代码 |
| `run_all.mjs`、`run_all.txt`、`bench_results.json` | 驱动脚本：每个实现跑 3 轮，核对校验串，输出中位数表 |

## `pack/`：打包与分发的实测

| 文件 | 内容 |
|---|---|
| `node/`、`python/` | 被打包的两个命令行程序源码（同一个功能：按某列分组汇总 CSV） |
| `sea_build.sh` → `out/sea_build.txt` | Node 22 单文件可执行：只用内置模块的版本、TypeScript + 两个 npm 包的版本、用了原生模块的版本，以及签名验证 |
| `sea_cross.sh` → `out/sea_cross.txt` | 在 Windows 上给 Linux armv7 生成 Node 单文件（生成了，没能在目标机运行） |
| `pyi_build.sh` → `out/pyi_build.txt` | PyInstaller 目录版与单文件版 |
| `nuitka_build.sh` → `out/nuitka_build.txt` | Nuitka 单文件版与 standalone 版 |
| `measure.mjs`、`startup.mjs` → `out/sizes.txt`、`out/startup.txt`、`out/startup.json`、`out/work.txt` | 各产物的大小、启动耗时（15 次中位数）、实跑 255 MB CSV 的全程 |
| `out/esbuild_serial.txt`、`out/serialprobe_run.txt` | 原生模块版单文件的构建与运行报错原文 |
| `run_dev.sh` → `out/devices.txt`、`out/dev_*.json` | 串口 / USB / HID 库的安装、磁盘内容与枚举结果（npm 与 PyPI 两侧）。归档前把串口的序列号、设备实例 ID 和厂商字段打码成了 `<redacted>`，其余原样 |
| `out/libusb_package_files.txt` | PyPI `libusb` 包里装了哪些文件（含各平台的 `libusb-1.0` 二进制） |

## `dev/`：设备枚举的探针脚本

`probe_ports.*`、`probe_usb.*`、`probe_hid.*`，Node 与 Python 各一份，输出 JSON。

## `tools/`

| 文件 | 用途 |
|---|---|
| `registry_facts.mjs` | 重新抓取 `registry_facts.*`：`node registry_facts.mjs <输出目录>` |
| `web_facts.sh` | 重新抓取 `web_facts.txt`（匿名调用 GitHub 接口，每小时 60 次额度，跑一次约 12 次） |
| `h2t.py` | 网页 HTML 转纯文本（只用标准库）：`python -I h2t.py page.html > page.txt` |
| `extract_quotes.sh` | 从转好的文本里抽出被引用的行：`bash extract_quotes.sh <文本目录> <原始README目录>` |

## 怎么重跑

1. 基准：`node bench/gen.mjs <数据目录>`，然后 `node bench/run_all.mjs <数据目录> <python.exe> 3 <结果.json>`。
   `csv_papaparse.mjs` 要在装有 `papaparse` 的目录树下运行。
2. Node 单文件：在装有 `postject`、`esbuild`、`commander` 的目录树下，`bash pack/sea_build.sh <临时根目录>`（脚本假定源码在 `<临时根目录>/pack/node`）。
3. PyInstaller / Nuitka：在装有它们的虚拟环境里，`bash pack/pyi_build.sh <临时根目录>`、`bash pack/nuitka_build.sh <临时根目录>`。Nuitka 需要 C 编译器。
4. 设备枚举：`bash pack/run_dev.sh <临时根目录>`。脚本会新建两个临时环境来量安装耗时，并给 Python 环境装上 `libusb` 包。
5. 所有 `.sh` 脚本按 Git Bash 编写，路径用 `cygpath` 在两种写法之间转换。Python 相关脚本假定虚拟环境在
   `<临时根目录>/bench/.venv`（装有 pandas、numpy、polars、pyserial、pyusb、hidapi、pyinstaller、nuitka）。
