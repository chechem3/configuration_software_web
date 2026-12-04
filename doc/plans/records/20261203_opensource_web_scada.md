---
title: 开源 Web 组态框架调研
summary: 调研基于 Web 组件的开源组态软件/框架，对照二次开发、自定义数据流接入、前端实时显示、展示效果与控件丰富度四项要求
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

原话（2026-12-03，ZCode 会话）：

> 调研一下有哪些开源的组态软件？我需要一个基于web组件的开源框架，具体要求如下：
> 1. 支持二次开发。
> 2. 能够接入自定义的数据流。
> 3. 能够在前端实时显示数据。
> 4. 数据展示效果比较好看，并且有各种控件可供选择。

补充原话（同日，调研进行中追加）：

> 我的目的是到时候会有一个工控机，它会接收车上的 CAN 数据信号。我想在局域网内，通过外部方式去查看这些各种车辆状态信号，比如车速、轮速、加速度等

触发来源：ZCode 会话消息，无附链接。会话环境标注的当前模型为
`account:bigmodel-individual-coding-plan/GLM-5.4`。

## Ideas and options

## Decision

## Acceptance checks

## Steps

## Result

2026-12-03 完成。产出：`doc/research/202612032201_开源Web组态框架调研.md`（附件在同名目录）。
四条要求都有证据满足的是 Meta2d.js、FUXA、ThingsVis、DataRoom；ThingsBoard 4.4 起不是开源许可证；国内大屏工具默认只轮询；
CAN 解码必须在工控机侧完成。
应用户要求另做了 Meta2d.js 的实测 demo：`can-telemetry-demo/`（模拟器 50 Hz WebSocket + 四个实时页面，
文末「实测记录」有测得的数字和引擎的 8 个坑）。
工作区不是 git 仓库，未提交、未推送。要落地（接真实 CAN、定协议和页面分工）就用 gsw-plan。
