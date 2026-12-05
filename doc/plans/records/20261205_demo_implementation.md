---
title: 仓库 demo 的实现方式调研
summary: 梳理当前仓库里 CAN 遥测 demo 是怎么实现的——软件架构、基于现有前端做编辑器的可行性、工程化与工程配置、进程间通信、手机端适配、运行方式、目录结构
status: Done           # Idea / Draft / Locked / Done
class:                # S / M / L（成稿时填）
type: research
language: zh
packages: []
requirements: []
tracker: pending
mr:                   # gsw-ship 开完 MR/PR 后填链接
---

## Why

原话（2026-12-05，ZCode 会话）：

> 详细调研一下，现在这个仓库里的这个demo是怎么去实现的

补充原话（同日，调查进行中追加）：

> 我已经看过了这个 demo 运行起来的效果。我想知道的是：
> 1. 现在这个 demo 的软件架构是怎样的？
> 2. 基于当前的前端，如果设计编辑器的话，好不好设计？
> 3. 工程化方面的情况，比如工程配置等。
> 4. 与其他进程之间的通信（例如接收看数据的进程给这个进程发消息等）。
> 5. 在手机端的一些适配问题。
> 6. 手工怎么当前这个demo？手工怎么跑起来？
> 7. 文件夹的结构

触发来源：ZCode 会话消息（`$gsw-research` 调用），无附链接。调研对象是本仓库 `main` 分支
commit `98a8988` 的 demo（`a8b18c4` 加入的模拟器 + Meta2d.js 组态页面，之后只追加过文档）。

## Ideas and options

## Decision

## Acceptance checks

## Steps

## Result

2026-12-05 完成。产出：`doc/research/202612052216_仓库demo的实现方式.md`，按补充的七个问题组织
（架构、做编辑器的可行性、工程化、进程间通信、手机端、运行方式、目录结构）。附件在同名目录：每页图元清单、
模拟器实跑输出、构建与一键启动输出、依赖版本、分析脚本副本。代码一行未改，调查前后 `git status` 一致。
结论指向的可做功能（编辑器、推送频率可配置等）已在另一份计划 `scada_platform_m1` 里。
