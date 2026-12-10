"""
Market Desk data pipeline.

Runs on GitHub Actions at 09:30 and 15:30 Europe/London (Mon–Fri) and on manual
"Run workflow". Writes:
  data/market.json  – market snapshot + history (Yahoo Finance delayed, U.S. Treasury, optional FRED)
  data/feeds.json   – raw items from official / permitted RSS feeds, de-duplicated,
                      with optional GPT Chinese summaries kept separate from raw text

Rules (from the project brief):
  * never invent numbers – a source that fails is recorded in `errors`, the old value is kept and marked stale
  * keep raw data separate from generated summaries
  * API keys only come from environment variables (GitHub Secrets), never from the repo
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import os
import re
import sys
import time
from pathlib import Path
from zoneinfo import ZoneInfo

import requests

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "docs" / "data"
LONDON = ZoneInfo("Europe/London")
UA = {"User-Agent": "Mozilla/5.0 (MarketDesk personal research dashboard)"}
NOW = dt.datetime.now(dt.timezone.utc)


def log(*a):
    print("[pipeline]", *a, flush=True)


def load(name, default):
    p = DATA / name
    try:
        return json.loads(p.read_text("utf-8"))
    except Exception:
        return default


def dump(name, obj):
    (DATA / name).write_text(json.dumps(obj, ensure_ascii=False, indent=1), "utf-8")


# ---------------------------------------------------------------------------
# schedule guard: two cron lines exist (one for GMT, one for BST); only the one
# matching the current London offset does the work, so DST is handled and a
# delayed GitHub run never causes a double update.
# ---------------------------------------------------------------------------
def should_run() -> bool:
    """Scheduled runs fire several times per slot (GitHub cron is often late or skipped).
    Do the work only inside the 09:30 / 15:30 London windows, and only once per window."""
    if os.environ.get("GITHUB_EVENT_NAME") != "schedule":   # manual run or local run
        return True
    now = dt.datetime.now(LONDON)
    mins = now.hour * 60 + now.minute
    in_window = (9 * 60 + 25 <= mins <= 11 * 60) or (15 * 60 + 25 <= mins <= 17 * 60)
    if not in_window:
        log(f"london {now:%H:%M} outside 09:25-11:00 / 15:25-17:00 -> skip")
        return False
    try:
        last = dt.datetime.fromisoformat(load("market.json", {}).get("generated"))
        if (NOW - last).total_seconds() < 50 * 60:
            log(f"already updated at {last:%H:%M} UTC -> skip")
            return False
    except Exception:
        pass
    log(f"london {now:%H:%M} -> run")
    return True


# ---------------------------------------------------------------------------
# market data
# ---------------------------------------------------------------------------
YAHOO = [
    # id, name, symbol, group, unit, indicator, region
    ("SPX", "S&P 500", "^GSPC", "Equities", "pts", None, "US"),
    ("IXIC", "Nasdaq Composite", "^IXIC", "Equities", "pts", None, "US"),
    ("DJI", "Dow Jones", "^DJI", "Equities", "pts", None, "US"),
    ("FTSE", "FTSE 100", "^FTSE", "Equities", "pts", None, "UK"),
    ("FTMC", "FTSE 250", "^FTMC", "Equities", "pts", None, "UK"),
    ("HSI", "Hang Seng", "^HSI", "Equities", "pts", None, "HK"),
    ("HSCEI", "Hang Seng China Enterprises", "^HSCE", "Equities", "pts", None, "HK"),
    ("SSEC", "Shanghai Composite", "000001.SS", "Equities", "pts", None, "CN"),
    ("CSI300", "CSI 300", "000300.SS", "Equities", "pts", None, "CN"),
    ("STOXX", "STOXX Europe 600", "^STOXX", "Equities", "pts", None, "INTL"),
    ("N225", "Nikkei 225", "^N225", "Equities", "pts", None, "INTL"),
    ("GBPUSD", "GBP/USD", "GBPUSD=X", "FX", "", "gbpusd", "UK"),
    ("EURGBP", "EUR/GBP", "EURGBP=X", "FX", "", None, "UK"),
    ("USDHKD", "USD/HKD", "HKD=X", "FX", "", None, "HK"),
    ("USDCNY", "USD/CNY", "CNY=X", "FX", "", None, "CN"),
    ("USDCNH", "USD/CNH (offshore)", "CNH=X", "FX", "", None, "CN"),
    ("EURUSD", "EUR/USD", "EURUSD=X", "FX", "", None, "INTL"),
    ("USDJPY", "USD/JPY", "JPY=X", "FX", "", None, "INTL"),
    ("DXY", "US Dollar Index", "DX-Y.NYB", "FX", "pts", "dxy", "US"),
    ("BRENT", "Brent Crude", "BZ=F", "Commodities", "USD/bbl", "brent", "INTL"),
    ("WTI", "WTI Crude", "CL=F", "Commodities", "USD/bbl", "wti", "US"),
    ("GOLD", "Gold", "GC=F", "Commodities", "USD/oz", None, "INTL"),
    ("COPPER", "Copper", "HG=F", "Commodities", "USD/lb", None, "INTL"),
    ("VIX", "VIX", "^VIX", "Credit & Vol", "pts", "vix", "US"),
    # banks
    ("NWG", "NatWest Group", "NWG.L", "Banks", "GBp", None, "UK"),
    ("LLOY", "Lloyds Banking Group", "LLOY.L", "Banks", "GBp", None, "UK"),
    ("BARC", "Barclays", "BARC.L", "Banks", "GBp", None, "UK"),
    ("HSBA", "HSBC Holdings", "HSBA.L", "Banks", "GBp", None, "UK"),
    ("STAN", "Standard Chartered", "STAN.L", "Banks", "GBp", None, "UK"),
    ("JPM", "JPMorgan Chase", "JPM", "Banks", "USD", None, "US"),
    ("GS", "Goldman Sachs", "GS", "Banks", "USD", None, "US"),
    ("MS", "Morgan Stanley", "MS", "Banks", "USD", None, "US"),
    ("C", "Citigroup", "C", "Banks", "USD", None, "US"),
    ("BAC", "Bank of America", "BAC", "Banks", "USD", None, "US"),
    ("HK0005", "HSBC (HK)", "0005.HK", "Banks", "HKD", None, "HK"),
    ("HK2388", "BOC Hong Kong", "2388.HK", "Banks", "HKD", None, "HK"),
    ("ICBC", "ICBC (H)", "1398.HK", "Banks", "HKD", None, "CN"),
    ("BOCH", "Bank of China (H)", "3988.HK", "Banks", "HKD", None, "CN"),
    ("DBK", "Deutsche Bank", "DBK.DE", "Banks", "EUR", None, "INTL"),
    ("UBSG", "UBS Group", "UBSG.SW", "Banks", "CHF", None, "INTL"),
    ("BNP", "BNP Paribas", "BNP.PA", "Banks", "EUR", None, "INTL"),
    # buy side (listed managers)
    ("BLK", "BlackRock", "BLK", "Asset Managers", "USD", None, "US"),
    ("BX", "Blackstone", "BX", "Asset Managers", "USD", None, "US"),
    ("KKR", "KKR", "KKR", "Asset Managers", "USD", None, "US"),
    ("APO", "Apollo Global", "APO", "Asset Managers", "USD", None, "US"),
    ("ARES", "Ares Management", "ARES", "Asset Managers", "USD", None, "US"),
    ("SDR", "Schroders", "SDR.L", "Asset Managers", "GBp", None, "UK"),
]


def yahoo(symbol: str):
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{requests.utils.quote(symbol)}"
    r = requests.get(url, params={"range": "5y", "interval": "1d"}, headers=UA, timeout=20)
    r.raise_for_status()
    res = r.json()["chart"]["result"][0]
    meta = res["meta"]
    ts = res.get("timestamp") or []
    closes = res["indicators"]["quote"][0].get("close") or []
    tz = ZoneInfo(meta.get("exchangeTimezoneName") or "UTC")
    hist = []
    for t, c in zip(ts, closes):
        if c is None:
            continue
        hist.append([dt.datetime.fromtimestamp(t, tz).date().isoformat(), round(float(c), 6)])
    price = meta.get("regularMarketPrice")
    ptime = meta.get("regularMarketTime")
    pdate = dt.datetime.fromtimestamp(ptime, tz).date().isoformat() if ptime else (hist[-1][0] if hist else None)
    prev = next((h for h in reversed(hist) if h[0] < pdate), None) if pdate else None
    return {
        "value": float(price) if price is not None else (hist[-1][1] if hist else None),
        "asof": dt.datetime.fromtimestamp(ptime, dt.timezone.utc).isoformat() if ptime else pdate,
        "prev": prev[1] if prev else None,
        "prev_asof": prev[0] if prev else None,
        "history": compress(hist),
    }


def compress(hist):
    """Keep the last year daily and older points weekly, so market.json stays small."""
    if not hist:
        return []
    cutoff = (NOW.date() - dt.timedelta(days=370)).isoformat()
    old = [h for h in hist if h[0] < cutoff][::5]
    return old + [h for h in hist if h[0] >= cutoff]


def treasury_curve():
    """Official U.S. Treasury daily par yield curve (2Y / 10Y / 30Y)."""
    out = {}
    rows = []
    for year in (NOW.year - 1, NOW.year):
        url = ("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/"
               f"daily-treasury-rates.csv/{year}/all?type=daily_treasury_yield_curve&field_tdr_date_value={year}&page&_format=csv")
        r = requests.get(url, headers=UA, timeout=25)
        r.raise_for_status()
        lines = r.text.strip().splitlines()
        head = [h.strip('"') for h in lines[0].split(",")]
        for ln in lines[1:]:
            rows.append(dict(zip(head, [x.strip('"') for x in ln.split(",")])))
    rows.sort(key=lambda r: dt.datetime.strptime(r["Date"], "%m/%d/%Y"))
    for col, key, name in (("2 Yr", "US2Y", "US 2Y Treasury"), ("10 Yr", "US10Y", "US 10Y Treasury"), ("30 Yr", "US30Y", "US 30Y Treasury")):
        hist = [[dt.datetime.strptime(r["Date"], "%m/%d/%Y").date().isoformat(), float(r[col])] for r in rows if r.get(col)]
        if len(hist) >= 2:
            out[key] = {"name": name, "value": hist[-1][1], "asof": hist[-1][0], "prev": hist[-2][1], "prev_asof": hist[-2][0],
                        "history": hist, "unit": "%", "source": "U.S. Treasury · official daily par yield curve", "session": "End-of-day"}
    return out


def fred(series, key):
    r = requests.get("https://api.stlouisfed.org/fred/series/observations",
                     params={"series_id": series, "api_key": key, "file_type": "json",
                             "observation_start": (NOW.date() - dt.timedelta(days=400)).isoformat()}, timeout=20)
    r.raise_for_status()
    obs = [[o["date"], float(o["value"])] for o in r.json()["observations"] if o["value"] not in (".", "")]
    return obs


def update_market():
    old = load("market.json", {"items": []})
    items = {i["id"]: i for i in old.get("items", [])}
    errors, ok = [], 0
    for id_, name, sym, group, unit, ind, region in YAHOO:
        try:
            q = yahoo(sym)
            items[id_] = {**items.get(id_, {}), "group": group, "id": id_, "name": name, "symbol": sym, "unit": unit,
                          "source": "Yahoo Finance chart API · delayed", "session": "Latest available (may be delayed or intraday)",
                          "indicator": ind, "region": region, **q}
            items[id_].pop("text", None); items[id_].pop("approx", None); items[id_].pop("note", None)
            ok += 1
        except Exception as e:  # keep previous value, mark it
            errors.append({"source": f"Yahoo {sym}", "error": str(e)[:200]})
            if id_ in items:
                items[id_]["stale"] = True
        time.sleep(0.4)
    try:
        for key, v in treasury_curve().items():
            items[key] = {**items.get(key, {}), "group": "Rates", "id": key, "region": "US", "indicator": {"US2Y": "ust2y", "US10Y": "ust10y"}.get(key), **v}
            items[key].pop("text", None); items[key].pop("approx", None)
            ok += 1
    except Exception as e:
        errors.append({"source": "U.S. Treasury yield curve", "error": str(e)[:200]})
    fk = os.environ.get("FRED_API_KEY")
    if fk:
        for sid, key, name in (("BAMLC0A0CM", "IG", "IG Credit Spread (ICE BofA US Corp OAS)"), ("BAMLH0A0HYM2", "HY", "HY Credit Spread (ICE BofA US HY OAS)")):
            try:
                h = fred(sid, fk)
                items[key] = {"group": "Credit & Vol", "id": key, "region": "US", "name": name, "unit": "%", "value": h[-1][1], "asof": h[-1][0],
                              "prev": h[-2][1], "prev_asof": h[-2][0], "history": h, "source": "FRED · ICE BofA (OAS, %)", "indicator": "creditspread"}
                ok += 1
            except Exception as e:
                errors.append({"source": f"FRED {sid}", "error": str(e)[:200]})
    # watchlist quotes (tickers listed in data/watchlist.json)
    watch = []
    for sym in load("watchlist.json", []):
        try:
            q = yahoo(sym); q.pop("history", None); watch.append({"symbol": sym, **q})
        except Exception as e:
            errors.append({"source": f"Yahoo watchlist {sym}", "error": str(e)[:200]})
        time.sleep(0.4)
    order = ["Equities", "Rates", "FX", "Commodities", "Credit & Vol", "Banks", "Asset Managers"]
    out = {
        "generated": NOW.isoformat(),
        "generator": f"pipeline · Yahoo Finance (delayed) + U.S. Treasury{' + FRED' if fk else ''} · {ok} series ok, {len(errors)} errors",
        "status": "live" if ok >= 10 else "stale",
        "items": sorted(items.values(), key=lambda i: (order.index(i.get("group")) if i.get("group") in order else 9)),
        "watch": watch,
        "errors": errors,
    }
    dump("market.json", out)
    log("market:", out["generator"])
    return errors


# ---------------------------------------------------------------------------
# feeds
# ---------------------------------------------------------------------------
def norm(s):
    return re.sub(r"[^a-z0-9一-鿿]+", "", (s or "").lower())


def update_feeds():
    import feedparser
    cfg = json.loads((ROOT / "pipeline" / "feeds.json").read_text("utf-8"))
    old = load("feeds.json", {"items": []})
    items = {i["id"]: i for i in old.get("items", [])}
    region_by_feed = {c["name"]: c.get("region", "INTL") for c in cfg}
    for i in items.values():  # backfill region on items stored before regions existed
        i.setdefault("region", region_by_feed.get(i.get("feed") or i.get("source"), "INTL"))
    seen_titles = {norm(i["title"]) for i in items.values()}
    errors = []
    sec_ua = os.environ.get("SEC_USER_AGENT") or "MarketDesk personal research dashboard (set SEC_USER_AGENT secret with your email)"
    for f in cfg:
        try:
            headers = {"User-Agent": sec_ua, "Accept": "application/rss+xml, application/xml;q=0.9, */*;q=0.8"} if any(d in f["url"] for d in ("sec.gov", "bls.gov")) else UA
            r = requests.get(f["url"], headers=headers, timeout=25)
            r.raise_for_status()
            body = re.sub(rb"[\x00-\x08\x0b\x0c\x0e-\x1f]", b"", r.content)  # strip control chars some feeds (e.g. 36氪) contain
            parsed = feedparser.parse(body)
            if parsed.bozo and not parsed.entries:  # retry once with bare "&" escaped (malformed XML, e.g. 36氪)
                parsed = feedparser.parse(re.sub(rb"&(?!#?[A-Za-z0-9]+;)", b"&amp;", body))
            if parsed.bozo and not parsed.entries:
                raise ValueError(f"unparseable feed: {parsed.bozo_exception}")
            for e in parsed.entries[: f.get("max", 25)]:
                title = (e.get("title") or "").strip()
                if not title or (f.get("include") and not re.search(f["include"], title)):
                    continue
                link = e.get("link") or ""
                nid = hashlib.sha1((link or title).encode()).hexdigest()[:16]
                if nid in items or norm(title) in seen_titles:
                    continue
                pub = e.get("published_parsed") or e.get("updated_parsed")
                published = dt.datetime(*pub[:6], tzinfo=dt.timezone.utc).isoformat() if pub else None
                summary = re.sub("<[^>]+>", " ", e.get("summary") or "")
                summary = re.sub(r"\s+", " ", summary).strip()[:600]
                source = f["name"]
                if "news.google.com" in f["url"]:  # "Headline - Publisher": keep the real publisher as the source
                    m = re.match(r"^(.*) - ([^-]{2,60})$", title)
                    if m:
                        title, source = m.group(1).strip(), m.group(2).strip() + " (via Google News)"
                    summary = ""  # Google News descriptions only repeat the headline
                    if len(title) < 25 or len(title.split()) < 4:  # section pages like "Stocks - Bloomberg.com"
                        continue
                items[nid] = {"id": nid, "source": source, "feed": f["name"], "region": f.get("region", "INTL"), "tier": f.get("tier"),
                              "category": f.get("category", "Official"), "desk": f.get("desk"), "title": title, "link": link, "published": published,
                              "retrieved": NOW.isoformat(), "summary": summary}
                seen_titles.add(norm(title))
        except Exception as e:
            errors.append({"source": f["name"], "url": f["url"], "error": str(e)[:200]})
        time.sleep(0.3)
    cutoff = (NOW - dt.timedelta(days=14)).isoformat()
    keep = [i for i in items.values() if (i.get("published") or i["retrieved"]) >= cutoff
            and not ("Google News" in i.get("source", "") and (len(i["title"]) < 25 or len(i["title"].split()) < 4))]
    keep.sort(key=lambda i: i.get("published") or i["retrieved"], reverse=True)
    keep = keep[:700]
    summarise(keep)
    dump("feeds.json", {"generated": NOW.isoformat(), "items": keep, "errors": errors})
    log(f"feeds: {len(keep)} items, {len(errors)} errors")


def llm(system, user, max_tokens=2000, as_json=False):
    """Claude (ANTHROPIC_API_KEY) preferred, OpenAI (OPENAI_API_KEY) as fallback. Returns text or parsed JSON."""
    ak, ok_ = os.environ.get("ANTHROPIC_API_KEY"), os.environ.get("OPENAI_API_KEY")
    if ak:
        r = requests.post("https://api.anthropic.com/v1/messages", timeout=120,
                          headers={"x-api-key": ak, "anthropic-version": "2023-06-01", "content-type": "application/json"},
                          json={"model": os.environ.get("ANTHROPIC_MODEL") or "claude-haiku-5-5", "max_tokens": max_tokens,
                                "system": system + ("\n只输出一个 JSON 对象，不要任何其他文字。" if as_json else ""),
                                "messages": [{"role": "user", "content": user}]})
        r.raise_for_status()
        text = "".join(c.get("text", "") for c in r.json().get("content", []))
    elif ok_:
        body = {"model": os.environ.get("OPENAI_MODEL") or "gpt-4o-mini", "temperature": 0.1,
                "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]}
        if as_json:
            body["response_format"] = {"type": "json_object"}
        r = requests.post("https://api.openai.com/v1/chat/completions", timeout=120,
                          headers={"Authorization": f"Bearer {ok_}", "Content-Type": "application/json"}, json=body)
        r.raise_for_status()
        text = r.json()["choices"][0]["message"]["content"]
    else:
        return None
    if as_json:
        m = re.search(r"\{[\s\S]*\}", text)
        return json.loads(m.group(0)) if m else None
    return text.strip()


def translate_titles(items):
    """Batch-translate headlines into Chinese (kept separately as title_zh; original title untouched)."""
    todo = [i for i in items if not i.get("title_zh") and not re.search(r"[\u4e00-\u9fff]", i["title"])][:200]
    for k in range(0, len(todo), 40):
        batch = todo[k:k + 40]
        try:
            out = (llm("把每条英文财经新闻标题翻译成简洁的简体中文，保留公司名、ticker 和常用英文金融术语（如 RCF、Private Credit、Tokenisation）。输出 JSON：{\"t\": [译文按原顺序]}，数量必须与输入一致。",
                       json.dumps([i["title"] for i in batch], ensure_ascii=False), max_tokens=4000, as_json=True) or {}).get("t", [])
            if len(out) == len(batch):
                for i, t in zip(batch, out):
                    i["title_zh"] = str(t).strip()
        except Exception as e:
            log("translate failed:", str(e)[:120])
            break


def summarise(items):
    if not (os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("OPENAI_API_KEY")):
        return
    translate_titles(items)
    model = "Claude" if os.environ.get("ANTHROPIC_API_KEY") else "GPT"
    todo = [i for i in items if not i.get("summary_zh") and len(i.get("summary", "")) > 80][:30]
    for i in todo:
        try:
            i["summary_zh"] = llm("用简体中文写1-2句摘要（≤80字），保留英文金融术语，只根据给出的标题和原文摘要，不补充任何未给出的数字或事实。",
                                  f"来源：{i['source']}\n标题：{i['title']}\n原文摘要：{i.get('summary','')}", max_tokens=300)
            i["summary_model"] = model
        except Exception as e:
            log("summary failed:", str(e)[:120])
            break


if __name__ == "__main__":
    if not should_run():
        sys.exit(0)
    update_market()
    update_feeds()
