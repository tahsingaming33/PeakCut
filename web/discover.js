/* Discover add-on: Streamers, Campaigns and Schedule pages, plus trending, famous streamers and campaigns on Home.
   It plugs into the app in index.html (go, drawShell, drawOverview, fromPath) without changing it, and talks to
   studio/discover.py through /api/x/... */
(() => {
"use strict";
const MINE = ["streamers", "campaigns", "schedule"];
ROUTES.streamers = "streamers"; ROUTES.campaigns = "campaigns"; ROUTES.schedule = "schedule";

const X = {keep: {}, live: {}, famous: null, camps: null, my: null, sched: null, search: null, q: "", cat: "gta", lang: "EN",
  stab: "find", fam: "all", ctab: "find", csort: "popular", cq: "", setup: null, draft: null, calMode: "week",
  calAt: Date.now(), plat: "all", feat: null, busy: {}};
const PL = {
  youtube: ["YouTube", "#FF0000"], instagram: ["Instagram", "#E1306C"], tiktok: ["TikTok", "#111"], x: ["X", "#111"],
  facebook: ["Facebook", "#1877F2"], twitch: ["Twitch", "#9146FF"], kick: ["Kick", "#53FC18"]};
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const LANGS = {EN: "English", ES: "Spanish", PT: "Portuguese", FR: "French", DE: "German", RU: "Russian", JA: "Japanese",
  KO: "Korean", AR: "Arabic", HI: "Hindi", "": "Any language"};
const money = n => n >= 1e6 ? "$" + (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : n >= 1e3 ? "$" + (n / 1e3).toFixed(1).replace(/\.0$/, "") + "K" : "$" + Math.round(n);
const plats = a => (a || []).map(k => PL[k]?.[0] || k).join(" · ");

/* ------------------------------------------------------------ styles */
document.head.insertAdjacentHTML("beforeend", `<style id="xcss">
.xv{display:flex;flex-direction:column;gap:22px;padding-bottom:40px}
.xsec h2{font-size:19px;margin:0;display:flex;align-items:center;gap:8px}.xsec h2 .dotlive{width:8px;height:8px;border-radius:50%;background:var(--live)}
.xhead{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;flex-wrap:wrap}
.xbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.xin{height:40px;border:1px solid var(--line-2);border-radius:var(--r);padding:0 12px;font:inherit;background:#fff;color:var(--text);min-width:0}
.xin.search{flex:1;min-width:220px;max-width:460px}
.xseg{display:inline-flex;gap:3px;background:var(--muted);border-radius:11px;padding:3px}
.xseg button{border:0;background:transparent;padding:7px 13px;border-radius:8px;font:inherit;font-weight:600;color:var(--dim);cursor:pointer;display:inline-flex;gap:6px;align-items:center}
.xseg button.on{background:var(--brand);color:var(--brand-ink)}
.xseg button svg{width:15px;height:15px}
.feat{display:grid;grid-template-columns:minmax(0,1.9fr) minmax(0,1fr);gap:14px}
.fbig{background:var(--frame);border-radius:var(--r-lg);overflow:hidden;color:#fff;display:flex;flex-direction:column}
.fbig .pv{position:relative;aspect-ratio:16/9;background:#000 center/cover no-repeat}
.fbig .pv iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.fbig{align-self:start}.fbig .fbar{display:flex;align-items:center;gap:12px;padding:14px 16px;flex:none;min-height:74px;height:auto}
.xbar select.xin{width:auto!important;flex:none}
.fbig .fbar img{width:46px;height:46px;border-radius:50%;flex:none;border:2px solid #fff}
.fbig .fbar b{font-size:17px;display:block}.fbig .fbar .m{font-size:13px;color:var(--frame-dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fbig .fbar .grow{flex:1;min-width:0}
.lbadge{background:var(--live);color:#fff;font-size:11px;font-weight:700;padding:2px 7px;border-radius:5px;letter-spacing:.03em}
.fside{display:grid;grid-template-columns:1fr 1fr;gap:10px;align-content:start}
.mini{cursor:pointer;text-align:left;border:0;background:none;padding:0;font:inherit;color:var(--text)}
.mini .th{position:relative;aspect-ratio:16/9;border-radius:10px;background:#ddd center/cover;overflow:hidden}
.mini .th .lbadge{position:absolute;left:6px;top:6px}
.mini .th .vw{position:absolute;right:6px;bottom:6px;background:rgba(0,0,0,.7);color:#fff;font-size:11px;font-weight:600;padding:1px 6px;border-radius:5px}
.mini b{display:block;font-size:13px;margin-top:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mini.on .th{outline:3px solid var(--brand)}
.sgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:14px}
.scard{border:1px solid var(--line);border-radius:var(--r);overflow:hidden;background:#fff;display:flex;flex-direction:column}
.scard .th{position:relative;aspect-ratio:16/9;background:#ddd center/cover;cursor:pointer}
.scard .th .lbadge{position:absolute;left:10px;top:10px}
.scard .th .vw{position:absolute;left:58px;top:10px;background:rgba(0,0,0,.65);color:#fff;font-size:11px;font-weight:600;padding:2px 7px;border-radius:5px}
.scard .th .who{position:absolute;left:10px;right:10px;bottom:8px;display:flex;gap:8px;align-items:center;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.8)}
.scard .th .who img{width:32px;height:32px;border-radius:50%;border:2px solid #fff}
.scard .th .who b{display:block;font-size:14px}.scard .th .who span{font-size:12px;opacity:.9}
.scard .th::after{content:"";position:absolute;inset:40% 0 0;background:linear-gradient(transparent,rgba(0,0,0,.65))}
.scard .th .who{z-index:1}
.scard .bd{padding:10px 12px 12px;display:flex;flex-direction:column;gap:9px;flex:1}
.scard .tt{font-size:13px;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.btn.full{width:100%}.btn.live{background:var(--brand);border-color:var(--brand);color:var(--brand-ink)}
.btn.dark{background:var(--brand-ink);border-color:var(--brand-ink);color:#fff}
.rdot2{width:8px;height:8px;border-radius:50%;background:var(--live)}
.fgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:14px}
.fcard{border:1px solid var(--line);border-radius:var(--r);overflow:hidden;background:#fff;display:flex;flex-direction:column}
.fcard .bn{height:84px;background:var(--brand-soft) center/cover}
.fcard .av{width:58px;height:58px;border-radius:50%;border:3px solid #fff;margin:-30px 0 0 14px;background:#eee;object-fit:cover}
.fcard .bd{padding:6px 14px 14px;display:flex;flex-direction:column;gap:3px;flex:1}
.fcard b{font-size:16px}.fcard .m{font-size:13px;color:var(--dim)}.fcard .m .on{color:var(--live);font-weight:600}
.fcard .btn{margin-top:10px}
.ccard{border:1px solid var(--line);border-radius:var(--r);overflow:hidden;background:#fff;display:flex;flex-direction:column}
.ccard .th{position:relative;aspect-ratio:16/9;background:var(--muted) center/cover}
.ccard .rate{position:absolute;left:10px;bottom:10px;background:var(--brand);color:var(--brand-ink);font-weight:700;font-size:13px;padding:4px 9px;border-radius:7px}
.ccard .bd{padding:12px 14px 14px;display:flex;flex-direction:column;gap:8px;flex:1}
.ccard .br{font-size:13px;color:var(--dim);display:flex;align-items:center;gap:6px}
.ccard .br img{width:18px;height:18px;border-radius:50%}
.ccard h3{font-size:16px;margin:0;line-height:1.3}
.prog{height:5px;border-radius:5px;background:var(--muted);overflow:hidden}.prog i{display:block;height:100%;background:var(--brand)}
.ccard .nums{display:flex;justify-content:space-between;gap:8px;font-size:12.5px;color:var(--dim)}.ccard .nums b{color:var(--text)}
.ccard .acts{display:flex;gap:8px;margin-top:auto;padding-top:4px}.ccard .acts .btn{height:36px;padding:0 10px;font-size:13px;min-width:0}
.ccard .acts .btn:last-child{flex:1}.ccard .acts .btn span{overflow:hidden;text-overflow:ellipsis}
.hscroll{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(270px,290px);gap:14px;overflow-x:auto;padding-bottom:8px;scroll-snap-type:x mandatory}
.hscroll>*{scroll-snap-align:start}.crow h2{font-size:19px;margin:0}
.ccard .new{position:absolute;left:10px;top:10px;background:#fff;color:var(--brand-deep);font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px}
.ws{display:flex;flex-direction:column;gap:16px;margin:0}
.wshead{display:flex;gap:14px;align-items:center;flex-wrap:wrap}.wshead img{width:150px;aspect-ratio:16/9;object-fit:cover;border-radius:10px;background:var(--muted)}
.wsgrid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);gap:22px}.wsgrid h3{margin:0 0 8px;font-size:15px}
.wsgrid>div{display:flex;flex-direction:column;gap:10px}
.chips2{display:flex;flex-direction:column;gap:8px}
.schip{display:flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:10px;padding:6px 8px}
.schip img{width:30px;height:30px;border-radius:50%;object-fit:cover}.schip b{flex:1;min-width:0}
.jlist{display:flex;flex-direction:column;gap:6px;margin-top:4px}
.jrow{display:flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:10px;padding:7px 10px}
.jrow .jt{flex:1;min-width:0;display:flex;flex-direction:column}.jrow .jt b{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@media (max-width:900px){.wsgrid{grid-template-columns:1fr}}
.cdgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px}
.cdf{display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--dim);font-weight:600}
#xdlg{max-width:560px}
.kit{display:flex;flex-direction:column;gap:14px}
.kitpaste{display:flex;flex-direction:column;gap:8px}.kitpaste textarea{height:auto;padding:10px 12px;line-height:1.5}
.kitgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px}
.kitbox{border:1px solid var(--line);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:6px;min-width:0}
.kitbox h3{margin:0 0 4px;font-size:14px;display:flex;align-items:center;gap:6px}.kitbox h3 svg{width:16px;height:16px}
.kitbox h3 .n{background:var(--muted);border-radius:999px;padding:0 8px;font-size:12px;color:var(--dim)}
.kitrow{display:flex;align-items:center;gap:8px;min-width:0}.kitrow .kt{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13px}
.kthumb{width:36px;height:36px;border-radius:6px;object-fit:contain;background:var(--muted)}
.kico{width:36px;height:36px;border-radius:6px;background:var(--muted);display:grid;place-items:center}.kico svg{width:16px;height:16px}
.xin.sm2{height:32px;padding:0 8px;font-size:13px}
.cgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:16px}
.steps5{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
.steps5 span{display:inline-flex;align-items:center;gap:8px;background:var(--muted);border-radius:999px;padding:6px 14px 6px 6px;font-weight:600;font-size:13.5px;color:var(--dim)}
.steps5 i{width:24px;height:24px;border-radius:50%;background:#fff;display:grid;place-items:center;font-style:normal;font-size:12px}
.steps5 span.on{background:var(--brand-soft);color:var(--brand-ink)}.steps5 span.on i{background:var(--brand);color:var(--brand-ink)}
.steps5 span.done i{background:var(--good);color:#fff}
.setup{display:grid;grid-template-columns:300px minmax(0,1fr);gap:28px;align-items:start}
.phone{position:sticky;top:80px;aspect-ratio:9/16;border-radius:22px;background:#151012 center/cover;overflow:hidden;color:#fff;border:6px solid var(--frame)}
.phone .lg{position:absolute;width:54px;height:54px;object-fit:contain}
.phone .lg.tl{left:12px;top:14px}.phone .lg.tr{right:12px;top:14px}.phone .lg.bl{left:12px;bottom:14px}.phone .lg.br{right:12px;bottom:14px}
.phone .big{position:absolute;left:0;right:0;top:30%;text-align:center;font-family:'Archivo Black';font-size:22px;padding:0 14px;text-transform:uppercase}
.phone .big em{color:#FFFF00;font-style:normal}
.phone .small{position:absolute;left:0;right:0;top:calc(30% + 40px);text-align:center;font-family:Poppins;font-weight:800;font-size:13px;padding:0 14px}
.phone .cap{position:absolute;left:0;right:0;bottom:28%;text-align:center;font-family:'Archivo Black';font-size:20px}
.phone .cap em{color:#FFFF00;font-style:normal}
.ssec{display:flex;gap:16px;padding:18px 0;border-bottom:1px solid var(--line)}
.ssec .n{flex:none;width:28px;height:28px;border-radius:50%;background:var(--muted);display:grid;place-items:center;font-weight:700;font-size:13px}
.ssec .n.ok{background:var(--good);color:#fff}
.ssec .c{flex:1;min-width:0;display:flex;flex-direction:column;gap:10px}
.ssec h3{margin:0;font-size:16px}.ssec .hint{font-size:13px;color:var(--dim);margin:-6px 0 0}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.chips button{border:1px solid var(--line-2);background:#fff;border-radius:999px;padding:5px 11px;font:inherit;font-size:13px;font-weight:600;cursor:pointer;color:var(--dim)}
.chips button.on{background:var(--brand);border-color:var(--brand);color:var(--brand-ink)}
.lgbox{width:64px;height:64px;border:1px dashed var(--line-2);border-radius:10px;display:grid;place-items:center;color:var(--faint);overflow:hidden;background:var(--muted)}
.lgbox img{width:100%;height:100%;object-fit:contain}
.desc{white-space:pre-wrap;font-size:14px;line-height:1.5;color:var(--text);max-height:220px;overflow:auto;background:var(--muted);border-radius:10px;padding:12px}
.savebar2{position:sticky;bottom:0;background:#fff;border-top:1px solid var(--line);padding:12px 0;display:flex;gap:10px;justify-content:flex-end;z-index:2}
.mycamp{display:flex;gap:14px;align-items:center;border:1px solid var(--line);border-radius:var(--r);padding:12px;background:#fff}
.mycamp img{width:120px;aspect-ratio:16/9;object-fit:cover;border-radius:8px;background:var(--muted);flex:none}
.mycamp .grow{flex:1;min-width:0}.mycamp h3{margin:0 0 4px;font-size:15px}
.mycamp .chk{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
.cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));border:1px solid var(--line);border-radius:var(--r);overflow:hidden;background:#fff}
.cal .dh{padding:10px;font-size:13px;font-weight:600;color:var(--dim);border-bottom:1px solid var(--line);background:var(--muted);text-align:center}
.cal .dh.today{color:var(--brand-deep)}
.cal .dc{min-height:340px;border-right:1px solid var(--line);padding:6px;display:flex;flex-direction:column;gap:6px}
.cal .dc:nth-child(7n){border-right:0}.cal .dc.drop{background:var(--brand-soft)}.cal .dc.today{background:#FFFBF7}
.cal.month .dc{min-height:110px;border-bottom:1px solid var(--line)}
.cal .dn{font-size:12px;font-weight:600;color:var(--faint)}.cal .dn.today{color:var(--brand-deep)}
.pc{display:flex;gap:6px;align-items:center;border:1px solid var(--line);border-left:3px solid var(--brand);border-radius:8px;padding:5px;background:#fff;cursor:grab;font-size:12px;text-align:left;font:inherit;width:100%}
.pc img{width:28px;height:50px;object-fit:cover;border-radius:4px;background:var(--muted);flex:none}
.pc .t{min-width:0;flex:1}.pc .t b{display:block;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pc .t span{font-size:11px;color:var(--dim)}
.pc.posted{border-left-color:var(--good)}.pc.failed{border-left-color:var(--bad)}.pc.posting{border-left-color:#E0A000}
.pdot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:4px;vertical-align:middle}
.xempty{border:1px dashed var(--line-2);border-radius:var(--r);padding:56px 20px;text-align:center;color:var(--dim);display:flex;flex-direction:column;align-items:center;gap:8px}
.xempty img{width:56px;height:56px}.xempty b{color:var(--text);font-size:16px}
.sugg{display:flex;align-items:center;gap:8px}.sugg .nav-item{flex:1;min-width:0}
.sugg .addx{flex:none;width:26px;height:26px;border-radius:7px;border:1px solid var(--frame-line);background:transparent;color:var(--frame-text);cursor:pointer;display:grid;place-items:center;margin-right:6px}
.sugg .addx svg{width:14px;height:14px}
.hint2{font-size:12px;color:var(--frame-dim);padding:0 12px 6px;line-height:1.4}
#xdlg{border:0;border-radius:var(--r-lg);padding:0;max-width:460px;width:calc(100% - 32px)}
#xdlg::backdrop{background:rgba(20,12,8,.45)}
#xdlg .in{padding:22px;display:flex;flex-direction:column;gap:12px}
#xdlg h3{margin:0;font-size:17px}
@media (max-width:900px){.feat,.setup{grid-template-columns:1fr}.phone{position:relative;top:0;max-width:260px;margin:0 auto}.cal{grid-template-columns:1fr}.cal .dh{display:none}.cal .dc{min-height:0;border-right:0;border-bottom:1px solid var(--line)}}
</style>`);
document.body.insertAdjacentHTML("beforeend", `<input type="file" id="xkitfile" multiple hidden><dialog id="xdlg"></dialog><input type="file" id="xlogo" accept="image/png,image/jpeg,image/webp" hidden>`);

/* ------------------------------------------------------------ data */
// outside pictures come through PeakCut itself (/api/x/img), which keeps the page's "own files only" rule
const im = u => u && /^https:\/\//.test(u) ? "/api/x/img?u=" + encodeURIComponent(u) : (u || "");
const prox = rows => (rows || []).map(r => ({...r, thumb: im(r.thumb), avatar: im(r.avatar), banner: im(r.banner)}));
async function load(what, force) {
  try {
    if (what === "live") { const cat = arguments[2] || X.cat, lang = arguments[3] ?? X.lang, k = cat + ":" + lang;
      if (!X.live[k] || force) X.live[k] = prox((await api(`/api/x/live?cat=${cat}&lang=${lang}`)).streams); }
    if (what === "famous" && (!X.famous || force)) X.famous = prox((await api("/api/x/famous")).streamers);
    if (what === "camps" && (!X.camps || force)) { const r = await api("/api/x/campaigns"); X.camps = prox(r.campaigns); X.campsAt = r.updated || Date.now() / 1000; }
    if (what === "my") X.my = prox((await api("/api/x/my-campaigns")).campaigns);
    if (what === "sched") X.sched = await api("/api/x/schedule");
  } catch (e) { X.err = e.message; }
}
const liveNow = () => X.live[X.cat + ":" + X.lang] || [];
const savedC = login => S.creators.find(c => Object.values(c.channels || {}).some(u => new RegExp(`twitch\\.tv/${login}/?$`, "i").test(u)));

/* ------------------------------------------------------------ routing */
const _fromPath = fromPath;
window.fromPath = function (path) {
  const m = path.match(/^\/app\/campaigns\/([\w-]+)\/?$/);
  if (m) return ["campaigns", "setup:" + m[1]];
  return _fromPath(path);
};
const _pathFor = pathFor;
window.pathFor = function (v, tab) { return v === "campaigns" && X.ctab === "setup" && X.setup ? `/app/campaigns/${X.setup}` : _pathFor(v, tab); };
const _go = go;
window.go = function (v, tab, fromHistory) {
  if (!MINE.includes(v)) return _go(v, tab, fromHistory);
  S.view = v; S.ctab = "clips";
  if (v === "campaigns") { if (tab && tab.startsWith("setup:")) { X.ctab = "setup"; X.setup = tab.slice(6); X.draft = null; } else if (tab === "find" || tab === "mine") X.ctab = tab; else if (X.ctab === "setup" || !["find", "mine"].includes(X.ctab)) X.ctab = "find"; }
  const url = v === "campaigns" && X.ctab === "setup" ? `/app/campaigns/${X.setup}` : "/app/" + v;
  if (!fromHistory && location.pathname !== url) history.pushState({v, tab}, "", url);
  try { localStorage.setItem("view", v); } catch {}
  $("#app").classList.remove("open");
  if (window._gaStop) { window._gaStop(); window._gaStop = null; }
  $("#heroSlot").innerHTML = "";
  $("#view").innerHTML = `<div class="xv" id="xview"></div>`;
  $("#main").scrollTo(0, 0);
  render(); drawMine();
  boot(v);
};
async function boot(v) {
  if (v === "streamers") { await Promise.all([load("live"), load("famous")]); }
  if (v === "campaigns") { await Promise.all([load("camps"), load("my")]); }
  if (v === "schedule") { await load("sched"); }
  if (S.view === v) drawMine();
}
function drawMine() {
  const box = $("#xview"); if (!box) return;
  if (S.view === "streamers") box.innerHTML = pageStreamers();
  if (S.view === "campaigns") box.innerHTML = X.ctab === "setup" ? pageSetup() : pageCampaigns();
  if (S.view === "schedule") box.innerHTML = pageSchedule();
}

/* ------------------------------------------------------------ shell: nav, titles */
const _drawShell = drawShell;
let wasMine = false;
window.drawShell = function () {
  if (wasMine && !MINE.includes(S.view)) ["#actions", "#title", "#subtitle", "#tpic", "#utabs"].forEach(q => { const el = $(q); if (el) cache.delete(el); });
  wasMine = MINE.includes(S.view);
  _drawShell();
  const nav = $("#nav"); if (!nav) return;
  const lib = nav.querySelector('[data-v="library"]');
  const items = [["streamers", "radio", "Streamers"], ["campaigns", "money", "Campaigns"], ["schedule", "clock", "Schedule"]];
  let after = lib;
  for (const [v, icon, label] of items) {
    let b = nav.querySelector(`[data-xnav="${v}"]`);
    if (!b) { b = document.createElement("button"); b.className = "nav-item"; b.dataset.act = "go"; b.dataset.v = v; b.dataset.xnav = v; b.title = label;
      b.innerHTML = `${ic(icon)}<span class="label">${label}</span>`; after?.after(b); }
    b.classList.toggle("on", S.view === v); after = b;
  }
  if (MINE.includes(S.view)) nav.querySelectorAll(".nav-item.on:not([data-xnav])").forEach(n => n.classList.remove("on"));
  const h4 = [...nav.querySelectorAll("h4 span")].find(s => /Creators|Your streamers/.test(s.textContent));
  if (h4) h4.textContent = "Your streamers";
  const nc = nav.querySelector('[data-act="newcreator"] .label'); if (nc) nc.textContent = "New streamer";
  // no streamers yet: suggest who is live right now
  let sg = nav.querySelector("#xsugg");
  if (!S.creators.length) {
    const top = (X.live["gta:EN"] || X.live["gaming:EN"] || []).slice(0, 5);
    const html = `<div class="hint2">Popular streamers: tap a name to watch, + to add</div>` + top.map(s => `<div class="sugg"><button class="nav-item" data-x="watch" data-login="${esc(s.login)}" title="${esc(s.name)}"><img class="avatar" src="${esc(s.avatar)}" alt=""><span class="label">${esc(s.name)}</span><span class="sb-tag"><i></i>Live</span></button><button class="addx" data-x="save" data-login="${esc(s.login)}" data-name="${esc(s.name)}" title="Add ${esc(s.name)}">${ic("plus")}</button></div>`).join("");
    if (!sg) { sg = document.createElement("div"); sg.id = "xsugg"; h4?.parentElement?.after(sg); }
    if (sg.dataset.h !== html) { sg.dataset.h = html; sg.innerHTML = html; }
  } else sg?.remove();
  // titles and buttons for the new pages
  const T = {streamers: ["Streamers", "Clipped live, 24/7."], campaigns: ["Campaigns", "Brands pay you per view."], schedule: ["Schedule", "When your clips go out."]}[S.view];
  if (T) {
    $("#title").innerHTML = `<span>${T[0]}</span>`; $("#subtitle").textContent = T[1];
    $("#actions").innerHTML = S.view === "streamers" ? seg("stab", [["find", "Find streamers"], ["mine", "My streamers"]], X.stab)
      : S.view === "campaigns" && X.ctab !== "setup" ? seg("ctab", [["find", "Find campaigns"], ["mine", `My campaigns${X.my?.length ? " · " + X.my.length : ""}`]], X.ctab) : "";
    $("#tpic").innerHTML = ""; $("#utabs").innerHTML = "";
  }
  if (S.view === "overview" || S.view === "library") {
    const a = $("#actions"), n = working().length;
    const html = (n ? `<button class="btn danger" data-x="stopall" title="Stop every video being clipped. Clips already made are kept.">${ic("stop")}Stop all clipping (${n})</button>` : "")
      + `<button class="btn" data-xconnect data-act="go" data-v="settings" data-tab="apps">${ic("plug")}Connect apps</button>`;
    if (a && a.dataset.xh !== html) { a.dataset.xh = html; a.innerHTML = html; }
  } else { const a = $("#actions"); if (a) delete a.dataset.xh; }
};
const seg = (key, items, val) => `<div class="xseg">${items.map(([k, l]) => `<button data-x="seg" data-k="${key}" data-val="${esc(k)}" class="${val === k ? "on" : ""}">${esc(l)}</button>`).join("")}</div>`;

/* ------------------------------------------------------------ pieces */
const viewers = n => fmtK(n) + " watching";
function featured(list, big) {
  const f = list.find(s => s.login === X.feat) || list[0];
  if (!f) return `<div class="xempty"><b>Nobody is live right now</b>Try another language or "Everything".</div>`;
  const side = list.filter(s => s !== f).slice(0, 6);
  const player = big ? `<iframe src="https://player.twitch.tv/?channel=${encodeURIComponent(f.login)}&parent=${location.hostname}&muted=true&autoplay=true" allowfullscreen></iframe>` : "";
  return `<div class="feat"><div class="fbig"><div class="pv" style="background-image:url('${esc(f.thumb)}')">${player}</div>
    <div class="fbar"><img src="${esc(f.avatar)}" alt=""><div class="grow"><b>${esc(f.name)}</b><div class="m"><span class="lbadge">LIVE</span> ${viewers(f.viewers)} · ${esc(f.game)} · ${esc(f.title)}</div></div>
    ${liveBtn(f)}</div></div>
    <div class="fside">${side.map(s => `<button class="mini" data-x="feat" data-login="${esc(s.login)}"><div class="th" style="background-image:url('${esc(s.thumb)}')"><span class="lbadge">LIVE</span><span class="vw">${fmtK(s.viewers)}</span></div><b>${esc(s.name)}</b></button>`).join("")}</div></div>`;
}
function liveBtn(s, full) {
  const c = savedC(s.login), rec = c && (c.live_job);
  if (rec) return `<button class="btn ${full ? "full" : ""}" data-act="go" data-v="c:${esc(c.id)}"><span class="rdot2"></span>Recording · open</button>`;
  return `<button class="btn live ${full ? "full" : ""}" data-x="clip" data-login="${esc(s.login)}" data-name="${esc(s.name)}" ${X.busy[s.login] ? "disabled" : ""}><span class="rdot2"></span>${X.busy[s.login] ? "Starting…" : "Start clipping live"}</button>`;
}
function saveBtn(s) {
  const c = savedC(s.login);
  return c ? `<button class="btn full" data-act="go" data-v="c:${esc(c.id)}">${ic("check")}Saved · open</button>`
           : `<button class="btn dark full" data-x="save" data-login="${esc(s.login)}" data-name="${esc(s.name)}">${ic("plus")}Save streamer</button>`;
}
const streamCard = s => `<div class="scard"><div class="th" data-x="feat" data-login="${esc(s.login)}" style="background-image:url('${esc(s.thumb)}')"><span class="lbadge">LIVE</span><span class="vw">${viewers(s.viewers)}</span>
  <div class="who"><img src="${esc(s.avatar)}" alt=""><div><b>${esc(s.name)}</b><span>${esc(s.game)}</span></div></div></div>
  <div class="bd"><div class="tt" title="${esc(s.title)}">${esc(s.title)}</div>${liveBtn(s, true)}</div></div>`;
const famCard = s => `<div class="fcard"><div class="bn" style="${s.banner ? `background-image:url('${esc(s.banner)}')` : ""}"></div><img class="av" src="${esc(s.avatar)}" alt="">
  <div class="bd"><b>${esc(s.name)}</b><span class="m">${fmtK(s.followers)} followers · ${s.live ? `<span class="on">Live</span>` : "Offline"}</span>
  ${s.live ? liveBtn(s, true) : ""}${saveBtn(s)}</div></div>`;
function campCard(c) {
  const mine = (X.my || []).some(m => m.id === c.id);
  return `<div class="ccard"><div class="th" style="background-image:url('${esc(c.thumb)}')">${c.new ? `<span class="new">● New</span>` : ""}<span class="rate">${esc(c.pool ? c.rate.replace(/ pool$/, "") + " prize pool" : c.rate + " per 1K views")}</span></div>
  <div class="bd"><div class="br">${c.avatar ? `<img src="${esc(c.avatar)}" alt="">` : ""}${esc(c.brand)}${c.verified ? ` ${ic("check")}` : ""}</div><h3>${esc(c.title)}</h3>
  <div class="prog"><i style="width:${Math.min(100, c.budget_total ? c.budget_spent / c.budget_total * 100 : 0)}%"></i></div>
  <div class="nums"><span><b>${money(c.budget_left)}</b> left of ${money(c.budget_total)}</span><span>${esc(plats(c.platforms))}</span></div>
  <div class="acts"><a class="btn" href="${esc(c.url)}" target="_blank" rel="noopener">${c.apply ? "Apply" : "Open"} ${ic("upright")}</a>
  ${mine ? `<button class="btn" data-act="go" data-v="campaigns" data-tab="setup:${esc(c.id)}">${ic("check")}Set it up</button>` : `<button class="btn live" data-x="addcamp" data-id="${esc(c.id)}">${ic("plus")}<span>Add to my campaigns</span></button>`}</div></div></div>`;
}

/* ------------------------------------------------------------ Home */
const _drawOverview = drawOverview;
window.drawOverview = function () {
  _drawOverview();
  const ov = $("#ov"); if (!ov) return;
  let h = $("#xhome");
  if (!h) { h = document.createElement("div"); h.id = "xhome"; h.className = "xv"; h.style.marginBottom = "22px"; ov.prepend(h); }
  const html = homeHtml();
  if (h.dataset.h !== html) { h.dataset.h = html; h.innerHTML = html; }
};
function homeHtml() {
  const live = X.live["gta:EN"] || [], fam = (X.famous || []).slice(0, 5), camps = (X.camps || []).slice(0, 4);
  return `${live.length ? `<section class="xsec"><div class="xhead"><h2><i class="dotlive"></i>Trending live now</h2><button class="btn" data-act="go" data-v="streamers">All live streams ${ic("arrowr")}</button></div>${featured(live, false)}</section>` : ""}
  ${fam.length ? `<section class="xsec"><div class="xhead"><h2>Famous streamers</h2><button class="btn" data-x="findany">${ic("eye")}Find any streamer</button></div><div class="fgrid">${fam.map(famCard).join("")}</div></section>` : ""}
  ${camps.length ? `<section class="xsec"><div class="xhead"><h2>Campaigns paying now</h2><button class="btn" data-act="go" data-v="campaigns">All ${X.camps.length} campaigns ${ic("arrowr")}</button></div><div class="cgrid">${camps.map(campCard).join("")}</div></section>` : ""}`;
}
async function homeLoad() {
  await Promise.all([load("live", true, "gta", "EN"), load("famous"), load("camps"), load("my")]);
  if (S.view === "overview") drawOverview();
  drawShell();
}

/* ------------------------------------------------------------ Streamers page */
function pageStreamers() {
  if (X.stab === "mine") {
    return `<section class="xsec"><div class="xhead"><h2>My streamers</h2><button class="btn primary" data-act="newcreator">${ic("plus")}New streamer</button></div>
    ${S.creators.length ? `<div class="fgrid">${S.creators.map(c => `<div class="fcard"><div class="bn"></div><img class="av" src="${esc(avatarUrl(c))}" alt="" onerror="this.style.visibility='hidden'">
      <div class="bd"><b>${esc(c.name)}</b><span class="m">${c.live_job ? `<span class="on">Recording</span>` : liveOn(c).length ? `<span class="on">Live</span>` : "Offline"}${c.auto_watch ? " · auto-record on" : ""}</span>
      <button class="btn full" data-act="go" data-v="c:${esc(c.id)}">Open workspace</button></div></div>`).join("")}</div>`
      : `<div class="xempty"><img src="/brand/favicon.svg" alt=""><b>No streamers saved yet</b>Find one under Find streamers and press Save streamer.</div>`}</section>`;
  }
  const list = liveNow();
  const search = X.q ? `<section class="xsec"><div class="xhead"><h2>Results for "${esc(X.q)}"</h2><button class="btn" data-x="clearq">${ic("x")}Clear</button></div>
    ${X.search === null ? `<p class="help">Searching…</p>` : X.search.length ? `<div class="fgrid">${X.search.map(famCard).join("")}</div>` : `<p class="help">No Twitch channel found by that name.</p>`}</section>` : "";
  const groups = {all: "All", celebs: "Streamer celebs", chatting: "Just chatting", gaming: "Gaming"};
  const fam = (X.famous || []).filter(s => X.fam === "all" || s.group === X.fam);
  return `<div class="xbar"><input class="xin search" id="xq" placeholder="Search any streamer: Kai Cenat, IShowSpeed, Marlon…" value="${esc(X.q)}">
    <span style="flex:1"></span>${seg("cat", [["gta", "GTA VI"], ["gaming", "Gaming"], ["all", "Everything"]], X.cat)}
    <select class="xin" id="xlang">${Object.entries(LANGS).map(([k, l]) => `<option value="${k}" ${X.lang === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
  ${search}
  <section class="xsec"><div class="xhead"><h2><i class="dotlive"></i>Trending live now</h2>${list.length ? `<span class="sub">${list.length} live</span>` : ""}</div>
    ${X.live[X.cat + ":" + X.lang] ? featured(list, true) : `<p class="help">Loading live streams…</p>`}</section>
  ${list.length > 7 ? `<section class="xsec"><div class="xhead"><h2>All live streams</h2></div><div class="sgrid">${list.map(streamCard).join("")}</div></section>` : ""}
  <section class="xsec"><div class="xhead"><h2>Famous streamers</h2>${seg("fam", Object.entries(groups), X.fam)}</div>
    ${X.famous ? `<div class="fgrid">${fam.map(famCard).join("")}</div>` : `<p class="help">Loading…</p>`}</section>`;
}

/* ------------------------------------------------------------ Campaigns page */
function stepsBar(cur) {
  const n = ["Pick", "Add to streamer", "Set it up", "Make clips", "Post"];
  return `<div class="steps5">${n.map((l, i) => `<span class="${i + 1 === cur ? "on" : i + 1 < cur ? "done" : ""}"><i>${i + 1 < cur ? "✓" : i + 1}</i>${l}${i + 1 === cur ? ` <small style="color:var(--brand-deep)">Next</small>` : ""}</span>`).join("")}</div>`;
}
function pageCampaigns() {
  if (X.err && !X.camps) return `<div class="xempty"><b>Campaigns could not load</b>${esc(X.err)}<button class="btn" data-x="retrycamps">Try again</button></div>`;
  if (X.ctab === "mine") {
    const my = X.my || [];
    return `${my.length ? `<div class="xhead"><h2 style="font-size:19px;margin:0">My campaigns</h2>${upd()}</div>` + my.map(myCard).join("")
    : `${stepsBar(1)}<div class="xempty"><img src="/brand/favicon.svg" alt=""><b>No campaigns yet</b>Pick one under Find campaigns and press Add to my campaigns.<button class="btn primary" data-x="seg" data-k="ctab" data-val="find">Find campaigns</button></div>`}`;
  }
  let list = (X.camps || []).filter(c => !X.cq || (c.title + " " + c.brand + " " + c.category).toLowerCase().includes(X.cq.toLowerCase()));
  const sorts = {popular: (a, b) => b.clippers - a.clippers, pay: (a, b) => (b.pool ? 0 : b.rate_num) - (a.pool ? 0 : a.rate_num) || b.budget_left - a.budget_left,
    budget: (a, b) => b.budget_left - a.budget_left, new: (a, b) => b.launched - a.launched, gta: (a, b) => /gta/i.test(b.title + b.description) - /gta/i.test(a.title + a.description) || b.clippers - a.clippers};
  list = [...list].sort(sorts[X.csort] || sorts.popular);
  const all = X.camps || [], sum = l => money(l.reduce((a, c) => a + c.budget_left, 0));
  const row = (title, sub, l) => l.length ? `<section class="xsec crow"><div class="xhead"><div><h2>${title}</h2><span class="sub">${sub}</span></div></div><div class="hscroll">${l.slice(0, 14).map(campCard).join("")}</div></section>` : "";
  const byClippers = (a, b) => b.clippers - a.clippers;
  const sections = X.cq || X.csort !== "popular" ? "" :
    row("GTA 6 campaigns", `${all.filter(c => c.gta).length} live campaigns, ${sum(all.filter(c => c.gta))} left`, all.filter(c => c.gta).sort((a, b) => b.budget_left - a.budget_left)) +
    row("New this week", "Launched in the last few days: fewer clippers so far", all.filter(c => c.new).sort((a, b) => b.launched - a.launched)) +
    row("Streamer clipping", "Clip live streams and streamers", all.filter(c => /stream|twitch|kick|gaming/i.test(c.category) && !c.gta).sort(byClippers)) +
    row("Beginner friendly", "No application needed, paid per view", all.filter(c => !c.apply && !c.pool && c.budget_left > 200).sort((a, b) => b.rate_num - a.rate_num)) +
    row("Biggest prize pools", "Top clips share the pool", all.filter(c => c.pool).sort((a, b) => b.budget_left - a.budget_left));
  return `${stepsBar(1)}
  <div class="xbar"><input class="xin search" id="xcq" placeholder="Search campaigns or brands" value="${esc(X.cq)}">
    <select class="xin" id="xcsort">${Object.entries({popular: "Most popular", gta: "GTA 6 first", pay: "Highest pay per 1K", budget: "Most budget left", new: "Newest"}).map(([k, l]) => `<option value="${k}" ${X.csort === k ? "selected" : ""}>${l}</option>`).join("")}</select>
    <span style="flex:1"></span>${upd()}</div>
  ${X.camps ? `${sections}<section class="xsec"><div class="xhead"><h2>${X.cq ? `Results for "${esc(X.cq)}"` : "All campaigns"}</h2><span class="sub">${list.length} live · paid per 1K views on Content Rewards</span></div><div class="cgrid">${list.map(campCard).join("")}</div></section>` : `<p class="help">Loading campaigns…</p>`}`;
}
const upd = () => `<span class="sub">${X.campsAt ? "Updated " + ago(X.campsAt) : ""} · refreshes by itself</span><button class="btn sm" data-x="refreshcamps">${ic("up")}Refresh</button>`;
function myCard(c) {
  const st = c.stats || {clips: 0, posted: 0, waiting: 0, views: 0}, ids = streamersOf(c), cr = S.creators.find(x => x.id === ids[0]);
  const names = ids.map(id => (S.creators.find(x => x.id === id) || {}).name).filter(Boolean).join(", ");
  const setup = !!(c.logo || c.hashtags || c.small_text || c.brief);
  const steps = [["Pick", true], ["Add to streamer", !!cr], ["Set it up", setup], ["Make clips", st.clips > 0], ["Post", st.posted > 0]];
  const next = steps.findIndex(x => !x[1]);
  const act = !cr || !setup ? `<button class="btn primary" data-act="go" data-v="campaigns" data-tab="setup:${esc(c.id)}">${ic("sliders")}${!cr ? "Add to a streamer" : "Set it up"}</button>`
    : !st.clips ? `<button class="btn primary" data-act="go" data-v="campaigns" data-tab="setup:${esc(c.id)}">${ic("scissors")}Make clips</button>`
    : !st.posted && !st.waiting ? `<button class="btn primary" data-act="go" data-v="c:${esc(cr.id)}">${ic("send")}Post the clips</button>`
    : `<button class="btn" data-act="go" data-v="schedule">${ic("clock")}See schedule</button>`;
  return `<div class="mycamp" style="align-items:flex-start"><img src="${esc(c.thumb)}" alt=""><div class="grow">
    <h3>${esc(c.title)}</h3><span class="sub">${esc(c.brand)} · ${esc(c.pool ? c.rate : c.rate + " per 1K views")} · ${money(c.budget_left)} left of ${money(c.budget_total)}${c.listed === false ? ` · <b style="color:var(--bad)">no longer listed</b>` : ""}</span>
    <div class="steps5" style="justify-content:flex-start;margin:10px 0 8px">${steps.map(([l, ok], i) => `<span class="${ok ? "done" : i === next ? "on" : ""}"><i>${ok ? "✓" : i + 1}</i>${l}</span>`).join("")}</div>
    <div class="chk"><span class="pill">${names ? "Streamers: " + esc(names) : "No streamer yet"}</span><span class="pill ${st.clips ? "ok" : ""}">${st.clips} clips made</span><span class="pill ${st.posted ? "ok" : ""}">${st.posted} posted</span>${st.waiting ? `<span class="pill warn">${st.waiting} waiting</span>` : ""}<span class="pill">${fmtK(st.views)} views</span><span class="pill ${c.autopost ? "ok" : ""}">Auto-post ${c.autopost ? "on" : "off"}</span></div></div>
    <div style="display:flex;flex-direction:column;gap:8px;align-items:stretch">${act}
      <a class="btn" href="${esc(c.url)}" target="_blank" rel="noopener">Submit on Content Rewards ${ic("upright")}</a>
      <div class="row" style="gap:6px"><button class="btn sm" data-act="go" data-v="campaigns" data-tab="setup:${esc(c.id)}">${ic("cog")}Open workspace</button><button class="btn sm" data-x="rmcamp" data-id="${esc(c.id)}" title="Remove">${ic("trash")}</button></div></div></div>`;
}
/* ------------------------------------------------------------ Campaign setup */
const streamersOf = c => (c.creators && c.creators.length ? c.creators : c.creator ? [c.creator] : []).filter(id => S.creators.some(x => x.id === id));
function draft() {
  const c = (X.my || []).find(x => x.id === X.setup);
  if (c && (!X.draft || X.draft.id !== c.id)) { X.draft = JSON.parse(JSON.stringify(c)); X.draft.creators = streamersOf(c); if (X.draft.brief == null) X.draft.brief = c.description || ""; }
  if (c && X.draft && X.draft.id === c.id) X.draft.kit = c.kit || X.draft.kit;
  return X.draft;
}
function pageSetup() {
  if (!X.my) return `<p class="help">Loading…</p>`;
  const c = draft();
  if (!c) return `<div class="xempty"><b>This campaign isn't in My campaigns</b><button class="btn primary" data-act="go" data-v="campaigns">Back to campaigns</button></div>`;
  const who = c.creators || [], st = c.stats || {};
  const step = !who.length ? 2 : !(c.logo || c.hashtags || c.small_text || c.brief) ? 3 : !st.clips ? 4 : 5;
  const accs = S.accounts || [];
  const hrs = [6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0];
  const h12 = h => h === 0 ? "12am" : h < 12 ? h + "am" : h === 12 ? "12pm" : (h - 12) + "pm";
  const cr = S.creators.find(x => x.id === who[0]);
  const pay = c.payout || {};
  const recent = S.jobs.filter(j => who.includes(j.creator)).sort((a, b) => b.created - a.created).slice(0, 6);
  const jobRow = j => { const n = j.clips.filter(k => k.status === "done").length, busy = ["queued", "running", "live"].includes(j.status);
    return `<div class="jrow"><span class="jt"><b>${esc(j.title || j.source?.name || "Video")}</b><span class="sub">${esc((S.creators.find(x => x.id === j.creator) || {}).name || "")} · ${busy ? esc(j.stage || j.status) : n + " clip" + (n === 1 ? "" : "s")}${j.kind === "live" ? " · live" : ""}</span></span>
      ${busy ? `<span class="pill warn">${j.status === "live" ? "Recording" : j.stop_asked ? "Stopping…" : esc((j.stage || "Working").split(" (")[0]) + " " + Math.round((j.progress || 0) * 100) + "%"}</span>${j.status !== "live" && !j.stop_asked ? `<button class="btn sm danger" data-x="stopjob" data-j="${esc(j.id)}">${ic("stop")}Stop</button>` : ""}` : `<span class="pill ${n ? "ok" : ""}">${n ? (j.stage === "Stopped by you" ? "Stopped · " : "") + n + " clips" : j.stage === "Stopped by you" ? "Stopped" : "No clips"}</span>`}
      <button class="btn sm" data-act="go" data-v="c:${esc(j.creator)}">Open</button></div>`; };
  const work = `<div class="card ws"><div class="wshead"><img src="${esc(c.thumb)}" alt=""><div style="flex:1;min-width:0"><h2 style="margin:0">${esc(c.title)}</h2>
      <div class="row" style="margin-top:6px">${pay.rate ? `<span class="pill">$${pay.rate} per 1K views</span>` : `<span class="pill">${esc(c.pool ? c.rate : c.rate + " per 1K views")}</span>`}${pay.min ? `<span class="pill">Min payout $${pay.min}</span>` : ""}${pay.max ? `<span class="pill">Max payout $${pay.max}</span>` : ""}<span class="pill">${money(c.budget_left)} left</span><span class="pill">${esc(plats(c.platforms))}</span></div></div>
      <a class="btn" href="${esc(c.url)}" target="_blank" rel="noopener">Submit on Content Rewards ${ic("upright")}</a></div>
    <div class="wsgrid"><div><h3>Streamers in this campaign</h3>
      ${who.length ? `<div class="chips2">${who.map(id => { const x = S.creators.find(y => y.id === id); if (!x) return "";
        const rec = !!x.live_job, on = !rec && liveOn(x).length;
        return `<div class="schip"><img src="${esc(avatarUrl(x))}" alt="" onerror="this.style.visibility='hidden'"><b>${esc(x.name)}</b>${rec ? `<span class="pill warn">Recording</span><button class="btn sm" data-act="go" data-v="c:${esc(x.id)}">Open</button>` : on ? `<span class="pill bad">Live</span><button class="btn sm live" data-x="golive" data-c="${esc(x.id)}">Clip live now</button>` : `<span class="pill">Offline</span>`}<button class="btn sm icon ghost" data-x="rmstreamer" data-c="${esc(x.id)}" aria-label="Take ${esc(x.name)} off this campaign">${ic("x")}</button></div>`; }).join("")}</div>` : `<p class="help">No streamer yet. Add the streamer(s) this campaign is about.</p>`}
      <div class="row"><select class="xin" id="xaddst"><option value="">Add a streamer…</option>${S.creators.filter(x => !who.includes(x.id)).map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("")}</select>
        <button class="btn" data-act="go" data-v="streamers">${ic("plus")}Find a new streamer</button></div>
      <label class="ck"><input type="checkbox" data-f="auto_record" ${c.auto_record ? "checked" : ""}> Record and clip by itself whenever one of them goes live</label></div>
    <div><h3>Clip a video</h3><p class="hint" style="margin:0 0 8px">Not live? Paste a video of the streamer (YouTube, Twitch or Kick). The AI picks moments that fit the brief, then this campaign's layout, logo, text and hashtags are used.</p>
      <div class="row"><input class="xin" id="xcurl" style="flex:1;min-width:200px" placeholder="https://www.twitch.tv/videos/…" value="${esc(X.keep.xcurl || "")}">
        ${who.length > 1 ? `<select class="xin" id="xcwho">${who.map(id => `<option value="${esc(id)}">${esc((S.creators.find(x => x.id === id) || {}).name || id)}</option>`).join("")}</select>` : ""}
        <button class="btn primary" data-x="cliplink" ${who.length ? "" : "disabled"}>${ic("scissors")}Make clips</button></div>
      ${!who.length ? `<p class="help">Add a streamer first.</p>` : ""}
      ${recent.length ? `<div class="jlist">${working(who).length > 1 ? `<button class="btn sm danger" style="align-self:flex-end" data-x="stopall" data-c="${esc(who.join(","))}">${ic("stop")}Stop all ${working(who).length} for this campaign</button>` : ""}${recent.map(jobRow).join("")}</div>` : ""}</div></div></div>`;
  return `<div class="xbar"><button class="btn" data-act="go" data-v="campaigns" data-tab="mine">${ic("arrowr").replace("<svg", '<svg style="transform:rotate(180deg)"')}My campaigns</button><span class="sub" style="flex:1">${esc(c.title)}</span></div>
  ${stepsBar(step)}
  ${work}
  ${kitHtml(c, who)}
  <div class="setup"><div><div class="phone" style="${c.thumb ? `background-image:linear-gradient(rgba(0,0,0,.45),rgba(0,0,0,.45)),url('${esc(c.thumb)}')` : ""}">
      ${c.logo ? `<img class="lg ${esc(c.logo_pos)}" src="/api/x/logo/${esc(c.logo)}" alt="">` : ""}
      <div class="big">Wait for <em>it</em></div>${c.small_text ? `<div class="small">${esc(c.small_text)}</div>` : ""}<div class="cap">THE <em>CRAZIEST</em> MOMENT</div></div>
      <p class="help" style="text-align:center">How a clip looks</p></div>
    <div>
      <div class="ssec"><span class="n ${c.brief ? "ok" : ""}">1</span><div class="c"><h3>The brief</h3><p class="hint">What the brand wants and what doesn't qualify. The AI follows it when picking moments, live and from pasted videos. Paste the full brief from the campaign page on Content Rewards.</p>
        <textarea class="xin" data-f="brief" rows="9" style="height:auto;padding:10px 12px;line-height:1.5" placeholder="What qualifies… What doesn't qualify…">${esc(c.brief || "")}</textarea>
        <div class="row"><a class="btn sm" href="${esc(c.url)}" target="_blank" rel="noopener">Open the brief on Content Rewards ${ic("upright")}</a></div></div></div>
      <div class="ssec"><span class="n ${who.length ? "ok" : ""}">2</span><div class="c"><h3>Streamers</h3><p class="hint">${who.length ? `Clips of ${who.map(id => esc((S.creators.find(x => x.id === id) || {}).name || id)).join(", ")} follow this campaign. Change them in the box at the top.` : "Add streamers in the box at the top."}</p></div></div>
      <div class="ssec"><span class="n ${c.logo ? "ok" : ""}">3</span><div class="c"><h3>Logo</h3><p class="hint">Shown on every clip.</p>
        <div class="row"><span class="lgbox">${c.logo ? `<img src="/api/x/logo/${esc(c.logo)}" alt="">` : ic("plus")}</span><button class="btn live" data-x="uplogo">${ic("up")}${c.logo ? "Change logo" : "Upload logo"}</button>
        ${seg("logopos", [["tl", "Top left"], ["tr", "Top right"], ["bl", "Bottom left"], ["br", "Bottom right"]], c.logo_pos)}</div></div></div>
      <div class="ssec"><span class="n ${c.hashtags ? "ok" : ""}">4</span><div class="c"><h3>Hashtags</h3><p class="hint">Added to every post.</p>
        <input class="xin" data-f="hashtags" placeholder="#brand #ad" value="${esc(c.hashtags)}"></div></div>
      <div class="ssec"><span class="n ${c.small_text ? "ok" : ""}">5</span><div class="c"><h3>Small text</h3><p class="hint">Optional. A line under the big text on every clip, like the tag the brand asks for.</p>
        <input class="xin" data-f="small_text" maxlength="80" placeholder="@brand · link in bio" value="${esc(c.small_text)}"></div></div>
      <div class="ssec"><span class="n ${c.autopost ? "ok" : ""}">6</span><div class="c"><h3>Auto-post</h3><p class="hint">As soon as a clip is ready, it is queued for your accounts at the next chosen hour.</p>
        <label class="ck"><input type="checkbox" data-f="autopost" ${c.autopost ? "checked" : ""}> ${c.autopost ? "On" : "Off"}</label>
        ${accs.length ? `<div class="row">${accs.map(a => `<label class="ck"><input type="checkbox" data-acc value="${esc(a.id)}" ${c.accounts.includes(a.id) ? "checked" : ""}>${esc(a.label || a.platform)} · ${esc(a.name)}</label>`).join("")}</div>`
          : `<button class="btn" data-act="go" data-v="settings" data-tab="apps">${ic("plug")}Connect an account first</button>`}
        <div class="row"><span>Only clips scoring at least</span><input class="xin" type="number" min="0" max="100" style="width:80px" data-f="min_score" value="${esc(c.min_score)}"></div>
        <div><b style="font-size:13px">Days</b><div class="chips">${DAYS.map((d, i) => `<button data-x="day" data-i="${i}" class="${c.days.includes(i) ? "on" : ""}">${d}</button>`).join("")}</div></div>
        <div><b style="font-size:13px">Posting hours</b><div class="chips">${hrs.map(h => `<button data-x="hour" data-i="${h}" class="${c.hours.includes(h) ? "on" : ""}">${h12(h)}</button>`).join("")}</div></div></div></div>
      <div class="ssec"><span class="n">7</span><div class="c"><h3>Clip settings</h3><p class="hint">Caption style, clip length, layout and how many clips: in the streamer's own Setup.</p>
        ${who.length ? `<div class="row">${who.map(id => { const x = S.creators.find(y => y.id === id); return x ? `<button class="btn" data-act="go" data-v="c:${esc(x.id)}" data-tab="setup">${ic("cog")}${esc(x.name)}'s setup and framing</button>` : ""; }).join("")}</div>` : `<p class="help">Add a streamer first.</p>`}</div></div>
      <div class="savebar2"><button class="btn" data-x="rmcamp" data-id="${esc(c.id)}">${ic("trash")}Remove</button><button class="btn primary" data-x="savesetup">${ic("check")}Save setup</button></div>
    </div></div>`;
}
const KIND_IC = {image: "eye", video: "film", audio: "play", doc: "receipt", archive: "folder", other: "folder", link: "link"};
function kitHtml(c, who) {
  const k = c.kit || {}, assets = k.assets || [], vids = k.videos || [], chans = k.channels || [], links = k.links || [], notes = k.notes || [];
  const jobFor = u => S.jobs.find(j => j.source?.url === u);
  const whoSel = id => who.length > 1 ? `<select class="xin sm2" id="${id}">${who.map(x => `<option value="${esc(x)}">${esc((S.creators.find(y => y.id === x) || {}).name || x)}</option>`).join("")}</select>` : "";
  const known = u => { const m = u.match(/twitch\.tv\/([A-Za-z0-9_]+)\/?$/); return m ? m[1].toLowerCase() : ""; };
  return `<div class="card kit"><div class="xhead" style="margin:0"><div><h2 style="margin:0">Campaign kit</h2><span class="sub">Everything the client gave: brief, assets, links and the videos to clip. The clipping AI follows it.</span></div>
      <div class="row"><button class="btn" data-x="kitfiles">${ic("up")}Upload files</button></div></div>
    <div class="kitpaste"><textarea class="xin" id="xkit" rows="4" placeholder="Paste everything from the campaign page on Content Rewards: the brief, rules, requirements and links. PeakCut sorts it into the sections below.">${esc(X.keep.xkit || "")}</textarea>
      <div class="row"><button class="btn primary" data-x="kitread">${ic("bolt")}Read and sort it</button><input class="xin" id="xkitlink" style="flex:1;min-width:200px" placeholder="…or add one link (Drive folder, reference, video)" value="${esc(X.keep.xkitlink || "")}"><button class="btn" data-x="kitlink">${ic("plus")}Add link</button></div></div>
    <div class="kitgrid">
      <div class="kitbox"><h3>${ic("film")}Videos to clip <span class="n">${vids.length}</span></h3>
        ${vids.length ? vids.map((v, i) => { const j = jobFor(v.url), n = j ? j.clips.filter(x => x.status === "done").length : 0;
          return `<div class="kitrow"><a class="lnk kt" href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.url.replace(/^https?:\/\/(www\.)?/, ""))}</a>
          ${j ? `<span class="pill ${["queued", "running"].includes(j.status) ? "warn" : "ok"}">${["queued", "running"].includes(j.status) ? "Clipping" : n + " clips"}</span>` : `${whoSel("xkw" + i)}<button class="btn sm live" data-x="kitclip" data-u="${esc(v.url)}" data-i="${i}" ${who.length ? "" : "disabled"}>${ic("scissors")}Make clips</button>`}
          <button class="btn sm icon ghost" data-x="kitrm" data-k="videos" data-id="${esc(v.url)}" aria-label="Remove">${ic("x")}</button></div>`; }).join("") : `<p class="help">Video links the client wants clipped show up here.</p>`}</div>
      <div class="kitbox"><h3>${ic("folder")}Assets <span class="n">${assets.length}</span></h3>
        ${assets.length ? assets.map(a => `<div class="kitrow">${a.kind === "image" && a.file ? `<img class="kthumb" src="/api/x/kit/${esc(c.id)}/${esc(a.id)}" alt="">` : `<span class="kico">${ic(KIND_IC[a.kind] || "folder")}</span>`}
          ${a.url ? `<a class="lnk kt" href="${esc(a.url)}" target="_blank" rel="noopener">${esc(a.name)}</a>` : `<a class="lnk kt" href="/api/x/kit/${esc(c.id)}/${esc(a.id)}?download=1">${esc(a.name)}</a><span class="sub">${fmtSize(a.size || 0)}</span>`}
          ${a.kind === "image" && a.file ? `<button class="btn sm" data-x="kitlogo" data-id="${esc(a.id)}">Use as logo</button>` : ""}
          ${a.kind === "video" && a.file ? `<button class="btn sm live" data-x="kitvclip" data-id="${esc(a.id)}" ${who.length ? "" : "disabled"}>${ic("scissors")}Make clips</button>` : ""}
          <button class="btn sm icon ghost" data-x="kitrm" data-k="assets" data-id="${esc(a.id)}" aria-label="Remove">${ic("x")}</button></div>`).join("") : `<p class="help">Logos, overlays, footage, music and documents. Upload files, or paste their Drive or Dropbox links.</p>`}</div>
      <div class="kitbox"><h3>${ic("users")}Streamer channels <span class="n">${chans.length}</span></h3>
        ${chans.length ? chans.map(ch => { const l = known(ch.url), saved = l && savedC(l), inC = saved && who.includes(saved.id);
          return `<div class="kitrow"><a class="lnk kt" href="${esc(ch.url)}" target="_blank" rel="noopener">${esc(ch.url.replace(/^https?:\/\/(www\.)?/, ""))}</a>
          ${inC ? `<span class="pill ok">In this campaign</span>` : l ? `<button class="btn sm" data-x="kitstreamer" data-l="${esc(l)}">${ic("plus")}Add to campaign</button>` : `<span class="sub">Add it under Streamers</span>`}
          <button class="btn sm icon ghost" data-x="kitrm" data-k="channels" data-id="${esc(ch.url)}" aria-label="Remove">${ic("x")}</button></div>`; }).join("") : `<p class="help">Channels named in the brief appear here, ready to add.</p>`}</div>
      <div class="kitbox"><h3>${ic("link")}Reference links <span class="n">${links.length}</span></h3>
        ${links.length ? links.map(l => `<div class="kitrow"><a class="lnk kt" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.url.replace(/^https?:\/\/(www\.)?/, ""))}</a><button class="btn sm icon ghost" data-x="kitrm" data-k="links" data-id="${esc(l.url)}" aria-label="Remove">${ic("x")}</button></div>`).join("") : `<p class="help">Guides, example clips and other pages.</p>`}</div>
    </div>
    <div class="kitgrid">
      <div class="kitbox"><h3>${ic("warn")}Requirements the AI and you must follow</h3>
        ${notes.length ? notes.map(n => `<div class="kitrow"><span class="kt">${esc(n)}</span><button class="btn sm icon ghost" data-x="kitrm" data-k="notes" data-id="${esc(n)}" aria-label="Remove">${ic("x")}</button></div>`).join("") : `<p class="help">Found from the brief (paid-partnership label, #ad, overlays…).</p>`}</div>
      <div class="kitbox"><h3>${ic("send")}Added to every post</h3><p class="help" style="margin:0 0 6px">Mentions and words the client asks for, after the description and hashtags.</p>
        <input class="xin" data-f="post_add" placeholder="@brand #ad" value="${esc(c.post_add || "")}"><span class="sub">Hashtags: ${esc(c.hashtags || "none yet")} (edit below)</span></div>
    </div></div>`;
}
function readSetup() {
  const c = X.draft; if (!c) return;
  $$("#xview [data-f]").forEach(i => { const k = i.dataset.f; c[k] = i.type === "checkbox" ? i.checked : i.type === "number" ? Number(i.value) : i.value; });
  c.accounts = $$("#xview [data-acc]:checked").map(i => i.value);
}

/* ------------------------------------------------------------ Schedule page */
const dayStart = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d; };
const monday = t => { const d = dayStart(t); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; };
const sameDay = (a, b) => a.toDateString() === b.toDateString();
const hm = t => new Date(t * 1000).toLocaleTimeString([], {hour: "numeric", minute: "2-digit"});
function postCard(p) {
  const t = p.status === "posted" ? p.posted_at : p.due_at;
  const col = PL[p.platform]?.[1] || "#999";
  return `<button class="pc ${esc(p.status)}" draggable="${p.status === "scheduled"}" data-x="post" data-id="${esc(p.id)}" title="${esc(p.title)}">
    ${p.cover ? `<img src="${esc(p.cover)}" alt="" loading="lazy">` : ""}<span class="t"><b>${esc(p.title)}</b><span><i class="pdot" style="background:${col}"></i>${hm(t)} · ${esc(p.status === "scheduled" ? "waiting" : p.status)}</span></span></button>`;
}
function pageSchedule() {
  if (!S.accounts.length) return `<div class="xempty"><img src="/brand/favicon.svg" alt=""><b>Connect an account to start scheduling</b>Connect YouTube, Instagram or TikTok, then plan your clips here.<button class="btn primary" data-act="go" data-v="settings" data-tab="apps">${ic("plug")}Connect accounts</button></div>`;
  if (!X.sched) return `<p class="help">Loading…</p>`;
  const posts = X.sched.posts.filter(p => X.plat === "all" || p.platform === X.plat);
  const at = new Date(X.calAt), month = X.calMode === "month";
  const start = month ? monday(new Date(at.getFullYear(), at.getMonth(), 1)) : monday(at);
  const n = month ? 42 : 7, today = new Date();
  const days = Array.from({length: n}, (_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return d; });
  const label = month ? at.toLocaleDateString([], {month: "long", year: "numeric"})
    : `${days[0].toLocaleDateString([], {month: "long", day: "numeric"})} – ${days[6].toLocaleDateString([], {month: days[6].getMonth() === days[0].getMonth() ? undefined : "long", day: "numeric"})}`;
  const of = d => posts.filter(p => sameDay(new Date((p.status === "posted" ? p.posted_at : p.due_at) * 1000), d)).sort((a, b) => (a.posted_at || a.due_at) - (b.posted_at || b.due_at));
  const waiting = X.sched.posts.filter(p => p.status === "scheduled").length;
  return `<div class="xbar">${seg("cal", [["week", "Week"], ["month", "Month"]], X.calMode)}
    <button class="btn" data-x="calmove" data-d="-1" aria-label="Back">${ic("arrowr").replace("<svg", '<svg style="transform:rotate(180deg)"')}</button><button class="btn" data-x="caltoday">Today</button><button class="btn" data-x="calmove" data-d="1" aria-label="Next">${ic("arrowr")}</button>
    <b style="font-size:18px;flex:1;text-align:center">${esc(label)}</b>
    <select class="xin" id="xplat">${Object.entries({all: "All platforms", youtube: "YouTube", instagram: "Instagram", tiktok: "TikTok"}).map(([k, l]) => `<option value="${k}" ${X.plat === k ? "selected" : ""}>${l}</option>`).join("")}</select>
    <button class="btn ${X.sched.paused ? "primary" : ""}" data-x="pause">${ic(X.sched.paused ? "play" : "pause")}${X.sched.paused ? "Resume" : "Pause"}</button></div>
  <p class="help" style="margin:-8px 0 0">${waiting} waiting to post${X.sched.paused ? " · posting is paused" : ""}. Drag a waiting clip to another day, or click it to post now or pick a time.</p>
  <div class="cal ${month ? "month" : ""}">${(month ? DAYS : days.map(d => d.toLocaleDateString([], {weekday: "short", day: "numeric"}))).map((l, i) => `<div class="dh ${!month && sameDay(days[i], today) ? "today" : ""}">${esc(l)}</div>`).join("")}
    ${days.map(d => { const list = of(d), show = month ? list.slice(0, 3) : list;
      return `<div class="dc ${sameDay(d, today) ? "today" : ""}" data-day="${d.getTime()}" style="${month && d.getMonth() !== at.getMonth() ? "opacity:.45" : ""}">${month ? `<span class="dn ${sameDay(d, today) ? "today" : ""}">${d.getDate()}</span>` : ""}
      ${show.map(postCard).join("")}${month && list.length > 3 ? `<span class="sub">+${list.length - 3} more</span>` : ""}</div>`; }).join("")}</div>`;
}
function postDialog(p) {
  const t = p.status === "posted" ? p.posted_at : p.due_at;
  const local = new Date(t * 1000 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const d = $("#xdlg");
  d.innerHTML = `<div class="in"><h3>${esc(p.title)}</h3>
    ${p.cover ? `<img src="${esc(p.cover)}" alt="" style="width:120px;border-radius:10px;align-self:center">` : ""}
    <div class="row"><span class="pill">${esc(PL[p.platform]?.[0] || p.platform)} · ${esc(p.account_name)}</span><span class="pill ${p.status === "posted" ? "ok" : p.status === "failed" ? "bad" : "warn"}">${esc(p.status === "scheduled" ? "Waiting" : p.status)}</span>${p.creator_name ? `<span class="pill">${esc(p.creator_name)}</span>` : ""}</div>
    ${p.error ? `<div class="err">${esc(p.error)}</div>` : ""}
    ${p.status === "scheduled" ? `<label class="sub">Post at <input class="xin" type="datetime-local" id="xwhen" value="${local}" style="width:100%"></label>` : `<span class="sub">${p.status === "posted" ? "Posted" : "Due"} ${esc(when(t))}</span>`}
    <div class="row" style="justify-content:flex-end">
      ${p.url ? `<a class="btn" href="${esc(p.url)}" target="_blank" rel="noopener">Open post ${ic("upright")}</a>` : ""}
      ${p.status === "scheduled" ? `<button class="btn" data-x="pcancel" data-id="${esc(p.id)}">Cancel post</button><button class="btn" data-x="pmove" data-id="${esc(p.id)}">Save time</button><button class="btn primary" data-x="pnow" data-id="${esc(p.id)}">${ic("send")}Post now</button>` : ""}
      ${p.status === "failed" ? `<button class="btn primary" data-x="pretry" data-id="${esc(p.id)}">Retry</button>` : ""}
      <button class="btn" data-x="xclose">Close</button></div></div>`;
  d.showModal();
}

/* ------------------------------------------------------------ stop clipping */
const _jobHtml = jobHtml;
window.jobHtml = function (j) {
  const html = _jobHtml(j);
  if (j.kind === "live" || !["queued", "running"].includes(j.status)) return html;
  const btn = j.stop_asked ? `<button class="btn sm" disabled>Stopping…</button>`
    : `<button class="btn sm danger" data-x="stopjob" data-j="${esc(j.id)}" title="Stop clipping this video. Clips already made are kept.">${ic("stop")}Stop clipping</button>`;
  return html.replace('<div class="row" style="flex-wrap:nowrap;gap:4px">', '<div class="row" style="flex-wrap:nowrap;gap:4px">' + btn);
};
const working = (ids) => S.jobs.filter(j => ["queued", "running"].includes(j.status) && j.kind !== "live" && (!ids || ids.includes(j.creator)));

/* ------------------------------------------------------------ "Make clips" options: how many, how long, which part */
const hms = t => { t = Math.max(0, Math.round(t)); const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s2 = t % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s2).padStart(2, "0")}` : `${m}:${String(s2).padStart(2, "0")}`; };
function parseT(v) {      // "1:02:03", "62:03", "3723" or "1h2m3s" -> seconds; "" -> null
  v = String(v || "").trim().toLowerCase(); if (!v || v === "end") return null;
  const u = v.match(/^(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:(\d+(?:\.\d+)?)s?)?$/);
  if (u && (u[1] || u[2]) ) return (+u[1] || 0) * 3600 + (+u[2] || 0) * 60 + (+u[3] || 0);
  const p = v.split(":").map(Number); if (p.some(isNaN) || p.length > 3) return NaN;
  return p.reduce((a, x) => a * 60 + x, 0);
}
function clipDialog(o) {
  const cr = S.creators.find(x => x.id === o.who) || {}, who = X.draft?.creators || [];
  X.cd = {...o, len: 0};
  const d = $("#xdlg");
  d.innerHTML = `<div class="in"><h3>Make clips</h3>
    <div class="sub" style="word-break:break-all">${esc(o.url || o.name || "Uploaded video")}</div>
    <div class="sub" id="cdinfo">${o.url ? "Checking the video…" : ""}</div>
    ${who.length > 1 ? `<label class="cdf">Streamer<select class="xin" id="cdwho">${who.map(id => `<option value="${esc(id)}" ${id === o.who ? "selected" : ""}>${esc((S.creators.find(x => x.id === id) || {}).name || id)}</option>`).join("")}</select></label>` : ""}
    <div class="cdgrid">
      <label class="cdf">How many clips<input class="xin" id="cdn" type="number" min="1" max="20" value="${cr.max_clips || 6}"></label>
      <label class="cdf">Shortest (seconds)<input class="xin" id="cdmin" type="number" min="5" max="120" value="${cr.min_len || 15}"></label>
      <label class="cdf">Longest (seconds)<input class="xin" id="cdmax" type="number" min="10" max="180" value="${cr.max_len || 60}"></label>
    </div>
    <div><b style="font-size:13px">Which part of the video</b> <span class="sub">Leave empty for the whole video. Type 1:23:45, 12:30 or seconds.</span></div>
    <div class="cdgrid"><label class="cdf">From<input class="xin" id="cdfrom" placeholder="0:00"></label><label class="cdf">To<input class="xin" id="cdto" placeholder="end"></label>
      <div class="cdf"><span>&nbsp;</span><div class="row" style="gap:6px"><button class="btn sm" data-x="cdquick" data-q="all">Whole video</button><button class="btn sm" data-x="cdquick" data-q="first">First 30 min</button><button class="btn sm" data-x="cdquick" data-q="last">Last 30 min</button></div></div></div>
    <div class="sub" id="cdpart"></div>
    <p class="help" style="margin:0">The AI picks the best moments in that part, following this campaign's brief, then uses its layout, logo, text and hashtags.</p>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-x="xclose">Cancel</button><button class="btn primary" data-x="cdgo">${ic("scissors")}Make clips</button></div></div>`;
  d.showModal(); cdCheck();
  if (o.url) api("/api/preview?url=" + encodeURIComponent(o.url)).then(r => {
    if (X.cd !== null && X.cd.url === o.url) { X.cd.len = r.duration || 0; $("#cdinfo").textContent = `${r.title || ""}${r.uploader ? " · " + r.uploader : ""}${r.duration ? " · " + hms(r.duration) + " long" : ""}${r.is_live ? " · live now" : ""}`; cdCheck(); }
  }).catch(e => { const i = $("#cdinfo"); if (i) i.textContent = e.message; });
}
function cdCheck() {
  const box = $("#cdpart"); if (!box) return null;
  const a = parseT($("#cdfrom").value), z = parseT($("#cdto").value), len = X.cd?.len || 0;
  let msg = "", ok = true;
  if (Number.isNaN(a) || Number.isNaN(z)) { msg = "Write the times like 1:23:45, 12:30 or 750."; ok = false; }
  else if (a != null && z != null && z <= a) { msg = "“To” must be after “From”."; ok = false; }
  else if (len && a != null && a >= len) { msg = `The video is only ${hms(len)} long.`; ok = false; }
  else { const from = a || 0, to = z != null ? Math.min(z, len || z) : len; msg = to ? `Clipping ${hms(from)} → ${hms(to)} (${hms(to - from)})` : a ? `Clipping from ${hms(from)} to the end` : "Clipping the whole video"; }
  box.textContent = msg; box.style.color = ok ? "" : "var(--bad)";
  return ok ? {range_start: a, range_end: z} : null;
}
async function clipDialogGo(b) {
  const part = cdCheck(); if (!part) return toast($("#cdpart").textContent, "bad");
  const n = +$("#cdn").value, mn = +$("#cdmin").value, mx = +$("#cdmax").value;
  if (!(n >= 1 && n <= 20)) return toast("Pick 1 to 20 clips.", "bad");
  if (!(mn >= 5 && mx <= 180 && mx > mn)) return toast("Longest must be more than shortest (5 to 180 seconds).", "bad");
  const options = {max_clips: n, min_len: mn, max_len: mx};
  if (part.range_start != null) options.range_start = part.range_start;
  if (part.range_end != null) options.range_end = part.range_end;
  const who = $("#cdwho")?.value || X.cd.who;
  b.disabled = true;
  try {
    if (X.cd.url) await send("/api/jobs", {url: X.cd.url, creator: who, options});
    else await send(`/api/x/my-campaigns/${X.draft.id}/kit/${X.cd.asset}/clip`, {creator: who, options});
  } catch (e) { b.disabled = false; return toast(e.message, "bad"); }
  $("#xdlg").close();
  if (X.cd.url === $("#xcurl")?.value.trim()) { $("#xcurl").value = ""; X.keep.xcurl = ""; }
  X.cd = null; await tick();
  toast(`Making up to ${n} clips with this campaign's brief. They appear in the campaign and in the streamer's Clips.`, "ok"); drawMine();
}
document.addEventListener("input", e => { if (["cdfrom", "cdto"].includes(e.target.id)) cdCheck(); });

/* ------------------------------------------------------------ events */
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-x]"); if (!b) return;
  const a = b.dataset.x, d = b.dataset;
  try {
    if (a === "seg") {
      if (d.k === "stab") X.stab = d.val;
      if (d.k === "ctab") { X.ctab = d.val; if (d.val === "mine") await load("my"); }
      if (d.k === "cat") { X.cat = d.val; X.feat = null; drawMine(); await load("live"); }
      if (d.k === "fam") X.fam = d.val;
      if (d.k === "cal") X.calMode = d.val;
      if (d.k === "logopos" && X.draft) { readSetup(); X.draft.logo_pos = d.val; }
      drawShell(); return drawMine();
    }
    if (a === "feat") { X.feat = d.login; if (S.view === "overview") { X.cat = "gta"; return go("streamers"); } drawMine(); return $("#xview .feat")?.scrollIntoView({behavior: "smooth", block: "center"}); }
    if (a === "watch") { X.feat = d.login; return go("streamers"); }
    if (a === "findany") { X.stab = "find"; go("streamers"); return setTimeout(() => $("#xq")?.focus(), 60); }
    if (a === "clearq") { X.q = ""; X.search = null; return drawMine(); }
    if (a === "save" || a === "clip") {
      X.busy[d.login] = true; drawMine(); if (S.view === "overview") drawOverview();
      const r = await send("/api/x/streamers", {login: d.login, name: d.name, live: a === "clip"});
      delete X.busy[d.login];
      await tick();
      if (a === "clip") { toast(r.already ? `${d.name} is already recording` : `Recording ${d.name}. Clips appear as the stream goes on.`, "ok"); return go("c:" + r.creator); }
      toast(r.created ? `${d.name} saved to Your streamers` : `${d.name} was already saved`, "ok");
      drawShell(); drawMine(); if (S.view === "overview") drawOverview(); return;
    }
    if (a === "addcamp") {
      b.disabled = true; await send(`/api/x/my-campaigns/${d.id}`, {}); await load("my");
      toast("Added. Now set it up.", "ok"); return go("campaigns", "setup:" + d.id);
    }
    if (a === "rmcamp") {
      if (!await ask("Remove this campaign?", "Its logo, hashtags and posting hours stop being used. Clips already made stay as they are.", "Remove", true)) return;
      await api(`/api/x/my-campaigns/${d.id}`, {method: "DELETE"}); await load("my"); X.draft = null;
      toast("Removed", "ok"); return go("campaigns", "mine");
    }
    if (a === "refreshcamps") { b.disabled = true; await Promise.all([load("camps", true), load("my")]); toast("Campaigns updated", "ok"); return drawMine(); }
    if (a === "retrycamps") { X.err = null; await load("camps", true); return drawMine(); }
    if (a === "uplogo") { readSetup(); return $("#xlogo").click(); }
    if (a === "day" || a === "hour") {
      readSetup(); const k = a === "day" ? "days" : "hours", v = Number(d.i), arr = X.draft[k];
      X.draft[k] = arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v].sort((x, y) => x - y); return drawMine();
    }
    if (a === "rmstreamer" && X.draft) { readSetup(); X.draft.creators = (X.draft.creators || []).filter(x => x !== d.c); toast("Press Save setup to keep this", ""); return drawMine(); }
    if (a === "golive") { b.disabled = true; await send(`/api/creators/${d.c}/live`, {}); await tick(); toast("Recording. Clips appear as the stream goes on.", "ok"); return go("c:" + d.c); }
    if (a === "cliplink") {
      const url = $("#xcurl").value.trim(), who = $("#xcwho")?.value || (X.draft.creators || [])[0];
      if (!url) return toast("Paste a video link first.", "bad");
      return clipDialog({url, who});
    }
    if (a === "cdgo") return clipDialogGo(b);
    if (a === "stopjob") {
      const j = S.jobs.find(x => x.id === d.j);
      if (!await ask("Stop clipping this video?", `${j?.title || "This video"} stops at its next step. Clips already made are kept.`, "Stop clipping", true)) return;
      b.disabled = true; await send(`/api/x/jobs/${d.j}/stop`, {}); await tick(); toast("Stopping. Clips already made are kept.", "ok"); render(); return drawMine();
    }
    if (a === "stopall") {
      const ids = d.c ? d.c.split(",") : null, n = working(ids).length;
      if (!n) return toast("Nothing is being clipped.", "");
      if (!await ask(`Stop all ${n} videos being clipped?`, "Each stops at its next step. Clips already made are kept. Live recordings keep going.", "Stop all", true)) return;
      b.disabled = true; const r = await send("/api/x/jobs/stop-all", ids ? {creators: ids} : {}); await tick(); toast(`Stopping ${r.stopped} video${r.stopped === 1 ? "" : "s"}`, "ok"); render(); return drawMine();
    }
    if (a === "cdquick") {
      const len = X.cd?.len || 0, f = $("#cdfrom"), t = $("#cdto");
      if (d.q === "all") { f.value = ""; t.value = ""; }
      if (d.q === "first") { f.value = "0:00"; t.value = hms(Math.min(len || 1800, 1800)); }
      if (d.q === "last" && len) { f.value = hms(Math.max(0, len - 1800)); t.value = ""; }
      return cdCheck();
    }
    if (a === "kitread" || a === "kitlink") {
      const text = a === "kitread" ? $("#xkit").value.trim() : $("#xkitlink").value.trim();
      if (!text) return toast(a === "kitread" ? "Paste the campaign text first." : "Paste a link first.", "bad");
      readSetup(); b.disabled = true;
      const r = await send(`/api/x/my-campaigns/${X.draft.id}/${a === "kitread" ? "kit" : "kit/link"}`, a === "kitread" ? {text} : {url: text});
      X.keep[a === "kitread" ? "xkit" : "xkitlink"] = "";
      const f = r.found || {}, camp = r.campaign || r;
      Object.assign(X.draft, {kit: camp.kit, brief: camp.brief, hashtags: camp.hashtags, post_add: camp.post_add});
      await load("my");
      toast(a === "kitlink" ? "Link added" : `Sorted: ${f.videos || 0} videos, ${f.assets || 0} assets, ${f.channels || 0} channels, ${f.links || 0} links, ${(f.hashtags || 0)} hashtags, ${(f.mentions || 0)} mentions. Brief updated.`, "ok");
      return drawMine();
    }
    if (a === "kitfiles") return $("#xkitfile").click();
    if (a === "kitrm") {
      readSetup(); await api(`/api/x/my-campaigns/${X.draft.id}/kit/${d.k}?id=${encodeURIComponent(d.id)}`, {method: "DELETE"});
      const k = X.draft.kit || {}; k[d.k] = (k[d.k] || []).filter(x => (typeof x === "string" ? x : x.id || x.url) !== d.id);
      await load("my"); return drawMine();
    }
    if (a === "kitlogo") { readSetup(); const c = await send(`/api/x/my-campaigns/${X.draft.id}/kit/${d.id}/logo`, {}); X.draft.logo = c.logo; await load("my"); toast("That picture is now the logo on every clip", "ok"); return drawMine(); }
    if (a === "kitclip" || a === "kitvclip") {
      const who = $("#xkw" + (d.i || ""))?.value || $("#xcwho")?.value || (X.draft.creators || [])[0];
      if (!who) return toast("Add a streamer to the campaign first.", "bad");
      return clipDialog(a === "kitclip" ? {url: d.u, who} : {asset: d.id, who, name: (X.draft.kit.assets || []).find(x => x.id === d.id)?.name});
    }
    if (a === "kitstreamer") {
      readSetup(); b.disabled = true;
      const r = await send("/api/x/streamers", {login: d.l, name: d.l});
      X.draft.creators = [...new Set([...(X.draft.creators || []), r.creator])];
      await send(`/api/x/my-campaigns/${X.draft.id}`, {creators: X.draft.creators}, "PUT");
      await tick(); await load("my"); toast(`${d.l} added to this campaign`, "ok"); return drawMine();
    }
    if (a === "savesetup") {
      readSetup(); const c = X.draft; b.disabled = true;
      const saved = await send(`/api/x/my-campaigns/${c.id}`, {creators: c.creators || [], brief: c.brief || "", auto_record: !!c.auto_record, post_add: c.post_add || "", hashtags: c.hashtags, small_text: c.small_text, logo_pos: c.logo_pos,
        autopost: c.autopost, accounts: c.accounts, min_score: c.min_score, days: c.days, hours: c.hours}, "PUT");
      await load("my"); X.draft = prox([saved])[0]; await tick();
      toast((c.creators || []).length ? "Saved. New clips of these streamers follow this campaign and its brief." : "Saved. Add a streamer so clips use it.", "ok"); return drawMine();
    }
    if (a === "calmove") { const dt = new Date(X.calAt); if (X.calMode === "month") dt.setMonth(dt.getMonth() + Number(d.d)); else dt.setDate(dt.getDate() + 7 * Number(d.d)); X.calAt = dt.getTime(); return drawMine(); }
    if (a === "caltoday") { X.calAt = Date.now(); return drawMine(); }
    if (a === "pause") { await send("/api/settings", {paused: !X.sched.paused}, "PUT"); await load("sched"); toast(X.sched.paused ? "Posting paused" : "Posting resumed", "ok"); return drawMine(); }
    if (a === "post") { const p = X.sched.posts.find(x => x.id === d.id); if (p) postDialog(p); return; }
    if (a === "xclose") return $("#xdlg").close();
    if (a === "pnow" || a === "pmove") {
      const body = a === "pnow" ? {now: true} : {due_at: new Date($("#xwhen").value).getTime() / 1000};
      await send(`/api/x/schedule/${d.id}`, body); $("#xdlg").close(); await load("sched");
      toast(a === "pnow" ? "Posting within a minute" : "Moved", "ok"); return drawMine();
    }
    if (a === "pcancel" || a === "pretry") {
      await api(`/api/posts/${d.id}/${a === "pcancel" ? "cancel" : "retry"}`, {method: "POST"}); $("#xdlg").close(); await load("sched");
      toast(a === "pcancel" ? "Cancelled" : "Trying again", "ok"); return drawMine();
    }
  } catch (err) { delete X.busy[d.login]; b.disabled = false; toast(err.message, "bad"); drawMine(); }
});
$("#xkitfile").addEventListener("change", async e => {
  const files = [...e.target.files]; e.target.value = ""; if (!files.length || !X.draft) return;
  readSetup(); let ok = 0;
  for (const f of files) {
    toast(`Uploading ${f.name}…`, "");
    const fd = new FormData(); fd.append("file", f);
    try { const a = await api(`/api/x/my-campaigns/${X.draft.id}/kit/file`, {method: "POST", body: fd}); (X.draft.kit ||= {}).assets = [...(X.draft.kit.assets || []), a]; ok++; }
    catch (err) { toast(`${f.name}: ${err.message}`, "bad"); }
  }
  await load("my"); if (ok) toast(`${ok} file${ok > 1 ? "s" : ""} added to the kit`, "ok"); drawMine();
});
$("#xlogo").addEventListener("change", async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f || !X.draft) return;
  const fd = new FormData(); fd.append("file", f);
  try {
    const c = await api(`/api/x/my-campaigns/${X.draft.id}/logo`, {method: "POST", body: fd});
    X.draft.logo = c.logo; await load("my"); toast("Logo uploaded. Press Save setup.", "ok"); drawMine();
  } catch (err) { toast(err.message, "bad"); }
});
let qTimer = 0;
document.addEventListener("input", e => {
  if (["xkit", "xkitlink", "xcurl"].includes(e.target.id)) X.keep[e.target.id] = e.target.value;
  if (e.target.id === "xq") { clearTimeout(qTimer); const v = e.target.value.trim(); qTimer = setTimeout(async () => {
    X.q = v; X.search = null; if (!v) return drawMine(); drawMine(); refocus("#xq");
    try { X.search = prox((await api("/api/x/search?q=" + encodeURIComponent(v))).streamers); } catch (err) { X.search = []; toast(err.message, "bad"); }
    if (X.q === v) { drawMine(); refocus("#xq"); } }, 450); }
  if (e.target.id === "xcq") { X.cq = e.target.value; drawMine(); refocus("#xcq"); }
  if (e.target.matches?.("#xview [data-f]") && X.draft && e.target.dataset.f === "small_text") { readSetup(); const s = $("#xview .phone .small"); if (s) s.textContent = X.draft.small_text; else drawMine(), refocus('[data-f="small_text"]'); }
});
document.addEventListener("change", async e => {
  if (e.target.id === "xlang") { X.lang = e.target.value; X.feat = null; drawMine(); await load("live"); drawMine(); }
  if (e.target.id === "xcsort") { X.csort = e.target.value; drawMine(); }
  if (e.target.id === "xplat") { X.plat = e.target.value; drawMine(); }
  if (e.target.matches?.('#xview [data-f="autopost"], #xview [data-f="creator"], #xview [data-f="auto_record"]')) { readSetup(); drawMine(); }
  if (e.target.id === "xaddst" && e.target.value && X.draft) { readSetup(); X.draft.creators = [...new Set([...(X.draft.creators || []), e.target.value])]; toast("Added. Press Save setup to keep it.", ""); drawMine(); }
});
function refocus(sel) { const i = $(sel); if (i) { i.focus(); const n = i.value.length; try { i.setSelectionRange(n, n); } catch {} } }
// drag a waiting post to another day (keeps its time of day)
document.addEventListener("dragstart", e => { const p = e.target.closest?.(".pc"); if (p) { e.dataTransfer.setData("text/plain", p.dataset.id); e.dataTransfer.effectAllowed = "move"; } });
document.addEventListener("dragover", e => { const c = e.target.closest?.(".cal .dc"); if (c) { e.preventDefault(); e.stopPropagation(); $$(".cal .dc.drop").forEach(x => x !== c && x.classList.remove("drop")); c.classList.add("drop"); } }, true);
document.addEventListener("drop", async e => {
  const c = e.target.closest?.(".cal .dc"); if (!c) return; e.preventDefault(); e.stopPropagation(); c.classList.remove("drop");
  const id = e.dataTransfer.getData("text/plain"), p = X.sched?.posts.find(x => x.id === id); if (!p) return;
  const old = new Date(p.due_at * 1000), nd = new Date(Number(c.dataset.day));
  nd.setHours(old.getHours(), old.getMinutes(), 0, 0);
  try { await send(`/api/x/schedule/${id}`, {due_at: nd.getTime() / 1000}); await load("sched"); toast("Moved to " + nd.toLocaleString([], {weekday: "short", hour: "numeric", minute: "2-digit"}), "ok"); drawMine(); }
  catch (err) { toast(err.message, "bad"); }
}, true);

/* ------------------------------------------------------------ keep fresh */
setInterval(async () => {
  if (document.hidden) return;
  if (S.view === "overview") homeLoad();
  if (S.view === "streamers") { await load("live", true); if (S.view === "streamers" && !document.activeElement?.matches?.("#xq")) drawMine(); }
  if (S.view === "schedule") { await load("sched"); if (!$("#xdlg").open) drawMine(); }
}, 90000);
// The campaign workspace keeps its video list and live states fresh (what you typed is kept)
setInterval(() => {
  if (document.hidden || S.view !== "campaigns" || X.ctab !== "setup" || !X.draft) return;
  if (document.activeElement?.matches?.("input, textarea, select") || $("#xdlg")?.open) return;
  const y = $("#main").scrollTop; readSetup(); drawMine(); $("#main").scrollTop = y;
}, 6000);
// Campaigns stay live: new campaigns, budgets and your progress refresh every 2 minutes while the page is open
setInterval(async () => {
  if (document.hidden || S.view !== "campaigns" || X.ctab === "setup") return;
  if (document.activeElement?.matches?.("#xcq")) return;
  const y = $("#main").scrollTop;
  await Promise.all([load("camps", true), load("my")]); drawMine(); $("#main").scrollTop = y;
}, 120000);
// (the app's own start-up reads the address through fromPath and go above, so /app/campaigns etc. open directly)
homeLoad();
})();
