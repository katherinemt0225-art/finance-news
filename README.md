# Market Desk · Market & AI Intelligence

个人金融市场情报与研究终端。纯静态前端（GitHub Pages）+ GitHub Actions 定时抓取数据，每个工作日伦敦时间 **09:30 / 15:30** 自动更新。

## 文件结构

```
docs/                      ← GitHub Pages 网站目录（Settings → Pages 选 main / docs）
  index.html               页面外壳
  assets/styles.css        样式（浅色 / 深色）
  assets/app.js            全部页面逻辑、指标卡、GPT 问答、Finance Book
docs/data/
  briefings/index.json     简报列表（regime、你错过了什么、银行业务影响、今日知识点）
  briefings/YYYY-MM-DD.html 每日简报正文
  events.json              已分析的事件（Facts / Interpretation / So What / Watch + 来源 + 核实状态）
  indicators.json          经济指标库（中英文定义、为什么重要、发布频率、最新读数、下次发布）
  calendar.json            未来 30 天市场日历
  themes.json  companies.json  sources.json
  market.json              行情（由 pipeline 自动覆盖）
  feeds.json               官方 RSS 原始更新（由 pipeline 自动生成）
  watchlist.json           想每天抓报价的 ticker，例如 ["NVDA","BME.L"]
pipeline/run.py            抓取脚本（Yahoo Finance delayed、U.S. Treasury、可选 FRED、官方 RSS、可选 GPT 摘要）
pipeline/feeds.json        RSS 来源列表（可增删）
.github/workflows/update.yml  定时任务
```

## 部署（一次性）

1. 把 `docs`、`pipeline`、`.github` 三个文件夹上传到仓库；删除旧的 `.github/workflows/news.yml`。
2. 仓库 **Settings → Pages**：Source 选 `Deploy from a branch`，分支 `main`，目录 `/docs`。
3. 仓库 **Settings → Actions → General → Workflow permissions** 选 **Read and write permissions**（让定时任务能提交数据）。
4. 可选的 **Settings → Secrets and variables → Actions → Secrets**：
   - `OPENAI_API_KEY`：给官方 RSS 自动生成中文摘要
   - `FRED_API_KEY`：接入 IG / HY 信用利差（在 fred.stlouisfed.org 免费申请）
   - `SEC_USER_AGENT`：例如 `Your Name your@email.com`（SEC 要求带联系方式）
5. **Actions → Update market data → Run workflow** 手动跑一次，确认数据写入。之后每天 09:30 / 15:30 自动运行。

> 定时任务的时间说明：GitHub 的 cron 只认 UTC，所以 workflow 里写了冬令时和夏令时两行，脚本只执行与当前伦敦时差匹配的那一行。这样夏令时切换后时间也对，GitHub 延迟触发也不会重复更新。GitHub 在高峰期可能延迟几分钟到半小时。

## GPT 设置

在网页的 **Settings** 页填写 OpenAI API Key。Key 只存在你自己浏览器的 localStorage 里，不进仓库。仓库是公开的，**不要把任何 key 写进代码**。Finance Book、收藏、Watchlist 和研究笔记也都存在浏览器里，换设备前请在 Settings 里导出、到新设备导入。

## 每天新增简报

1. 把新报告存成 `docs/data/briefings/YYYY-MM-DD.html`（格式参考 2026-12-08）。
2. 在 `docs/data/briefings/index.json` 最前面加一条，写上 regime、missed、banking、knowledge。
3. 把重要新闻加进 `data/events.json`，最新数据加进 `indicators.json` 的 `latest`，未来事件加进 `calendar.json`。

## 实现状态

| 功能 | 状态 |
|---|---|
| Home、Daily Briefing、News Feed（筛选 / 收藏 / 导出）、Markets、Sector & Themes、Stocks、Primary Markets、Credit & Lending（3 个计算器）、Policy Radar、AI & Tech Radar、Sell-side Signals、Market Calendar、Archive & Search、Sources & Updates | 已实现 |
| 指标自动识别 + 中英文解释卡（是什么 / 为什么重要 / 多久更新 / 最新读数） | 已实现 |
| 划词问 GPT、Ask AI（基于看板数据检索并标注来源）、每次提问自动整理进 My Finance Book | 已实现，需填写你的 OpenAI key |
| 行情、官方 RSS 自动抓取 | 已实现，部署后由 GitHub Actions 运行 |
| IG / HY 信用利差 | 已实现，需 `FRED_API_KEY` |
| Bloomberg、FT、9fin、PitchBook、Dealogic、Mergermarket 等 | 受订阅和授权限制，未接入 |
| 日历、事件分析、指标最新读数的自动生成 | 目前靠每日简报更新；pipeline 只抓原始数据，不替你下结论 |
| Smart Alerts、语义搜索 | 计划中，未实现 |

## 本地预览

```
python3 -m http.server 8000
```
（在 docs 文件夹里运行）然后打开 http://localhost:8000 （直接双击 index.html 读不到 data/ 文件）。
