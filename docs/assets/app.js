'use strict';
/* =========================================================================
   Market Desk — personal market & AI intelligence terminal
   Static front end (GitHub Pages). Data in /data is written by the pipeline
   (GitHub Actions, 09:30 & 15:30 London) and by hand-curated briefings.
   ========================================================================= */

/* ---------- tiny helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LS = {
  get(k, d){ try{ const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); }catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){ toast('浏览器存储不可用，数据无法保存'); } }
};
function toast(t){ const el = $('#toast'); el.textContent = t; el.style.display = 'block'; clearTimeout(toast._t); toast._t = setTimeout(() => el.style.display = 'none', 2800); }
const londonDate = (d = new Date()) => new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/London', year:'numeric', month:'2-digit', day:'2-digit'}).format(d);
const londonTime = (d = new Date()) => new Intl.DateTimeFormat('en-GB', {timeZone:'Europe/London', hour:'2-digit', minute:'2-digit'}).format(d);
const fmtLondon = iso => { if(!iso) return '—'; const d = new Date(iso); if(isNaN(d)) return iso; return new Intl.DateTimeFormat('en-GB', {timeZone:'Europe/London', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'}).format(d) + ' London'; };
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 864e5);

/* ---------- state ---------- */
const S = {
  settings: Object.assign({provider:'claude', ckey:'', cmodel:'claude-sonnet-5-5', key:'', model:'gpt-4o-mini', base:'https://api.openai.com/v1', level:'mix', theme:'light', name:'K', repo:''}, LS.get('md.settings', {})),
  book: LS.get('md.book', LS.get('fnd.book', [])),       // migrate old v1 book
  watch: LS.get('md.watch', []),
  saved: LS.get('md.saved', []),
  notes: LS.get('md.notes', []),
  prevVisit: LS.get('md.lastVisit', null),
  asOf: londonDate(),
  calMonth: null, calSel: null, theme: null, feedTab: 'curated', creditTab: 'All', newsSignal: 'All', bookCat: 'All', indGroup: 'All', marketRange: '1M', briefDate: null
};
const save = k => LS.set('md.' + k, S[k]);
const D = {};
/* IB-style coverage groups (overlaps merged); an event can sit in several */
const SECTORS = [
  ['TMT', '科技·媒体·电信', '科技·媒体·电信：软件、云、电信、媒体'],
  ['AI', '人工智能', '模型、应用与 AI 商业化'],
  ['Semis & Memory', '芯片与存储', 'GPU、AI 芯片、存储（HBM / DRAM / NAND）'],
  ['Data Centres', '数据中心与数字基建', '算力、散热、光纤、电网接入'],
  ['Power & Utilities', '电力与公用事业', '发电、电网、受监管公用事业'],
  ['Consumer & Retail', '消费与零售', '食品、零售、电商、可选消费'],
  ['Banks', '银行业', '零售 / 商业 / 投资银行：新产品、数字化、Tokenisation、业绩指引、监管'],
  ['FIG', '其他金融机构', '保险、资管、支付、私募信贷'],
  ['Energy & Resources', '能源与资源', '油气、矿产、大宗商品'],
  ['Industrials & Manufacturing', '工业与制造业', '制造业、汽车、机械、物流、国防'],
  ['Healthcare', '医疗健康', '制药、器械、医疗服务'],
  ['Real Estate & Infra', '地产与基础设施', '商业地产、交通与社会基础设施']
];
const REGIONS = [['US', '美国', 'United States'], ['UK', '英国', 'United Kingdom'], ['HK', '香港', 'Hong Kong'], ['CN', '中国', 'China'], ['INTL', '国际', 'International']];
const GEO2RG = {US:'US', UK:'UK', HK:'HK', 'Hong Kong':'HK', China:'CN', CN:'CN', Eurozone:'INTL', EU:'INTL', JP:'INTL', Global:'INTL', INTL:'INTL'};
const regionsOf = e => e.regions || [GEO2RG[e.geography] || 'INTL'];
const rgOfCountry = c => GEO2RG[c] || 'INTL';
const rgZh = r => (REGIONS.find(x => x[0] === r) || [r, r])[1];
const rgBadge = r => `<span class="rg" title="${esc(rgZh(r))}">${esc(r)}</span>`;
const REGION_KEYS = {US:['SPX', 'US10Y'], UK:['FTSE', 'GBPUSD'], HK:['HSI', 'USDHKD'], CN:['CSI300', 'USDCNY'], INTL:['STOXX', 'BRENT']};
const secZh = id => (SECTORS.find(x => x[0] === id) || [id, id])[1];
const sectorsOf = e => e.sectors || (e.sector && e.sector !== 'Macro' ? [e.sector] : []);

/* ---------- icons ---------- */
const P = {
  home:'<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>',
  brief:'<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>',
  news:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  markets:'<path d="M3 17l5-5 4 3 7-8"/><path d="M15 7h4v4"/>',
  ind:'<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  sector:'<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  stocks:'<path d="M3 17l6-6 4 4 8-8"/>',
  primary:'<path d="M4 20V10M9 20V6M14 20v-8M19 20V4"/>',
  credit:'<path d="M3 9 12 4l9 5"/><path d="M5 9v9M9 9v9M15 9v9M19 9v9M3 20h18"/>',
  policy:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  ai:'<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  sell:'<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h7"/>',
  cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  book:'<path d="M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4z"/><path d="M20 4h-4a3 3 0 0 0-3 3"/><path d="M20 4v14h-6"/>',
  archive:'<path d="M4 4v16M8 4v16M13 4l4 16"/>',
  sources:'<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1A2 2 0 1 1 4.3 17l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1A2 2 0 1 1 7 4.3l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1A2 2 0 1 1 19.7 7l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  bank:'<path d="M3 10 12 4l9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>',
  case:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
  globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  bm:'<path d="M6 3h12v18l-6-4-6 4z"/>', arrow:'<path d="M7 17 17 7M8 7h9v9"/>', ext:'<path d="M14 4h6v6M10 14 20 4M19 14v6H4V5h6"/>',
  refresh:'<path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4"/>', plus:'<path d="M12 5v14M5 12h14"/>', search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'
};
const ic = (k, s = 20, extra = '') => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" ${extra}>${P[k] || ''}</svg>`;

const NAV = [
  {h:'YOUR RESEARCH TERMINAL'},
  {id:'home', en:'Home', zh:'每日重点', icon:'home'},
  {id:'regions', en:'Market Monitor', zh:'五大市场 US · UK · HK · CN · INTL', icon:'globe'},
  {id:'briefing', en:'Daily Briefing', zh:'每日简报', icon:'brief'},
  {id:'markets', en:'Markets', zh:'行情与利率', icon:'markets'},
  {id:'indicators', en:'Economic Indicators', zh:'经济指标库', icon:'ind'},
  {id:'sectors', en:'Sector & Themes', zh:'行业与叙事', icon:'sector'},
  {id:'stocks', en:'Stocks', zh:'股票与异动', icon:'stocks'},
  {id:'primary', en:'Primary Markets', zh:'资本流向', icon:'primary'},
  {id:'credit', en:'Credit & Lending', zh:'信贷与融资', icon:'credit'},
  {id:'policy', en:'Policy Radar', zh:'政策追踪', icon:'policy'},
  {id:'ai', en:'AI & Tech Radar', zh:'技术与投资', icon:'ai'},
  {id:'sellside', en:'Sell-side Signals', zh:'机构观点', icon:'sell'},
  {id:'banking', en:'Banking', zh:'银行业动态', icon:'bank'},
  {id:'buyside', en:'Buy-side Signals', zh:'买方动向', icon:'case'},
  {id:'calendar', en:'Market Calendar', zh:'市场日历', icon:'cal'},
  {id:'news', en:'News Feed', zh:'新闻数据库', icon:'news', count:() => allEvents().length},
  {h:'KNOWLEDGE'},
  {id:'book', en:'My Finance Book', zh:'我的金融词汇本', icon:'book', count:() => S.book.length},
  {id:'archive', en:'Archive & Search', zh:'搜索与回顾', icon:'archive'},
  {h:'SYSTEM'},
  {id:'sources', en:'Sources & Updates', zh:'来源与更新状态', icon:'sources'},
  {id:'settings', en:'Settings', zh:'GPT 与偏好设置', icon:'settings'}
];

/* =========================================================================
   Data
   ========================================================================= */
async function loadData(bust){
  const q = '?t=' + (bust ? Date.now() : Math.floor(Date.now() / 300000));   // always fresh data (5-min bucket)
  const get = (f, d) => fetch('data/' + f + q, {cache: 'no-store'}).then(r => r.ok ? r.json() : d).catch(() => d);
  const [events, indicators, market, calendar, themes, companies, sources, briefings, feeds] = await Promise.all([
    get('events.json', []), get('indicators.json', []), get('market.json', {items:[]}), get('calendar.json', []),
    get('themes.json', []), get('companies.json', []), get('sources.json', []), get('briefings/index.json', []), get('feeds.json', null)
  ]);
  Object.assign(D, {events, indicators, market, calendar, themes, companies, sources, briefings, feeds});
  D.indById = Object.fromEntries(indicators.map(i => [i.id, i]));
  D.briefings.sort((a, b) => b.date.localeCompare(a.date));
  buildIndRe();
}
function allEvents(){
  const mine = S.notes.map(n => Object.assign({verification:'mine', importance:3, market:'My research', geography:'—', companies:[], themes:[], indicators:[], sources:[{name:'My research', url:n.url || ''}]}, n));
  return D.events.concat(mine).filter(e => (e.published || e.date) <= S.asOf)
    .sort((a, b) => (b.date.localeCompare(a.date)) || (b.importance - a.importance));
}
const latestBriefing = () => D.briefings.find(b => b.date <= S.asOf) || D.briefings[D.briefings.length - 1];

/* =========================================================================
   Shell: nav, router, header pieces
   ========================================================================= */
function renderNav(){
  const cur = route().page;
  $('#nav').innerHTML = NAV.map(n => n.h ? `<h6>${n.h}</h6>` :
    `<a href="#/${n.id}" class="${cur === n.id ? 'on' : ''}">${ic(n.icon)}<span class="l"><b>${n.en}</b><span>${n.zh}</span></span>${n.count ? `<span class="cnt">${n.count()}</span>` : ''}</a>`).join('');
}
function route(){ const h = location.hash.replace(/^#\/?/, '').split('/'); return {page: h[0] || 'home', arg: decodeURIComponent(h[1] || '')}; }

function pageHead(title, zh, sub){
  const b = latestBriefing();
  const m = D.market || {};
  const mStatus = m.status === 'live' ? '' : 'amber';
  return `<div class="ph">
    <div><div class="eyebrow">MARKET & AI INTELLIGENCE</div><h1>${title}</h1><div class="sub">${zh}${sub ? ' · ' + sub : ''}</div></div>
    <div class="actions">
      <input type="date" class="datein" id="asOf" value="${S.asOf}" title="查看截至某一天的研究">
      <button class="btn" id="refreshBtn">${ic('refresh', 17)}刷新数据</button>
      <button class="btn pri" id="addBtn">${ic('plus', 17)}添加研究</button>
    </div></div>
  <div class="status"><span class="dot"></span>研究入库 ${b ? esc(b.date) : '—'}${b ? ' · ' + esc(b.title) : ''}
    <span class="sp"></span><span class="dot ${mStatus}"></span>行情 ${m.generated ? fmtLondon(m.generated) : '未抓取'} · ${m.status === 'live' ? 'Yahoo Finance delayed' : '早间快照 / 非实时'} · ${allEvents().length} 个主事件
    <a href="#/sources" style="margin-left:8px">来源状态 ↗</a></div>`;
}
function bindHead(){
  const a = $('#asOf'); if(a) a.onchange = () => { S.asOf = a.value || londonDate(); render(); };
  const r = $('#refreshBtn'); if(r) r.onclick = async () => { r.disabled = true; await loadData(true); render(); toast('已重新载入数据。行情由自动任务在 09:30 / 15:30 更新'); };
  const ad = $('#addBtn'); if(ad) ad.onclick = openAddResearch;
}

/* ---------- number formatting ---------- */
function fmtVal(it){
  if(it.value == null) return it.text ? esc(it.text) : '未获取';
  const v = it.value;
  const d = it.unit === '%' ? 2 : (Math.abs(v) >= 1000 ? 2 : (Math.abs(v) < 10 ? 4 : 2));
  return (it.approx ? '≈ ' : '') + (it.unit === 'USD/bbl' ? '$' : '') + v.toLocaleString('en-GB', {minimumFractionDigits: d, maximumFractionDigits: d}) + (it.unit === '%' ? '%' : ['GBp', 'USD', 'HKD', 'EUR', 'CHF'].includes(it.unit) ? ' <span class="tiny muted">' + it.unit + '</span>' : '');
}
function chgOf(it){
  if(it.value == null || it.prev == null) return null;
  if(it.unit === '%'){ const bp = (it.value - it.prev) * 100; return {txt: (bp >= 0 ? '+' : '') + bp.toFixed(1) + 'bps', dir: bp > 0 ? 'up' : bp < 0 ? 'down' : 'flat'}; }
  const p = (it.value / it.prev - 1) * 100;
  return {txt: (p >= 0 ? '+' : '') + p.toFixed(2) + '%', dir: p > 0 ? 'up' : p < 0 ? 'down' : 'flat', abs: (it.value - it.prev)};
}
const fmtPrev = it => it.prev == null ? '—' : fmtVal(Object.assign({}, it, {value: it.prev, approx: false}));
const fmtAsof = a => a ? (String(a).includes('T') ? fmtLondon(a) : String(a)) : '—';
function mTile(i){ const c = chgOf(i); return `<div class="m" data-chart="${esc(i.id)}" title="点击查看走势"><div class="mn">${esc(i.name)}<i>${esc(i.region || '')}</i></div>
  <div class="mv ${i.value == null ? 'na' : ''}">${fmtVal(i)} ${chgPill(c)}</div>
  <div class="ms">${esc((i.source || '').split(' · ')[0])} · ${esc(fmtAsof(i.asof))}${i.prev != null ? `<br>比较值 ${fmtPrev(i)}（${esc(i.prev_asof || '')}）` : ''}${i.note ? '<br>' + esc(i.note) : ''}</div></div>`; }
const chgPill = c => c ? `<span class="pill ${c.dir}">${c.dir === 'up' ? '▲' : c.dir === 'down' ? '▼' : '■'} ${c.txt}</span>` : '';

/* ---------- shared event card ---------- */
const VER = {official:['dot','官方 / 一手'], media:['dot amber','媒体报道'], reported:['dot amber','据报道 · 待确认'], expectation:['dot grey','市场预期'], mine:['dot','我的研究'], raw:['dot grey','原始来源 · 未分析']};
const verTag = v => { const x = VER[v] || ['dot grey', v || '未标注']; return `<span class="ver"><span class="${x[0]}"></span>${x[1]}</span>`; };
const srcLine = e => (e.sources || []).map(s => s.name).join(' / ');
function blocks(e){
  return `<div class="blocks">
    ${e.facts ? `<div class="blk f"><div class="bl">Facts · 发生了什么</div>${esc(e.facts)}</div>` : ''}
    ${e.interpretation ? `<div class="blk i"><div class="bl">Interpretation · 为什么</div>${esc(e.interpretation)}</div>` : ''}
    ${e.so_what ? `<div class="blk s"><div class="bl">So What · 为什么重要</div>${esc(e.so_what)}</div>` : ''}
    ${e.watch && e.watch.length ? `<div class="blk w"><div class="bl">What to Watch · 接下来</div>${e.watch.map(esc).join('；')}</div>` : ''}
  </div>
  ${e.chain && e.chain.length ? `<div class="kv">传导机制 · Causal chain</div><div class="chain">${e.chain.map(c => `<span>${esc(c)}</span>`).join('<i>→</i>')}</div>` : ''}
  ${e.scenarios ? `<div class="kv">情景分析（非预测）</div><table class="t"><tr><th>情景</th><th>潜在市场反应</th></tr>${e.scenarios.map(s => `<tr><td>${esc(s.case)}</td><td>${esc(s.reaction)}</td></tr>`).join('')}</table>` : ''}
  <div class="srcs">${(e.sources || []).map(s => s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}${s.date ? ' · ' + esc(s.date) : ''} ↗</a>` : `<span>${esc(s.name)}${s.date ? ' · ' + esc(s.date) : ''}</span>`).join('')}</div>`;
}
function evCard(e, open){
  const saved = S.saved.includes(e.id);
  return `<article class="ncard" data-id="${esc(e.id)}">
    <div class="top">${regionsOf(e).map(rgBadge).join('')}<span>${esc(e.date)}</span><span style="margin-left:auto">${verTag(e.verification)}</span></div>
    <h3><span>${esc(e.title)}</span><button class="bm ${saved ? 'on' : ''}" data-bm="${esc(e.id)}" title="收藏">${ic('bm', 20, saved ? 'fill="currentColor"' : '')}</button></h3>
    <div class="sum">${esc(e.summary || '')}</div>
    <div class="src-line"><span>来源</span>${(e.sources || []).map(x => x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a>` : `<b>${esc(x.name)}</b>`).join(' · ') || '—'}</div>
    <div class="ex ${open ? '' : 'hidden'}">${blocks(e)}</div>
    <div class="foot"><span class="tag">${esc(e.category)}</span>${sectorsOf(e).map(x => `<span class="small muted">${esc(secZh(x))}</span>`).join(' · ')}${(e.companies || []).slice(0, 3).map(c => `<span class="tag grey">${esc(c)}</span>`).join('')}
      <span style="margin-left:auto"></span><button class="btn sm" data-toggle>${open ? '收起' : '展开分析'}</button><button class="btn sm" data-askev="${esc(e.id)}">问 AI</button></div>
  </article>`;
}
function bindCards(root = $('#view')){
  $$('[data-toggle]', root).forEach(b => b.onclick = () => { const c = b.closest('.ncard'); const ex = $('.ex', c); ex.classList.toggle('hidden'); b.textContent = ex.classList.contains('hidden') ? '展开分析' : '收起'; linkIndicators(c); glossify(c); });
  $$('[data-bm]', root).forEach(b => b.onclick = () => { const id = b.dataset.bm; S.saved = S.saved.includes(id) ? S.saved.filter(x => x !== id) : S.saved.concat(id); save('saved'); b.classList.toggle('on'); b.innerHTML = ic('bm', 20, S.saved.includes(id) ? 'fill="currentColor"' : ''); });
  $$('[data-askev]', root).forEach(b => b.onclick = () => { const e = allEvents().find(x => x.id === b.dataset.askev); if(e) openDrawer({mode:'sel', text: e.title, context: [e.summary, e.facts, e.interpretation].filter(Boolean).join(' '), section: e.category + ' · ' + e.date}); });
}

/* =========================================================================
   Pages
   ========================================================================= */
const PAGES = {};

/* ---------- Home ---------- */
PAGES.home = {crumb:'Home', render(){
  const b = latestBriefing();
  const ev = allEvents();
  const recent = ev.filter(e => daysBetween(e.date, S.asOf) <= 9);
  const top5 = recent.slice().sort((a, b) => b.importance - a.importance || b.date.localeCompare(a.date)).slice(0, 5);
  const strip = (D.market.items || []).filter(i => ['SPX','IXIC','FTSE','US10Y','GBPUSD','BRENT','GOLD','US2Y'].includes(i.id));
  const stripShow = strip.filter(i => i.value != null || i.text).slice(0, 6);
  const missedSince = S.prevVisit ? ev.filter(e => (e.published || e.date) > S.prevVisit.slice(0, 10)) : [];
  const releases = D.indicators.filter(i => i.latest && i.latest.released && i.latest.actual && !/未获取/.test(i.latest.actual)).sort((a, b) => b.latest.released.localeCompare(a.latest.released)).slice(0, 6);
  const upcoming = D.calendar.filter(c => c.date >= S.asOf && c.date <= addDays(S.asOf, 7));
  return pageHead('What matters now.', '每日重点、市场逻辑与下一步。让新闻成为你的研究线索。') + `
  <div class="mstrip">${stripShow.map(i => { const c = chgOf(i); return `<div class="m" data-chart="${esc(i.id)}" title="点击查看走势"><div class="mn">${esc(i.name)}<i>${esc(i.id)}</i></div>
      <div class="mv ${i.value == null ? 'na' : ''}">${fmtVal(i)} ${chgPill(c)}</div>
      <div class="ms">${esc((i.source || '').split(' · ')[0])} · ${esc(fmtAsof(i.asof))}${i.prev != null ? `<br>比较值 ${fmtPrev(i)}（${esc(i.prev_asof || '')}）` : ''}${i.note ? '<br>' + esc(i.note) : ''}</div></div>`; }).join('')}
    <a class="all" href="#/markets">${ic('arrow', 22)}<br>All markets</a></div>

  <div class="sec-t">Five markets today</div><div class="sec-s">美国 · 英国 · 香港 · 中国 · 国际 —— 每个市场的关键价格与最重要的一条信息</div>
  <div class="five">${REGIONS.map(([r, zh]) => { const its = REGION_KEYS[r].map(id => (D.market.items || []).find(x => x.id === id)).filter(Boolean);
      const evs = recent.filter(e => regionsOf(e).includes(r)).sort((a, b) => b.importance - a.importance || b.date.localeCompare(a.date));
      const FIN = /market|stock|share|bank|HKMA|SFC|HKEX|economy|econom|financ|IPO|yuan|dollar|rate|bond|property|trade|invest|Hang Seng|inflation|GDP|tariff|PBOC|central bank|yield|IPO|fund|lend|credit/i;
      const fdAll = ((D.feeds && D.feeds.items) || []).filter(f => f.region === r && !f.desk && f.title.length > 25 && f.title.split(' ').length > 3); const fd = fdAll.find(f => f.category !== 'Policy' && FIN.test(f.title)) || fdAll.find(f => FIN.test(f.title));
      return `<a class="fv" href="#/regions/${r}"><div class="fh"><b>${r}</b><span>${zh}</span><span class="small muted" style="margin-left:auto">${evs.length} 事件</span></div>
        ${its.map(i => { const c = chgOf(i); return `<div class="fr"><span>${esc(i.name)}</span><span class="num">${i.value != null ? fmtVal(i) : '—'}</span><span class="num ${c ? c.dir : ''}">${c ? c.txt : ''}</span></div>`; }).join('')}
        <div class="fs">${evs[0] ? esc(evs[0].title) : fd ? `<span data-tz="${esc(fd.id)}">${esc(titleZh(fd) || fd.title)}</span><div class="tiny muted" style="margin-top:4px">最新标题 · ${esc(fd.source)}</div>` : '<span class="muted">今日暂无入库信息</span>'}</div></a>`; }).join('')}</div>

  <div class="split" style="margin-top:22px">
    <section class="card">
      <div class="card-h"><div><h2>Today's Top 5</h2><div class="cs">${esc(S.asOf)} · 按市场影响、对银行业务的相关性、紧迫性和证据可靠性排序</div></div><a class="r" href="#/briefing" style="text-decoration:none">Daily briefing ${ic('arrow', 16)}</a></div>
      ${top5.length ? top5.map((e, i) => `<div class="story" data-id="${esc(e.id)}"><div class="rk">${String(i + 1).padStart(2, '0')}</div>
        <div><div class="meta">${regionsOf(e).map(rgBadge).join('')}<span class="tag">${esc(e.category)}</span>${esc(srcLine(e))} · ${esc(e.date)} ${verTag(e.verification)}</div>
        <h3>${esc(e.title)}</h3><div class="sum">${esc(e.summary)}</div>
        <div class="expand hidden">${blocks(e)}</div></div>
        <button class="go" title="展开">${ic('arrow', 20)}</button></div>`).join('') : '<div class="empty">所选日期附近没有入库事件</div>'}
    </section>
    <div>
      ${b && b.regime ? `<section class="regime"><div class="ey">${ic('markets', 16)} MARKET REGIME</div>
        <h3>${esc(b.headline || b.regime.label)}</h3>
        <div class="lbl">REGIME · ${esc(b.regime.label)}</div>
        <div class="lbl">EVIDENCE · ${esc(b.regime.basis)}</div>
        <ul>${b.regime.evidence.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}
      <section class="card" style="margin-top:18px">
        <div class="card-h"><div><h2>What have I missed?</h2><div class="cs">${S.prevVisit ? '距你上次访问（' + esc(S.prevVisit.slice(0, 10)) + '）新入库 ' + missedSince.length + ' 条' : '首次访问 · 以下来自最近一份简报'}</div></div></div>
        ${(missedSince.length ? missedSince.slice(0, 6).map(e => `<div class="list-row"><div class="d">${esc(e.date)}</div><div class="b"><a href="#/news/${esc(e.id)}" style="color:inherit;text-decoration:none">${esc(e.title)}</a></div></div>`)
          : (b ? b.missed.map(x => `<div class="list-row"><div class="d">catch-up</div><div class="b">${esc(x)}</div></div>`) : [])).join('')}
      </section>
      <section class="card">
        <div class="card-h"><div><h2>Upcoming · 7 天</h2><div class="cs">London time</div></div><a class="r" href="#/calendar">日历 ${ic('arrow', 16)}</a></div>
        ${upcoming.length ? upcoming.map(c => `<div class="list-row"><div class="d">${esc(c.date.slice(5))} ${esc(c.time)}</div><div class="b"><b>${esc(c.event)}</b><div class="small muted">${esc(c.why)}${c.consensus && c.consensus !== '—' ? ' · 预期 ' + esc(c.consensus) : ''}</div></div></div>`).join('') : '<div class="muted small">未来 7 天没有入库事件</div>'}
      </section>
    </div>
  </div>

  <div class="sec-t">Latest macro releases</div><div class="sec-s">每个数据都与预期、前值对比 · 点指标名看中英文解释</div>
  <div class="grid g3">${releases.map(relCard).join('')}</div>

  <div class="split" style="margin-top:22px">
    <section class="card"><div class="card-h"><div><h2>Commercial & Banking Implications</h2><div class="cs">分析假设，不代表已确认的客户需求</div></div></div>
      ${b && b.banking ? `<div class="tbl-wrap"><table class="t"><tr><th>Client sector</th><th>变化</th><th>Banking opportunity</th><th>Credit risk</th></tr>${b.banking.map(r => `<tr><td><b>${esc(r.sector)}</b></td><td>${esc(r.change)}</td><td>${esc(r.opportunity)}</td><td>${esc(r.risk)}</td></tr>`).join('')}</table></div>` : ''}
    </section>
    <section class="card"><div class="card-h"><div><h2>Financial Knowledge of the Day</h2><div class="cs">今日知识点</div></div></div>
      ${b && b.knowledge ? `<div style="font-size:20px;font-weight:700">${esc(b.knowledge.term)}</div><div class="muted">${esc(b.knowledge.zh)}</div><p>${esc(b.knowledge.text)}</p><button class="btn sm" id="kAdd">收进 My Finance Book</button>` : ''}
    </section>
  </div>`;
}, after(){
  $$('.story').forEach(s => { const t = () => { const x = $('.expand', s); x.classList.toggle('hidden'); linkIndicators(s); glossify(s); }; $('.go', s).onclick = t; $('h3', s).onclick = t; $('h3', s).style.cursor = 'pointer'; });
  
  const k = $('#kAdd'); if(k) k.onclick = () => { const kn = latestBriefing().knowledge; upsertTerm({term: kn.term, zh: kn.zh, category:'Accounting', definition: kn.text, so_what:'', example:''}, null); toast('已收进 My Finance Book'); };
}};
function relCard(i){
  const L = i.latest;
  return `<div class="icard" data-indcard="${i.id}"><div style="display:flex;gap:8px;align-items:center"><span class="code">${esc(i.code)}</span><span class="tag grey">${esc(i.country)}</span><span class="small muted" style="margin-left:auto">${esc(L.period)}</span></div>
    <div class="nm">${esc(i.en)}</div><div class="zh">${esc(i.zh)} · ${esc(i.frequency)}</div>
    <div class="rel"><div><div class="l">Actual 实际</div><div class="v">${esc(L.actual)}</div></div><div><div class="l">Consensus 预期</div><div class="v">${esc(L.consensus)}</div></div><div><div class="l">Previous 前值</div><div class="v">${esc(L.previous)}</div></div><div><div class="l">Surprise</div><div class="v">${esc(L.surprise)}</div></div></div>
    <div class="tiny muted" style="margin-top:6px">${esc(L.source)} · ${esc(L.released)}</div></div>`;
}

/* ---------- Market Monitor (5 regions) ---------- */
PAGES.regions = {crumb:'Market Monitor', render(){
  const R = (route().arg && REGIONS.some(r => r[0] === route().arg)) ? route().arg : (S.region || 'US'); S.region = R;
  const zh = rgZh(R), en = REGIONS.find(r => r[0] === R)[2];
  const ev = allEvents().filter(e => regionsOf(e).includes(R));
  const tiles = (D.market.items || []).filter(i => i.region === R && (i.value != null || i.text));
  const cal = D.calendar.filter(c => rgOfCountry(c.country) === R && c.date >= S.asOf && c.date <= addDays(S.asOf, 21));
  const inds = D.indicators.filter(i => rgOfCountry(i.country) === R);
  const feeds = ((D.feeds && D.feeds.items) || []).filter(f => (f.region || 'INTL') === R).slice(0, 14);
  const counts = r => allEvents().filter(e => regionsOf(e).includes(r)).length;
  return pageHead('Market Monitor', '五大市场：美国 · 英国 · 香港 · 中国 · 国际') + `
  <div class="chips" style="margin-bottom:22px">${REGIONS.map(r => `<a class="chip ${r[0] === R ? 'on' : ''}" href="#/regions/${r[0]}" style="text-decoration:none">${r[0]} · ${r[1]}<span class="n">${counts(r[0])}</span></a>`).join('')}</div>
  <div class="hero"><div><div class="ey">${esc(en.toUpperCase())}</div><h2>${esc(zh)}市场 · ${esc(S.asOf)}</h2><p>${ev.length} 条已分析事件 · ${feeds.length} 条最新标题 / 官方更新 · ${cal.length} 个未来 3 周事件</p></div></div>
  ${tiles.length ? `<div class="mstrip auto">${tiles.map(mTile).join('')}</div>` : '<div class="empty">这个市场的行情数据将在下一次自动更新后出现。</div>'}
  <div class="split" style="margin-top:22px"><div>
    <div class="sec-t" style="margin-top:0">Key stories · 重要事件</div><div class="sec-s">按重要性与日期排序 · 已核实分析</div>
    <div class="grid">${ev.length ? ev.sort((a, b) => b.importance - a.importance || b.date.localeCompare(a.date)).slice(0, 10).map(e => evCard(e)).join('') : '<div class="empty">暂无已分析事件。下方是自动抓取的最新标题，等待纳入每日简报。</div>'}</div>
    <div class="sec-t">Latest headlines & official releases</div><div class="sec-s">自动抓取 · 原始标题，尚未人工分析 · 点击打开原文</div>
    <section class="card">${feeds.length ? feeds.map(f => `<div class="list-row"><div class="d">${esc((f.published || '').slice(5, 16).replace('T', ' '))}</div><div class="b">${ttl(f)}<div class="tiny muted">${esc(f.source)}</div></div></div>`).join('') : '<div class="muted small">下一次自动更新（09:30 / 15:30）后会出现。</div>'}</section>
  </div><div>
    <section class="card"><h2>Upcoming · 未来 3 周</h2><div class="cs">London time</div>${cal.length ? cal.map(c => `<div class="list-row"><div class="d">${esc(c.date.slice(5))} ${esc(c.time)}</div><div class="b">${c.indicator ? `<span class="ind" data-ind="${c.indicator}">${esc(c.event)}</span>` : `<b>${esc(c.event)}</b>`}<div class="small muted">${esc(c.why)}${c.consensus && c.consensus !== '—' ? ' · 预期 ' + esc(c.consensus) : ''}</div></div></div>`).join('') : '<div class="muted small" style="margin-top:10px">暂无记录事件</div>'}</section>
    <section class="card"><h2>Key indicators · 关键指标</h2><div class="cs">点击查看中英文解释</div>${inds.length ? inds.map(i => `<div class="list-row"><div class="b"><span class="ind" data-ind="${i.id}">${esc(i.code)}</span> <span class="small muted">${esc(i.zh)} · ${esc(i.frequency.split('（')[0])}</span>${i.latest && i.latest.actual ? `<div class="small">最新：<b class="num">${esc(i.latest.actual)}</b> <span class="muted">（${esc(i.latest.period)}）</span></div>` : ''}${i.next ? `<div class="tiny muted">下次：${esc(i.next)}</div>` : ''}</div></div>`).join('') : '<div class="muted small" style="margin-top:10px">这个市场的指标还没收录进指标库</div>'}</section>
  </div></div>`;
}, after(){ bindCards(); }};

/* ---------- Daily Briefing ---------- */
PAGES.briefing = {crumb:'Daily Briefing', render(){
  const sel = S.briefDate || (latestBriefing() || {}).date;
  return pageHead('Daily Briefing', '每日简报 · Facts → Interpretation → So What → What to Watch') + `
    <div class="chips" style="margin-bottom:16px">${D.briefings.map(b => `<button class="chip ${b.date === sel ? 'on' : ''}" data-bd="${b.date}">${esc(b.date)}</button>`).join('')}
      <span style="width:16px"></span><button class="chip ${!S.briefRegion ? 'on' : ''}" data-brg="">全部市场</button>${REGIONS.map(r => `<button class="chip ${S.briefRegion === r[0] ? 'on' : ''}" data-brg="${r[0]}">${r[0]} · ${r[1]}</button>`).join('')}
      <button class="chip" id="genBrief">✦ 让 AI 回答“今天我要知道什么”</button></div>
    <div class="bwrap"><div class="brief" id="briefBody"><div class="muted"><span class="spin"></span>载入简报…</div></div><nav class="btoc" id="btoc"></nav></div>`;
}, async after(){
  $$('[data-bd]').forEach(c => c.onclick = () => { S.briefDate = c.dataset.bd; render(); });
  $$('[data-brg]').forEach(c => c.onclick = () => { S.briefRegion = c.dataset.brg || null; render(); });
  $('#genBrief').onclick = () => openDrawer({mode:'free', preset:'今天我要知道什么？请按 Executive Summary 五件事的格式回答。'});
  const b = D.briefings.find(x => x.date === (S.briefDate || (latestBriefing() || {}).date));
  if(!b) return;
  const html = await fetch('data/' + b.file + '?t=' + Math.floor(Date.now() / 300000), {cache: 'no-store'}).then(r => r.ok ? r.text() : '<div class="empty">简报文件缺失</div>').catch(() => '<div class="empty">无法载入简报</div>');
  const body = $('#briefBody'); if(!body) return;
  body.innerHTML = html;
  $('#btoc').innerHTML = '<div class="kv" style="margin-left:10px">目录</div>' + $$('.part', body).map(p => `<a href="javascript:void 0" data-sc="${p.id}">${esc((($('h2', p) || {}).innerText || '').replace(/^(Part\s*\d+)\s*/, '$1 · '))}</a>`).join('');
  $$('[data-sc]').forEach(a => a.onclick = () => document.getElementById(a.dataset.sc).scrollIntoView({behavior:'smooth'}));
  drawBriefCharts(body); initLoanCalc('ln'); initRetailCalc('rt');
  // market badges from data-rg, and optional market filter
  $$('[data-rg]', body).forEach(el => { const b = el.dataset.rg.split(/\s+/).map(rgBadge).join(''); if(el.tagName === 'TR'){ const td = el.querySelector('td'); if(td) td.insertAdjacentHTML('beforeend', '<div style="margin-top:4px">' + b + '</div>'); } else el.insertAdjacentHTML('beforeend', ' ' + b); });
  if(S.briefRegion){ const R = S.briefRegion;
    $$('tr[data-rg]', body).forEach(tr => { if(!tr.dataset.rg.split(/\s+/).includes(R)) tr.style.display = 'none'; });
    $$('.part', body).forEach(part => { let cur = null, any = false;
      [...part.children].forEach(el => { if(el.tagName === 'H3') cur = el.dataset.rg || null; if(el.tagName === 'H3' || cur){ const show = !cur || cur.split(/\s+/).includes(R); el.style.display = show ? '' : 'none'; if(show && el.tagName === 'H3') any = true; } });
      if(!any && $$('h3', part).length && !$$('tr[data-rg]', part).length) part.style.display = 'none'; });
    body.insertAdjacentHTML('afterbegin', `<div class="note" style="margin-bottom:14px">只显示与 <b>${R} · ${rgZh(R)}</b> 相关的段落。<a href="javascript:void 0" id="brAll">显示全部</a></div>`);
    const ba = $('#brAll'); if(ba) ba.onclick = () => { S.briefRegion = null; render(); }; }
  linkIndicators(body, '.part');
  glossify(body, '.part');
}};
function vbars(el, title, data, fmt){
  const max = Math.max(...data.map(d => Math.max(d.v, 0)), 0.0001), neg = Math.max(...data.map(d => Math.max(-d.v, 0)), 0), tot = max + neg, z = neg / tot * 100;
  el.innerHTML = `<div class="ct">${title}</div><div class="bars"><div class="zero" style="bottom:${z}%"></div>${data.map(d => { const h = Math.abs(d.v) / tot * 100, pos = d.v >= 0;
    return `<div class="bar"><div style="position:absolute;left:0;right:0;bottom:${pos ? z : z - h}%;height:${h}%;display:flex;flex-direction:column;align-items:center;justify-content:${pos ? 'flex-end' : 'flex-start'}">${pos ? `<div class="val">${fmt(d.v)}</div>` : ''}<div class="fill" style="height:100%;background:${d.c};border-radius:${pos ? '4px 4px 0 0' : '0 0 4px 4px'}"></div>${pos ? '' : `<div class="val down" style="margin:4px 0 0">${fmt(d.v)}</div>`}</div></div>`; }).join('')}</div>
    <div class="barlabels">${data.map(d => `<div>${d.l}</div>`).join('')}</div>`;
}
function drawBriefCharts(root){
  const nfp = $('[data-chart="nfp"]', root);
  if(nfp) vbars(nfp, '美国非农就业变化（人）', [{l:'9月（修订后）', v:3000, c:'#a9b4c6'}, {l:'10月（修订后）', v:144000, c:'#a9b4c6'}, {l:'11月 预期', v:90000, c:'#d6dbe4'}, {l:'11月 实际', v:-6000, c:'#b8392f'}], v => (v > 0 ? '+' : '') + (v / 1000) + 'k');
  const ez = $('[data-chart="ez"]', root);
  if(ez) ez.innerHTML = '<div class="ct">欧元区通胀 vs ECB 2% 目标</div>' + [['10月 整体', 4.0, '#2f5a96'], ['11月 整体', 3.7, '#2f5a96'], ['10月 核心', 2.6, '#b07a1a'], ['11月 核心', 2.4, '#b07a1a']].map(r => `<div class="hbar"><div>${r[0]}</div><div class="track"><span style="width:${r[1] / 6 * 100}%;background:${r[2]}"></span><i class="tgt" style="left:${2 / 6 * 100}%"></i></div><div class="num">${r[1].toFixed(1)}%</div></div>`).join('') + '<div class="legend" style="margin-top:8px"><span><i style="background:#3a6a9c"></i>Headline</span><span><i style="background:#b07a1a"></i>Core</span><span>红色虚线 = ECB 目标 2%</span></div>';
  const rt = $('[data-chart="retail"]', root);
  if(rt) vbars(rt, '同比增长：整体零售 vs 网上促销（%）', [{l:'英国11月整体零售金额', v:0.6, c:'#b8392f'}, {l:'Cyber Weekend 网上', v:8.6, c:'#1d3a6e'}, {l:'Black Friday 当天网上', v:9.1, c:'#4a72b5'}], v => '+' + v + '%');
}

/* ---------- calculators (generic, id-prefixed) ---------- */
const gbp = m => '£' + Math.round(m * 1e6).toLocaleString('en-GB');
function initLoanCalc(p){
  if(!document.getElementById(p + 'P')) return;
  let bump = 25; const g = s => document.getElementById(p + s);
  const run = () => { const P_ = +g('P').value || 0, M = +g('M').value || 0, B = +g('B').value || 0, o1 = P_ * (B + M) / 100, o2 = P_ * (B + M + bump / 100) / 100;
    g('O1').textContent = gbp(o1); g('O2').textContent = gbp(o2); g('O3').textContent = (o2 - o1 > 0 ? '+' : '') + gbp(o2 - o1); };
  $$('button', g('S')).forEach(b => b.onclick = () => { bump = +b.dataset.v; $$('button', g('S')).forEach(x => x.classList.toggle('on', x === b)); run(); });
  ['P', 'M', 'B'].forEach(s => g(s).oninput = run); run();
}
function initRetailCalc(p){
  if(!document.getElementById(p + 'R')) return;
  const g = s => document.getElementById(p + s);
  const run = () => { const rev = +g('R').value, gm = +g('G').value, ir = +g('I').value, e = rev * gm / 100 - 20, it = 50 * ir / 100, c = e / it;
    g('Rv').textContent = '£' + rev + 'm'; g('Gv').textContent = gm + '%'; g('Iv').textContent = ir.toFixed(2) + '%';
    g('E').textContent = '£' + e.toFixed(2) + 'm'; g('A').textContent = '£' + it.toFixed(2) + 'm'; g('C').textContent = c.toFixed(2) + 'x';
    const v = g('V'); [v.className, v.textContent] = c >= 3 ? ['verdict v-ok', '本案例中的偿息缓冲相对充足'] : c >= 2 ? ['verdict v-mid', '偿息缓冲开始收窄，需要关注 Covenant 空间'] : c >= 1 ? ['verdict v-bad', '偿息能力紧张：EBITDA 仅勉强覆盖利息'] : ['verdict v-bad', 'EBITDA 不足以覆盖利息，信用风险显著上升']; };
  ['R', 'G', 'I'].forEach(s => g(s).oninput = run);
  g('Stress').onclick = () => { g('R').value = 95; g('G').value = 28; g('I').value = 6.25; run(); };
  g('Reset').onclick = () => { g('R').value = 100; g('G').value = 30; g('I').value = 6; run(); };
  run();
}
const loanCalcHTML = p => `<div class="calc"><div class="ct2">Corporate Lending｜浮动利率敏感度</div><div class="cs2">教学示例：未对冲浮动利率贷款，基准利率同步变化；实际 SONIA 及合约条款可能不同。</div>
  <div class="row"><div><label>贷款本金（£m）</label><input type="number" id="${p}P" value="100" min="0" step="5"></div><div><label>Loan Margin（%）</label><input type="number" id="${p}M" value="1.5" step="0.25"></div><div><label>基准利率（%）</label><input type="number" id="${p}B" value="4" step="0.25"></div>
  <div><label>基准利率变动</label><div class="seg" id="${p}S"><button data-v="0">Hold</button><button data-v="25" class="on">+25bps</button><button data-v="50">+50bps</button></div></div></div>
  <div class="out"><div><div class="l">原年利息</div><div class="v" id="${p}O1"></div></div><div><div class="l">加息后年利息</div><div class="v" id="${p}O2"></div></div><div><div class="l">额外年利息</div><div class="v down" id="${p}O3"></div></div></div></div>`;
const retailCalcHTML = p => `<div class="calc"><div class="ct2">Retail Credit Stress Test</div><div class="cs2">教学案例｜固定经营成本 £20m，贷款余额 £50m；未考虑税、Capex、营运资金及本金偿还</div>
  <div class="row"><div><label>Revenue：<b id="${p}Rv"></b></label><input type="range" id="${p}R" min="70" max="120" step="1" value="100"></div><div><label>Gross Margin：<b id="${p}Gv"></b></label><input type="range" id="${p}G" min="20" max="40" step="0.5" value="30"></div><div><label>All-in Interest Rate：<b id="${p}Iv"></b></label><input type="range" id="${p}I" min="3" max="10" step="0.25" value="6"></div></div>
  <div class="out"><div><div class="l">EBITDA</div><div class="v" id="${p}E"></div></div><div><div class="l">年利息</div><div class="v" id="${p}A"></div></div><div><div class="l">EBITDA Interest Cover</div><div class="v" id="${p}C"></div></div></div>
  <div class="verdict" id="${p}V"></div><div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" id="${p}Stress">一键压力情景：Revenue −5%、毛利率 −2pp、+25bps</button><button class="btn sm" id="${p}Reset">重置</button></div></div>`;

/* ---------- News Feed ---------- */
PAGES.news = {crumb:'News Feed', render(){
  const ev = allEvents();
  const opts = (k, flat) => [...new Set(ev.flatMap(e => flat ? (e[k] || []) : [e[k]]).filter(Boolean))].sort();
  const sel = (id, label, list) => `<div><label>${label}</label><select class="inp" id="${id}"><option value="">All ${label}</option>${list.map(x => `<option>${esc(x)}</option>`).join('')}</select></div>`;
  const signals = ['All', 'Macro', 'Rates', 'FX', 'Equities', 'Commodities', 'Credit', 'Primary Market', 'Policy', 'AI / Tech', 'Consumer'];
  const feeds = D.feeds && D.feeds.items ? D.feeds.items : [];
  return pageHead('News Feed', '新闻数据库') + `
  <div class="chips" style="margin-bottom:14px"><button class="chip ${S.feedTab === 'curated' ? 'on' : ''}" data-tab="curated">已分析事件 <span class="n">${ev.length}</span></button><button class="chip ${S.feedTab === 'raw' ? 'on' : ''}" data-tab="raw">官方原始更新（pipeline）<span class="n">${feeds.length}</span></button></div>
  <section class="card ${S.feedTab === 'raw' ? 'hidden' : ''}">
    <div class="bigsearch">${ic('search', 20)}<input id="fq" placeholder="试试 NVIDIA / RCF / CPI / AI capex / 零售"></div>
    <div class="filters" style="grid-template-columns:repeat(4,minmax(0,1fr))">
      <div><label>From · 开始日期</label><input type="date" class="inp" id="fFrom"></div><div><label>To · 结束日期</label><input type="date" class="inp" id="fTo"></div>
      <div><label>Market · 地域</label><select class="inp" id="fGeo"><option value="">All markets</option>${REGIONS.map(r => `<option value="${r[0]}">${r[0]} · ${r[1]}</option>`).join('')}</select></div>
      <div><label>Topic · 主题</label><select class="inp" id="fTopic"><option value="">All topics</option>
        <optgroup label="类别">${signals.slice(1).map(x => `<option value="c:${x}">${x}</option>`).join('')}</optgroup>
        <optgroup label="行业">${SECTORS.map(x => `<option value="s:${x[0]}">${x[0]} · ${x[1]}</option>`).join('')}</optgroup>
        <optgroup label="长期主题">${D.themes.map(t => `<option value="t:${t.id}">${esc(t.name)} · ${esc(t.zh)}</option>`).join('')}</optgroup></select></div></div>
    <div style="display:flex;justify-content:flex-end;margin-top:12px"><button class="btn ghost" id="fReset">Reset filters</button></div>
  </section>
  <div style="display:flex;align-items:center;gap:10px;margin:22px 0 12px" class="${S.feedTab === 'raw' ? 'hidden' : ''}"><span class="muted" id="fCount"></span><span style="margin-left:auto"></span><label class="btn"><input type="checkbox" id="fSaved" style="margin:0"> Saved only</label><button class="btn" id="fExport">${ic('ext', 16)}Export loaded data</button></div>
  <div class="grid g2 ${S.feedTab === 'raw' ? 'hidden' : ''}" id="feed"></div>
  <div class="${S.feedTab === 'raw' ? '' : 'hidden'}">${rawFeedHTML(feeds)}</div>`;
}, after(){
  $$('[data-tab]').forEach(c => c.onclick = () => { S.feedTab = c.dataset.tab; render(); });
  $$('[data-rr]').forEach(c => c.onclick = () => { S.rawRegion = c.dataset.rr || null; render(); });
  const ids = ['fq', 'fGeo', 'fTopic', 'fFrom', 'fTo', 'fSaved'];
  ids.forEach(i => { const el = document.getElementById(i); if(el) el.oninput = el.onchange = draw; });
  $('#fReset').onclick = () => { ids.forEach(i => { const el = document.getElementById(i); if(el){ if(el.type === 'checkbox') el.checked = false; else el.value = ''; } }); draw(); };
  let list = [];
  function draw(){
    const v = i => (document.getElementById(i) || {}).value || '';
    const q = v('fq').toLowerCase();
    const tp = v('fTopic'), tk = tp.slice(0, 1), tv = tp.slice(2);
    list = allEvents().filter(e => (!tp || (tk === 'c' ? (e.category === tv || e.market === tv) : tk === 's' ? sectorsOf(e).includes(tv) : (e.themes || []).includes(tv)))
      && (!v('fGeo') || regionsOf(e).includes(v('fGeo'))) && (!v('fFrom') || e.date >= v('fFrom')) && (!v('fTo') || e.date <= v('fTo'))
      && (!$('#fSaved').checked || S.saved.includes(e.id))
      && (!q || JSON.stringify([e.title, e.summary, e.facts, e.interpretation, e.companies, e.sector, e.themes, e.indicators]).toLowerCase().includes(q)));
    $('#fCount').textContent = list.length + ' 个主事件';
    const focus = route().arg;
    $('#feed').innerHTML = list.length ? list.map(e => evCard(e, e.id === focus)).join('') : '<div class="empty" style="grid-column:1/-1">没有匹配的事件</div>';
    bindCards(); linkIndicators($('#feed'), '.ncard');
    if(focus){ const el = $(`.ncard[data-id="${CSS.escape(focus)}"]`); if(el) el.scrollIntoView({block:'center'}); }
  }
  $('#fExport').onclick = () => download('market-desk-events-' + S.asOf + '.json', JSON.stringify(list, null, 2), 'application/json');
  draw();
}};
function rawFeedHTML(feedsAll){
  const feeds = S.rawRegion ? feedsAll.filter(f => (f.region || 'INTL') === S.rawRegion) : feedsAll;
  const chips = `<div class="chips" style="margin-bottom:12px"><button class="chip ${!S.rawRegion ? 'on' : ''}" data-rr="">All</button>${REGIONS.map(r => `<button class="chip ${S.rawRegion === r[0] ? 'on' : ''}" data-rr="${r[0]}">${r[0]} · ${r[1]}<span class="n">${feedsAll.filter(f => (f.region || 'INTL') === r[0]).length}</span></button>`).join('')}</div>`;
  if(!feedsAll.length) return `<div class="empty">还没有 pipeline 抓取的官方原始更新。<br>部署到 GitHub 并启用 Actions 后，每天 09:30 / 15:30（London）会自动抓取 Fed、BoE、ECB、BLS、ONS、SEC、BIS 等官方 RSS，写入 <code>data/feeds.json</code>。</div>`;
  return chips + `<div class="muted small" style="margin-bottom:10px">${esc(D.feeds.generated ? '抓取于 ' + fmtLondon(D.feeds.generated) : '')} · 原始条目，尚未经过人工核实分析。${D.feeds.errors && D.feeds.errors.length ? ' · ' + D.feeds.errors.length + ' 个来源抓取失败（见来源状态）' : ''}</div>
  <div class="grid g2">${feeds.slice(0, 120).map(f => `<article class="ncard"><div class="top">${rgBadge(f.region || 'INTL')} <b style="color:var(--ink)">${esc(f.source)}</b> · ${esc((f.published || '').slice(0, 16).replace('T', ' '))}<span style="margin-left:auto">${verTag('raw')}</span></div>
    <h3><span>${esc(titleZh(f) || f.title)}</span></h3>${titleZh(f) ? `<div class="tiny muted no-gloss" style="margin:-4px 0 6px">${esc(f.title)}</div>` : ''}${f.summary_zh ? `<div class="sum">${esc(f.summary_zh)}</div><div class="tiny muted">AI 摘要（${esc(f.summary_model || 'GPT')}）· 与原文分开存储</div>` : (f.summary ? `<div class="sum">${esc(f.summary.slice(0, 260))}</div>` : '')}
    <div class="foot"><span class="tag grey">${esc(f.category || 'Official')}</span><span style="margin-left:auto"></span>${f.link ? `<a class="btn sm" href="${esc(f.link)}" target="_blank" rel="noopener">原文 ↗</a>` : ''}</div></article>`).join('')}</div>`;
}

/* ---------- Markets ---------- */
PAGES.markets = {crumb:'Markets', render(){
  const items = D.market.items || [];
  const groups = [...new Set(items.map(i => i.group))];
  const ranges = ['1W', '1M', '3M', 'YTD', '1Y', '5Y'];
  return pageHead('Markets', '行情、利率、外汇、商品与信用') + `
  <div class="hero blue"><div><div class="ey">RATES → FX → EQUITIES → CREDIT</div><h2>Price is a signal, not a reason.</h2><p>每个报价都显示数据时间、比较基准和来源；缺失就标“未获取”，不补数字。点击任意一行查看走势图。</p></div><div class="ic">${ic('markets', 58)}</div></div>
  <div style="display:flex;gap:10px;align-items:center;margin-bottom:14px"><span class="muted small">历史区间</span><div class="seg" id="rng">${ranges.map(r => `<button class="${S.marketRange === r ? 'on' : ''}" data-r="${r}">${r}</button>`).join('')}</div>
    <span class="muted small" style="margin-left:auto">状态：<span class="dot ${D.market.status === 'live' ? '' : 'amber'}"></span> ${esc(D.market.generator || '')}</span></div>
  ${groups.map(g => `<section class="card"><div class="card-h"><h2>${esc(g)}</h2></div><div class="tbl-wrap"><table class="t"><tr><th>Indicator</th><th class="n">Latest</th><th class="n">Previous</th><th class="n">Change</th><th>History</th><th>As-of</th><th>Source</th><th>Status</th></tr>
    ${items.filter(i => i.group === g).map(i => { const c = chgOf(i); const st = i.value == null && !i.text ? ['grey', '未获取'] : (i.asof && daysBetween(String(i.asof).slice(0, 10), londonDate()) > 1 ? ['amber', 'Stale'] : ['', 'Fresh']);
      return `<tr data-chart="${esc(i.id)}" style="cursor:pointer" title="点击查看走势"><td><b>${i.indicator ? `<span class="ind" data-ind="${i.indicator}">${esc(i.name)}</span>` : esc(i.name)}</b><div class="tiny muted">${i.region ? rgBadge(i.region) + ' ' : ''}${esc(i.symbol || '')}</div></td><td class="n">${fmtVal(i)}</td><td class="n">${fmtPrev(i)}</td><td class="n">${c ? `<span class="${c.dir}">${c.txt}</span>` : '—'}</td>
        <td>${spark(i.history)}</td><td class="small">${esc(fmtAsof(i.asof))}${i.prev_asof ? `<div class="tiny muted">vs ${esc(i.prev_asof)}</div>` : ''}</td><td class="small">${esc(i.source || '')}${i.session ? `<div class="tiny muted">${esc(i.session)}</div>` : ''}${i.note ? `<div class="tiny muted">${esc(i.note)}</div>` : ''}</td><td><span class="ver"><span class="dot ${st[0]}"></span>${st[1]}</span></td></tr>`; }).join('')}
  </table></div></section>`).join('')}
  <div class="grid g2" style="margin-top:18px">
    <div class="card"><h2>Policy Rate ≠ Bond Yield</h2><p>央行政策利率由央行决定；Bond Yield 由市场交易形成。所以 Fed Funds 3.75%–4.00% 时，US 10Y 接近 5% 并不矛盾：长期债券还包含未来利率预期、通胀风险和 <b>Term Premium（期限溢价）</b>。</p></div>
    <div class="card"><h2>Corporate Funding Cost</h2><p class="num" style="font-size:16px">≈ Risk-free Rate + Credit Spread</p><p>即使央行不加息，Credit Spread 扩大也会让企业融资更贵。IG / HY 利差需要 FRED API key 或 ICE 授权才能接入（见来源状态）。</p></div>
  </div>`;
}, after(){
  $$('#rng button').forEach(b => b.onclick = () => { S.marketRange = b.dataset.r; render(); });
}};
function spark(hist){
  if(!hist || hist.length < 2) return '<span class="tiny muted">待 pipeline</span>';
  const days = {'1W':7, '1M':31, '3M':92, 'YTD':daysBetween(S.asOf.slice(0, 4) + '-01-01', S.asOf), '1Y':366, '5Y':1830}[S.marketRange] || 31;
  const from = addDays(londonDate(), -days);
  const h = hist.filter(x => x[0] >= from); if(h.length < 2) return '<span class="tiny muted">区间内数据不足</span>';
  const vs = h.map(x => x[1]), mn = Math.min(...vs), mx = Math.max(...vs), w = 120, ht = 28;
  const pts = vs.map((v, i) => `${(i / (vs.length - 1) * w).toFixed(1)},${(ht - (mx === mn ? .5 : (v - mn) / (mx - mn)) * ht).toFixed(1)}`).join(' ');
  const col = vs[vs.length - 1] >= vs[0] ? 'var(--up)' : 'var(--down)';
  return `<svg class="spark" width="${w}" height="${ht}"><polyline points="${pts}" fill="none" stroke="${col}" stroke-width="1.6"/></svg>`;
}

/* ---------- Economic Indicators ---------- */
PAGES.indicators = {crumb:'Economic Indicators', render(){
  const groups = ['All', ...new Set(D.indicators.map(i => i.group))];
  const list = D.indicators.filter(i => S.indGroup === 'All' || i.group === S.indGroup);
  const rel = D.indicators.filter(i => i.latest && i.latest.released && i.latest.actual).sort((a, b) => b.latest.released.localeCompare(a.latest.released));
  return pageHead('Economic Indicators', '经济指标库 · 是什么、为什么重要、多久更新一次') + `
  <div class="hero"><div><div class="ey">KNOW THE NUMBER BEFORE THE NUMBER MOVES THE MARKET</div><h2>Every indicator, explained once.</h2><p>报告、新闻和 GPT 解答里出现的指标会自动加绿色虚线，点一下就能看到中英文定义、重要性、发布频率和最新读数。</p></div><div class="ic">${ic('ind', 58)}</div></div>
  <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:14px"><div class="chips">${groups.map(g => `<button class="chip ${S.indGroup === g ? 'on' : ''}" data-g="${esc(g)}">${g === 'All' ? '全部' : esc(g)}<span class="n">${g === 'All' ? D.indicators.length : D.indicators.filter(i => i.group === g).length}</span></button>`).join('')}</div>
    <input class="inp" id="iq" placeholder="搜索 NFP、CPI、SONIA、非农…" style="max-width:280px;margin-left:auto"></div>
  <div class="grid g4" id="indGrid">${list.map(indTile).join('')}</div>
  <div class="sec-t">Release tracker</div><div class="sec-s">已入库的最新读数 · Actual vs Consensus vs Previous</div>
  <section class="card"><div class="tbl-wrap"><table class="t"><tr><th>Indicator</th><th>Period</th><th class="n">Actual</th><th class="n">Consensus</th><th class="n">Previous</th><th>Surprise</th><th>Released</th><th>Next</th></tr>
  ${rel.map(i => `<tr><td><span class="ind" data-ind="${i.id}">${esc(i.code)}</span> <span class="muted small">${esc(i.zh)}</span></td><td class="small">${esc(i.latest.period)}</td><td class="n">${esc(i.latest.actual)}</td><td class="n">${esc(i.latest.consensus)}</td><td class="n">${esc(i.latest.previous)}</td><td class="small">${esc(i.latest.surprise)}</td><td class="small">${esc(i.latest.released)}</td><td class="small">${esc(i.next || '—')}</td></tr>`).join('')}</table></div></section>`;
}, after(){
  $$('[data-g]').forEach(c => c.onclick = () => { S.indGroup = c.dataset.g; render(); });
  $('#iq').oninput = e => { const q = e.target.value.toLowerCase(); $$('#indGrid .icard').forEach(c => { const i = D.indById[c.dataset.indcard]; c.style.display = !q || JSON.stringify([i.code, i.en, i.zh, i.aliases]).toLowerCase().includes(q) ? '' : 'none'; }); };
  if(route().arg && D.indById[route().arg]) setTimeout(() => showIndPop(route().arg), 50);
}};
const indTile = i => `<div class="icard" data-indcard="${i.id}"><div style="display:flex;gap:6px;align-items:center"><span class="code">${esc(i.code)}</span><span class="tag grey" style="margin-left:auto">${esc(i.country)}</span></div>
  <div class="nm">${esc(i.en)}</div><div class="zh">${esc(i.zh)}</div><div class="small" style="color:var(--ink2)">${esc(i.def_zh.length > 64 ? i.def_zh.slice(0, 62) + '…' : i.def_zh)}</div>
  <div class="meta"><span class="tag">${esc(i.frequency.split('（')[0])}</span>${i.latest && i.latest.actual ? `<span class="tag blue">最新 ${esc(String(i.latest.actual).slice(0, 18))}</span>` : ''}${i.next ? `<span class="tag warn">下次 ${esc(String(i.next).slice(0, 10))}</span>` : ''}</div></div>`;

/* ---------- Sector & Themes ---------- */
PAGES.sectors = {crumb:'Sector & Themes', render(){
  const ev = allEvents().filter(e => daysBetween(e.date, S.asOf) <= 14 && daysBetween(e.date, S.asOf) >= -14);
  const sectors = SECTORS.map(x => x[0]);
  const stat = s => { const xs = ev.filter(e => sectorsOf(e).includes(s)); const sc = xs.reduce((a, e) => a + e.importance, 0); return {n: xs.length, sc, hi: xs.length ? Math.max(...xs.map(e => e.importance)) : 0}; };
  const th = S.theme ? D.themes.find(t => t.id === S.theme) : null;
  return pageHead('Sector & Themes', '追踪行业变化，连接每天的新闻与长期 narrative。') + `
  <section class="card"><div class="card-h"><div><h2>Sector activity map</h2><div class="cs">按投行 coverage 口径归类 · 近 14 天入库事件数 · 颜色深浅 = 重要性加权的活跃度 · 一条事件可属于多个行业</div></div><span class="r small muted">不做方向性打分：证据不足以支撑“看多/看空”分数时，宁可留空</span></div>
    <div class="heat">${sectors.map(s => { const x = stat(s); const lv = !x.n ? 'l1' : x.sc >= 12 ? 'l4' : x.sc >= 7 ? 'l3' : 'l2';
      const meta = SECTORS.find(z => z[0] === s); return `<div class="ht ${lv}" data-sec="${esc(s)}" title="${esc(meta[2])}"><div class="hn"><span>${esc(s)}<div class="tiny muted">${esc(meta[1])}</div></span><span>${ic('arrow', 16)}</span></div><div class="hv">${x.n ? x.n : '—'} <small>${x.n ? 'events' : ''}</small></div><div class="hf"><span>${x.n ? (x.hi >= 5 ? '🔥 High impact' : x.hi >= 4 ? '↑ Active' : '→ Watch') : '证据积累中'}</span><span>14D</span></div></div>`; }).join('')}</div>
    <div class="small muted" style="margin-top:12px">截至 ${esc(S.asOf)}。点击行业查看相关事件。</div></section>
  <section class="card"><div class="card-h"><div><h2>Follow the narrative</h2><div class="cs">主题时间线 · 从最初信号到后续影响</div></div></div>
    <div class="chips">${D.themes.map(t => { const n = allEvents().filter(e => (e.themes || []).includes(t.id)).length; return `<button class="chip ${S.theme === t.id ? 'on' : ''}" data-th="${t.id}">${esc(t.name)}<span class="n">${n}</span></button>`; }).join('')}</div>
    ${th ? themeHTML(th) : '<div class="muted small" style="margin-top:14px">选择一个主题查看概述、风险、机会和事件时间线。</div>'}
  </section>`;
}, after(){
  $$('[data-th]').forEach(c => c.onclick = () => { S.theme = S.theme === c.dataset.th ? null : c.dataset.th; render(); });
  $$('[data-sec]').forEach(c => c.onclick = () => { location.hash = '#/news'; setTimeout(() => { const s = $('#fTopic'); if(s){ s.value = 's:' + c.dataset.sec; s.dispatchEvent(new Event('change')); } }, 60); });
  bindCards();
}};
function themeHTML(t){
  const evs = allEvents().filter(e => (e.themes || []).includes(t.id)).sort((a, b) => a.date.localeCompare(b.date));
  return `<div style="margin-top:18px;display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:18px" class="theme">
   <div><div style="font-size:22px;font-weight:700">${esc(t.name)} <span class="muted" style="font-size:15px;font-weight:400">${esc(t.zh)}</span></div>
    <div class="kv">Theme overview</div><p style="margin:2px 0">${esc(t.overview)}</p><div class="kv">Why it matters</div><p style="margin:2px 0">${esc(t.why)}</p>
    <div class="kv">Event timeline</div>${evs.map(e => `<div class="list-row"><div class="d">${esc(e.date)}</div><div class="b"><a href="#/news/${esc(e.id)}" style="color:inherit">${esc(e.title)}</a></div></div>`).join('') || '<div class="muted small">暂无事件</div>'}</div>
   <div><div class="blk w"><div class="bl">Risks</div>${t.risks.map(esc).join('；')}</div><div class="blk s" style="margin-top:10px"><div class="bl">Opportunities（分析假设）</div>${t.opportunities.map(esc).join('；')}</div>
    <div class="blk i" style="margin-top:10px"><div class="bl">What to watch next</div>${t.watch.map(esc).join('；')}</div>
    <button class="btn sm" style="margin-top:12px" data-askth="${t.id}">问 GPT：这个主题最近发生了什么？</button></div></div>`;
}

/* ---------- Stocks ---------- */
PAGES.stocks = {crumb:'Stocks', render(){
  const movers = allEvents().filter(e => e.mover);
  return pageHead('Stocks', '股票与异动') + `
  <section class="card"><h2>Your watchlist</h2><div class="cs">收藏 ticker，追踪后续催化剂。报价来自 pipeline（需把 ticker 写进 data/watchlist.json 才会每天抓取）。</div>
    <div style="display:flex;gap:10px;margin-top:16px;max-width:640px"><input class="inp" id="wIn" placeholder="Add ticker · NVDA / BME.L / 1024.HK"><button class="btn pri" id="wAdd">${ic('plus', 17)}Add</button></div>
    <div id="wList" style="margin-top:14px"></div></section>
  <div class="sec-t">Movers with market logic</div><div class="sec-s">FACTS → CATALYST → FUNDAMENTALS → VALUATION → WATCH NEXT</div>
  ${movers.map(e => `<section class="card"><div style="display:flex;gap:14px;align-items:center"><div class="avatar" style="width:52px;height:52px;border-radius:12px;font-size:14px">${esc(e.mover.ticker.slice(0, 4))}</div>
    <div><div style="font-size:24px;font-weight:700">${esc(e.companies[0])}</div><div class="small muted">${esc(e.mover.ticker)} · ${esc(e.sector)}</div></div>
    <div style="margin-left:auto;text-align:right"><div class="num ${/^−|^-/.test(e.mover.move) ? 'down' : ''}" style="font-size:26px;font-weight:700">${esc(e.mover.move)}</div><div class="tiny muted">${esc(e.mover.period)}</div></div></div>
    <div class="blk f" style="margin-top:14px"><div class="bl">Facts</div>${esc(e.facts)}</div>
    <div class="grid g4" style="margin-top:14px"><div><div class="kv">Catalyst</div>${esc(e.mover.catalyst)}</div><div><div class="kv">Fundamental impact</div>${esc(e.mover.fundamentals)}</div><div><div class="kv">Valuation</div>${esc(e.mover.valuation)}</div><div><div class="kv">Company vs market</div>${esc(e.mover.type)}</div></div>
    <div class="kv">Watch next</div>${(e.watch || []).map(esc).join('；') || '—'}<div class="srcs">${(e.sources || []).map(s => `<span>${esc(s.name)} · ${esc(s.date || '')}</span>`).join('')}</div></section>`).join('')}
  <div class="card"><div class="kv">估值传导机制（示例，不代表某次涨跌的原因）</div><div class="chain"><span>出口限制</span><i>→</i><span>可服务市场缩小</span><i>→</i><span>未来 revenue / FCF 预期下降</span><i>→</i><span>监管不确定性上升</span><i>→</i><span>Risk Premium 上升</span><i>→</i><span>Discount rate 上升</span><i>→</i><span>估值承压</span></div></div>`;
}, after(){
  const draw = () => {
    $('#wList').innerHTML = S.watch.length ? `<table class="t"><tr><th>Ticker</th><th class="n">Latest</th><th>相关事件</th><th></th></tr>${S.watch.map(t => {
      const q = (D.market.watch || []).find(x => x.symbol.toUpperCase() === t.toUpperCase());
      const rel = allEvents().filter(e => (e.mover && e.mover.ticker.toUpperCase() === t.toUpperCase()) || (e.companies || []).some(c => c.toUpperCase() === t.toUpperCase()) || e.title.toUpperCase().includes(t.toUpperCase()));
      return `<tr><td><b>${esc(t)}</b></td><td class="n">${q && q.value != null ? q.value.toLocaleString('en-GB') + ' ' + chgPill(chgOf(q)) : '<span class="muted small">未抓取</span>'}</td><td>${rel.map(e => `<a href="#/news/${esc(e.id)}">${esc(e.title)}</a>`).join('<br>') || '<span class="muted small">暂无</span>'}</td><td><button class="btn sm" data-rm="${esc(t)}">移除</button></td></tr>`; }).join('')}</table>` : '<span class="tag grey">添加你想持续关注的股票。</span>';
    $$('[data-rm]').forEach(b => b.onclick = () => { S.watch = S.watch.filter(x => x !== b.dataset.rm); save('watch'); draw(); });
  };
  const add = () => { const v = $('#wIn').value.trim().toUpperCase(); if(!v) return; if(!S.watch.includes(v)){ S.watch.push(v); save('watch'); } $('#wIn').value = ''; draw(); };
  $('#wAdd').onclick = add; $('#wIn').onkeydown = e => { if(e.key === 'Enter') add(); };
  draw();
}};

/* ---------- Primary Markets ---------- */
PAGES.primary = {crumb:'Primary Markets', render(){
  const deals = allEvents().filter(e => e.deal);
  const disclosed = deals.filter(e => e.deal.financing && !/not disclosed|未披露/i.test(e.deal.financing)).length;
  const st = s => /Announced/.test(s) ? 'blue' : /Rumoured|Exploring/.test(s) ? 'warn' : /Completed/.test(s) ? '' : 'grey';
  return pageHead('Primary Markets', '资本流向') + `
  <div class="hero"><div><div class="ey">FOLLOW THE CAPITAL</div><h2>Where is the money going?</h2><p>Funding → compute → chips → infrastructure → listed-company read-through.</p></div><div class="ic">${ic('primary', 58)}</div></div>
  <div class="grid g4"><div class="stat"><div class="l">已收录重要交易</div><div class="v">${deals.length}</div></div><div class="stat"><div class="l">已披露融资条款</div><div class="v">${disclosed}</div></div><div class="stat"><div class="l">覆盖 sector</div><div class="v">${new Set(deals.map(e => e.sector)).size}</div></div><div class="stat"><div class="l">Deal status</div><div class="v txt">Announced ≠ Closed</div></div></div>
  <section class="card" style="margin-top:18px"><h2>Deal tracker</h2><div class="cs">只记录公开披露或可靠核实的条款；其余标 Not disclosed</div>
    <div class="tbl-wrap" style="margin-top:10px"><table class="t"><tr><th>Date</th><th>Type</th><th>Target / Borrower</th><th>Acquirer / Sponsor</th><th>Value</th><th>Multiple / Pricing</th><th>Financing</th><th>Status</th></tr>
    ${deals.map(e => { const d = e.deal; return `<tr><td class="small">${esc(e.date)}</td><td>${esc(d.type)}</td><td><b>${esc(d.target || d.borrower || '—')}</b></td><td>${esc(d.acquirer || d.sponsor || '—')}</td><td class="small">${esc(d.value || d.size || '—')}</td><td class="small">${esc(d.multiple || d.pricing || '—')}</td><td class="small">${esc(d.financing || d.security || '—')}</td><td><span class="tag ${st(d.status)}">${esc(d.status)}</span>${d.completion ? `<div class="tiny muted">${esc(d.completion)}</div>` : ''}</td></tr>`; }).join('')}</table></div></section>
  <div class="grid g2" style="margin-top:18px" id="dealCards">${deals.map(e => evCard(e)).join('')}</div>
  <section class="card" style="margin-top:18px"><h2>Corporate Banking angle</h2><p>一笔 M&A 可能带来：Acquisition Financing、Bridge Loan、Syndicated Loan、Bond Financing、Refinancing、Interest Rate Hedging。只有在交易文件或公告披露后，才把具体银行、利率、期限、担保写进看板。</p></section>`;
}, after(){ bindCards(); }};

/* ---------- Credit & Lending ---------- */
PAGES.credit = {crumb:'Credit & Lending', render(){
  const tabs = {'All':() => true, 'Market Conditions':e => e.category === 'Credit' && !e.deal, 'AI Infrastructure':e => (e.themes || []).includes('ai-infrastructure-financing'), 'Equipment / ABL':e => /Equipment|ABL|GPU/i.test(JSON.stringify(e.deal || '') + e.title), 'Refinancing':e => /Refinanc/i.test(e.so_what + e.facts), 'Consumer credit risk':e => e.category === 'Consumer'};
  const ev = allEvents().filter(e => ['Credit', 'Consumer', 'Rates'].includes(e.category) || e.deal).filter(tabs[S.creditTab] || tabs.All);
  const monitor = D.sources.flatMap(t => t.items.map(i => Object.assign({tier:t.tierName}, i))).filter(i => /BoE|Bank of England|LMA|UK Finance|BIS|S&P|Fitch|9fin|LCD|FRED|British Business/i.test(i.name));
  return pageHead('Credit & Lending', '信贷与融资') + `
  <div class="hero blue"><div><div class="ey">CORPORATE LENDING & CREDIT</div><h2>Follow the cost of capital.</h2><p>Rates → funding cost → bank appetite → loan pricing → refinancing → cash flow.</p></div><div class="ic">${ic('credit', 58)}</div></div>
  <div class="chips" style="margin-bottom:18px">${Object.keys(tabs).map(t => `<button class="chip ${S.creditTab === t ? 'on' : ''}" data-ct="${t}">${t}</button>`).join('')}</div>
  <div class="split"><div><div class="sec-t" style="margin-top:0">Credit intelligence</div><div class="sec-s">官方调查、公开市场研究与 borrower 动态</div><div class="grid">${ev.map(e => evCard(e)).join('') || '<div class="empty">没有匹配事件</div>'}</div></div>
    <div><section class="card"><h2>Credit conditions monitor</h2><div class="cs">Availability · demand · pricing · defaults</div>
      ${monitor.map(m => `<div class="list-row"><span class="dot ${m.status === 'connector' ? '' : m.status === 'credentials' ? 'red' : 'amber'}" style="margin-top:8px"></span><div class="b"><b>${esc(m.name)}</b><div class="small muted">${esc(m.use)} · ${esc(statusLabel(m.status))}</div></div></div>`).join('')}</section>
    <section class="card"><h2>AI 融资的五种方式</h2><table class="t" style="margin-top:8px"><tr><th>形式</th><th>主要偿债来源</th></tr><tr><td>Corporate Bonds</td><td>公司整体现金流</td></tr><tr><td>Private Credit</td><td>借款人或项目现金流</td></tr><tr><td>Project Finance</td><td>特定项目收入</td></tr><tr><td>Equipment Finance</td><td>企业收入 + 设备抵押价值</td></tr><tr><td>Securitisation</td><td>资产池现金流</td></tr></table></section></div></div>
  <div class="sec-t">Credit toolkit</div><div class="sec-s">三个可调的教学计算器 · 不代表任何银行的实际审批标准</div>
  <div class="grid g3"><div>${loanCalcHTML('cl')}</div><div>${retailCalcHTML('cr')}</div><div>${gpuCalcHTML()}</div></div>`;
}, after(){
  $$('[data-ct]').forEach(c => c.onclick = () => { S.creditTab = c.dataset.ct; render(); });
  bindCards(); initLoanCalc('cl'); initRetailCalc('cr'); initGpuCalc();
}};
const gpuCalcHTML = () => `<div class="calc"><div class="ct2">GPU Collateral｜残值与 LTV</div><div class="cs2">参考 CoreWeave 案例：设备抵押 ≠ 低风险，关键看 Residual Value</div>
  <div class="row"><div><label>GPU 初始价值（£m）</label><input type="number" id="gpV" value="100" step="5"></div><div><label>贷款金额（£m）</label><input type="number" id="gpL" value="80" step="5"></div><div><label>每年价值下降（%）</label><input type="number" id="gpD" value="30" step="5"></div><div><label>每年本金摊还（£m）</label><input type="number" id="gpA" value="10" step="5"></div></div>
  <div id="gpOut"></div></div>`;
function initGpuCalc(){
  const g = id => +document.getElementById(id).value || 0;
  const run = () => { let v = g('gpV'), l = g('gpL'); const d = g('gpD') / 100, a = g('gpA'); let rows = '';
    for(let y = 0; y <= 4; y++){ const ltv = v > 0 ? l / v * 100 : 0; rows += `<tr><td>Year ${y}</td><td class="n">£${v.toFixed(1)}m</td><td class="n">£${l.toFixed(1)}m</td><td class="n ${ltv > 100 ? 'down' : ltv > 80 ? '' : 'up'}">${ltv.toFixed(0)}%</td></tr>`; v *= (1 - d); l = Math.max(0, l - a); }
    document.getElementById('gpOut').innerHTML = `<table class="t"><tr><th>年份</th><th class="n">抵押物价值</th><th class="n">贷款余额</th><th class="n">LTV</th></tr>${rows}</table><div class="small muted" style="margin-top:6px">LTV &gt; 100% 表示抵押物已不足以覆盖贷款。</div>`; };
  ['gpV', 'gpL', 'gpD', 'gpA'].forEach(i => document.getElementById(i).oninput = run); run();
}

/* ---------- Policy Radar ---------- */
PAGES.policy = {crumb:'Policy Radar', render(){
  const ev = allEvents().filter(e => ['Rates', 'Policy'].includes(e.category) || e.market === 'Policy');
  return pageHead('Policy Radar', '政策追踪') + `
  <div class="hero"><div><div class="ey">POLICY → PROFITABILITY → VALUATION</div><h2>The rules move the market.</h2><p>追踪 revenue、margin、capex 与 cost of capital 的政策传导。区分：已生效政策 / 政治表态 / 市场预期。</p></div><div class="ic">${ic('policy', 58)}</div></div>
  ${ev.map(e => `<section class="card"><div class="top" style="display:flex;gap:10px;font-size:12px;color:var(--muted)">${esc(srcLine(e))} · ${esc(e.date)} ${verTag(e.verification)}<span class="tag ${e.verification === 'official' ? '' : 'warn'}" style="margin-left:auto">${e.verification === 'expectation' ? '市场预期' : e.verification === 'official' ? '官方' : '报道'}</span></div>
    <h3 style="font-size:21px;margin:8px 0">${esc(e.title)}</h3><div class="blk f">${esc(e.facts)}</div>
    <div class="flow3"><div class="fb"><div class="bl">01 · POLICY</div>${esc(e.summary)}</div><div class="ar">→</div><div class="fb"><div class="bl">02 · MECHANISM</div>${esc((e.chain || []).join(' → ') || e.interpretation)}</div><div class="ar">→</div><div class="fb"><div class="bl">03 · EXPOSURES</div>${esc(e.so_what)}</div></div>
    ${e.scenarios ? `<div class="kv">情景分析</div><table class="t">${e.scenarios.map(s => `<tr><td>${esc(s.case)}</td><td>${esc(s.reaction)}</td></tr>`).join('')}</table>` : ''}
    <div class="kv">What to watch</div>${(e.watch || []).map(esc).join('；')}</section>`).join('')}`;
}};

/* ---------- AI & Tech Radar ---------- */
PAGES.ai = {crumb:'AI & Tech Radar', render(){
  const ev = allEvents().filter(e => e.category === 'AI / Tech' || (e.themes || []).includes('ai-infrastructure-financing'));
  const chain = [['AI Model Developers', '模型开发', ['Anthropic', 'OpenAI', 'Google DeepMind', 'Amazon（Nova / Ergo）']], ['Hyperscalers / Cloud', '云与超大规模运营商', ['AWS', 'Azure', 'Google Cloud', 'Oracle OCI']], ['Semiconductors', '芯片', ['NVIDIA', 'Trainium（自研）', 'AMD']], ['Data Centre Operators', '数据中心', ['CoreWeave', '散热 / 液冷']], ['Energy & Infrastructure', '电力与基础设施', ['电网接入', '变电站', 'IEA 能源需求']]];
  return pageHead('AI & Tech Radar', '技术与投资 · TMT') + `
  <div class="hero sand"><div><div class="ey">MODELS → CLOUD → CHIPS → DATA CENTRES → POWER</div><h2>Who pays whom in AI?</h2><p>区分 revenue、现金支出、未来付款承诺、债务、股权融资和合同积压（Backlog ≠ Recognised Revenue）。</p></div><div class="ic">${ic('ai', 58)}</div></div>
  <section class="card"><h2>AI value chain</h2><div class="vchain" style="margin-top:14px">${chain.map(c => `<div class="vc"><b>${c[0]}</b><span class="small muted">${c[1]}</span><div class="co">${c[2].map(x => `<span class="tag grey">${esc(x)}</span>`).join('')}</div></div>`).join('')}</div></section>
  <section class="card"><h2>AI Company Tracker</h2><div class="cs">只填入已核实字段，其余标“未入库”</div><div class="tbl-wrap" style="margin-top:10px"><table class="t"><tr><th>Company</th><th>Role</th><th>Status / Ticker</th><th>Founded</th><th>Models / Chips</th><th>Competitors</th><th>Latest</th></tr>
    ${D.companies.map(c => `<tr><td><b>${esc(c.name)}</b><div class="tiny muted">${esc(c.country)}</div></td><td class="small">${esc(c.role)}</td><td class="small">${esc(c.status)}<div class="tiny muted">${esc(c.ticker)}</div></td><td class="small">${esc(c.founded)}</td><td class="small">${esc(c.models)} / ${esc(c.chips)}</td><td class="small">${esc(c.competitors)}</td><td class="small">${esc(c.latest)}</td></tr>`).join('')}</table></div></section>
  <div class="grid g2" style="margin-top:18px">${ev.map(e => evCard(e)).join('')}</div>`;
}, after(){ bindCards(); }};

/* ---------- Sell-side Signals ---------- */
PAGES.sellside = {crumb:'Sell-side Signals', render(){
  const houses = ['J.P. Morgan', 'Morgan Stanley', 'Goldman Sachs', 'Citi', 'Bank of America', 'UBS', 'Deutsche Bank', 'Barclays', 'HSBC', 'BlackRock', 'Apollo', 'KKR'];
  const views = allEvents().flatMap(e => (e.sources || []).filter(s => /research|market/.test(s.type || '')).map(s => ({s, e})));
  const forHouse = h => views.filter(v => v.s.name.toUpperCase().includes(h.split(' ')[0].replace('.', '').toUpperCase().slice(0, 3)) || v.s.name.includes(h));
  return pageHead('Sell-side Signals', '机构观点') + `
  <div class="hero"><div><div class="ey">ANALYST / STRATEGIST VIEW</div><h2>Two houses. Different assumptions.</h2><p>并列查看机构观点，区分 growth、rates、earnings、valuation 与 positioning 的假设。预测不是事实；媒体转述 ≠ 原始研究。</p></div><div class="ic">${ic('sell', 58)}</div></div>
  <section class="card"><h2>已入库的机构观点与预期</h2><div class="tbl-wrap"><table class="t"><tr><th>Institution / Provider</th><th>Type</th><th>Date</th><th>View</th><th>Related event</th></tr>
   ${views.map(v => `<tr><td><b>${esc(v.s.name)}</b></td><td>${v.s.type === 'research-reported' ? '<span class="tag warn">媒体转述</span>' : v.s.type === 'market' ? '<span class="tag grey">市场定价 / 一致预期</span>' : '<span class="tag">公开研究</span>'}</td><td class="small">${esc(v.s.date || v.e.date)}</td><td class="small">${esc(v.e.summary)}</td><td><a href="#/news/${esc(v.e.id)}">${esc(v.e.title)}</a></td></tr>`).join('')}</table></div></section>
  <div class="grid g3" style="margin-top:18px">${houses.map(h => { const xs = forHouse(h); return `<section class="card"><div style="display:flex;gap:12px;align-items:center"><div class="avatar" style="border-radius:10px;width:46px;height:46px;font-family:var(--mono);font-size:13px">${esc(h.replace(/[^A-Z]/g, '').slice(0, 3) || h.slice(0, 3))}</div><div><b style="font-size:16px">${esc(h)}</b><div class="tiny muted" style="letter-spacing:1.4px">PUBLIC RESEARCH & INSIGHTS</div></div></div>
    <div style="margin-top:12px">${xs.length ? xs.map(v => `<div class="list-row"><span class="dot" style="margin-top:8px"></span><div class="b small">${esc(v.e.title)}<div class="tiny muted">${esc(v.s.date || '')}</div></div></div>`).join('') : '<div class="small muted">本期未入库公开研究 · 只收录合法公开的 outlook、transcript 和研究摘要</div>'}</div></section>`; }).join('')}</div>`;
}};

/* ---------- headline desks (Banking / Buy-side) ---------- */
const BANK_TOPICS = [
  ['Tokenisation & digital assets', /tokeni[sz]|stablecoin|digital asset|blockchain|\bDLT\b|crypto|digital pound|CBDC|deposit token|on-chain/i],
  ['Products & tech', /launch|\bapp\b|\bAI\b|platform|partner|feature|digital|payment|rolls out|introduc|unveil/i],
  ['Results & guidance', /result|guidance|profit|earning|outlook|target|\bNII\b|margin|dividend|buyback|forecast|quarter|\bQ[1-4]\b|revenue|upgrade|downgrade|shares|mortgage|lending|loan growth|deposit/i],
  ['Regulation & capital', /\bPRA\b|\bFCA\b|Basel|capital|regulat|fine[ds]?\b|stress test|CET1|ring-?fenc|supervis|probe|lawsuit|administration|sanction|compliance|watchdog|Memorandum|review/i],
  ['Deals & strategy', /acqui|merger|takeover|sell|stake|deal|exit|branch|job cut|restructur|hire|appoint/i]];
const BUY_SEGS = [
  ['Asset managers', /BlackRock|Vanguard|PIMCO|Fidelity|Legal & General|Schroders|Amundi|asset manag|inflow|outflow|\bETF\b/i],
  ['PE & private credit', /Blackstone|\bKKR\b|Apollo|Carlyle|\bCVC\b|\bEQT\b|Ares|private equity|buyout|private credit|fundrais/i],
  ['Hedge funds, pensions & SWFs', /hedge fund|pension|sovereign wealth|Norges|\bGIC\b|Temasek|Abu Dhabi|Bridgewater|Citadel|Millennium|endowment/i]];
const topicOf = (t, list) => (list.find(x => x[1].test(t)) || ['其他动态'])[0];
function deskFeeds(desk){ return ((D.feeds && D.feeds.items) || []).filter(f => f.desk === desk || (desk === 'banking' && /Bank of England|FCA|ECB Banking/.test(f.feed || f.source) && /bank|tokeni|capital|deposit|payment|lend/i.test(f.title))); }
function headlineRows(list, topics){
  return list.length ? list.map(f => `<div class="list-row"><div class="d">${esc((f.published || '').slice(5, 16).replace('T', ' '))}</div><div class="b">${rgBadge(f.region || 'INTL')}<span class="tag">${esc(topicOf(f.title, topics))}</span>
    <div style="margin-top:4px">${ttl(f)}</div><div class="tiny muted">来源：${esc(f.source)}</div></div></div>`).join('') : '<div class="muted small" style="padding:10px 0">暂无匹配的标题。下一次自动更新（09:30 / 15:30）后会出现。</div>';
}
function quoteTable(group){
  const its = (D.market.items || []).filter(i => i.group === group);
  if(!its.length) return '<div class="muted small">股价将在下一次自动更新后出现。</div>';
  return `<table class="t"><tr><th>Name</th><th class="n">Last</th><th class="n">1D</th></tr>${REGIONS.map(r => its.filter(i => i.region === r[0]).map(i => { const c = chgOf(i);
    return `<tr data-chart="${esc(i.id)}" style="cursor:pointer" title="点击查看走势"><td>${rgBadge(i.region)}${esc(i.name)}</td><td class="n">${i.value != null ? fmtVal(i) : '—'}</td><td class="n ${c ? c.dir : ''}">${c ? c.txt : '—'}</td></tr>`; }).join('')).join('')}</table><div class="tiny muted" style="margin-top:6px">Yahoo Finance delayed · 点击查看一年走势</div>`;
}

/* ---------- Banking ---------- */
PAGES.banking = {crumb:'Banking', render(){
  const all = deskFeeds('banking'), T = S.bankTopic || 'All', R = S.bankRegion || '';
  const list = all.filter(f => (T === 'All' || topicOf(f.title, BANK_TOPICS) === T) && (!R || f.region === R)).slice(0, 60);
  const tok = all.filter(f => BANK_TOPICS[0][1].test(f.title));
  const ev = allEvents().filter(e => sectorsOf(e).includes('Banks'));
  return pageHead('Banking', '银行业动态 · 谁推出了什么、Tokenisation 走到哪、谁给了什么指引') + `
  <div class="hero"><div><div class="ey">BANKING INTELLIGENCE</div><h2>Who is building what in banking.</h2><p>新产品与技术 · Tokenisation 与数字资产 · 业绩与指引 · 监管与资本 · 交易与战略。标题自动抓取，每条注明来源。</p></div></div>
  <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:18px"><div class="chips">${['All', ...BANK_TOPICS.map(t => t[0]), '其他动态'].map(t => `<button class="chip ${T === t ? 'on' : ''}" data-bt="${esc(t)}">${t === 'All' ? '全部' : esc(t)}<span class="n">${t === 'All' ? all.length : all.filter(f => topicOf(f.title, BANK_TOPICS) === t).length}</span></button>`).join('')}</div>
    <select class="inp" id="bkR" style="width:auto;margin-left:auto"><option value="">All markets</option>${REGIONS.map(r => `<option value="${r[0]}" ${R === r[0] ? 'selected' : ''}>${r[0]} · ${r[1]}</option>`).join('')}</select></div>
  <div class="split"><section class="card"><div class="card-h"><div><h2>Bank headlines</h2><div class="cs">${list.length} 条 · 最近 14 天 · 原始标题，尚未人工分析</div></div></div>${headlineRows(list, BANK_TOPICS)}</section>
    <div><section class="card"><h2>Tokenisation tracker</h2><div class="cs">银行与代币化存款、稳定币、DLT 相关标题</div><div class="stat" style="border:0;padding:12px 0 4px"><div class="v">${tok.length}</div><div class="l">最近 14 天相关标题</div></div>
      ${tok.slice(0, 4).map(f => `<div class="list-row"><div class="b small">${ttl(f, 'color:inherit')}<div class="tiny muted">${esc(f.source)}</div></div></div>`).join('')}</section>
    <section class="card"><h2>Bank share prices</h2><div class="cs">UK · US · HK · CN · Europe</div>${quoteTable('Banks')}</section>
    ${ev.length ? `<section class="card"><h2>已分析事件</h2>${ev.map(e => `<div class="list-row"><div class="d">${esc(e.date)}</div><div class="b"><a href="#/news/${esc(e.id)}">${esc(e.title)}</a></div></div>`).join('')}</section>` : ''}</div></div>`;
}, after(){
  $$('[data-bt]').forEach(c => c.onclick = () => { S.bankTopic = c.dataset.bt; render(); });
  $('#bkR').onchange = e => { S.bankRegion = e.target.value; render(); };
}};

/* ---------- Buy-side ---------- */
PAGES.buyside = {crumb:'Buy-side Signals', render(){
  const all = deskFeeds('buyside'), G = S.buySeg || 'All';
  const list = all.filter(f => G === 'All' || topicOf(f.title, BUY_SEGS) === G).slice(0, 60);
  const ev = allEvents().filter(e => (e.desks || []).includes('buyside'));
  const outlooks = [['BlackRock Investment Institute', 'https://www.blackrock.com/'], ['PIMCO', 'https://www.pimco.com/'], ['Apollo Academy', 'https://www.apolloacademy.com/'], ['KKR', 'https://www.kkr.com/'], ['Blackstone', 'https://www.blackstone.com/'], ['Carlyle', 'https://www.carlyle.com/'], ['Norges Bank Investment Management', 'https://www.nbim.no/'], ['Bridgewater', 'https://www.bridgewater.com/']];
  return pageHead('Buy-side Signals', '买方动向 · 资管、私募股权 / 私募信贷、对冲基金、养老金与主权基金') + `
  <div class="hero"><div><div class="ey">BUY SIDE</div><h2>Where the real money is moving.</h2><p>卖方给观点，买方用钱投票。关注募资、资金流向、收购退出和资产配置的变化，对比 Sell-side Signals 一起看。</p></div></div>
  <div class="chips" style="margin-bottom:18px">${['All', ...BUY_SEGS.map(x => x[0]), '其他动态'].map(t => `<button class="chip ${G === t ? 'on' : ''}" data-bs="${esc(t)}">${t === 'All' ? '全部' : esc(t)}<span class="n">${t === 'All' ? all.length : all.filter(f => topicOf(f.title, BUY_SEGS) === t).length}</span></button>`).join('')}</div>
  <div class="split"><div><section class="card"><div class="card-h"><div><h2>Buy-side headlines</h2><div class="cs">${list.length} 条 · 最近 14 天 · 原始标题</div></div></div>${headlineRows(list, BUY_SEGS)}</section>
    ${ev.length ? `<div class="sec-t">与买方相关的已分析事件</div><div class="sec-s">PE 退出、私募信贷、AI 基建融资</div><div class="grid">${ev.map(e => evCard(e)).join('')}</div>` : ''}</div>
    <div><section class="card"><h2>Listed managers</h2><div class="cs">上市资管 / 另类资管股价</div>${quoteTable('Asset Managers')}</section>
      <section class="card"><h2>Public outlooks</h2><div class="cs">只收录公开发布的观点；链接到各机构官网</div>${outlooks.map(o => `<div class="list-row"><div class="b"><a href="${o[1]}" target="_blank" rel="noopener" style="color:inherit;font-weight:500">${esc(o[0])} ↗</a></div></div>`).join('')}</section></div></div>`;
}, after(){ $$('[data-bs]').forEach(c => c.onclick = () => { S.buySeg = c.dataset.bs; render(); }); bindCards(); }};

/* ---------- Market Calendar ---------- */
const CAL_COL = {'Economic data':'#5b7db1', 'Central bank':'#b0695a', 'Earnings':'#1d3a6e', 'Policy':'#c19a4a', 'Capital / M&A':'#4a6fa5', 'Operating data':'#8a948f'};
PAGES.calendar = {crumb:'Market Calendar', render(){
  if(!S.calMonth) S.calMonth = S.asOf.slice(0, 7);
  const [y, m] = S.calMonth.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)), startDow = (first.getUTCDay() + 6) % 7;
  const start = addDays(first.toISOString().slice(0, 10), -startDow);
  const cells = Array.from({length: 42}, (_, i) => addDays(start, i));
  const evOn = d => D.calendar.filter(c => c.date === d);
  const monthName = first.toLocaleString('en-GB', {month:'long', year:'numeric', timeZone:'UTC'});
  const inMonth = D.calendar.filter(c => c.date.startsWith(S.calMonth)).length;
  const next30 = D.calendar.filter(c => c.date >= S.asOf && c.date <= addDays(S.asOf, 30));
  const selD = S.calSel;
  return pageHead('Market Calendar', '市场日历 · 未来 30 天 · Europe/London') + `
  <section class="card" style="padding:0;overflow:hidden">
    <div style="padding:24px 28px;display:flex;align-items:flex-end;gap:12px;flex-wrap:wrap"><div><div class="kv" style="margin:0">MARKET CALENDAR · MONTH VIEW</div><div style="font-size:26px;font-weight:650;color:var(--ink);letter-spacing:-.4px">${monthName}</div><div class="small muted">${inMonth} 个已记录事件 · economic data、央行、政策、公司与资本市场统一呈现</div></div>
      <div style="margin-left:auto;display:flex;gap:8px"><button class="btn" data-mv="-1">‹</button><button class="btn" data-mv="0">Today</button><button class="btn" data-mv="1">›</button></div></div>
    <div style="padding:10px 28px;border-top:1px solid var(--line);display:flex"><div class="legend">${Object.entries(CAL_COL).map(([k, c]) => `<span><i style="background:${c}"></i>${k}</span>`).join('')}</div><span class="small muted" style="margin-left:auto">点击日期查看详情；点指标查看定义</span></div>
    <div class="cal" style="border-radius:0;border-left:0;border-right:0;border-bottom:0"><div class="cal-head">${['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map(d => `<div>${d}</div>`).join('')}</div>
    <div class="cal-grid">${cells.map(d => { const es = evOn(d); return `<div class="c ${d.slice(0, 7) !== S.calMonth ? 'out' : ''} ${d === londonDate() ? 'today' : ''} ${d === selD ? 'sel' : ''}" data-day="${d}"><div class="dn"><span>${+d.slice(8)}</span>${d === londonDate() ? '<span class="tag">TODAY</span>' : ''}</div>
      ${es.slice(0, 3).map(e => `<span class="ev" style="border-left-color:${CAL_COL[e.type] || '#999'}" title="${esc(e.event)}">${e.time ? esc(e.time) + ' ' : ''}${esc(e.event)}</span>`).join('')}${es.length > 3 ? `<span class="tiny muted">+${es.length - 3} more</span>` : ''}</div>`; }).join('')}</div></div>
  </section>
  ${selD ? `<section class="card"><h2>${esc(selD)}</h2>${calRows(evOn(selD)) || '<div class="muted">这一天没有记录事件</div>'}</section>` : ''}
  <section class="card"><div class="card-h"><div><h2>Next 30 days</h2><div class="cs">${esc(S.asOf)} → ${esc(addDays(S.asOf, 30))}</div></div></div>${calRows(next30) || '<div class="muted">没有记录事件</div>'}</section>`;
}, after(){
  $$('[data-mv]').forEach(b => b.onclick = () => { const v = +b.dataset.mv; if(!v){ S.calMonth = londonDate().slice(0, 7); } else { const [y, m] = S.calMonth.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + v, 1)); S.calMonth = d.toISOString().slice(0, 7); } render(); });
  $$('[data-day]').forEach(c => c.onclick = () => { S.calSel = c.dataset.day; render(); setTimeout(() => { const s = $$('#view section.card')[1]; if(s) s.scrollIntoView({behavior:'smooth', block:'start'}); }, 30); });
}};
const calRows = list => list.length ? `<div class="tbl-wrap"><table class="t"><tr><th>Date / Time</th><th>Market</th><th>Event</th><th>Previous</th><th>Consensus</th><th>Why it matters</th><th>Status</th></tr>${list.map(c => `<tr><td class="small num">${esc(c.date)} ${esc(c.time)}</td><td>${rgBadge(rgOfCountry(c.country))}</td><td><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${CAL_COL[c.type] || '#999'};margin-right:6px"></span>${c.indicator ? `<span class="ind" data-ind="${c.indicator}">${esc(c.event)}</span>` : esc(c.event)}</td><td class="small">${esc(c.prev)}</td><td class="small">${esc(c.consensus)}</td><td class="small">${esc(c.why)}</td><td><span class="tag ${/已发生/.test(c.status) ? 'grey' : /待|预计/.test(c.status) ? 'warn' : ''}">${esc(c.status)}</span></td></tr>`).join('')}</table></div>` : '';

/* ---------- My Finance Book ---------- */
PAGES.book = {crumb:'My Finance Book', render(){
  const cats = ['All', ...new Set(S.book.map(t => t.category))];
  return pageHead('My Finance Book', '每一次提问都会沉淀成一个 Key Term') + `
  <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:14px"><input class="inp" id="bq" placeholder="搜索 term、中文、定义、我问过的问题…" style="flex:1;min-width:240px">
    <select class="inp" id="bs" style="width:auto"><option value="recent">最近提问</option><option value="az">A → Z</option><option value="most">提问次数</option></select>
    <button class="btn" id="bMd">导出 Markdown</button><button class="btn" id="bJs">导出备份</button><label class="btn">导入备份<input type="file" id="bIm" accept=".json" hidden></label></div>
  <div class="chips" style="margin-bottom:18px">${cats.map(c => `<button class="chip ${S.bookCat === c ? 'on' : ''}" data-bc="${esc(c)}">${c === 'All' ? '全部' : esc(c)}<span class="n">${c === 'All' ? S.book.length : S.book.filter(t => t.category === c).length}</span></button>`).join('')}</div>
  <div class="terms" id="terms"></div>`;
}, after(){
  $$('[data-bc]').forEach(c => c.onclick = () => { S.bookCat = c.dataset.bc; render(); });
  const draw = () => {
    const q = $('#bq').value.trim().toLowerCase();
    let list = S.book.filter(t => (S.bookCat === 'All' || t.category === S.bookCat) && (!q || JSON.stringify([t.term, t.full_name, t.zh, t.definition, (t.qas || []).map(x => x.q)]).toLowerCase().includes(q)));
    const s = $('#bs').value; list.sort(s === 'az' ? (a, b) => a.term.localeCompare(b.term) : s === 'most' ? (a, b) => b.qas.length - a.qas.length : (a, b) => (b.updated || '').localeCompare(a.updated || ''));
    $('#terms').innerHTML = !S.book.length ? `<div class="empty" style="grid-column:1/-1"><div style="font-size:38px">📘</div><p><b>你的 Finance Book 还是空的</b></p><p>在任何页面划选看不懂的词，点出现的 <b>?</b> 提问；或在指标卡里点“收藏”。每次提问都会自动整理成一个 Key Term。</p></div>`
      : !list.length ? '<div class="empty" style="grid-column:1/-1">没有匹配的词条</div>'
      : list.map(t => `<article class="tc" data-id="${t.id}"><div style="display:flex;gap:8px;align-items:flex-start"><div><div class="en">${esc(t.term)}</div>${t.full_name ? `<div class="full">${esc(t.full_name)}</div>` : ''}${t.zh ? `<div class="zh">${esc(t.zh)}</div>` : ''}</div><span class="tag blue" style="margin-left:auto">${esc(t.category)}</span></div>
        <div class="defn">${esc(t.definition)}</div>${t.example ? `<div class="ex">${t.indicator ? '' : '例：'}${esc(t.example)}</div>` : ''}${t.so_what ? `<div class="sw"><b>So What：</b>${esc(t.so_what)}</div>` : ''}
        ${t.qas && t.qas.length ? `<details><summary>我问过的问题（${t.qas.length}）</summary>${t.qas.map(x => `<div class="qa"><b>Q：${esc(x.q)}</b><div class="tiny muted">${esc((x.at || '').slice(0, 10))}${x.section ? ' · ' + esc(x.section) : ''}</div><details><summary class="small">完整解答</summary><div class="msg ai">${md(x.a || '')}</div></details></div>`).join('')}</details>` : ''}
        <div class="tf">${esc((t.updated || '').slice(0, 10))}${t.indicator ? ` · <a href="#/indicators/${t.indicator}">指标卡</a>` : ''}<span style="margin-left:auto"></span><button class="btn sm" data-a="ask">继续追问</button><button class="btn sm" data-a="del">删除</button></div></article>`).join('');
    $$('#terms .tc').forEach(c => { const t = S.book.find(x => x.id === c.dataset.id);
      $('[data-a=del]', c).onclick = () => { if(confirm(`删除「${t.term}」以及它的 ${t.qas.length} 条问答？此操作无法撤销。`)){ S.book = S.book.filter(x => x !== t); save('book'); renderNav(); draw(); } };
      $('[data-a=ask]', c).onclick = () => openDrawer({mode:'sel', text: t.term, context: `${t.term} ${t.full_name || ''} ${t.zh || ''}：${t.definition}`, section:'My Finance Book'}); });
  };
  $('#bq').oninput = draw; $('#bs').onchange = draw; draw();
  $('#bJs').onclick = () => download('my-finance-book-' + londonDate() + '.json', JSON.stringify(S.book, null, 2), 'application/json');
  $('#bMd').onclick = () => { const by = {}; S.book.forEach(t => (by[t.category] = by[t.category] || []).push(t)); let s = '# My Finance Book\n\n';
    Object.keys(by).sort().forEach(c => { s += `## ${c}\n\n`; by[c].sort((a, b) => a.term.localeCompare(b.term)).forEach(t => { s += `### ${t.term}${t.full_name ? ' — ' + t.full_name : ''}${t.zh ? '（' + t.zh + '）' : ''}\n\n${t.definition}\n\n`; if(t.example) s += `- 例：${t.example}\n`; if(t.so_what) s += `- So What：${t.so_what}\n`; if(t.qas.length) s += `- 我问过：${t.qas.map(x => x.q).join('；')}\n`; s += '\n'; }); });
    download('my-finance-book.md', s, 'text/markdown'); };
  $('#bIm').onchange = async e => { const f = e.target.files[0]; if(!f) return; try{ const data = JSON.parse(await f.text()); if(!Array.isArray(data)) throw new Error('格式不对'); let n = 0;
    data.forEach(t => { if(!t.term) return; t.qas = t.qas || []; const ex = S.book.find(x => x.term.toLowerCase() === t.term.toLowerCase()); if(ex){ const seen = new Set(ex.qas.map(q => q.at + q.q)); t.qas.forEach(q => { if(!seen.has(q.at + q.q)) ex.qas.push(q); }); } else { S.book.push(t); n++; } });
    save('book'); renderNav(); render(); toast('导入完成，新增 ' + n + ' 个词条'); }catch(err){ toast('导入失败：' + err.message); } };
}};
function download(name, text, type){ const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type})); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }

/* ---------- Archive & Search ---------- */
PAGES.archive = {crumb:'Archive & Search', render(){
  const byDate = {}; allEvents().forEach(e => (byDate[e.date] = byDate[e.date] || []).push(e));
  return pageHead('Archive & Search', '搜索与回顾') + `
  <section class="card"><div class="bigsearch">${ic('search', 20)}<input id="aq" placeholder="搜索事件、简报、指标、公司、主题、我的 Finance Book…" value="${esc(route().arg)}"></div>
    <div class="filters"><div><label>Type</label><select class="inp" id="aT"><option value="">All</option><option>Event</option><option>Indicator</option><option>Theme</option><option>Finance Book</option><option>Briefing</option><option>Calendar</option></select></div><div><label>From</label><input type="date" class="inp" id="aF"></div><div><label>To</label><input type="date" class="inp" id="aTo"></div><div><label>&nbsp;</label><label class="btn"><input type="checkbox" id="aS" style="margin:0"> 只看收藏</label></div></div></section>
  <div id="aRes" style="margin-top:18px"></div>
  <div class="split" style="margin-top:18px"><section class="card"><h2>Browse by date</h2><div class="cs">按事件日期回顾</div>${Object.keys(byDate).sort().reverse().map(d => `<div class="list-row"><div class="d">${esc(d)}</div><div class="b">${byDate[d].map(e => `<div><a href="#/news/${esc(e.id)}" style="color:inherit">${esc(e.title)}</a></div>`).join('')}</div></div>`).join('')}</section>
    <section class="card"><h2>Previous briefings</h2>${D.briefings.map(b => `<div class="list-row"><div class="d">${esc(b.date)}</div><div class="b"><a href="#/briefing" data-bd2="${b.date}">${esc(b.title)}</a><div class="small muted">${esc(b.subtitle || '')}</div></div></div>`).join('')}
      <h2 style="margin-top:22px">My research notes</h2>${S.notes.length ? S.notes.map(n => `<div class="list-row"><div class="d">${esc(n.date)}</div><div class="b">${esc(n.title)} <button class="btn sm" data-delnote="${esc(n.id)}">删除</button></div></div>`).join('') : '<div class="small muted">用右上角“添加研究”记录你自己的观察</div>'}</section></div>`;
}, after(){
  $$('[data-bd2]').forEach(a => a.onclick = () => { S.briefDate = a.dataset.bd2; });
  $$('[data-delnote]').forEach(b => b.onclick = () => { S.notes = S.notes.filter(n => n.id !== b.dataset.delnote); save('notes'); render(); });
  const run = () => { const q = $('#aq').value.trim(), t = $('#aT').value, f = $('#aF').value, to = $('#aTo').value, so = $('#aS').checked;
    let res = searchAll(q, 200).filter(r => (!t || r.type === t) && (!f || !r.date || r.date >= f) && (!to || !r.date || r.date <= to) && (!so || S.saved.includes(r.id)));
    $('#aRes').innerHTML = q || t || f || to || so ? `<section class="card"><h2>${res.length} 个结果</h2>${res.map(r => `<div class="list-row"><div class="d">${esc(r.type)}</div><div class="b"><a href="${r.href}" ${r.ind ? `data-ind="${r.ind}" class="ind"` : ''} style="color:inherit;font-weight:600">${esc(r.title)}</a><div class="small muted">${esc(r.sub || '')}</div></div></div>`).join('') || '<div class="muted">没有结果</div>'}</section>` : ''; };
  ['aq', 'aT', 'aF', 'aTo', 'aS'].forEach(i => { const el = document.getElementById(i); el.oninput = el.onchange = run; }); run();
}};
function searchAll(q, lim = 30){
  const ql = q.toLowerCase(), hit = s => !ql || String(s).toLowerCase().includes(ql), out = [];
  allEvents().forEach(e => { if(hit(JSON.stringify([e.title, e.summary, e.facts, e.companies, e.sector, e.themes]))) out.push({type:'Event', id:e.id, date:e.date, title:e.title, sub:e.date + ' · ' + e.category + ' · ' + srcLine(e), href:'#/news/' + encodeURIComponent(e.id)}); });
  D.indicators.forEach(i => { if(hit(JSON.stringify([i.code, i.en, i.zh, i.aliases]))) out.push({type:'Indicator', id:i.id, title:i.code + ' · ' + i.en, sub:i.zh + ' · ' + i.frequency, href:'#/indicators/' + i.id, ind:i.id}); });
  D.themes.forEach(t => { if(hit(t.name + t.zh + t.overview)) out.push({type:'Theme', id:t.id, title:t.name, sub:t.zh, href:'#/sectors'}); });
  S.book.forEach(t => { if(hit(JSON.stringify([t.term, t.zh, t.definition]))) out.push({type:'Finance Book', id:t.id, title:t.term, sub:t.zh, href:'#/book'}); });
  D.briefings.forEach(b => { if(hit(b.title + b.subtitle + (b.headline || ''))) out.push({type:'Briefing', id:b.date, date:b.date, title:b.title + ' · ' + b.date, sub:b.headline || '', href:'#/briefing'}); });
  D.calendar.forEach(c => { if(hit(c.event + c.why)) out.push({type:'Calendar', id:c.date + c.event, date:c.date, title:c.event, sub:c.date + ' ' + c.time + ' · ' + c.why, href:'#/calendar'}); });
  return out.slice(0, lim);
}

/* ---------- Sources & Updates ---------- */
const statusLabel = s => ({connector:'已配置自动抓取（pipeline）', credentials:'需订阅 / API key', manual:'手动或邮件转发入库'}[s] || s);
PAGES.sources = {crumb:'Sources & Updates', render(){
  const f = D.feeds;
  const impl = [
    ['Daily Briefing、Facts / Interpretation / So What 结构', '已实现', ''], ['News Feed 筛选、去重分组、收藏、导出', '已实现', ''], ['经济指标库 + 自动识别指标并弹出中英文解释卡', '已实现', ''],
    ['划词问 GPT + Ask AI（基于看板数据检索）', '已实现 · 需你的 OpenAI key', 'warn'], ['My Finance Book（每次提问自动成词条）', '已实现', ''], ['Market Calendar 月视图 + 30 天列表', '已实现（事件来自简报，需手动/GPT 更新）', ''],
    ['行情抓取（Yahoo Finance delayed、U.S. Treasury）', '已实现 · 部署到 GitHub Actions 后运行', 'warn'], ['官方 RSS 抓取（Fed、BoE、ECB、BLS、ONS、SEC、BIS…）', '已实现 · 部署后运行', 'warn'], ['GPT 自动生成中文摘要（pipeline）', '已实现 · 需在 GitHub Secrets 设置 OPENAI_API_KEY', 'warn'],
    ['IG / HY 信用利差（FRED）', '已实现 · 需 FRED_API_KEY', 'warn'], ['Bloomberg / FT / 9fin / PitchBook / Dealogic 等', '受订阅与授权限制，未接入', 'red'], ['Sector 方向性打分', '刻意未实现：证据不足时不打分', 'grey'],
    ['Smart Alerts（邮件 / 推送提醒）', '计划中，未实现', 'grey'], ['语义搜索（向量检索）', '计划中；当前为关键词检索', 'grey']
  ];
  return pageHead('Sources & Updates', '来源与更新状态') + `
  <div class="grid g4"><div class="stat"><div class="l">行情数据</div><div class="v txt">${D.market.generated ? fmtLondon(D.market.generated) : '未抓取'}</div><div class="small muted" style="margin-top:6px">${esc(D.market.generator || '')}</div></div>
    <div class="stat"><div class="l">官方 RSS</div><div class="v txt">${f && f.generated ? fmtLondon(f.generated) : '未运行'}</div><div class="small muted" style="margin-top:6px">${f ? (f.items || []).length + ' 条 · ' + (f.errors || []).length + ' 个来源失败' : '部署后由 GitHub Actions 生成'}</div></div>
    <div class="stat"><div class="l">自动更新时间</div><div class="v txt">09:30 · 15:30</div><div class="small muted" style="margin-top:6px">Europe/London，自动处理夏令时；周一至周五</div></div>
    <div class="stat"><div class="l">手动触发</div><div class="v txt">${S.settings.repo ? `<a href="https://github.com/${esc(S.settings.repo)}/actions/workflows/update.yml" target="_blank" rel="noopener">Run workflow ↗</a>` : '—'}</div><div class="small muted" style="margin-top:6px">${S.settings.repo ? esc(S.settings.repo) : '在设置里填写 GitHub 仓库名'}</div></div></div>
  ${f && f.errors && f.errors.length ? `<section class="card" style="margin-top:18px"><h2>抓取失败的来源</h2>${f.errors.map(e => `<div class="list-row"><span class="dot red" style="margin-top:8px"></span><div class="b"><b>${esc(e.source)}</b><div class="small muted">${esc(e.error)}</div></div></div>`).join('')}</section>` : ''}
  <section class="card" style="margin-top:18px"><h2>Implementation status</h2><div class="cs">什么已经能用、什么在等凭证、什么受数据授权限制</div><table class="t" style="margin-top:10px">${impl.map(r => `<tr><td>${esc(r[0])}</td><td><span class="tag ${r[2]}">${esc(r[1])}</span></td></tr>`).join('')}</table></section>
  ${D.sources.map(t => `<section class="card"><div class="card-h"><h2>Tier ${t.tier} · ${esc(t.tierName)}</h2></div><table class="t"><tr><th>Source</th><th>Market</th><th>用途</th><th>Access</th><th>Status</th></tr>${t.items.map(i => `<tr><td><b>${esc(i.name)}</b></td><td>${i.region && i.region !== 'ALL' ? rgBadge(i.region) : '<span class="tiny muted">ALL</span>'}</td><td class="small">${esc(i.use)}</td><td class="small">${esc(i.access)}</td><td><span class="ver"><span class="dot ${i.status === 'connector' ? '' : i.status === 'credentials' ? 'red' : 'amber'}"></span>${esc(statusLabel(i.status))}</span></td></tr>`).join('')}</table></section>`).join('')}
  <section class="card"><h2>核实规则</h2><p>重要数字都标来源、日期、比较口径；区分 Verified Facts / Market Expectations / Reported Views / Interpretation / Scenarios。Newsletter 只用于发现线索，关键事实需一手来源或独立可靠来源确认。拿不到的数据显示“未获取 / 未披露”，不补数字。</p></section>`;
}};

/* ---------- Settings ---------- */
PAGES.settings = {crumb:'Settings', render(){
  const s = S.settings;
  return pageHead('Settings', 'GPT 与偏好设置') + `
  <div class="grid g2"><section class="card"><h2>AI 设置</h2><p class="small muted">问答、Finance Book 词条整理和标题翻译都用这里的模型。Key 只保存在这台设备的浏览器里，不会写进 GitHub 仓库。</p>
    <label class="small muted">使用哪个模型</label><div class="seg" id="sProv"><button data-p="claude" class="${s.provider !== 'openai' ? 'on' : ''}">Claude（Anthropic）</button><button data-p="openai" class="${s.provider === 'openai' ? 'on' : ''}">GPT（OpenAI）</button></div>
    <div id="pClaude" class="${s.provider === 'openai' ? 'hidden' : ''}">
      <label class="small muted" style="display:block;margin-top:12px">Anthropic API Key</label><input class="inp" id="sCKey" type="password" value="${esc(s.ckey)}" placeholder="sk-ant-..." autocomplete="off">
      <div class="tiny muted">在 console.anthropic.com → API Keys 创建。API 按用量计费，和 claude.ai 的订阅是分开的；建议在 Console 里设置每月花费上限。</div>
      <label class="small muted" style="display:block;margin-top:12px">Claude 模型</label><select class="inp" id="sCModel"><option value="claude-sonnet-5-5">Claude Sonnet 5.5（推荐：质量和成本平衡）</option><option value="claude-haiku-5-5">Claude Haiku 5.5（最快最便宜）</option><option value="claude-opus-5-5">Claude Opus 5.5（最强，最贵）</option></select></div>
    <div id="pOpenAI" class="${s.provider === 'openai' ? '' : 'hidden'}">
      <label class="small muted" style="display:block;margin-top:12px">OpenAI API Key</label><input class="inp" id="sKey" type="password" value="${esc(s.key)}" placeholder="sk-..." autocomplete="off">
      <label class="small muted" style="display:block;margin-top:12px">模型</label><input class="inp" id="sModel" value="${esc(s.model)}" list="mdl"><datalist id="mdl"><option value="gpt-4o-mini"><option value="gpt-4o"><option value="gpt-4.1-mini"><option value="gpt-4.1"></datalist>
      <label class="small muted" style="display:block;margin-top:12px">API Base URL</label><input class="inp" id="sBase" value="${esc(s.base)}"></div>
    <label class="small muted" style="display:block;margin-top:12px">解释风格</label><select class="inp" id="sLevel"><option value="mix">中英混合（中文讲解 + 保留英文术语）</option><option value="zh">以中文为主</option><option value="en">以英文为主</option></select>
    <div style="display:flex;gap:10px;margin-top:16px;align-items:center"><button class="btn pri" id="sSave">保存</button><button class="btn" id="sTest">测试连接</button><span id="sOut" class="small"></span></div></section>
  <section class="card"><h2>偏好</h2>
    <label class="small muted">工作区名称 / 缩写</label><input class="inp" id="sName" value="${esc(s.name)}">
    <label class="small muted" style="display:block;margin-top:12px">GitHub 仓库（owner/name，用于“手动更新”链接）</label><input class="inp" id="sRepo" value="${esc(s.repo)}" placeholder="yourname/finance-news">
    <label class="small muted" style="display:block;margin-top:12px">中英术语对照</label><div class="seg" id="sGloss"><button data-g="1" class="${s.gloss !== false ? 'on' : ''}">开启</button><button data-g="0" class="${s.gloss === false ? 'on' : ''}">关闭</button></div>
    <div class="tiny muted">在关键金融名词后自动补上英文或中文，例如：利差（Spread）、Credit Spread（信用利差）。每张卡片同一个词只标一次。</div>
    <label class="small muted" style="display:block;margin-top:12px">外观</label><div class="seg" id="sTheme"><button data-t="light" class="${s.theme !== 'dark' ? 'on' : ''}">Light</button><button data-t="dark" class="${s.theme === 'dark' ? 'on' : ''}">Dark</button></div>
    <h2 style="margin-top:24px">数据备份</h2><p class="small muted">Finance Book、收藏、Watchlist、研究笔记都存在浏览器里。换设备前导出，到新设备导入。</p>
    <div style="display:flex;gap:10px"><button class="btn" id="sExp">导出全部个人数据</button><label class="btn">导入<input type="file" id="sImp" accept=".json" hidden></label></div></section></div>`;
}, after(){
  $('#sLevel').value = S.settings.level; $('#sCModel').value = S.settings.cmodel || 'claude-sonnet-5-5';
  $$('#sProv button').forEach(b => b.onclick = () => { $$('#sProv button').forEach(x => x.classList.toggle('on', x === b)); $('#pClaude').classList.toggle('hidden', b.dataset.p !== 'claude'); $('#pOpenAI').classList.toggle('hidden', b.dataset.p !== 'openai'); });
  const read = () => Object.assign(S.settings, {provider: ($('#sProv .on') || {}).dataset ? $('#sProv .on').dataset.p : 'claude', ckey: $('#sCKey').value.trim(), cmodel: $('#sCModel').value, key: $('#sKey').value.trim(), model: $('#sModel').value.trim() || 'gpt-4o-mini', base: $('#sBase').value.trim() || 'https://api.openai.com/v1', level: $('#sLevel').value, name: $('#sName').value.trim() || 'K', repo: $('#sRepo').value.trim()});
  $('#sSave').onclick = () => { read(); save('settings'); applyProfile(); toast('已保存'); };
  $('#sTest').onclick = async () => { read(); const o = $('#sOut'); o.innerHTML = '<span class="spin"></span>测试中…';
    try{ await llmJSON('回复 {"ok":true}', 'ping', 20); o.innerHTML = '<span class="up">✓ ' + aiName() + ' 连接成功</span>'; }catch(e){ o.innerHTML = '<span class="down">✗ ' + esc(e.message) + '</span>'; } };
  $$('#sGloss button').forEach(b => b.onclick = () => { S.settings.gloss = b.dataset.g === '1'; save('settings'); toast('已' + (S.settings.gloss ? '开启' : '关闭') + '中英对照'); });
  $$('#sTheme button').forEach(b => b.onclick = () => { setTheme(b.dataset.t); $$('#sTheme button').forEach(x => x.classList.toggle('on', x === b)); });
  $('#sExp').onclick = () => download('market-desk-backup-' + londonDate() + '.json', JSON.stringify({book:S.book, saved:S.saved, watch:S.watch, notes:S.notes, settings:Object.assign({}, S.settings, {key:'', ckey:''})}, null, 2), 'application/json');
  $('#sImp').onchange = async e => { const f = e.target.files[0]; if(!f) return; try{ const d = JSON.parse(await f.text()); ['book', 'saved', 'watch', 'notes'].forEach(k => { if(Array.isArray(d[k])){ S[k] = d[k]; save(k); } }); toast('导入完成'); renderNav(); }catch(err){ toast('导入失败'); } };
}};


/* =========================================================================
   Bilingual glossary: annotate key finance terms once per card
   EN term -> （中文）, 中文术语 -> (English)
   ========================================================================= */
const GLOSS = [
 ['Credit Spread','信用利差'],['Spread','利差'],['Yield Curve','收益率曲线'],['Term Premium','期限溢价'],['Risk Premium','风险溢价'],['Risk-free Rate','无风险利率'],
 ['Basis Points','基点'],['bps','基点'],['Duration','久期'],['Inverted Yield Curve','收益率曲线倒挂'],['Policy Rate','政策利率'],['Forward Guidance','前瞻指引'],
 ['Quantitative Tightening','量化紧缩'],['Quantitative Easing','量化宽松'],['Rate Cut','降息'],['Rate Hike','加息'],['Hawkish','鹰派'],['Dovish','鸽派'],
 ['Disinflation','通胀放缓'],['Deflation','通货紧缩'],['Stagflation','滞胀'],['Recession','经济衰退'],['Headline Inflation','整体通胀'],['Core Inflation','核心通胀'],
 ['Consensus','市场一致预期'],['Surprise','意外差值'],['Risk-on','风险偏好上升'],['Risk-off','避险情绪'],['Volatility','波动率'],['Liquidity','流动性'],
 ['Valuation','估值'],['Discount Rate','折现率'],['Cost of Capital','资本成本'],['WACC','加权平均资本成本'],['EBITDA','息税折旧摊销前利润'],['EPS','每股收益'],
 ['Free Cash Flow','自由现金流'],['Operating Cash Flow','经营现金流'],['Cash Flow','现金流'],['Gross Margin','毛利率'],['Operating Leverage','经营杠杆'],['Capex','资本开支'],
 ['Capital Expenditure','资本开支'],['Revenue','收入'],['Guidance','业绩指引'],['Backlog','订单积压'],['RPO','剩余履约义务'],['Like-for-Like','同店'],['LFL','同店销售'],
 ['Working Capital','营运资金'],['Inventory','库存'],['Receivables','应收账款'],['Leverage','杠杆'],['Net Leverage','净杠杆率'],['Interest Cover','利息覆盖倍数'],
 ['Interest Coverage','利息覆盖倍数'],['DSCR','偿债覆盖率'],['CFADS','可用于偿债的现金流'],['Covenant','贷款契约'],['Headroom','空间余量'],['Refinancing Risk','再融资风险'],
 ['Refinancing','再融资'],['Debt Capacity','举债能力'],['Collateral','抵押品'],['Residual Value','残值'],['LTV','贷款价值比'],['Default','违约'],['Credit Rating','信用评级'],
 ['Downgrade','评级下调'],['Upgrade','评级上调'],['Investment Grade','投资级'],['High Yield','高收益'],['Leveraged Loan','杠杆贷款'],['Leveraged Finance','杠杆融资'],
 ['Syndicated Loan','银团贷款'],['Bilateral Loan','双边贷款'],['Term Loan','定期贷款'],['TLB','B 类定期贷款'],['RCF','循环信贷额度'],['Revolving Credit Facility','循环信贷额度'],
 ['Bridge Loan','过桥贷款'],['Acquisition Financing','收购融资'],['Acquisition Finance','收购融资'],['Project Finance','项目融资'],['Asset Based Lending','资产抵押融资'],['ABL','资产抵押融资'],
 ['Invoice Discounting','发票贴现'],['Receivables Finance','应收账款融资'],['Inventory Finance','存货融资'],['Equipment Finance','设备融资'],['Asset Finance','资产融资'],
 ['Private Credit','私募信贷'],['Private Equity','私募股权'],['Direct Lending','直接贷款'],['Structured Finance','结构化融资'],['Securitisation','资产证券化'],['Securitization','资产证券化'],
 ['ABS','资产支持证券'],['CLO','担保贷款凭证'],['SRT','重大风险转移'],['RWA','风险加权资产'],['CET1','核心一级资本充足率'],['NII','净利息收入'],['NIM','净息差'],
 ['Net Interest Margin','净息差'],['Impairment','减值'],['Deposit','存款'],['Tokenisation','代币化'],['Tokenization','代币化'],['Tokenised Deposits','代币化存款'],
 ['Stablecoin','稳定币'],['Digital Assets','数字资产'],['DLT','分布式账本技术'],['CBDC','央行数字货币'],['Hedging','对冲'],['FX Hedging','外汇对冲'],['Interest Rate Hedging','利率对冲'],
 ['Hyperscalers','超大规模云服务商'],['Hyperscaler','超大规模云服务商'],['Inference','推理'],['On-premises','本地部署'],['Data Centre','数据中心'],['Material Weakness','重大内部控制缺陷'],
 ['Counterparty Risk','交易对手风险'],['Financial Reporting Risk','财务报告风险'],['Restatement','财务重述'],['Pull-forward Demand','需求提前释放'],['Nominal','名义值'],
 ['Convergence','融合服务'],['Spectrum','无线频谱'],['M&A','并购'],['IPO','首次公开募股'],['DCM','债务资本市场'],['ECM','股权资本市场'],['Buyout','收购'],['Exit','退出'],
 ['Fundraising','募资'],['Inflows','资金流入'],['Outflows','资金流出'],['Asset Allocation','资产配置'],['Sovereign Wealth Fund','主权财富基金'],['Hedge Fund','对冲基金'],
 ['Trade Surplus','贸易顺差'],['Fiscal Deficit','财政赤字'],['Gilt','英国国债'],['Treasury Yield','美国国债收益率'],['Sell-side','卖方'],['Buy-side','买方']
];
const GLOSS_ZH = [['信用利差','Credit Spread'],['利差','Spread'],['收益率曲线','Yield Curve'],['期限溢价','Term Premium'],['风险溢价','Risk Premium'],['基点','bps'],
 ['政策利率','Policy Rate'],['加息','Rate Hike'],['降息','Rate Cut'],['通胀放缓','Disinflation'],['核心通胀','Core Inflation'],['整体通胀','Headline Inflation'],
 ['估值','Valuation'],['折现率','Discount Rate'],['融资成本','Funding Cost'],['资本开支','Capex'],['毛利率','Gross Margin'],['营运资金','Working Capital'],['现金流','Cash Flow'],
 ['利息覆盖倍数','Interest Cover'],['偿债能力','Debt Serviceability'],['再融资','Refinancing'],['抵押品','Collateral'],['残值','Residual Value'],['违约','Default'],
 ['银团贷款','Syndicated Loan'],['过桥贷款','Bridge Loan'],['收购融资','Acquisition Financing'],['项目融资','Project Finance'],['私募信贷','Private Credit'],['私募股权','Private Equity'],
 ['资产证券化','Securitisation'],['贸易顺差','Trade Surplus'],['浮动利率','Floating Rate'],['无抵押融资','Unsecured Borrowing'],['信用风险','Credit Risk'],['交易对手风险','Counterparty Risk'],
 ['代币化','Tokenisation'],['稳定币','Stablecoin'],['净息差','NIM'],['净利息收入','NII'],['资本充足率','Capital Ratio'],['存款','Deposits'],['外汇对冲','FX Hedging'],
 ['利率对冲','Interest Rate Hedging'],['库存','Inventory'],['应收账款','Receivables'],['杠杆','Leverage'],['流动性','Liquidity'],['波动率','Volatility'],['市场一致预期','Consensus'],
 ['前瞻指引','Forward Guidance'],['点阵图','Dot Plot'],['财政赤字','Fiscal Deficit'],['资产配置','Asset Allocation'],['主权基金','Sovereign Wealth Fund'],['对冲基金','Hedge Fund']];
let glossRe = null; const glossMap = {};
function buildGloss(){
  const all = GLOSS.map(([en, zh]) => [en, zh, 'en']).concat(GLOSS_ZH.map(([zh, en]) => [zh, en, 'zh']));
  all.sort((a, b) => b[0].length - a[0].length);
  all.forEach(([t, g, k]) => glossMap[t] = [g, k]);
  glossRe = new RegExp(all.map(([t, , k]) => { const e = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return k === 'en' ? `(?<![A-Za-z0-9&-])${e}(?![A-Za-z0-9&-])` : e; }).join('|'), 'g');
}
function glossify(root, scopeSel){
  if(S.settings.gloss === false || !root) return;
  if(!glossRe) buildGloss();
  const SKIP = 'a,button,input,textarea,select,script,style,svg,th,label,.no-ind,.no-gloss,.gloss,.tag,.chip,.rg,.num,.mv,.code,h1,.crumb,.nav,.ph,.kv,.seg,.legend,.ht .hn,#indPop .ih,.pal,code,pre,.chain,.flow,.formula,.rel .l,.out .l,.name,.l,.bl,.lbl,.src-line,.srcs,.d';
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {acceptNode: n => { const p = n.parentElement; if(!p || p.closest(SKIP) || p.closest('.hidden')) return NodeFilter.FILTER_REJECT; glossRe.lastIndex = 0; return glossRe.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT; }});
  const nodes = []; while(walker.nextNode()) nodes.push(walker.currentNode);
  const seenBy = new Map();
  nodes.forEach(n => {
    const sc = scopeSel ? (n.parentElement.closest(scopeSel) || root) : root; if(!seenBy.has(sc)) seenBy.set(sc, new Set()); const seen = seenBy.get(sc);
    const text = n.nodeValue, frag = document.createDocumentFragment(); let last = 0, changed = false, m; glossRe.lastIndex = 0;
    while((m = glossRe.exec(text))){
      const [g, k] = glossMap[m[0]] || []; if(!g) continue;
      const key = (k === 'en' ? m[0] : g).toLowerCase(); if(seen.has(key)) continue;
      const after = text.slice(m.index + m[0].length).trimStart(), before = text.slice(0, m.index).trimEnd();
      if(/^[（(]/.test(after) || /[（(]$/.test(before) || after.startsWith(g) || before.endsWith(g)) { seen.add(key); continue; }          // already annotated in the source text
      if(k === 'zh'){ const nx = text.charAt(m.index + m[0].length), pv = text.charAt(m.index - 1), CJ = /[\u4e00-\u9fff]/, OK = /[的和与及是在将会也都从对为上下扩收升降了]/;
        if(/^[A-Za-z]/.test(after) || (CJ.test(nx) && !OK.test(nx)) || (CJ.test(pv) && !OK.test(pv))) continue; }
      seen.add(key);
      const end = m.index + m[0].length; frag.append(text.slice(last, end));
      const sp = document.createElement('span'); sp.className = 'gloss'; sp.textContent = k === 'en' ? `（${g}）` : `（${g}）`; frag.append(sp);
      last = end; changed = true;
    }
    if(changed){ frag.append(text.slice(last)); n.replaceWith(frag); }
  });
}

/* ---------- headline translation (title_zh from pipeline, or on the fly with the user's key) ---------- */
const TZ = LS.get('md.tz', {});
const titleZh = f => f.title_zh || TZ[f.id] || null;
function ttl(f, linkStyle){
  const zh = titleZh(f), href = esc(f.link || '#');
  return `<a href="${href}" target="_blank" rel="noopener" data-tz="${esc(f.id)}" style="${linkStyle || 'color:inherit;font-weight:500'}">${esc(zh || f.title)}</a>${zh ? `<div class="tiny muted no-gloss" style="margin-top:2px">${esc(f.title)}</div>` : ''}`;
}
let tzBusy = false;
async function translateVisible(){
  if(tzBusy || !hasKey()) return;
  const els = $$('[data-tz]').filter(a => !TZ[a.dataset.tz] && !/[\u4e00-\u9fff]/.test(a.textContent)).slice(0, 60);
  if(!els.length) return;
  tzBusy = true;
  try{
    const out = (await llmJSON('把每条英文财经新闻标题翻译成简洁的简体中文，保留公司名、ticker 和常用英文金融术语。输出 JSON：{"t":[按原顺序的译文]}，数量与输入一致。', JSON.stringify(els.map(a => a.textContent)), 4000)).t || [];
    if(out.length === els.length){ els.forEach((a, i) => { TZ[a.dataset.tz] = out[i]; const orig = a.textContent; a.textContent = out[i]; if(!a.nextElementSibling || !a.nextElementSibling.classList.contains('no-gloss')) a.insertAdjacentHTML('afterend', `<div class="tiny muted no-gloss" style="margin-top:2px">${esc(orig)}</div>`); }); LS.set('md.tz', TZ); }
  }catch(e){}
  tzBusy = false;
}

/* =========================================================================
   Trend chart (single series line, crosshair + tooltip)
   ========================================================================= */
let chartState = {id: null, range: '1Y'};
const RANGES = [['1M', 31], ['3M', 92], ['6M', 183], ['YTD', 0], ['1Y', 366], ['5Y', 1830]];
function openChart(id){
  const it = (D.market.items || []).find(x => x.id === id); if(!it) return;
  chartState = {id, range: chartState.id === id ? chartState.range : '1Y'};
  $('#modal').className = 'modal wide';
  $('#modalOv').classList.add('open');
  drawChart();
}
function fmtNum(it, v){ const d = it.unit === '%' ? 2 : Math.abs(v) >= 1000 ? 2 : Math.abs(v) < 10 ? 4 : 2; return v.toLocaleString('en-GB', {minimumFractionDigits: d, maximumFractionDigits: d}) + (it.unit === '%' ? '%' : ''); }
function drawChart(){
  const it = D.market.items.find(x => x.id === chartState.id), hist = (it.history || []).slice();
  if(it.value != null && hist.length && String(it.asof || '').slice(0, 10) > hist[hist.length - 1][0]) hist.push([String(it.asof).slice(0, 10), it.value]);
  const days = chartState.range === 'YTD' ? daysBetween(londonDate().slice(0, 4) + '-01-01', londonDate()) : RANGES.find(r => r[0] === chartState.range)[1];
  const from = addDays(londonDate(), -days), pts = hist.filter(h => h[0] >= from);
  const head = `<div style="display:flex;align-items:flex-start;gap:12px"><div><div class="kv" style="margin:0">${esc(it.group)} · ${esc(it.symbol || it.id)}</div><h3 style="margin:2px 0 0">${esc(it.name)} · 收盘走势</h3><div class="small muted">${esc((it.source || '').split(' · ')[0])} · 最新 ${esc(fmtAsof(it.asof))}</div></div>
    <button class="btn ghost" id="chX" style="margin-left:auto">✕</button></div>
    <div style="display:flex;gap:10px;align-items:center;margin:14px 0 8px"><div class="seg" id="chR">${RANGES.map(r => `<button data-r="${r[0]}" class="${chartState.range === r[0] ? 'on' : ''}">${r[0]}</button>`).join('')}</div>
    ${it.indicator ? `<span class="ind small" data-ind="${it.indicator}" style="margin-left:auto">这个指标是什么？</span>` : ''}</div>`;
  if(pts.length < 2){
    $('#modal').innerHTML = head + `<div class="empty">${hist.length ? '所选区间内数据点不足，换一个更长的区间试试。' : '这一项还没有历史数据：' + (it.value == null && !it.text ? '尚未接入数据源。' : '它来自手动录入（例如央行政策利率），自动任务不抓历史序列。')}</div>`;
    bindChart(); return;
  }
  const vs = pts.map(p => p[1]), first = vs[0], last = vs[vs.length - 1], hi = Math.max(...vs), lo = Math.min(...vs);
  const chg = it.unit === '%' ? ((last - first) * 100).toFixed(0) + ' bps' : ((last / first - 1) * 100).toFixed(2) + '%';
  const up = last >= first;
  const weekly = pts.some((p, i) => i && daysBetween(pts[i - 1][0], p[0]) > 4);
  $('#modal').innerHTML = head + `
    <div class="rel" style="grid-template-columns:repeat(5,1fr);margin:0 0 12px"><div><div class="l">区间起点 ${esc(pts[0][0])}</div><div class="v">${fmtNum(it, first)}</div></div><div><div class="l">最新</div><div class="v">${fmtNum(it, last)}</div></div>
      <div><div class="l">区间变化</div><div class="v ${up ? 'up' : 'down'}">${up && !chg.startsWith('-') ? '+' : ''}${chg}</div></div><div><div class="l">区间最高</div><div class="v">${fmtNum(it, hi)}</div></div><div><div class="l">区间最低</div><div class="v">${fmtNum(it, lo)}</div></div></div>
    <div id="chBox" style="position:relative"></div>
    <div class="tiny muted" style="margin-top:6px">日线收盘${weekly ? '；一年以前的部分为每周取样' : ''}。来源：${esc(it.source || '')}。${it.unit === '%' ? '收益率变化以 bps 计。' : ''}</div>
    <details style="margin-top:8px"><summary class="small muted" style="cursor:pointer">查看数据表（最近 30 个点）</summary><table class="t" style="margin-top:6px"><tr><th>Date</th><th class="n">Close</th></tr>${pts.slice(-30).reverse().map(p => `<tr><td class="small">${p[0]}</td><td class="n">${fmtNum(it, p[1])}</td></tr>`).join('')}</table></details>`;
  plotLine($('#chBox'), pts, it);
  bindChart();
}
function bindChart(){
  $('#chX').onclick = () => $('#modalOv').classList.remove('open');
  $$('#chR button').forEach(b => b.onclick = () => { chartState.range = b.dataset.r; drawChart(); });
}
function plotLine(box, pts, it){
  const W = box.clientWidth || 860, H = 300, m = {l: 8, r: 64, t: 10, b: 26};
  const vs = pts.map(p => p[1]); let lo = Math.min(...vs), hi = Math.max(...vs); const pad = (hi - lo) * .08 || Math.abs(hi) * .01 || 1; lo -= pad; hi += pad;
  const t0 = new Date(pts[0][0]).getTime(), t1 = new Date(pts[pts.length - 1][0]).getTime();
  const x = d => m.l + (new Date(d).getTime() - t0) / Math.max(1, t1 - t0) * (W - m.l - m.r), y = v => m.t + (1 - (v - lo) / (hi - lo)) * (H - m.t - m.b);
  const ticks = 4, grid = Array.from({length: ticks + 1}, (_, i) => lo + (hi - lo) * i / ticks);
  const months = []; let prev = ''; pts.forEach(p => { const k = p[0].slice(0, 7); if(k !== prev){ months.push(p[0]); prev = k; } });
  const step = Math.ceil(months.length / 7), xl = months.filter((_, i) => i % step === 0);
  const path = pts.map((p, i) => (i ? 'L' : 'M') + x(p[0]).toFixed(1) + ',' + y(p[1]).toFixed(1)).join('');
  box.innerHTML = `<svg width="${W}" height="${H}" style="display:block;overflow:visible" role="img" aria-label="${esc(it.name)} line chart">
    ${grid.map(g => `<line x1="${m.l}" x2="${W - m.r}" y1="${y(g)}" y2="${y(g)}" stroke="var(--line2)"/><text x="${W - m.r + 8}" y="${y(g) + 4}" font-size="11" fill="var(--muted)" font-family="var(--mono)">${fmtNum(it, g)}</text>`).join('')}
    ${xl.map(d => `<text x="${x(d)}" y="${H - 6}" font-size="11" fill="var(--muted)">${d.slice(2, 7).replace('-', '/')}</text>`).join('')}
    <path d="${path}" fill="none" stroke="var(--acc)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${x(pts[pts.length - 1][0])}" cy="${y(pts[pts.length - 1][1])}" r="4" fill="var(--acc)" stroke="var(--panel)" stroke-width="2"/>
    <g id="chHover" style="display:none"><line id="chV" y1="${m.t}" y2="${H - m.b}" stroke="var(--muted)" stroke-dasharray="3 3"/><circle id="chD" r="4.5" fill="var(--acc)" stroke="var(--panel)" stroke-width="2"/></g>
    <rect x="${m.l}" y="0" width="${W - m.l - m.r}" height="${H}" fill="transparent" id="chHit"/></svg>
    <div id="chTip" style="position:absolute;display:none;pointer-events:none;background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:6px 10px;font-size:12.5px;box-shadow:var(--shadow);white-space:nowrap"></div>`;
  const hit = $('#chHit', box), g = $('#chHover', box), tip = $('#chTip', box);
  hit.onmousemove = ev => { const r = hit.getBoundingClientRect(), mx = ev.clientX - r.left + m.l;
    let bi = 0, bd = 1e9; pts.forEach((p, i) => { const d = Math.abs(x(p[0]) - mx); if(d < bd){ bd = d; bi = i; } });
    const p = pts[bi], px = x(p[0]), py = y(p[1]);
    g.style.display = ''; $('#chV', box).setAttribute('x1', px); $('#chV', box).setAttribute('x2', px); $('#chD', box).setAttribute('cx', px); $('#chD', box).setAttribute('cy', py);
    tip.innerHTML = `<span class="muted">${p[0]}</span>　<b class="num">${fmtNum(it, p[1])}</b>`; tip.style.display = 'block';
    tip.style.left = Math.min(px + 12, W - tip.offsetWidth - 4) + 'px'; tip.style.top = Math.max(0, py - 38) + 'px'; };
  hit.onmouseleave = () => { g.style.display = 'none'; tip.style.display = 'none'; };
}
document.addEventListener('click', e => { if(e.target.closest('.ind,a,button,input')) return; const c = e.target.closest('[data-chart]'); if(c) openChart(c.dataset.chart); });

/* =========================================================================
   Indicator auto-linking + popover
   ========================================================================= */
let indRe = null; const indMap = {};
function buildIndRe(){
  const pairs = []; D.indicators.forEach(i => (i.aliases || []).forEach(a => pairs.push([a, i.id])));
  pairs.sort((a, b) => b[0].length - a[0].length); pairs.forEach(([a, id]) => indMap[a] = id);
  const parts = pairs.map(([a]) => { const e = a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return /^[\x00-\x7F]+$/.test(a) ? `(?<![A-Za-z0-9])${e}(?![A-Za-z0-9])` : e; });
  indRe = parts.length ? new RegExp(parts.join('|'), 'g') : null;
}
function findIndicators(text){ if(!indRe || !text) return []; const ids = new Set(); indRe.lastIndex = 0; let m; while((m = indRe.exec(text))) if(indMap[m[0]]) ids.add(indMap[m[0]]); return [...ids]; }
function linkIndicators(root, scopeSel){
  if(!indRe || !root) return;
  const SKIP = '.ind,a,button,input,textarea,select,script,style,.no-ind,#indPop,.calc,h1,.chip,.tag,.ht,.icard,.mstrip,.msg.user,.chain,.ph,.cal-grid';
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {acceptNode: n => { const p = n.parentElement; if(!p || p.closest(SKIP) || p.closest('.hidden')) return NodeFilter.FILTER_REJECT; indRe.lastIndex = 0; return indRe.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT; }});
  const nodes = []; while(walker.nextNode()) nodes.push(walker.currentNode);
  const seenBy = new Map();
  $$('.ind', root).forEach(sp => { const sc = scopeSel ? (sp.closest(scopeSel) || root) : root; if(!seenBy.has(sc)) seenBy.set(sc, new Set()); seenBy.get(sc).add(sp.dataset.ind); });
  nodes.forEach(n => {
    const sc = scopeSel ? (n.parentElement.closest(scopeSel) || root) : root; if(!seenBy.has(sc)) seenBy.set(sc, new Set()); const seen = seenBy.get(sc);
    const text = n.nodeValue, frag = document.createDocumentFragment(); let last = 0, changed = false, m; indRe.lastIndex = 0;
    while((m = indRe.exec(text))){ const id = indMap[m[0]]; if(!id || seen.has(id)) continue; seen.add(id); frag.append(text.slice(last, m.index)); const sp = document.createElement('span'); sp.className = 'ind'; sp.dataset.ind = id; sp.textContent = m[0]; frag.append(sp); last = m.index + m[0].length; changed = true; }
    if(changed){ frag.append(text.slice(last)); n.replaceWith(frag); }
  });
}
function indPopHTML(i){
  const L = i.latest;
  return `<div class="ih"><div style="display:flex;gap:8px;align-items:center"><span class="code">${esc(i.code)}</span><span class="tag grey">${esc(i.country)}</span><span class="tag blue">${esc(i.group)}</span><button class="btn ghost sm" style="margin-left:auto" id="ipClose">✕</button></div>
    <h3>${esc(i.en)}</h3><div class="zh">${esc(i.zh)}</div></div>
  <div class="ib">
    <div class="row"><div class="kv">Definition · 定义</div><div class="defs"><div><span class="lang">EN</span><br>${esc(i.def_en)}</div><div><span class="lang">中文</span><br>${esc(i.def_zh)}</div></div></div>
    <div class="row"><div class="kv">Why it matters · 为什么重要</div><div>${esc(i.why)}</div></div>
    <div class="row"><div class="kv">How often · 多久更新</div><div class="freq"><div><div class="tiny muted">Frequency</div><b>${esc(i.frequency)}</b></div><div><div class="tiny muted">Release (UK time)</div>${esc(i.release)}</div><div><div class="tiny muted">Publisher</div>${i.url ? `<a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.publisher)} ↗</a>` : esc(i.publisher)}</div><div><div class="tiny muted">Unit</div>${esc(i.unit)}</div></div></div>
    ${L ? `<div class="row"><div class="kv">Latest reading · ${esc(L.period)}</div><div class="rel" style="grid-template-columns:repeat(2,1fr)"><div><div class="l">Actual</div><div class="v">${esc(L.actual)}</div></div><div><div class="l">Consensus</div><div class="v">${esc(L.consensus)}</div></div><div><div class="l">Previous</div><div class="v">${esc(L.previous)}</div></div><div><div class="l">Surprise</div><div class="v">${esc(L.surprise)}</div></div></div><div class="tiny muted" style="margin-top:4px">${esc(L.source)}${L.released ? ' · ' + esc(L.released) : ''}</div></div>` : ''}
    ${i.next ? `<div class="row"><div class="kv">Next release</div><b class="num">${esc(i.next)}</b> <span class="small muted">London</span></div>` : ''}
    ${i.chain ? `<div class="row"><div class="kv">Transmission · 传导</div><div class="chain">${i.chain.map(c => `<span>${esc(c)}</span>`).join('<i>→</i>')}</div></div>` : ''}
    ${i.watch ? `<div class="row"><div class="kv">Read alongside · 一起看</div><div class="small">${i.watch.map(esc).join(' · ')}</div></div>` : ''}
    <div class="acts"><button class="btn sm pri" id="ipBook">收藏到 Finance Book</button><button class="btn sm" id="ipAsk">问 AI</button><a class="btn sm" href="#/indicators/${i.id}" id="ipLib">指标库</a></div>
  </div>`;
}
function showIndPop(id, rect){
  const i = D.indById[id]; if(!i) return;
  const pop = $('#indPop'); pop.innerHTML = indPopHTML(i); pop.style.display = 'block';
  const w = pop.offsetWidth, h = pop.offsetHeight;
  let x = rect ? rect.left : (innerWidth - w) / 2, y = rect ? rect.bottom + 8 : 90;
  if(x + w > innerWidth - 10) x = innerWidth - w - 10; if(x < 10) x = 10;
  if(y + h > innerHeight - 10) y = rect && rect.top - h - 8 > 10 ? rect.top - h - 8 : Math.max(10, innerHeight - h - 10);
  pop.style.left = x + 'px'; pop.style.top = y + 'px';
  $('#ipClose').onclick = hideIndPop;
  $('#ipBook').onclick = () => { addIndicatorToBook(i); toast('已收藏到 My Finance Book：' + i.code); };
  $('#ipAsk').onclick = () => { hideIndPop(); openDrawer({mode:'sel', text: i.en + '（' + i.zh + '）', context: i.def_zh + ' ' + i.why, section:'Economic Indicators', ind:i.id}); };
  $('#ipLib').onclick = hideIndPop;
}
const hideIndPop = () => { $('#indPop').style.display = 'none'; };
function addIndicatorToBook(i){
  upsertTerm({term: i.code, full_name: i.en, zh: i.zh, category:'Indicators', definition: i.def_zh + '（EN: ' + i.def_en + '）', example: '更新频率：' + i.frequency + '；' + i.release, so_what: i.why}, null, i.id);
}
document.addEventListener('click', e => {
  const sp = e.target.closest('.ind[data-ind]');
  if(sp){ e.preventDefault(); e.stopPropagation(); $('#tip').style.display = 'none'; showIndPop(sp.dataset.ind, sp.getBoundingClientRect()); return; }
  const card = e.target.closest('[data-indcard]'); if(card){ showIndPop(card.dataset.indcard, card.getBoundingClientRect()); return; }
  const th = e.target.closest('[data-askth]'); if(th){ const t = D.themes.find(x => x.id === th.dataset.askth); openDrawer({mode:'free', preset: t.name + '（' + t.zh + '）这个主题最近发生了什么？对 Corporate Banking 有什么影响？'}); return; }
  if(!e.target.closest('#indPop')) hideIndPop();
}, true);
document.addEventListener('mouseover', e => {
  const sp = e.target.closest && e.target.closest('.ind[data-ind]'); const tip = $('#tip');
  if(!sp || $('#indPop').style.display === 'block'){ tip.style.display = 'none'; return; }
  const i = D.indById[sp.dataset.ind]; if(!i) return;
  tip.innerHTML = `<b>${esc(i.code)}</b> · ${esc(i.zh)}<div style="margin-top:3px">${esc(i.def_zh)}</div><div class="tiny muted" style="margin-top:5px">${esc(i.frequency)} · 点击查看完整解释</div>`;
  const r = sp.getBoundingClientRect(); tip.style.left = Math.min(r.left, innerWidth - 350) + 'px'; tip.style.top = (r.bottom + 6) + 'px'; tip.style.display = 'block';
});

/* =========================================================================
   Selection → ask, drawer, GPT
   ========================================================================= */
const fab = $('#askFab'); let pending = null;
const hideFab = () => fab.style.display = 'none';
document.addEventListener('mouseup', e => {
  if(e.target.closest('#askFab,#drawer,#indPop,input,textarea,select,.calc')) return;
  setTimeout(() => {
    const sel = getSelection(), text = sel.toString().trim();
    if(!text || text.length > 240 || !sel.rangeCount){ hideFab(); return; }
    const range = sel.getRangeAt(0), host = range.commonAncestorContainer.nodeType === 1 ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement;
    if(!host.closest('#view')){ hideFab(); return; }
    const block = host.closest('p,li,td,tr,.blk,.ncard,.story,.card,.def,.fact,.interp,.sowhat,.note,.watch,.flow,.tile,.kpi,.tc,h3,h4') || host;
    const part = host.closest('.part,.card,.ncard,section');
    const secT = part ? (($('h2,h3', part) || {}).innerText || '').replace(/\s+/g, ' ').slice(0, 80) : '';
    pending = {mode:'sel', text, context: (block.innerText || '').trim().slice(0, 900), section: [PAGES[route().page] ? PAGES[route().page].crumb : '', secT].filter(Boolean).join(' › ')};
    const r = range.getBoundingClientRect();
    fab.style.left = Math.max(8, Math.min(r.right + scrollX + 6, scrollX + innerWidth - 120)) + 'px'; fab.style.top = (r.top + scrollY - 40) + 'px'; fab.style.display = 'inline-flex';
  }, 10);
});
document.addEventListener('mousedown', e => { if(!e.target.closest('#askFab')) hideFab(); });
fab.onclick = () => { hideFab(); if(pending) openDrawer(pending); getSelection().removeAllRanges(); };

let convo = null;
function miniInd(i){ return `<div class="mini-ind"><b>${esc(i.code)}</b> · ${esc(i.en)}（${esc(i.zh)}）<div style="margin-top:3px">${esc(i.def_zh)}</div><div style="margin-top:3px">${esc(i.why)}</div><div class="mf"><span>⏱ ${esc(i.frequency)}</span><span>${esc(i.release)}</span>${i.next ? `<span>下次 ${esc(i.next)}</span>` : ''}</div><div style="margin-top:6px"><span class="ind" data-ind="${i.id}">打开完整指标卡</span></div></div>`; }
function openDrawer(o){
  convo = Object.assign({messages: [], busy: false}, o);
  const free = o.mode === 'free';
  $('#dKind').textContent = free ? 'ASK AI · 基于看板已入库数据' : '你选中的内容';
  $('#dTerm').textContent = free ? '问我关于市场、信贷、AI 或任何术语的问题' : o.text;
  $('#dCtx').textContent = free ? '数据截至 ' + S.asOf + ' · 回答会标注来源并区分证据与推理' : (o.section ? '出处：' + o.section : '');
  const inds = o.ind ? [o.ind] : findIndicators(free ? '' : o.text);
  $('#dIntro').innerHTML = inds.slice(0, 2).map(id => miniInd(D.indById[id])).join('');
  const qs = free ? ['今天我要知道什么？', '我错过了什么？', '这些宏观变化对 Corporate Lending 有什么影响？', 'AI Infrastructure Financing 最近发生了什么？', '当前消费行业的主要信贷风险是什么？', '哪些行业可能出现新的融资需求？']
    : [`「${o.text.slice(0, 30)}」是什么意思？`, '为什么文中这里要提到它？', '举一个具体的数字例子', '这对 Corporate Banking / Credit 有什么影响？'];
  $('#quick').innerHTML = qs.map(t => `<button class="chip">${esc(t)}</button>`).join('');
  $$('#quick .chip').forEach(c => c.onclick = () => ask(c.textContent));
  $('#thread').innerHTML = '';
  $('#drawer').classList.add('open'); $('#scrim').style.display = 'block';
  if(!hasKey()) addMsg('err', '还没有设置 ' + aiName() + ' 的 API Key。请先到左侧「Settings」页填写，再回来提问。（指标卡和看板内容不需要 key 也能看）');
  if(o.preset) ask(o.preset); else setTimeout(() => $('#dInput').focus(), 200);
}
function closeDrawer(){ $('#drawer').classList.remove('open'); $('#scrim').style.display = 'none'; }
$('#dClose').onclick = closeDrawer; $('#scrim').onclick = closeDrawer;
$('#dSend').onclick = () => { const v = $('#dInput').value.trim(); if(v) ask(v); };
$('#dInput').addEventListener('keydown', e => { if(e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); $('#dSend').click(); } });
$('#askAll').onclick = () => openDrawer({mode:'free'});
function addMsg(kind, html){ const d = document.createElement('div'); d.className = 'msg ' + kind; d.innerHTML = html; $('#thread').appendChild(d); $('#dBody').scrollTop = $('#dBody').scrollHeight; return d; }
function md(s){
  let h = esc(s);
  h = h.replace(/```([\s\S]*?)```/g, (_, c) => `<pre><code>${c}</code></pre>`).replace(/^#{1,4}\s*(.+)$/gm, '<h4>$1</h4>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');
  h = h.replace(/(^|\n)((?:[ \t]*[-*•]\s.+(?:\n|$))+)/g, (_, p, b) => p + '<ul>' + b.trim().split(/\n/).map(l => '<li>' + l.replace(/^\s*[-*•]\s/, '') + '</li>').join('') + '</ul>');
  h = h.replace(/(^|\n)((?:[ \t]*\d+[.)]\s.+(?:\n|$))+)/g, (_, p, b) => p + '<ol>' + b.trim().split(/\n/).map(l => '<li>' + l.replace(/^\s*\d+[.)]\s/, '') + '</li>').join('') + '</ol>');
  return h.split(/\n{2,}/).map(x => /^<(h4|ul|ol|pre)/.test(x.trim()) ? x : '<p>' + x.replace(/\n/g, '<br>') + '</p>').join('');
}
/* retrieval over the dashboard's own data */
function tokens(q){ const t = new Set(); (q.match(/[A-Za-z][A-Za-z0-9&/.-]+/g) || []).forEach(w => w.length > 1 && t.add(w.toLowerCase())); const cjk = q.replace(/[^一-鿿]/g, ''); for(let i = 0; i < cjk.length - 1; i++) t.add(cjk.slice(i, i + 2)); return [...t]; }
function retrieve(q){
  const tk = tokens(q), evs = allEvents();
  const general = /今天|错过|missed|need to know|最近|本周|这周/.test(q);
  const scored = evs.map(e => { const hay = JSON.stringify([e.title, e.summary, e.facts, e.interpretation, e.so_what, e.companies, e.sector, e.themes, e.category]).toLowerCase(); let s = 0; tk.forEach(t => { if(hay.includes(t)) s += t.length > 3 ? 2 : 1; }); s += e.importance * (general ? 1 : .25); s -= Math.max(0, daysBetween(e.date, S.asOf)) * .05; return {e, s}; }).sort((a, b) => b.s - a.s);
  return scored.slice(0, general ? 8 : 6).map(x => x.e);
}
function contextBlock(q){
  const evs = retrieve(q), inds = findIndicators(q).slice(0, 4).map(id => D.indById[id]), b = latestBriefing();
  return `【看板数据，截至 ${S.asOf}（London）】\n` + (b ? `最近简报：${b.date} ${b.title}；Regime：${b.regime ? b.regime.label : '—'}\n` : '') +
    evs.map(e => `[${e.id}] ${e.date}｜${regionsOf(e).join('/')}｜${e.category}｜核实：${(VER[e.verification] || [0, e.verification])[1]}｜来源：${srcLine(e)}\n标题：${e.title}\nFacts：${e.facts || e.summary}\nInterpretation：${e.interpretation || ''}\nSo What：${e.so_what || ''}`).join('\n\n') +
    (inds.length ? '\n\n【相关指标】\n' + inds.map(i => `${i.code}（${i.en}，${i.zh}）：${i.def_zh} 频率：${i.frequency}。最新：${i.latest ? i.latest.period + ' ' + i.latest.actual + '（预期 ' + i.latest.consensus + '，前值 ' + i.latest.previous + '）' : '未入库'}`).join('\n') : '') +
    '\n\n【未来 7 天日历】\n' + D.calendar.filter(c => c.date >= S.asOf && c.date <= addDays(S.asOf, 7)).map(c => `${c.date} ${c.time} ${c.event}（预期 ${c.consensus}）`).join('\n');
}
function systemPrompt(){
  const style = S.settings.level === 'zh' ? '用中文解释，英文术语只在第一次出现时括号标注。' : S.settings.level === 'en' ? 'Answer mainly in English, with Chinese for key terms in brackets.' : '默认简体中文，但保留常用英文金融术语，格式如：Credit Spread（信用利差）。缩写第一次出现时给出英文全称和中文。';
  return `你是一位面向英国 Corporate Banking（Coverage、ABL、UKSF）从业者的市场情报分析师兼导师。${style}
规则：
- 优先使用下面提供的【看板数据】回答，引用时写出事件 ID 和来源，例如 [e-2026-12-04-nfp · BLS]。
- 明确区分「看板证据」与「我的推理」；不要把相关性写成因果。
- 当前市场问题（价格、利率、最新数据、谁说了什么）如果看板没有，就直说“看板未入库”，不要用模型记忆编造数字、日期或预期。
- 解释概念时：一句话定义 → 在当前语境的含义 → 简单数字例子或传导链（A → B → C）→ 最后一行 “So What：” 说明对企业融资 / 信用分析 / 银行业务的意义。
- 提到重要经济指标时，用一行说明它是什么、为什么重要、多久公布一次。
- 简洁，一般不超过 300 字；用户要求“今天我要知道什么 / 我错过了什么”时按五件事列出：What happened / Why it matters / What to watch。`;
}
async function ask(question){
  if(!convo || convo.busy) return;
  if(!hasKey()){ addMsg('err', '请先在「Settings」页填写 ' + aiName() + ' 的 API Key。'); return; }
  $('#dInput').value = ''; addMsg('user', esc(question));
  const first = convo.messages.length === 0;
  const ctx = contextBlock(question + ' ' + (convo.text || '') + ' ' + (convo.context || ''));
  const content = first && convo.mode === 'sel' ? `我在看板中选中了：「${convo.text}」\n出处：${convo.section || '—'}\n上下文：${convo.context || ''}\n\n${ctx}\n\n我的问题：${question}` : first ? `${ctx}\n\n我的问题：${question}` : question;
  convo.messages.push({role:'user', content});
  const out = addMsg('ai', '<span class="spin"></span>思考中…');
  convo.busy = true; $('#dSend').disabled = true;
  let answer = '';
  try{ answer = await llmStream(systemPrompt(), convo.messages, t => { out.innerHTML = md(t); $('#dBody').scrollTop = $('#dBody').scrollHeight; }); convo.messages.push({role:'assistant', content: answer}); }
  catch(err){ out.className = 'msg err'; out.textContent = '出错了：' + err.message; convo.messages.pop(); convo.busy = false; $('#dSend').disabled = false; return; }
  convo.busy = false; $('#dSend').disabled = false;
  // indicator cards for any indicator that came up in the conversation
  const shown = new Set($$('#dBody .mini-ind .ind').map(x => x.dataset.ind));
  const inds = findIndicators(question + ' ' + answer).filter(id => !shown.has(id)).slice(0, 3);
  if(inds.length){ const box = addMsg('ai', '<div class="tiny muted" style="margin-bottom:4px">这次提到的指标</div>' + inds.map(id => miniInd(D.indById[id])).join('')); box.style.background = 'transparent'; box.style.padding = '0'; }
  linkIndicators(out); glossify(out);
  const note = addMsg('ok', '<span class="spin"></span>正在整理成 Key Term…');
  try{ const e = await summarise(question, answer); const t = upsertTerm(e, {q: e.question_summary || question, raw: question, a: answer, at: new Date().toISOString(), section: convo.section || 'Ask AI', selected: convo.text || ''}); note.innerHTML = `✓ 已计入 My Finance Book：<b>${esc(t.term)}</b>${t.zh ? '（' + esc(t.zh) + '）' : ''}`; }
  catch(err){ note.className = 'msg err'; note.textContent = '整理 Key Term 失败：' + err.message; }
}
/* ---------- LLM layer: Claude (default) or OpenAI ---------- */
const hasKey = () => S.settings.provider === 'openai' ? !!S.settings.key : !!S.settings.ckey;
const aiName = () => S.settings.provider === 'openai' ? 'GPT' : 'Claude';
async function llmStream(system, messages, onDelta){
  if(S.settings.provider === 'openai') return chatStream([{role:'system', content: system}, ...messages], onDelta);
  const res = await fetch('https://api.anthropic.com/v1/messages', {method:'POST', headers: claudeHeaders(), body: JSON.stringify({model: S.settings.cmodel || 'claude-sonnet-5-5', max_tokens: 1800, system, messages, stream: true})});
  if(!res.ok) throw new Error(await apiErr(res));
  const rd = res.body.getReader(), dec = new TextDecoder(); let buf = '', text = '';
  for(;;){ const {done, value} = await rd.read(); if(done) break; buf += dec.decode(value, {stream: true}); const lines = buf.split('\n'); buf = lines.pop();
    for(const line of lines){ if(!line.startsWith('data:')) continue; try{ const d = JSON.parse(line.slice(5)); if(d.type === 'content_block_delta' && d.delta && d.delta.text){ text += d.delta.text; onDelta(text); } else if(d.type === 'error') throw new Error(d.error && d.error.message); }catch(e){ if(e.message && !/JSON/.test(e.message)) throw e; } } }
  return text;
}
function claudeHeaders(){ return {'content-type':'application/json', 'x-api-key': S.settings.ckey, 'anthropic-version':'2023-06-01', 'anthropic-dangerous-direct-browser-access':'true'}; }
async function llmJSON(system, user, maxTokens){
  if(S.settings.provider === 'openai'){
    const r = await fetch(S.settings.base.replace(/\/$/, '') + '/chat/completions', {method:'POST', headers:{'Content-Type':'application/json', 'Authorization':'Bearer ' + S.settings.key},
      body: JSON.stringify({model: S.settings.model, temperature: .2, response_format:{type:'json_object'}, messages:[{role:'system', content: system}, {role:'user', content: user}]})});
    if(!r.ok) throw new Error(await apiErr(r)); return JSON.parse((await r.json()).choices[0].message.content);
  }
  const r = await fetch('https://api.anthropic.com/v1/messages', {method:'POST', headers: claudeHeaders(), body: JSON.stringify({model: S.settings.cmodel || 'claude-sonnet-5-5', max_tokens: maxTokens || 1200, system: system + '\n只输出一个 JSON 对象，不要任何其他文字。', messages:[{role:'user', content: user}]})});
  if(!r.ok) throw new Error(await apiErr(r));
  const t = ((await r.json()).content || []).map(c => c.text || '').join(''); const m = t.match(/\{[\s\S]*\}/); if(!m) throw new Error('模型没有返回 JSON'); return JSON.parse(m[0]);
}
async function chatStream(messages, onDelta){
  const res = await fetch(S.settings.base.replace(/\/$/, '') + '/chat/completions', {method:'POST', headers:{'Content-Type':'application/json', 'Authorization':'Bearer ' + S.settings.key}, body: JSON.stringify({model: S.settings.model, messages, stream: true, temperature: .3})});
  if(!res.ok) throw new Error(await apiErr(res));
  const rd = res.body.getReader(), dec = new TextDecoder(); let buf = '', text = '';
  for(;;){ const {done, value} = await rd.read(); if(done) break; buf += dec.decode(value, {stream: true}); const lines = buf.split('\n'); buf = lines.pop();
    for(const line of lines){ const l = line.trim(); if(!l.startsWith('data:')) continue; const d = l.slice(5).trim(); if(d === '[DONE]') continue; try{ const c = JSON.parse(d).choices?.[0]?.delta?.content; if(c){ text += c; onDelta(text); } }catch(e){} } }
  return text;
}
async function apiErr(res){ let m = res.status + ' ' + res.statusText; try{ const j = await res.json(); if(j.error?.message) m = j.error.message; }catch(e){} if(res.status === 401) m = 'API Key 无效或已过期（401）。请到 Settings 检查。'; if(res.status === 529) m = 'Claude 暂时繁忙（529），稍后再试。'; if(res.status === 429) m = '请求过多或额度不足（429）：' + m; return m; }
async function summarise(question, answer){
  const known = S.book.map(t => t.term).slice(0, 200).join(' | ');
  return llmJSON(`把读者的一次提问整理成"金融词汇本"里的一个 Key Term。只输出 JSON：{"term":英文术语或核心概念（简短）,"full_name":缩写的英文全称或空,"zh":中文名,"category":从 ["Macro","Indicators","Rates & FX","Equities","Credit","Banking & Lending","Structured Finance","Accounting","TMT","AI & Tech","Consumer & Retail","Commodities","Policy","M&A & Capital Markets"] 选一,"definition":1-2句中英混合定义（≤70字）,"example":简短例子或公式（≤60字，可空）,"so_what":对 Corporate Banking 的意义一句话（≤50字）,"question_summary":把这次问题浓缩成一句（≤30字）}。如果与已有词条实质相同，term 必须与已有词条完全一致。已有词条：${known || '（无）'}`,
    `选中/主题：${convo.text || '（自由提问）'}\n提问：${question}\n解答：${answer}`);
}
function upsertTerm(e, qa, indicatorId){
  const now = new Date().toISOString();
  let t = S.book.find(x => x.term.toLowerCase() === String(e.term || '').toLowerCase());
  if(t){ Object.assign(t, {full_name: e.full_name || t.full_name, zh: e.zh || t.zh, definition: e.definition || t.definition, example: e.example || t.example, so_what: e.so_what || t.so_what, updated: now}); if(indicatorId) t.indicator = indicatorId; if(qa) t.qas.unshift(qa); }
  else { t = {id: 't' + Date.now(), term: e.term || (convo && convo.text) || '—', full_name: e.full_name || '', zh: e.zh || '', category: e.category || 'Macro', definition: e.definition || '', example: e.example || '', so_what: e.so_what || '', created: now, updated: now, qas: qa ? [qa] : [], indicator: indicatorId || null}; S.book.unshift(t); }
  save('book'); renderNav(); return t;
}

/* =========================================================================
   Command palette, add-research modal, theme, clock
   ========================================================================= */
let palIdx = 0;
function openPal(){ $('#palOv').classList.add('open'); $('#palIn').value = ''; $('#palIn').focus(); drawPal(); }
function closePal(){ $('#palOv').classList.remove('open'); }
function drawPal(){
  const q = $('#palIn').value.trim();
  const pages = NAV.filter(n => n.id && (!q || (n.en + n.zh).toLowerCase().includes(q.toLowerCase()))).map(n => ({type:'Page', title:n.en + ' · ' + n.zh, href:'#/' + n.id}));
  const res = (q ? searchAll(q, 25) : []).concat(pages).slice(0, 30);
  if(q) res.push({type:'Ask AI', title:'问 GPT：' + q, ask:q});
  palIdx = Math.min(palIdx, res.length - 1);
  $('#palRes').innerHTML = res.map((r, i) => `<div class="it ${i === palIdx ? 'on' : ''}" data-i="${i}"><span class="ty">${esc(r.type)}</span><div><div>${esc(r.title)}</div>${r.sub ? `<div class="small muted">${esc(r.sub)}</div>` : ''}</div></div>`).join('') || '<div class="muted" style="padding:14px">没有结果</div>';
  const go = r => { closePal(); if(r.ask) openDrawer({mode:'free', preset:r.ask}); else if(r.type === 'Indicator'){ location.hash = r.href; } else location.hash = r.href; };
  $$('#palRes .it').forEach(el => el.onclick = () => go(res[+el.dataset.i]));
  $('#palIn').onkeydown = e => { if(e.key === 'ArrowDown'){ palIdx = Math.min(palIdx + 1, res.length - 1); drawPal(); e.preventDefault(); } else if(e.key === 'ArrowUp'){ palIdx = Math.max(palIdx - 1, 0); drawPal(); e.preventDefault(); } else if(e.key === 'Enter' && res[palIdx]) go(res[palIdx]); else if(e.key === 'Escape') closePal(); };
}
$('#palIn').oninput = () => { palIdx = 0; drawPal(); };
$('#openPal').onclick = openPal;
$('#palOv').onclick = e => { if(e.target.id === 'palOv') closePal(); };
document.addEventListener('keydown', e => {
  if((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k'){ e.preventDefault(); openPal(); }
  else if(e.key === '/' && !e.target.closest('input,textarea,select')){ e.preventDefault(); openDrawer({mode:'free'}); }
  else if(e.key === 'Escape'){ closeDrawer(); hideIndPop(); closePal(); $('#modalOv').classList.remove('open'); }
});

function openAddResearch(){
  $('#modal').className = 'modal';
  const cats = ['Macro', 'Rates', 'FX', 'Equities', 'Commodities', 'Credit', 'Primary Market', 'Policy', 'AI / Tech', 'Consumer'];
  $('#modal').innerHTML = `<h3>添加研究</h3><div class="small muted">记录你自己的观察或读到的新闻，会出现在 News Feed（标注“我的研究”），只存在本机浏览器。</div>
    <label>标题</label><input class="inp" id="nT"><div class="grid g2" style="gap:10px"><div><label>事件日期</label><input type="date" class="inp" id="nD" value="${S.asOf}"></div><div><label>类别</label><select class="inp" id="nC">${cats.map(c => `<option>${c}</option>`).join('')}</select></div></div>
    <div class="grid g2" style="gap:10px"><div><label>行业 Sector</label><select class="inp" id="nS"><option value="">（宏观 / 不属于具体行业）</option>${SECTORS.map(x => `<option value="${x[0]}">${x[0]} · ${x[1]}</option>`).join('')}</select></div><div><label>公司（逗号分隔）</label><input class="inp" id="nCo"></div></div>
    <label>Facts（事实，附数字和日期）</label><textarea class="inp" id="nF" rows="3"></textarea><label>Interpretation / 我的看法</label><textarea class="inp" id="nI" rows="2"></textarea>
    <div class="grid g2" style="gap:10px"><div><label>来源名称</label><input class="inp" id="nSrc"></div><div><label>链接</label><input class="inp" id="nU" placeholder="https://"></div></div>
    <div style="display:flex;gap:10px;margin-top:16px;justify-content:flex-end"><button class="btn" id="nX">取消</button><button class="btn pri" id="nOK">保存</button></div>`;
  $('#modalOv').classList.add('open'); $('#nT').focus();
  $('#nX').onclick = () => $('#modalOv').classList.remove('open');
  $('#nOK').onclick = () => { const t = $('#nT').value.trim(); if(!t){ toast('请填写标题'); return; }
    S.notes.unshift({id:'n' + Date.now(), date: $('#nD').value || S.asOf, published: $('#nD').value || S.asOf, title: t, category: $('#nC').value, sector: $('#nS').value || 'Macro', sectors: $('#nS').value ? [$('#nS').value] : [], companies: $('#nCo').value.split(/[,，]/).map(x => x.trim()).filter(Boolean),
      summary: $('#nF').value.trim().slice(0, 140), facts: $('#nF').value.trim(), interpretation: $('#nI').value.trim(), url: $('#nU').value.trim(), sources:[{name: $('#nSrc').value.trim() || 'My research', url: $('#nU').value.trim()}], verification:'mine', themes:[], indicators:[]});
    save('notes'); $('#modalOv').classList.remove('open'); renderNav(); render(); toast('已添加到 News Feed'); };
}
$('#modalOv').onclick = e => { if(e.target.id === 'modalOv') $('#modalOv').classList.remove('open'); };

function setTheme(t){ S.settings.theme = t; document.documentElement.dataset.theme = t; save('settings'); }
$('#themeBtn').onclick = () => setTheme(S.settings.theme === 'dark' ? 'light' : 'dark');
function applyProfile(){ const n = S.settings.name || 'K'; $('#wsAv').textContent = n.slice(0, 1).toUpperCase(); $('#avatar').textContent = n.slice(0, 1).toUpperCase(); $('#wsName').textContent = n.length > 2 ? n + "'s workspace" : 'My workspace'; }
function tickClock(){ $('#clock').textContent = londonTime() + ' London'; }

/* =========================================================================
   Render loop + boot
   ========================================================================= */
async function render(){
  const {page} = route(); const pg = PAGES[page] || PAGES.home;
  $('#crumb').textContent = pg.crumb; renderNav(); hideIndPop(); hideFab();
  const v = $('#view'); v.innerHTML = pg.render(); bindHead();
  if(pg.after) await pg.after();
  if(page !== 'briefing') linkIndicators(v, '.card,.ncard,.story,section,.regime');
  if(page !== 'briefing') glossify(v, '.card,.ncard,.story,section,.regime,.fv,.icard,.tc');
  translateVisible();
}
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
(async function boot(){
  applyProfile(); tickClock(); setInterval(tickClock, 30000);
  $('#view').innerHTML = '<div class="muted" style="padding:40px"><span class="spin"></span>载入数据…</div>';
  await loadData();
  if(location.protocol === 'file:' && !D.events.length) $('#view').innerHTML = '<div class="empty">直接双击打开 index.html 时浏览器会阻止读取 data/ 文件。请部署到 GitHub Pages，或在本文件夹运行 <code>python3 -m http.server</code> 后打开 http://localhost:8000</div>';
  else await render();
  LS.set('md.lastVisit', new Date().toISOString());
  const last = D.market.generated ? new Date(D.market.generated) : null;
  if(!last || (Date.now() - last) > 30 * 3600e3){ $('#schedDot').classList.add('amber'); $('#schedTxt').textContent = '数据未按时更新 · 09:30 / 15:30 London'; }
})();
