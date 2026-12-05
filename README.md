# HotLens

<div align="center">

![Node.js](https://img.shields.io/badge/Node.js-20+-brightgreen)
![License](https://img.shields.io/github/license/YisRime/HotLens)
![GitHub stars](https://img.shields.io/github/stars/YisRime/HotLens?style=flat)

自托管新闻聚合 · 多源抓取、事件级去重、可解释排序

如果这个项目对您有帮助，请给我一个 ⭐️ Star！

</div>

---

## 简介

HotLens 是一个自托管的新闻与热点话题聚合器。它从公开 RSS、HTML 列表和 JSON/API 源抓取内容，把同一件事的多篇报道合并成一个话题，用可解释的规则打分排序，最终通过 Web 看板、日报、RSS 与静态站输出。

## 原理

```text
RSS / HTML / JSON / API
          │
          ▼
     源适配器（packages/source）     抓取、解析、限流与 SSRF 校验
          │  RawItem
          ▼
     核心处理（packages/core）       归一化、指纹、事件级去重、打分、日报、搜索
          │  Topic / Signal
          ▼
     存储（packages/database）       Drizzle + SQLite + FTS5
          │
          ├── Web 看板（packages/web）     看板、详情页、feed、/data、静态站
          └── CLI（packages/command）      抓取编排、日报投递、构建与诊断
```

### 去重

同一事件的报道按指纹 + 文本相似度聚合成一个话题，并用合集/数字冲突/短片段替换三道否决防止误并；合并依据与共享片段可回看。

### 排序

话题分数来自过滤规则、来源权重、热度与时间衰减，分数拆解可解释、可手改。

## 数据

默认数据库为 `data/hotlens.db`，可用 `HOTLENS_DB` 环境变量或 `--db` 覆盖；程序启动时自动创建数据库与目录。

| 表（节选） | 内容 |
| --- | --- |
| `sources` | 源定义：类型、URL、权重、抓取间隔与开关 |
| `items` | 抓取到的原始条目 |
| `topics` | 事件级话题：状态、热度、分数与时间线 |
| `topic_items` / `topic_metrics` | 话题与条目的归属、每日指标 |
| `digests` / `deliveries` | 日报归档与投递记录（含死信） |

## 快速开始

```bash
pnpm install
pnpm db:push
pnpm seed
pnpm hotlens run     # 抓取一轮
pnpm dev             # http://localhost:3000
```

## 常用命令

`hotlens` 提供 28 个子命令，全部支持 `--json`：

| 命令 | 作用 |
| --- | --- |
| `pnpm hotlens run` | 跑一轮抓取并落库；`--only a,b` 指定源，`--dry-run` 回滚试跑 |
| `pnpm hotlens digest` | 生成日报；`--at YYYY-MM-DD` 指定日期，`--out FILE` 导出 |
| `pnpm hotlens build --out dist` | 构建静态站 |
| `pnpm hotlens serve` | 启动本地看板 |
| `pnpm hotlens doctor` | 源健康、数据新鲜度与库完整性体检 |
| `pnpm hotlens search 关键词` | 搜索条目与话题，支持来源/标签/时间筛选 |
| `pnpm hotlens stats --days 7` | 库概览、每日趋势与来源贡献 |
| `pnpm hotlens export --out backup.json` | 整库导出；`import` 还原备份 |

## 支持

如果这个项目对您有帮助，请给我一个 [Star](https://github.com/YisRime/HotLens/stargazers)！你的 Star 是我持续维护和更新的动力。

[![Star History Chart](https://api.star-history.com/svg?repos=YisRime/HotLens&type=Date)](https://star-history.com/#YisRime/HotLens&Date)