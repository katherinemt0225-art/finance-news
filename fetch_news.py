#!/usr/bin/env python3
"""每天抓取金融新闻 RSS,合并最近 7 天的历史,生成 docs/index.html 看板。
用法: pip install feedparser && python fetch_news.py
"""
import calendar, json, re, time
from pathlib import Path

import feedparser

# 想加新来源,往这里加一行 "名称": "RSS 地址" 即可
FEEDS = {
    "CNBC Markets": "https://www.cnbc.com/id/10000664/device/rss/rss.html",
    "CNBC Economy": "https://www.cnbc.com/id/20910258/device/rss/rss.html",
    "MarketWatch": "https://feeds.content.dowjones.io/public/rss/mw_topstories",
    "Yahoo Finance": "https://finance.yahoo.com/news/rssindex",
    "Investing.com": "https://www.investing.com/rss/news.rss",
    "FT Markets": "https://www.ft.com/markets?format=rss",
}
KEEP_DAYS = 7
OUT = Path("docs")


def fetch():
    items = []
    for source, url in FEEDS.items():
        feed = feedparser.parse(url, agent="Mozilla/5.0 (news-dashboard)")
        if not feed.entries:
            print(f"[warn] {source}: 没有抓到内容 ({url})")
            continue
        for e in feed.entries:
            title, link = e.get("title", "").strip(), e.get("link", "")
            if not title or not link:
                continue
            t = e.get("published_parsed") or e.get("updated_parsed")
            ts = calendar.timegm(t) if t else int(time.time())
            summary = re.sub(r"<[^>]+>", "", e.get("summary", "")).strip()[:240]
            items.append({"title": title, "link": link, "source": source,
                          "ts": ts, "summary": summary})
        print(f"[ok]   {source}: {len(feed.entries)} 条")
    return items


def merge(new):
    OUT.mkdir(exist_ok=True)
    db = OUT / "data.json"
    old = json.loads(db.read_text("utf-8")) if db.exists() else []
    cutoff = time.time() - KEEP_DAYS * 86400
    by_link = {i["link"]: i for i in old + new if i["ts"] >= cutoff}
    merged = sorted(by_link.values(), key=lambda i: -i["ts"])
    db.write_text(json.dumps(merged, ensure_ascii=False), "utf-8")
    return merged


TEMPLATE = r"""<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>金融新闻看板</title>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+SC:wght@400;600&family=Fraunces:opsz,wght@9..144,600&display=swap" rel="stylesheet">
<style>
:root{--bg:#eef1f4;--panel:#fff;--ink:#14202b;--mute:#5d6b78;--line:#d5dce3;--acc:#0f6b6b;--hot:#b4412c}
@media(prefers-color-scheme:dark){:root{--bg:#10171d;--panel:#18222a;--ink:#e6ecf1;--mute:#93a1ad;--line:#2a3742;--acc:#4fc3b8;--hot:#e58a74}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.6 "IBM Plex Sans SC",system-ui,sans-serif}
header{padding:28px clamp(16px,4vw,48px) 8px;display:flex;flex-wrap:wrap;gap:16px 40px;align-items:end;justify-content:space-between}
h1{margin:0;font:600 34px/1.1 Fraunces,Georgia,serif}
.sub{color:var(--mute);margin-top:4px}
.flow{display:flex;align-items:end;gap:2px;height:48px}
.flow i{width:9px;background:var(--acc);opacity:.85;border-radius:1px 1px 0 0;min-height:2px}
.flowlbl{color:var(--mute);font-size:12px;margin-top:4px;text-align:right}
main{display:grid;grid-template-columns:230px 1fr;gap:24px;padding:16px clamp(16px,4vw,48px) 48px}
@media(max-width:760px){main{grid-template-columns:1fr}}
aside{position:sticky;top:12px;align-self:start;display:grid;gap:18px}
@media(max-width:760px){aside{position:static}}
input[type=search]{width:100%;padding:9px 12px;border:1px solid var(--line);border-radius:6px;background:var(--panel);color:var(--ink);font:inherit}
.grp b{display:block;font-size:13px;color:var(--mute);margin-bottom:6px;font-weight:600}
.chips{display:flex;flex-wrap:wrap;gap:6px}
button.c{border:1px solid var(--line);background:var(--panel);color:var(--ink);padding:4px 10px;border-radius:99px;font:inherit;font-size:13px;cursor:pointer}
button.c[aria-pressed=true]{background:var(--acc);border-color:var(--acc);color:#fff}
button:focus-visible,input:focus-visible,a:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.item{padding:14px 0;border-bottom:1px solid var(--line)}
.item a{color:var(--ink);font-weight:600;font-size:16px;text-decoration:none}
.item a:hover{color:var(--acc);text-decoration:underline}
.meta{color:var(--mute);font-size:13px;margin-bottom:2px}
.meta .t{color:var(--hot)}
.item p{margin:4px 0 0;color:var(--mute);max-width:70ch}
.day{margin:22px 0 0;font:600 18px Fraunces,Georgia,serif;color:var(--acc)}
.empty{padding:40px 0;color:var(--mute)}
</style></head><body>
<header>
  <div><h1>金融新闻看板</h1><div class="sub" id="sub"></div></div>
  <div><div class="flow" id="flow" aria-hidden="true"></div><div class="flowlbl">过去 24 小时每小时发稿量</div></div>
</header>
<main>
  <aside>
    <input type="search" id="q" placeholder="搜索标题或关键词">
    <div class="grp"><b>时间范围</b><div class="chips" id="range"></div></div>
    <div class="grp"><b>主题</b><div class="chips" id="topic"></div></div>
    <div class="grp"><b>来源</b><div class="chips" id="src"></div></div>
  </aside>
  <section id="list"></section>
</main>
<script>
const D=__DATA__, BUILT=__BUILT__;
const TOPICS={
 "利率与央行":/fed|ecb|boj|boe|central bank|rate (cut|hike)|inflation|cpi|treasury|yield|powell/i,
 "股市":/stock|equit|s&p|nasdaq|dow|earnings|shares|ipo|wall street/i,
 "加密货币":/bitcoin|crypto|ether|btc|stablecoin/i,
 "大宗商品":/\boil\b|crude|gold|opec|copper|commodit|natural gas/i,
 "外汇":/dollar|yen|euro|forex|currency|yuan|sterling/i};
const S={q:"",range:1,topic:null,src:null};
const $=id=>document.getElementById(id), now=Date.now()/1000;
const fmt=(ts,o)=>new Date(ts*1000).toLocaleString("zh-CN",o);
function chips(el,opts,get,set){el.replaceChildren();
 opts.forEach(([label,val])=>{const b=document.createElement("button");b.className="c";b.textContent=label;
  b.setAttribute("aria-pressed",get()===val);b.onclick=()=>{set(get()===val&&val!==null&&label!=="今天"?null:val);build();render()};el.append(b)})}
function build(){
 chips($("range"),[["今天",1],["3 天",3],["7 天",7]],()=>S.range,v=>S.range=v||1);
 chips($("topic"),Object.keys(TOPICS).map(k=>[k,k]),()=>S.topic,v=>S.topic=v);
 const srcs=[...new Set(D.map(i=>i.source))].sort();
 chips($("src"),srcs.map(k=>[k,k]),()=>S.src,v=>S.src=v)}
function render(){
 const q=S.q.toLowerCase(), cut=now-S.range*86400;
 const rows=D.filter(i=>i.ts>=cut&&(!S.src||i.source===S.src)&&(!S.topic||TOPICS[S.topic].test(i.title+" "+i.summary))
  &&(!q||(i.title+" "+i.summary).toLowerCase().includes(q)));
 const L=$("list");L.replaceChildren();
 if(!rows.length){const d=document.createElement("div");d.className="empty";d.textContent="没有符合条件的新闻。试试放宽时间范围或清除筛选。";L.append(d);return}
 let lastDay="";
 rows.forEach(i=>{const day=fmt(i.ts,{month:"long",day:"numeric",weekday:"short"});
  if(day!==lastDay){const h=document.createElement("h2");h.className="day";h.textContent=day;L.append(h);lastDay=day}
  const w=document.createElement("article");w.className="item";
  const m=document.createElement("div");m.className="meta";
  m.textContent=fmt(i.ts,{hour:"2-digit",minute:"2-digit",hour12:false})+" · "+i.source;
  const a=document.createElement("a");a.href=i.link;a.target="_blank";a.rel="noopener";a.textContent=i.title;
  w.append(m,a);
  if(i.summary){const p=document.createElement("p");p.textContent=i.summary;w.append(p)}
  L.append(w)})}
// 页头:更新时间 + 24 小时发稿量
$("sub").textContent="共 "+D.length+" 条 · 更新于 "+fmt(BUILT,{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hour12:false});
const bins=Array(24).fill(0);D.forEach(i=>{const h=Math.floor((now-i.ts)/3600);if(h>=0&&h<24)bins[23-h]++});
const mx=Math.max(1,...bins);bins.forEach((n,k)=>{const b=document.createElement("i");b.style.height=(n/mx*100)+"%";b.title=(23-k)+" 小时前:"+n+" 条";$("flow").append(b)});
$("q").oninput=e=>{S.q=e.target.value;render()};
build();render();
</script></body></html>"""


def main():
    items = merge(fetch())
    payload = json.dumps(items, ensure_ascii=False).replace("</", "<\\/")
    page = TEMPLATE.replace("__DATA__", payload).replace("__BUILT__", str(int(time.time())))
    (OUT / "index.html").write_text(page, "utf-8")
    print(f"完成: {len(items)} 条 → {OUT/'index.html'}")


if __name__ == "__main__":
    main()
