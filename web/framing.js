/* Framing add-on: "Frame your moment", NeonClipping's layouts in PeakCut.
   Draw where the facecam and the game are, pick a layout, see the vertical cut, and set resolution and frame rate.
   Opens from a clip ("Frame your moment" in the clip editor) or for a whole streamer (Setup → Framing).
   Talks to studio/framing.py through /api/x/... */
(() => {
"use strict";
Object.assign(LAYOUT_SHORT, {stack: "Face + gameplay", bottom: "Gameplay + face", gameonly: "Gameplay only", pip_tl: "Camera top-left",
  pip_tr: "Camera top-right", pip_bl: "Camera bottom-left", pip_br: "Camera bottom-right", circle: "Circle camera", side: "Side by side"});
const CARDS = [["stack", "Face + gameplay", "Camera above the action"], ["bottom", "Gameplay + face", "Camera below the action"],
  ["blur", "Blurred fill", "Keep the complete source"], ["crop", "Fill screen", "Full-frame centre crop"],
  ["gameonly", "Gameplay only", "Use your selected game area"], ["pip_tl", "Camera top-left", "Floating selected facecam"],
  ["pip_tr", "Camera top-right", "Floating selected facecam"], ["pip_bl", "Camera bottom-left", "Floating selected facecam"],
  ["pip_br", "Camera bottom-right", "Floating selected facecam"], ["circle", "Circle camera", "Round facecam above gameplay"],
  ["side", "Side by side", "Camera and gameplay columns"]];
const CAMS = new Set(["stack", "bottom", "pip_tl", "pip_tr", "pip_bl", "pip_br", "circle", "side"]);
const W = 1080, H = 1920;
const F = {open: false, mode: "face", img: null};   // the editor's state

document.head.insertAdjacentHTML("beforeend", `<style>
#xframe{border:0;border-radius:var(--r-lg);padding:0;width:min(1240px,calc(100% - 24px));max-height:calc(100vh - 24px)}
#xframe::backdrop{background:rgba(20,12,8,.5)}
#xframe .fin{padding:20px 22px;display:flex;flex-direction:column;gap:14px}
#xframe .fhd{display:flex;align-items:center;gap:12px}#xframe .fhd h2{margin:0;font-size:20px;flex:1}
#xframe .fhd .n{background:var(--brand-soft);color:var(--brand-deep);font-weight:700;border-radius:7px;padding:2px 8px;font-size:12px}
.fgrid2{display:grid;grid-template-columns:minmax(0,1fr) 250px;gap:18px;align-items:start}
.ftools{display:flex;gap:8px;flex-wrap:wrap}
.ftools .btn.on{background:var(--brand);border-color:var(--brand);color:var(--brand-ink)}
.fstage{position:relative;border-radius:12px;overflow:hidden;background:#111;user-select:none;touch-action:none;cursor:crosshair}
.fstage img{display:block;width:100%;pointer-events:none}
.fbox{position:absolute;border:3px solid;box-sizing:border-box;cursor:move}
.fbox.face{border-color:#FF4FA3;background:rgba(255,79,163,.08)}.fbox.game{border-color:#3FE0F0;background:rgba(63,224,240,.06)}
.fbox .tag{position:absolute;left:-3px;top:-24px;font-size:11px;font-weight:700;color:#fff;padding:2px 7px;border-radius:5px;white-space:nowrap}
.fbox.face .tag{background:#FF4FA3}.fbox.game .tag{background:#16a9b8}
.fbox .hd{position:absolute;right:-8px;bottom:-8px;width:16px;height:16px;border-radius:4px;background:#fff;border:2px solid #111;cursor:nwse-resize}
.fprev{display:flex;flex-direction:column;align-items:center;gap:8px}
.fprev h4{margin:0;font-size:11px;letter-spacing:.12em;color:var(--brand-deep)}
.fprev canvas{width:250px;aspect-ratio:9/16;border-radius:14px;background:#000;border:1px solid var(--line)}
.fcards{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px}
.fcard2{border:1px solid var(--line-2);border-radius:12px;background:#fff;padding:12px;text-align:left;cursor:pointer;font:inherit;display:flex;flex-direction:column;gap:6px}
.fcard2.on{border:2px solid var(--brand);background:var(--brand-soft)}
.fcard2 b{font-size:13.5px}.fcard2 span{font-size:12px;color:var(--dim)}
.fico{width:24px;height:40px;position:relative;border-radius:4px;background:#3FE0F0;overflow:hidden}
.fico i{position:absolute;background:#FF4FA3}
.frow{display:flex;gap:14px;flex-wrap:wrap;align-items:flex-end}
.frow label{display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--dim);font-weight:600}
.frow select{height:38px}
.fchips{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.fchips b{font-size:13px;margin-right:4px}
.ffoot{display:flex;gap:10px;justify-content:flex-end;align-items:center;flex-wrap:wrap;border-top:1px solid var(--line);padding-top:14px}
.tposbox{display:flex;flex-direction:column;gap:6px;border:1px solid var(--line);border-radius:10px;padding:10px 12px}
.tpos{display:grid;grid-template-columns:110px 74px minmax(120px,1fr) 44px;align-items:center;gap:10px;font-size:13px;color:var(--dim)}
.tposbox .btn{align-self:flex-start}
.tpos input[type=range],#xframe input[type=range]{-webkit-appearance:auto!important;appearance:auto!important;width:100%;min-width:120px;height:18px!important;padding:0!important;border:0!important;background:transparent!important;box-shadow:none!important;accent-color:var(--brand)}
.tpos b{font-size:12px;color:var(--text);text-align:right}.ck.sm{font-size:12px}
.tlwrap{display:flex;flex-direction:column;gap:8px;border:1px solid var(--line);border-radius:10px;padding:10px 12px}
.tlhead{display:flex;flex-direction:column;gap:2px}
.tlbar{position:relative;height:46px;border-radius:8px;background:var(--muted);cursor:pointer;user-select:none;touch-action:none;overflow:visible}
.tlseg{position:absolute;top:0;bottom:0;border-radius:6px;border:2px solid #fff;color:#fff;font-size:11px;font-weight:700;display:flex;align-items:center;padding:0 6px;overflow:hidden;white-space:nowrap}
.tlseg span{overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 2px rgba(0,0,0,.4)}
.tlseg.on{outline:3px solid var(--brand-ink);z-index:1}.tlseg.ghost{background:#C9BFB8;color:#fff}
.tlkey{position:absolute;top:-6px;bottom:-6px;width:14px;margin-left:-7px;cursor:ew-resize;z-index:3;display:flex;align-items:center;justify-content:center}
.tlkey::before{content:"";width:12px;height:12px;background:var(--brand-ink);transform:rotate(45deg);border:2px solid #fff;border-radius:2px}
.tlhead2{position:absolute;top:-4px;bottom:-4px;width:2px;background:#E5323F;z-index:2;pointer-events:none}
.tlticks{display:flex;justify-content:space-between;font-size:11px;color:var(--dim);margin-top:-4px}
.tlsel{display:flex;flex-direction:column;gap:6px;background:var(--muted);border-radius:8px;padding:8px}
.laycards{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px;max-height:310px;overflow:auto;padding:2px}
.laycard{border:1px solid var(--line-2);border-radius:10px;background:#fff;padding:6px;cursor:pointer;font:inherit;display:flex;flex-direction:column;align-items:center;gap:3px;text-align:center}
.laycard canvas{width:54px;height:96px;border-radius:5px;background:#000}
.laycard b{font-size:11.5px;line-height:1.2}.laycard span{font-size:10.5px;color:var(--dim);line-height:1.2}
.laycard.on{border:2px solid var(--brand);background:var(--brand-soft)}
#clipdlg #stage{position:relative}
#clipdlg .editor .panel{max-height:calc(100vh - 48px)}
.xlive{position:absolute;left:0;right:0;top:0;height:min(100%,calc(100vh - 48px));background:#000;display:flex;align-items:center;justify-content:center;z-index:3}
.xlive canvas{width:100%;height:100%;object-fit:contain}
.xlbar{position:absolute;left:8px;right:8px;top:8px;display:flex;gap:8px;align-items:center;justify-content:space-between;background:rgba(0,0,0,.72);color:#fff;border-radius:10px;padding:6px 6px 6px 10px;font-size:12px}
.xlbar .rdot2{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--brand);margin-right:4px}
@media (max-width:900px){.fgrid2{grid-template-columns:1fr}}
</style>`);
document.body.insertAdjacentHTML("beforeend", `<dialog id="xframe"></dialog>`);

/* ------------------------------------------------------------ geometry, the same as studio/framing.py */
function geometry(name, top) {
  const h = Math.floor(top * H / 2) * 2, game = {source: "game", x: 0, y: 0, w: W, h: H};
  if (name === "gameonly") return [game];
  if (name === "stack" || name === "bottom") return [{...game, y: name === "stack" ? h : 0, h: H - h}, {source: "cam", x: 0, y: name === "stack" ? 0 : H - h, w: W, h}];
  if (name === "side") { const w = Math.floor(top * W / 2) * 2; return [{...game, x: w, w: W - w}, {source: "cam", x: 0, y: 0, w, h: H}]; }
  const w = Math.min(Math.floor(top * W / 2) * 2, Math.floor(H * .45 / 2) * 2), size = name === "circle" ? w : Math.floor(w * .9 / 2) * 2, m = 36;
  return [game, {source: "cam", x: ["pip_tr", "pip_br"].includes(name) ? W - w - m : m, y: ["pip_bl", "pip_br"].includes(name) ? H - size - 180 : 72, w, h: size, circle: name === "circle"}];
}
function textPos(name, top) {
  if (!CAMS.has(name) && name !== "gameonly") return name === "blur" ? [440, 1500] : [300, 1380];
  const cam = geometry(name, top).find(l => l.source === "cam");
  let hook = 300, cap = 1380;
  if (cam && cam.y < 100 && name !== "side") hook = cam.y + cam.h + 30;
  if (cam && cam.y > 900) cap = Math.min(cap, cam.y - 140);
  if (name === "stack") cap = Math.max(cap, hook + 400);
  return [hook, cap];
}

/* ------------------------------------------------------------ preview */
function drawCover(g, img, sx, sy, sw, sh, dx, dy, dw, dh) {     // like ffmpeg: scale to cover, then centre crop
  const r = Math.max(dw / sw, dh / sh), cw = dw / r, ch = dh / r;
  g.drawImage(img, sx + (sw - cw) / 2, sy + (sh - ch) / 2, cw, ch, dx, dy, dw, dh);
}
// Draws one vertical frame: the picture arranged in a layout, plus big text and captions. Used by the framing
// editor, the live preview in the clip editor and the layout picture cards. img: <img>, <video> or <canvas>.
function paint(cv, img, o) {
  const scale = o.scale || .25, g = cv.getContext("2d");
  if (cv.width !== Math.round(W * scale)) { cv.width = Math.round(W * scale); cv.height = Math.round(H * scale); }
  g.setTransform(scale, 0, 0, scale, 0, 0); g.filter = "none";
  g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
  const iw = img?.videoWidth || img?.naturalWidth || img?.width || 0, ih = img?.videoHeight || img?.naturalHeight || img?.height || 0;
  if (iw && ih) {
    const px = b => b ? [b[0] * iw, b[1] * ih, b[2] * iw, b[3] * ih] : null;
    let face = px(o.face), game = px(o.game) || [0, 0, iw, ih], size = o.size || .32;
    let L = o.layout, scene = null;
    const sg = o.segments && o.segments.length ? (o.segments.find(x => (o.t || 0) >= x.a && (o.t || 0) < x.b) || o.segments[o.segments.length - 1]) : null;
    if (sg?.face) face = px(sg.face);
    if (sg?.game) game = px(sg.game);
    if (sg?.size) size = sg.size;
    if (sg) {                                          // your timeline decides
      if (sg.layout === "full_face") scene = "cam"; else if (sg.layout === "full") scene = "none";
      else { L = sg.layout; scene = CAMS.has(L) ? "split" : null; }
    } else scene = o.plan && CAMS.has(L) ? sceneAt(o.plan, o.t || 0) : null;
    if (scene === "cam" || scene === "none") {        // the stream shows only the camera / only the game: full screen
      const fxp = sg?.face ? face[0] + face[2] / 2 : o.plan?.face_x != null ? o.plan.face_x * iw : face ? face[0] + face[2] / 2 : iw / 2;
      const cw = Math.min(iw, ih * W / H), fx = scene === "cam" ? fxp : sg?.game ? game[0] + game[2] / 2 : iw / 2;
      g.drawImage(img, Math.max(0, Math.min(iw - cw, fx - cw / 2)), 0, cw, ih, 0, 0, W, H);
    } else if (CAMS.has(L) || L === "gameonly") {
      const cam = sg?.face ? face : scene === "split" && o.plan?.cam_box ? px(o.plan.cam_box) : face;
      const layers = cam || L === "gameonly" ? geometry(L, size) : [{source: "game", x: 0, y: 0, w: W, h: H}];
      for (const l of layers) {
        const s = l.source === "cam" ? cam : game; if (!s) continue;
        g.save();
        if (l.circle) { g.beginPath(); g.arc(l.x + l.w / 2, l.y + l.h / 2, Math.min(l.w, l.h) / 2, 0, 7); g.clip(); }
        drawCover(g, img, ...s, l.x, l.y, l.w, l.h); g.restore();
      }
    } else if (L === "blur" || L === "zoom" || L === "fit") {
      if (L !== "fit") { g.save(); g.filter = "blur(30px) brightness(.85)"; drawCover(g, img, 0, 0, iw, ih, -60, -60, W + 120, H + 120); g.restore(); }
      const fh = L === "zoom" ? 1000 : W * ih / iw;
      L === "zoom" ? drawCover(g, img, 0, 0, iw, ih, 0, (H - fh) / 2, W, fh) : g.drawImage(img, 0, (H - fh) / 2, W, fh);
    } else if (L === "split") {
      drawCover(g, img, 0, 0, iw / 2, ih, 0, 0, W, H / 2); drawCover(g, img, iw / 2, 0, iw / 2, ih, 0, H / 2, W, H / 2);
    } else {
      const cw = ih * W / H, sx = L === "left" ? 0 : L === "right" ? iw - cw : (iw - cw) / 2;
      g.drawImage(img, sx, 0, cw, ih, 0, 0, W, H);
      if (L === "gameplay" && face) drawCover(g, img, ...face, W - 360 - 40, 40, 360, 360 * face[3] / face[2]);
    }
  }
  if (o.text === false) return;
  let [hy, cy] = textPos(o.layout, o.size || .32);
  if (o.hook_pos != null) hy = o.hook_pos * H;
  if (o.cap_pos != null) cy = o.cap_pos * H;
  const hook = (o.hook ?? "WAIT FOR IT").toUpperCase();
  if (hook) {
    g.font = "800 64px Poppins"; g.textAlign = "center"; g.textBaseline = "middle";
    const tw = Math.min(W - 60, g.measureText(hook).width + 72);
    g.fillStyle = "#fff"; g.beginPath(); g.roundRect((W - tw) / 2, hy - 20, tw, 104, 26); g.fill();
    g.fillStyle = "#14100E"; g.fillText(hook, W / 2, hy + 32, W - 120);
  }
  if (o.captions !== false) {
    const look = (typeof CAP_LOOK !== "undefined" && CAP_LOOK[o.style]) || {font: "'Archivo Black'", hl: "#FFFF00", up: true};
    const words = (o.caption || "YOUR NEXT BIG MOMENT").split(" "), hi = words.length - 1;
    g.font = `${look.w || 400} 76px ${look.font}`; g.textAlign = "left"; g.textBaseline = "middle"; g.lineWidth = 14; g.strokeStyle = "#000";
    const txt = words.map(w => look.up ? w.toUpperCase() : w), widths = txt.map(w => g.measureText(w + " ").width);
    let x = (W - widths.reduce((a, b) => a + b, 0)) / 2;
    txt.forEach((w, i) => { g.fillStyle = i === hi ? look.hl : "#fff"; g.strokeText(w, x, cy); g.fillText(w, x, cy); x += widths[i]; });
  }
  if (o.guides) {
    const at = textAt(o); g.setLineDash([18, 14]); g.lineWidth = 4; g.strokeStyle = "rgba(255,139,51,.9)";
    for (const y of [at.hook * H, at.cap * H]) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.setLineDash([]);
  }
  if (o.res === 720) { g.font = "600 40px Geist"; g.fillStyle = "rgba(255,255,255,.7)"; g.textAlign = "center"; g.fillText("720p", W - 90, H - 50); }
}
function textPosHtml(prefix, hook, cap) {
  const one = (k, label, v, def) => `<label class="tpos"><span>${label}</span><label class="ck sm"><input type="checkbox" data-tpauto="${prefix}${k}" ${v == null ? "checked" : ""}> Auto</label>
    <input type="range" min="4" max="92" step="1" data-tp="${prefix}${k}" value="${Math.round((v ?? def) * 100)}"><b data-tpv="${prefix}${k}">${v == null ? "auto" : Math.round(v * 100) + "%"}</b></label>`;
  const size = prefix === "c_" ? Math.round(((CE.fr && CE.fr.framing.size) || .32) * 100) : 0;
  return `<div class="tposbox">${prefix === "c_" ? `<label class="tpos"><span>Facecam size</span><span class="sub">camera layouts</span>
      <input type="range" min="12" max="60" step="1" data-fsz value="${size}"><b data-fszv>${size}%</b></label>
    <span class="sub" style="margin-top:-4px">Smaller facecam = bigger gameplay. Used by Face + gameplay, Gameplay + face, corner cameras, circle and side by side.</span>` : ""}
    ${prefix === "c_" ? `<button type="button" class="btn sm live" data-xmovetext>${ic("arrowr").replace("<svg", '<svg style="transform:rotate(-90deg)"')}Drag the text on the video</button>` : ""}
    ${one("hook_pos", "Big text height", hook, .16)}${one("cap_pos", "Captions height", cap, .72)}<span class="sub">Drag the big text or the captions up and down on the video, or use the sliders (0% is the top, 100% the bottom). Auto lets PeakCut place it for each layout.</span></div>`;
}
function sceneAt(plan, t) {
  for (const k of ["cam", "none", "split"]) if ((plan.spans[k] || []).some(([a, b]) => t >= a && t <= b)) return k;
  return plan.base;
}
function textAt(o) {
  let [hy, cy] = textPos(o.layout, o.size || .32);
  if (o.hook_pos != null) hy = o.hook_pos * H;
  if (o.cap_pos != null) cy = o.cap_pos * H;
  return {hook: (hy + 32) / H, cap: cy / H};      // the middle of the big text box, the captions line
}
function preview() {
  const cv = $("#fcv"); if (!cv) return;
  paint(cv, F.img, {layout: F.layout, face: F.face, game: F.game, size: F.size, res: F.res, hook_pos: F.hook_pos, cap_pos: F.cap_pos});
}

// A made-up game scene with a webcam in the top-right corner, for layout pictures when there is no real frame.
const SAMPLE = (() => {
  const c = document.createElement("canvas"); c.width = 640; c.height = 360; const g = c.getContext("2d");
  let s = g.createLinearGradient(0, 0, 0, 360); s.addColorStop(0, "#5BB6F2"); s.addColorStop(.55, "#F6C089"); s.addColorStop(.56, "#3E7D3A"); s.addColorStop(1, "#24461F");
  g.fillStyle = s; g.fillRect(0, 0, 640, 360);
  g.fillStyle = "#FFE27A"; g.beginPath(); g.arc(120, 80, 34, 0, 7); g.fill();
  g.fillStyle = "#555"; g.beginPath(); g.moveTo(250, 360); g.lineTo(330, 200); g.lineTo(360, 200); g.lineTo(470, 360); g.fill();
  g.fillStyle = "#D23B3B"; g.fillRect(300, 255, 90, 38); g.fillStyle = "#222"; g.fillRect(305, 288, 18, 12); g.fillRect(366, 288, 18, 12);
  g.fillStyle = "#1E1612"; g.fillRect(500, 18, 128, 96);
  g.fillStyle = "#FF4FA3"; g.fillRect(504, 22, 120, 88);
  g.fillStyle = "#F2C9A8"; g.beginPath(); g.arc(564, 62, 22, 0, 7); g.fill(); g.fillStyle = "#2B1B12"; g.fillRect(540, 82, 48, 28);
  return c;
})();
const SAMPLE_FACE = [500 / 640, 18 / 360, 128 / 640, 96 / 360];
const DESC = {stack: "Camera on top, game below", bottom: "Game on top, camera below", blur: "Whole video, blurred edges",
  crop: "Video fills the screen", gameonly: "Only the game area", pip_tl: "Small camera, top-left", pip_tr: "Small camera, top-right",
  pip_bl: "Small camera, bottom-left", pip_br: "Small camera, bottom-right", circle: "Round camera over the game",
  side: "Camera and game side by side", zoom: "Zoomed in, blurred edges", left: "Keeps the left side", right: "Keeps the right side",
  fit: "Whole video, black bars", split: "Left half on top, right half below", gameplay: "Game full, camera top-right"};
const NAME = k => LAYOUT_SHORT[k] || k;
function layoutCards(attr, val, img, o = {}) {
  return `<div class="laycards">${Object.keys(S.status.layouts).map(k => `<button type="button" class="laycard ${k === val ? "on" : ""}" ${attr}="${esc(k)}" title="${esc(S.status.layouts[k])}">
    <canvas data-lay="${esc(k)}"></canvas><b>${esc(NAME(k))}</b><span>${esc(DESC[k] || "")}</span></button>`).join("")}</div>`;
}
function paintCards(root, img, o = {}) {
  const pic = img || SAMPLE, face = img ? o.face : SAMPLE_FACE;
  root.querySelectorAll("canvas[data-lay]").forEach(cv => paint(cv, pic, {layout: cv.dataset.lay, face, game: img ? o.game : null, size: o.size, text: false, scale: .1}));
}

/* ------------------------------------------------------------ editor */
const ico = k => `<canvas data-lay="${esc(k)}" style="width:36px;height:64px;border-radius:5px;background:#000"></canvas>`;
function boxHtml(kind) {
  const b = F[kind]; if (!b) return "";
  return `<div class="fbox ${kind}" data-box="${kind}" style="left:${b[0] * 100}%;top:${b[1] * 100}%;width:${b[2] * 100}%;height:${b[3] * 100}%">
    <span class="tag">${kind === "face" ? "Facecam" : "Gameplay"}</span><span class="hd" data-hd="${kind}"></span></div>`;
}
function draw() {
  const d = $("#xframe"), fps = {0: "Keep original", 24: "24 fps", 30: "30 fps", 60: "60 fps"};
  d.innerHTML = `<div class="fin">
    <div class="fhd"><span class="n">03</span><h2>Frame your moment</h2><span class="sub">${esc(F.label)}</span><button class="btn icon ghost" data-xf="close" aria-label="Close">${ic("x")}</button></div>
    ${F.err ? `<div class="err">${esc(F.err)}</div>` : ""}
    <div class="fgrid2"><div style="display:flex;flex-direction:column;gap:10px">
      <div class="ftools"><button class="btn ${F.mode === "face" ? "on" : ""}" data-xf="mode" data-m="face">▣ Facecam area</button><button class="btn ${F.mode === "game" ? "on" : ""}" data-xf="mode" data-m="game">▣ Gameplay area</button>
        <button class="btn" data-xf="find">🔎 Find my facecam</button><button class="btn" data-xf="clear">Clear ${F.mode === "face" ? "facecam" : "gameplay"} box</button>
        <span style="flex:1"></span>${F.cid !== undefined && F.creator ? `<button class="btn" data-xf="saveL">Save layout</button><button class="btn" data-xf="loadL">Load layout</button>` : ""}</div>
      <div class="fstage" id="fstage">${F.src ? `<img id="fimg" src="${esc(F.src)}" alt="">` : `<div class="xempty" style="color:#ccc;border:0">No picture: the original video was deleted. You can still pick a layout.</div>`}${boxHtml("game")}${boxHtml("face")}</div>
      ${F.len ? `<label class="sub" style="display:flex;gap:10px;align-items:center">Picture at <input type="range" id="ft" min="0" max="${F.len}" step="0.5" value="${F.t}" style="flex:1"><span id="ftl">${F.t.toFixed(1)}s</span></label>` : ""}
      <p class="help" style="margin:0">Choose Facecam or Gameplay, then drag on the picture to draw that box. Drag a box to move it, its corner to resize.</p>
    </div>
    <div class="fprev"><h4>YOUR VERTICAL CUT</h4><canvas id="fcv"></canvas><span class="sub">Layout + caption preview</span></div></div>
    <div class="frow"><label>Output format<select disabled><option>9:16 · Shorts / Reels</option></select></label>
      <label>Resolution<select id="fres"><option value="1080" ${F.res !== 720 ? "selected" : ""}>1080</option><option value="720" ${F.res === 720 ? "selected" : ""}>720</option></select></label>
      <label>Frame rate<select id="ffps">${Object.entries(fps).map(([k, l]) => `<option value="${k}" ${Number(k) === F.fps ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label style="flex:1;min-width:220px">Face size: <span id="fszl">${Math.round(F.size * 100)}%</span><input type="range" id="fsz" min="12" max="60" value="${Math.round(F.size * 100)}"></label></div>
    <div class="fcards">${CARDS.map(([k, l, s]) => `<button class="fcard2 ${F.layout === k ? "on" : ""}" data-xf="lay" data-k="${k}">${ico(k)}<b>${l}</b><span>${s}</span></button>`).join("")}</div>
    <div class="fchips"><b>Facecam position</b>${[["tl", "↖ Top-left"], ["tr", "↗ Top-right"], ["bl", "↙ Bottom-left"], ["br", "↘ Bottom-right"], ["bc", "⬇ Bottom-centre"]].map(([k, l]) => `<button class="btn sm" data-xf="pos" data-p="${k}">${l}</button>`).join("")}
      <button class="btn sm" data-xf="find">🔎 Find my facecam</button><button class="btn sm" data-xf="noface">No facecam</button></div>
    ${textPosHtml("f_", F.hook_pos, F.cap_pos)}
    <label class="ck"><input type="checkbox" id="fauto" ${F.auto ? "checked" : ""}> Find the facecam automatically when clips are made (if no box is drawn)</label>
    <label class="ck"><input type="checkbox" id="fswitch" ${F.sw !== false ? "checked" : ""}> Switch to full screen when the stream shows only the camera or only the game (for camera layouts)</label>
    <div class="ffoot">${F.jid && F.cid ? `<label class="ck"><input type="checkbox" id="fsavec"> Also use for all of this streamer's new clips</label>` : ""}
      <button class="btn" data-xf="close">Cancel</button>
      <button class="btn primary" data-xf="save">${ic(F.cid ? "scissors" : "check")}${F.cid ? "Save and re-make clip" : "Save for this streamer"}</button></div></div>`;
  const im = $("#fimg");
  const cards = () => paintCards($("#xframe .fcards"), F.img && F.img.naturalWidth ? F.img : null, {face: F.face, game: F.game, size: F.size});
  if (im) { im.onload = () => { F.img = im; preview(); cards(); }; if (im.complete) { F.img = im; } }
  preview(); cards();
}
async function openFrame(opts) {
  Object.assign(F, {jid: null, cid: undefined, creator: "", label: "", err: "", src: "", t: 0, len: 0, img: null, mode: "face", noface: false}, opts);
  try {
    if (opts.cid) {
      const r = await api(`/api/x/clipframe/${opts.jid}/${opts.cid}`);
      Object.assign(F, {layout: r.layout, creator: r.creator, start: r.start, len: Math.max(1, Math.round(r.length)), t: 1, ...fr(r.framing)});
      F.src = r.has_source ? stillUrl() : "";
    } else {
      const r = await api(`/api/x/framing/${encodeURIComponent(opts.creator || "_none")}`);
      Object.assign(F, {layout: r.layout, jid: r.job, ...fr(r.framing)});
      F.src = r.job ? stillUrl() : "";
      if (!r.job) F.err = "Make one video of this streamer first: the picture to draw on comes from it. You can already pick a layout and settings.";
    }
  } catch (e) { return toast(e.message, "bad"); }
  F.open = true; draw(); $("#xframe").showModal();
}
const fr = f => ({face: f.face, game: f.game, size: f.size || .32, res: f.res || 1080, fps: f.fps ?? 0, auto: f.auto !== false, sw: f.switch !== false,
  hook_pos: f.hook_pos ?? null, cap_pos: f.cap_pos ?? null});
const stillUrl = () => `/api/x/still/${F.jid}?cid=${encodeURIComponent(F.cid || "")}&t=${F.cid ? (F.start + F.t).toFixed(1) : 30}&r=${Date.now()}`;
const body = () => ({face: F.face || (F.noface ? null : undefined), game: F.game || null, size: F.size, res: F.res, fps: F.fps, auto: F.auto, switch: F.sw !== false, layout: F.layout, hook_pos: F.hook_pos ?? null, cap_pos: F.cap_pos ?? null});

/* ------------------------------------------------------------ drawing and dragging boxes */
let drag = null;
document.addEventListener("pointerdown", e => {
  const st = e.target.closest?.("#fstage"); if (!st || !F.src) return;
  const r = st.getBoundingClientRect(), p = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  const hd = e.target.closest("[data-hd]"), bx = e.target.closest("[data-box]");
  if (hd) drag = {kind: hd.dataset.hd, how: "size", p, b: [...F[hd.dataset.hd]]};
  else if (bx) drag = {kind: bx.dataset.box, how: "move", p, b: [...F[bx.dataset.box]]};
  else { drag = {kind: F.mode, how: "draw", p}; F[F.mode] = [p[0], p[1], .01, .01]; }
  st.setPointerCapture(e.pointerId); e.preventDefault();
});
document.addEventListener("pointermove", e => {
  if (!drag) return;
  const st = $("#fstage"), r = st.getBoundingClientRect();
  const p = [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))];
  let b;
  if (drag.how === "draw") b = [Math.min(drag.p[0], p[0]), Math.min(drag.p[1], p[1]), Math.abs(p[0] - drag.p[0]), Math.abs(p[1] - drag.p[1])];
  else if (drag.how === "move") { const o = drag.b; b = [Math.max(0, Math.min(1 - o[2], o[0] + p[0] - drag.p[0])), Math.max(0, Math.min(1 - o[3], o[1] + p[1] - drag.p[1])), o[2], o[3]]; }
  else { const o = drag.b; b = [o[0], o[1], Math.max(.03, Math.min(1 - o[0], o[2] + p[0] - drag.p[0])), Math.max(.03, Math.min(1 - o[1], o[3] + p[1] - drag.p[1]))]; }
  F[drag.kind] = b;
  const el = st.querySelector(`[data-box="${drag.kind}"]`);
  if (el) Object.assign(el.style, {left: b[0] * 100 + "%", top: b[1] * 100 + "%", width: b[2] * 100 + "%", height: b[3] * 100 + "%"});
  else st.insertAdjacentHTML("beforeend", boxHtml(drag.kind));
  preview();
});
document.addEventListener("pointerup", () => {
  if (!drag) return;
  const b = F[drag.kind]; if (b && (b[2] < .02 || b[3] < .02)) F[drag.kind] = drag.b || null;
  drag = null; draw();
});

/* ------------------------------------------------------------ buttons and inputs */
const corner = k => { const w = .26, h = .3, m = .02; return {tl: [m, m, w, h], tr: [1 - w - m, m, w, h], bl: [m, 1 - h - m, w, h], br: [1 - w - m, 1 - h - m, w, h], bc: [(1 - w) / 2, 1 - h - m, w, h]}[k]; };
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-xf]"); if (!b) return;
  const a = b.dataset.xf;
  try {
    if (a === "close") { F.open = false; return $("#xframe").close(); }
    if (a === "mode") { F.mode = b.dataset.m; return draw(); }
    if (a === "lay") { F.layout = b.dataset.k; return draw(); }
    if (a === "pos") { F.face = corner(b.dataset.p); F.noface = false; F.mode = "face"; return draw(); }
    if (a === "noface") { F.face = null; F.noface = true; if (CAMS.has(F.layout)) F.layout = "gameonly"; return draw(); }
    if (a === "clear") { F[F.mode] = null; if (F.mode === "face") F.noface = true; return draw(); }
    if (a === "find") {
      if (!F.jid) return toast("Make one video of this streamer first.", "bad");
      b.disabled = true; b.textContent = "Looking…";
      const r = await api(`/api/x/facecam/${F.jid}?cid=${encodeURIComponent(F.cid || "")}`, {method: "POST"});
      if (r.face) { F.face = r.face; F.mode = "face"; toast("Found the facecam", "ok"); } else toast("No facecam found. Draw the box yourself.", "bad");
      return draw();
    }
    if (a === "saveL") { await send(`/api/x/framing/${encodeURIComponent(F.creator)}`, body(), "PUT"); return toast("Saved as this streamer's layout", "ok"); }
    if (a === "loadL") { const r = await api(`/api/x/framing/${encodeURIComponent(F.creator)}`); Object.assign(F, fr(r.framing), {layout: r.layout}); toast("Loaded the streamer's layout", "ok"); return draw(); }
    if (a === "save") {
      b.disabled = true;
      if (F.cid) {
        if ($("#fsavec")?.checked && F.creator) await send(`/api/x/framing/${encodeURIComponent(F.creator)}`, body(), "PUT");
        await send(`/api/x/clipframe/${F.jid}/${F.cid}`, body());
        toast("Re-making the clip with this framing", "ok");
      } else {
        await send(`/api/x/framing/${encodeURIComponent(F.creator || "_none")}`, body(), "PUT");
        toast("Saved. New clips of this streamer use this framing.", "ok");
      }
      F.open = false; $("#xframe").close(); return tick();
    }
  } catch (err) { b.disabled = false; toast(err.message, "bad"); }
});
let tT = 0, tpT = 0;
function setTextPos(key, value) {           // key like "f_hook_pos" or "c_cap_pos"
  const where = key.slice(0, 2), k = key.slice(2);
  if (where === "f_") { F[k] = value; preview(); return; }
  if (!CE.fr) return;
  CE.fr.framing[k] = value; startLive();
  clearTimeout(tpT);
  tpT = setTimeout(() => send(`/api/x/clipframe/${D.jid}/${D.cid}`, {[k]: value}, "PUT").catch(e => toast(e.message, "bad")), 300);
}
let fszT = 0;
document.addEventListener("input", e => {
  if (e.target.matches?.("[data-fsz]") && CE.fr) {
    const v = Number(e.target.value) / 100; $("[data-fszv]").textContent = e.target.value + "%";
    CE.fr.framing.size = v; startLive();
    clearTimeout(fszT);
    fszT = setTimeout(() => send(`/api/x/clipframe/${D.jid}/${D.cid}`, {size: v}, "PUT").catch(err => toast(err.message, "bad")), 300);
    if (CE.img) paintCards($("#clipdlg"), CE.img, CE.fr.framing);
  }
});
document.addEventListener("input", e => {
  const k = e.target.dataset?.tp; if (!k) return;
  const v = Number(e.target.value) / 100; document.querySelector(`[data-tpv="${k}"]`).textContent = Math.round(v * 100) + "%";
  const auto = document.querySelector(`[data-tpauto="${k}"]`); if (auto) auto.checked = false;
  setTextPos(k, v);
});
document.addEventListener("change", e => {
  const k = e.target.dataset?.tpauto; if (!k) return;
  const r = document.querySelector(`[data-tp="${k}"]`);
  document.querySelector(`[data-tpv="${k}"]`).textContent = e.target.checked ? "auto" : r.value + "%";
  setTextPos(k, e.target.checked ? null : Number(r.value) / 100);
});
document.addEventListener("input", e => {
  if (e.target.id === "fsz") { F.size = Number(e.target.value) / 100; $("#fszl").textContent = e.target.value + "%"; preview(); }
  if (e.target.id === "ft") { F.t = Number(e.target.value); $("#ftl").textContent = F.t.toFixed(1) + "s"; clearTimeout(tT); tT = setTimeout(() => { F.src = stillUrl(); const im = $("#fimg"); if (im) im.src = F.src; }, 250); }
});
document.addEventListener("change", e => {
  if (e.target.id === "fres") { F.res = Number(e.target.value); preview(); }
  if (e.target.id === "ffps") F.fps = Number(e.target.value);
  if (e.target.id === "fauto") F.auto = e.target.checked;
  if (e.target.id === "fswitch") F.sw = e.target.checked;
});

/* ------------------------------------------------------------ clip editor: picture cards and a live preview */
const CE = {key: "", fr: null, img: null, vid: null, raf: 0};
const _drawClipDlg = drawClipDlg;
window.drawClipDlg = function (full) {
  _drawClipDlg(full);
  const dlg = $("#clipdlg"), sel = $('#clipdlg [data-f="layout"]');
  if (!sel || dlg.querySelector(".laycards")) return;
  sel.closest("label").style.display = "none";
  sel.closest(".two")?.insertAdjacentHTML("afterend", `<div class="f" style="display:flex;flex-direction:column;gap:6px"><span style="font-weight:600;font-size:13px;color:var(--dim)">Layout</span>
    ${layoutCards("data-clay", sel.value)}<div id="ctl"></div><div id="ctpos"></div><button class="btn" data-xframe>${ic("sliders")}Frame your moment: draw the facecam and gameplay boxes</button></div>`);
  paintCards(dlg, null);
  loadClipFrame();
};
async function loadClipFrame() {
  const key = D.jid + "/" + D.cid;
  if (CE.key !== key) {
    CE.key = key; CE.fr = null; CE.img = null; CE.plan = null; stopLive();
    try { CE.fr = await api(`/api/x/clipframe/${D.jid}/${D.cid}`); } catch { return; }
    const tb = $("#clipdlg #ctpos"); if (tb) tb.innerHTML = textPosHtml("c_", CE.fr.framing.hook_pos ?? null, CE.fr.framing.cap_pos ?? null);
    TL.sel = -1; TL.cur = 0; drawTimeline();
    if (CE.key !== key || !CE.fr.has_source) return;
    api(`/api/x/clipplan/${D.jid}/${D.cid}`).then(r => { if (CE.key === key && r.switch !== false) CE.plan = r.plan; }).catch(() => {});
    if (!CE.fr.framing.face && CE.fr.framing.auto !== false)
      api(`/api/x/facecam/${D.jid}?cid=${encodeURIComponent(D.cid)}`, {method: "POST"}).then(r => {
        if (CE.key === key && r.face && !CE.fr.framing.face) { CE.fr.framing.face = r.face; if (CE.img) paintCards($("#clipdlg"), CE.img, CE.fr.framing); }
      }).catch(() => {});
    const im = new Image();
    im.onload = () => { if (CE.key === key) { CE.img = im; paintCards($("#clipdlg"), im, CE.fr.framing); } };
    im.src = `/api/x/still/${D.jid}?cid=${encodeURIComponent(D.cid)}&t=${(CE.fr.start + Math.min(2, CE.fr.length / 3)).toFixed(1)}`;
  } else if (CE.img) paintCards($("#clipdlg"), CE.img, CE.fr.framing);
  const box = $("#clipdlg #ctpos");
  if (box && CE.fr) box.innerHTML = textPosHtml("c_", CE.fr.framing.hook_pos ?? null, CE.fr.framing.cap_pos ?? null);
  drawTimeline();
}
const formNow = () => { const d = $("#clipdlg"), v = k => d.querySelector(`[data-f="${k}"]`);
  return {layout: v("layout")?.value, hook: v("hook")?.value ?? "", style: v("style")?.value, captions: v("captions")?.checked !== false}; };
function startLive() {
  const stage = $("#clipdlg #stage"); if (!stage || !CE.fr) return;
  let box = stage.querySelector(".xlive");
  if (!box) {
    stage.querySelector("video")?.pause();
    stage.insertAdjacentHTML("beforeend", `<div class="xlive"><canvas></canvas><div class="xlbar"><span><i class="rdot2"></i> Preview · drag the big text or captions to move them · then <b>Save and re-make clip</b></span><button class="btn sm" data-xlive="off">Show current clip</button></div></div>`);
    box = stage.querySelector(".xlive");
    const cv0 = box.querySelector("canvas");
    let grab = null;
    const yOf = e => { const r = cv0.getBoundingClientRect(), shown = Math.min(r.height, r.width * 16 / 9), top = r.top + (r.height - shown) / 2;
      return Math.max(.04, Math.min(.92, (e.clientY - top) / shown)); };
    cv0.addEventListener("pointerdown", e => {
      const f = CE.fr.framing || {}, at = textAt({layout: formNow().layout, size: f.size, hook_pos: f.hook_pos, cap_pos: f.cap_pos}), y = yOf(e);
      grab = Math.abs(y - at.hook) <= Math.abs(y - at.cap) ? "hook" : "cap";
      cv0.setPointerCapture(e.pointerId); e.preventDefault();
    });
    cv0.addEventListener("pointermove", e => {
      if (!grab) {
        const f = CE.fr.framing || {}, at = textAt({layout: formNow().layout, size: f.size, hook_pos: f.hook_pos, cap_pos: f.cap_pos}), y = yOf(e);
        cv0.style.cursor = Math.min(Math.abs(y - at.hook), Math.abs(y - at.cap)) < .06 ? "ns-resize" : "default"; return;
      }
      const y = yOf(e), v = grab === "hook" ? Math.max(.04, y - 32 / H) : y, key = grab === "hook" ? "hook_pos" : "cap_pos";
      CE.fr.framing[key] = Math.round(v * 1000) / 1000;
      const r = document.querySelector(`[data-tp="c_${key}"]`), t = document.querySelector(`[data-tpv="c_${key}"]`), a = document.querySelector(`[data-tpauto="c_${key}"]`);
      if (r) r.value = Math.round(v * 100); if (t) t.textContent = Math.round(v * 100) + "%"; if (a) a.checked = false;
    });
    const drop = () => { if (!grab) return; const key = grab === "hook" ? "hook_pos" : "cap_pos"; grab = null; setTextPos("c_" + key, CE.fr.framing[key]); };
    cv0.addEventListener("pointerup", drop); cv0.addEventListener("pointercancel", drop);
    if (CE.fr.has_source) {
      const v = document.createElement("video");
      Object.assign(v, {muted: true, playsInline: true, preload: "auto", src: `/api/x/source/${D.jid}/${D.cid}`});
      v.addEventListener("loadedmetadata", () => { v.currentTime = CE.fr.start + (TL.cur || 0); v.play().catch(() => {}); });
      v.addEventListener("timeupdate", () => { if (v.currentTime > CE.fr.start + CE.fr.length || v.currentTime < CE.fr.start - 1) v.currentTime = CE.fr.start; });
      CE.vid = v;
    }
  }
  const cv = box.querySelector("canvas");
  cancelAnimationFrame(CE.raf);
  const loop = () => {
    if (!cv.isConnected) return stopLive();
    const f = CE.fr.framing || {};
    paint(cv, CE.vid && CE.vid.readyState >= 2 ? CE.vid : CE.img, {...formNow(), face: f.face, game: f.game, size: f.size, res: f.res, scale: .5,
      hook_pos: f.hook_pos ?? null, cap_pos: f.cap_pos ?? null, guides: true,
      plan: CE.plan, t: CE.vid ? CE.vid.currentTime - CE.fr.start : 0, segments: f.segments || null});
    drawTimelineHead();
    CE.raf = requestAnimationFrame(loop);
  };
  loop();
}
function stopLive() { cancelAnimationFrame(CE.raf); if (CE.vid) { CE.vid.pause(); CE.vid.removeAttribute("src"); CE.vid.load(); CE.vid = null; } }
document.addEventListener("input", e => { if (e.target.closest?.("#clipdlg") && e.target.matches('[data-f="hook"]')) startLive(); });
document.addEventListener("change", e => { if (e.target.closest?.("#clipdlg") && e.target.matches('[data-f="style"], [data-f="captions"], [data-f="layout"]')) startLive(); });
document.addEventListener("click", e => {
  const card = e.target.closest("[data-clay]");
  if (card) {
    if (segs().length && TL.sel >= 0 && SEG[card.dataset.clay]) { const l = segs().map(x => ({...x})); l[TL.sel].layout = card.dataset.clay; setSegs(l); }
    const sel = $('#clipdlg [data-f="layout"]'); sel.value = card.dataset.clay;
    $$("#clipdlg [data-clay]").forEach(b => b.classList.toggle("on", b === card));
    sel.dispatchEvent(new Event("change", {bubbles: true}));
  }
  if (e.target.closest("[data-xmovetext]")) { startLive(); $("#clipdlg #stage")?.scrollIntoView({block: "nearest"}); }
  const off = e.target.closest("[data-xlive]");
  if (off) { stopLive(); off.closest(".xlive").replaceWith(); $("#clipdlg #stage video")?.play().catch(() => {}); }
});
new MutationObserver(() => { if (!$("#clipdlg").open) { stopLive(); CE.key = ""; } }).observe($("#clipdlg"), {attributes: true, attributeFilter: ["open"]});

/* ------------------------------------------------------------ layout timeline (keyframes) for one clip */
const SEG = {full_face: ["Full screen · face", "#FF8B33"], full: ["Full screen · centre", "#E0A000"], blur: ["Blurred fill", "#8E7CC3"],
  stack: ["Face + gameplay", "#3FA9F5"], bottom: ["Gameplay + face", "#2E86C1"], gameonly: ["Gameplay only", "#16A085"],
  pip_tl: ["Camera top-left", "#1ABC9C"], pip_tr: ["Camera top-right", "#1ABC9C"], pip_bl: ["Camera bottom-left", "#1ABC9C"],
  pip_br: ["Camera bottom-right", "#1ABC9C"], circle: ["Circle camera", "#9B59B6"], side: ["Side by side", "#E74C3C"]};
const TL = {sel: -1};
const segs = () => (CE.fr?.framing.segments || []);
const clipLen = () => Math.max(1, CE.fr?.length || 1);
const fmtS = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}.${Math.floor((t % 1) * 10)}`;
function saveSegs() {
  clearTimeout(TL.t);
  TL.t = setTimeout(() => send(`/api/x/clipframe/${D.jid}/${D.cid}`, {segments: segs()}, "PUT").catch(e => toast(e.message, "bad")), 300);
  startLive(); drawTimeline();
}
function setSegs(list) {
  const len = clipLen();
  list = list.filter(x => x.b - x.a > 0.05).map(x => ({...x, a: Math.max(0, Math.round(x.a * 10) / 10), b: Math.min(len, Math.round(x.b * 10) / 10)}));
  CE.fr.framing.segments = list; if (TL.sel >= list.length) TL.sel = list.length - 1; saveSegs();
}
function fromScenes() {
  const len = clipLen(), p = CE.plan, base = formNow().layout;
  if (!p || !p.spans) return [{a: 0, b: len, layout: SEG[base] ? base : "stack"}];
  const cam = CAMS.has(base) ? base : "stack", out = [];
  for (const [k, list] of Object.entries(p.spans)) for (const [a, b] of list) out.push({a, b, layout: k === "cam" ? "full_face" : k === "none" ? "full" : cam});
  out.sort((x, y) => x.a - y.a);
  if (!out.length) return [{a: 0, b: len, layout: cam}];
  out[0].a = 0; out[out.length - 1].b = len;
  for (let i = 1; i < out.length; i++) out[i].a = out[i - 1].b;
  return out;
}
const playT = () => Math.max(0, Math.min(clipLen(), TL.cur || 0));     // where the playhead is (seconds into the clip)
function timelineHtml() {
  const list = segs(), len = clipLen(), sel = list[TL.sel];
  return `<div class="tlwrap"><div class="tlhead"><b>Timeline</b><span class="sub">${list.length ? "Each part of the clip has its own layout. Drag the keyframes ◆ to move where the layout changes." : "No timeline yet: the clip uses one layout (with automatic scene switching)."}</span></div>
    <button type="button" class="btn primary" data-edopen style="align-self:flex-start">${ic("film")}Open in editing timeline</button>
    <div class="row" style="gap:6px"><button class="btn sm" data-tl="scenes">${ic("eye")}Start from detected scenes</button><button class="btn sm" data-tl="split">${ic("scissors")}Split at playhead</button>
      ${list.length ? `<button class="btn sm ghost" data-tl="clear">${ic("x")}Remove timeline</button>` : ""}</div>
    <div class="tlbar" id="tlbar">${list.length ? list.map((x, i) => `<div class="tlseg ${i === TL.sel ? "on" : ""}" data-tli="${i}" style="left:${x.a / len * 100}%;width:${(x.b - x.a) / len * 100}%;background:${SEG[x.layout]?.[1] || "#999"}" title="${esc(SEG[x.layout]?.[0] || x.layout)} · ${fmtS(x.a)}–${fmtS(x.b)}"><span>${esc(SEG[x.layout]?.[0] || x.layout)}</span></div>`).join("")
      + list.slice(1).map((x, i) => `<div class="tlkey" data-tlk="${i + 1}" style="left:${x.a / len * 100}%" title="Drag to move"></div>`).join("")
      : `<div class="tlseg ghost" style="left:0;width:100%"><span>${esc(SEG[formNow().layout]?.[0] || LAYOUT_SHORT[formNow().layout] || "One layout")} for the whole clip</span></div>`}
      <div class="tlhead2" id="tlplay"></div></div>
    <div class="tlticks"><span>0:00</span><span>${fmtS(len / 2)}</span><span>${fmtS(len)}</span></div>
    ${sel ? `<div class="tlsel"><b>${fmtS(sel.a)} – ${fmtS(sel.b)}</b><span class="sub">Layout for this part:</span>
      <div class="chips">${Object.entries(SEG).map(([k, [l]]) => `<button data-tlset="${k}" class="${k === sel.layout ? "on" : ""}">${esc(l)}</button>`).join("")}</div>
      ${list.length > 1 ? `<button class="btn sm ghost" data-tl="del">${ic("trash")}Remove this part (joins the one before)</button>` : ""}</div>` : list.length ? `<p class="help" style="margin:0">Click a part of the timeline to change its layout.</p>` : ""}</div>`;
}
function drawTimeline() { const box = $("#clipdlg #ctl"); if (box && CE.fr) box.innerHTML = timelineHtml(); drawTimelineHead(); }
function drawTimelineHead() {
  if (CE.vid && CE.fr && CE.vid.readyState >= 2 && !TL.seeking) TL.cur = CE.vid.currentTime - CE.fr.start;
  const h = $("#tlplay"); if (h && CE.fr) h.style.left = (playT() / clipLen() * 100) + "%";
}
function seekTo(t) {          // move the playhead; the preview video follows as soon as it can
  TL.cur = t; TL.seeking = true;
  const go = () => { if (CE.vid && CE.fr) { CE.vid.currentTime = CE.fr.start + t; } TL.seeking = false; };
  if (CE.vid && CE.vid.readyState >= 1) go(); else setTimeout(() => { go(); }, 600);
  drawTimelineHead();
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-tl], [data-tlset], [data-tli]"); if (!b || !b.closest("#clipdlg")) return;
  if (!CE.fr) return;
  const list = segs().map(x => ({...x})), len = clipLen();
  if (b.dataset.tli != null && !TL.dragged) { TL.sel = +b.dataset.tli; drawTimeline(); return; }
  if (b.dataset.tlset) { list[TL.sel].layout = b.dataset.tlset; return setSegs(list); }
  const a = b.dataset.tl;
  if (a === "scenes") { if (!CE.plan) toast("Scenes are still being detected, or none were found: starting from one part.", ""); TL.sel = 0; return setSegs(fromScenes()); }
  if (a === "clear") { TL.sel = -1; CE.fr.framing.segments = []; return saveSegs(); }
  if (a === "split") {
    startLive();
    const t = playT(), cur = list.length ? list : [{a: 0, b: len, layout: SEG[formNow().layout] ? formNow().layout : "stack"}];
    if (t <= .2 || t >= len - .2) return toast("Play or click the timeline to the moment you want to split, then press Split.", "");
    const i = cur.findIndex(x => t > x.a && t < x.b); if (i < 0) return;
    const x = cur[i]; cur.splice(i, 1, {...x, b: t}, {...x, a: t}); TL.sel = i + 1;
    toast("Split. Now pick the layout for the new part.", "ok"); return setSegs(cur);
  }
  if (a === "del" && TL.sel > 0) { list[TL.sel - 1].b = list[TL.sel].b; list.splice(TL.sel, 1); TL.sel -= 1; return setSegs(list); }
  if (a === "del" && TL.sel === 0 && list.length > 1) { list[1].a = 0; list.splice(0, 1); return setSegs(list); }
});
// drag a keyframe, or click the bar to move the playhead
document.addEventListener("pointerdown", e => {
  const bar = e.target.closest?.("#tlbar"); if (!bar || !CE.fr) return;
  const k = e.target.closest("[data-tlk]"), r = bar.getBoundingClientRect(), len = clipLen();
  const tAt = ev => Math.max(0, Math.min(len, (ev.clientX - r.left) / r.width * len));
  TL.dragged = false;
  if (k) {
    const i = +k.dataset.tlk, list = segs();
    const move = ev => { const t = Math.max(list[i - 1].a + .3, Math.min(list[i].b - .3, tAt(ev))); list[i - 1].b = t; list[i].a = t; TL.dragged = true;
      bar.querySelectorAll("[data-tli]").forEach((el, j) => { el.style.left = list[j].a / len * 100 + "%"; el.style.width = (list[j].b - list[j].a) / len * 100 + "%"; });
      k.style.left = t / len * 100 + "%"; seekTo(t); };
    const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); if (TL.dragged) setSegs(list); setTimeout(() => TL.dragged = false, 0); };
    addEventListener("pointermove", move); addEventListener("pointerup", up); e.preventDefault(); return;
  }
  startLive(); seekTo(tAt(e));
});

/* ------------------------------------------------------------ full-screen editing timeline (Premiere-style) */
const ED = {zoom: 40, sel: {row: "layout", i: 0}, undo: [], redo: [], raf: 0};
document.body.insertAdjacentHTML("beforeend", `<dialog id="xed"></dialog>`);
document.head.insertAdjacentHTML("beforeend", `<style>
#xed{border:1px solid #33333b;padding:0;margin:auto;width:min(1380px,94vw);height:min(900px,92vh);max-width:none;max-height:none;background:#16161a;color:#e9e6e3;border-radius:14px;overflow:hidden}
#xed::backdrop{background:rgba(20,12,8,.6)}
.ed{display:grid;grid-template-rows:auto minmax(0,1fr) auto minmax(230px,38%);height:100%}
.edtop{display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid #2c2c33}
.edtop b{font-size:15px}.edtop .sub{color:#9c968f}
.edbtn{background:#2a2a31;border:1px solid #3a3a43;color:#e9e6e3;border-radius:8px;height:32px;padding:0 12px;display:inline-flex;align-items:center;gap:6px;cursor:pointer;font:inherit;font-size:13px;font-weight:600}
.edbtn:hover{background:#34343c}.edbtn.pri{background:var(--brand);border-color:var(--brand);color:var(--brand-ink)}
.edbtn svg{width:16px;height:16px}.edbtn.ic{width:32px;padding:0;justify-content:center}.edbtn:disabled{opacity:.4;cursor:default}
.edmid{display:grid;grid-template-columns:minmax(0,1fr) 340px;min-height:0}
.edsrc{position:relative;max-width:100%;max-height:100%;background:#000;border-radius:8px;user-select:none;touch-action:none;cursor:crosshair}
.edsrc canvas{width:100%;height:100%;display:block;border-radius:8px}
.edbox{position:absolute;border:3px solid;box-sizing:border-box;cursor:move}
.edbox.face{border-color:#FF4FA3;background:rgba(255,79,163,.1)}.edbox.game{border-color:#3FE0F0;background:rgba(63,224,240,.07)}
.edbox .tag{position:absolute;left:-3px;top:-22px;font-size:11px;font-weight:700;color:#fff;padding:2px 7px;border-radius:5px;white-space:nowrap}
.edbox.face .tag{background:#FF4FA3}.edbox.game .tag{background:#16a9b8}
.edbox .hd{position:absolute;right:-8px;bottom:-8px;width:16px;height:16px;border-radius:4px;background:#fff;border:2px solid #111;cursor:nwse-resize}
.edsplit{display:flex;gap:18px;align-items:center;justify-content:center;width:100%;height:100%}
.edres{display:flex;flex-direction:column;align-items:center;gap:6px;flex:none}
.edres canvas{aspect-ratio:9/16;border-radius:8px;background:#000;border:1px solid #3a3a43}
.edres span{font-size:11px;color:#9c968f;letter-spacing:.08em;text-transform:uppercase}
.edcrop{display:flex;flex-direction:column;gap:8px;border:1px solid #3a3a43;border-radius:10px;padding:10px}
.edcrop .row2{display:flex;gap:6px;flex-wrap:wrap}
.edprev{display:flex;align-items:center;justify-content:center;min-height:0;padding:10px;background:#0f0f12}
.edprev canvas{height:100%;max-height:100%;aspect-ratio:9/16;border-radius:8px;background:#000}
.edinsp{border-left:1px solid #2c2c33;padding:14px;overflow:auto;display:flex;flex-direction:column;gap:12px;font-size:13px}
.edinsp h3{margin:0;font-size:14px}.edinsp label{display:flex;flex-direction:column;gap:5px;color:#9c968f;font-weight:600}
.edinsp input[type=text],.edinsp select{background:#22222a;border:1px solid #3a3a43;color:#e9e6e3;border-radius:8px;height:34px;padding:0 10px;font:inherit}
.edinsp input[type=range]{-webkit-appearance:auto;appearance:auto;accent-color:var(--brand);width:100%}
.edchips{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.edchips button{background:#22222a;border:1px solid #3a3a43;color:#e9e6e3;border-radius:8px;padding:7px 8px;font:inherit;font-size:12px;cursor:pointer;text-align:left;display:flex;gap:6px;align-items:center}
.edchips button i{width:10px;height:10px;border-radius:3px;flex:none}.edchips button.on{border-color:var(--brand);background:#3a2a1e}
.edtools{display:flex;align-items:center;gap:8px;padding:8px 14px;border-top:1px solid #2c2c33;border-bottom:1px solid #2c2c33;background:#1d1d22}
.edtools .sep{width:1px;height:22px;background:#3a3a43;margin:0 4px}
.edtime{font-variant-numeric:tabular-nums;font-size:13px;color:#e9e6e3;min-width:150px}
.edtools .keys{color:#7d7770;font-size:11.5px;margin-left:auto}
.edtl{display:grid;grid-template-columns:120px minmax(0,1fr);min-height:0;background:#1b1b20}
.edheads{display:grid;grid-template-rows:28px repeat(5,var(--rh,1fr));border-right:1px solid #2c2c33}
.edheads div{display:flex;align-items:center;gap:6px;padding:0 10px;font-size:12px;color:#b9b3ad;border-bottom:1px solid #26262c}
.edheads svg{width:14px;height:14px}
.edscroll{overflow-x:auto;overflow-y:hidden;position:relative}
.edcontent{position:relative;height:100%;display:grid;grid-template-rows:28px repeat(5,1fr);min-width:100%}
.edruler{position:relative;border-bottom:1px solid #2c2c33;cursor:ew-resize;background:#1f1f25}
.edruler span{position:absolute;top:2px;font-size:10.5px;color:#8e8882;transform:translateX(3px)}
.edruler i{position:absolute;bottom:0;width:1px;background:#4a4a53}
.edrow{position:relative;border-bottom:1px solid #26262c}
.edblk{position:absolute;top:6px;bottom:6px;border-radius:6px;color:#fff;font-size:11.5px;font-weight:700;display:flex;align-items:center;padding:0 10px;overflow:hidden;white-space:nowrap;cursor:pointer;border:1px solid rgba(255,255,255,.25)}
.edblk span{overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 2px rgba(0,0,0,.5)}
.edblk.on{outline:2px solid #fff;z-index:2}
.edh{position:absolute;top:0;bottom:0;width:8px;cursor:ew-resize;z-index:3}.edh.l{left:-1px}.edh.r{right:-1px}
.edh:hover{background:rgba(255,255,255,.35)}
.edkf{position:absolute;top:50%;width:14px;height:14px;margin:-7px 0 0 -7px;transform:rotate(45deg);background:#ffd400;border:2px solid #16161a;z-index:4;cursor:ew-resize;border-radius:2px}
.edkf.fixed{cursor:default;background:#bba000}
.edfilm{position:absolute;top:4px;bottom:4px;left:0;display:flex;border-radius:6px;overflow:hidden;border:1px solid #0e6e6e;background:#0b4d4f}
.edfilm div{height:100%;background-repeat:no-repeat;border-right:1px solid rgba(0,0,0,.35)}
.edwave{position:absolute;top:4px;bottom:4px;left:0;border-radius:6px;overflow:hidden;background:#123224;border:1px solid #1f6b4a}
.edwave img{width:100%;height:100%;display:block}
.edph{position:absolute;top:0;bottom:0;width:2px;background:#ff3b3b;z-index:6;pointer-events:none}
.edph b{position:absolute;top:0;left:-7px;width:16px;height:16px;background:#ff3b3b;border-radius:3px 3px 8px 8px;pointer-events:auto;cursor:ew-resize}
</style>`);
const edLen = () => clipLen();
const edT = () => Math.max(0, Math.min(edLen(), (CE.vid && CE.vid.readyState >= 2 ? CE.vid.currentTime - CE.fr.start : TL.cur) || 0));
const edFmt = t => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(Math.floor(t % 60)).padStart(2, "0")}.${Math.floor((t % 1) * 10)}`;
function edSnap() {
  const f = CE.fr.framing, n = formNow();
  return JSON.stringify({segments: f.segments || [], hook_pos: f.hook_pos ?? null, cap_pos: f.cap_pos ?? null, size: f.size || .32, hook: n.hook, style: n.style, captions: n.captions});
}
function edPush() { ED.undo.push(edSnap()); if (ED.undo.length > 150) ED.undo.shift(); ED.redo = []; }
function edSave() {
  const f = CE.fr.framing;
  clearTimeout(ED.st);
  ED.st = setTimeout(() => send(`/api/x/clipframe/${D.jid}/${D.cid}`, {segments: f.segments || [], hook_pos: f.hook_pos ?? null, cap_pos: f.cap_pos ?? null, size: f.size || .32}, "PUT")
    .catch(e => toast(e.message, "bad")), 250);
  drawTimeline();
}
function edSetField(k, v) {     // the clip editor's own boxes (big text, caption style, captions) stay the source of truth
  const el = $(`#clipdlg [data-f="${k}"]`); if (!el) return;
  if (el.type === "checkbox") el.checked = !!v; else el.value = v;
  el.dispatchEvent(new Event(el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "input", {bubbles: true}));
}
function edApply(snap) {
  const o = JSON.parse(snap), f = CE.fr.framing;
  Object.assign(f, {segments: o.segments, hook_pos: o.hook_pos, cap_pos: o.cap_pos, size: o.size});
  edSetField("hook", o.hook); edSetField("style", o.style); edSetField("captions", o.captions);
  edSave(); edDraw();
}
function edUndo() { if (!ED.undo.length) return; ED.redo.push(edSnap()); edApply(ED.undo.pop()); }
function edRedo() { if (!ED.redo.length) return; ED.undo.push(edSnap()); edApply(ED.redo.pop()); }
function edSegs(list) { CE.fr.framing.segments = list.map(x => ({...x, a: Math.round(x.a * 100) / 100, b: Math.round(x.b * 100) / 100})); edSave(); edDraw(); }
function edSplit() {
  const t = edT(), len = edLen(), list = segs().map(x => ({...x}));
  if (t <= .15 || t >= len - .15) return toast("Move the playhead to where the layout should change, then split.", "");
  const i = list.findIndex(x => t > x.a + .1 && t < x.b - .1); if (i < 0) return toast("There's already a keyframe there.", "");
  edPush(); const x = list[i]; list.splice(i, 1, {...x, b: t}, {...x, a: t}); ED.sel = {row: "layout", i: i + 1}; edSegs(list);
}
function edDelete() {
  const list = segs().map(x => ({...x})), i = ED.sel.row === "layout" ? ED.sel.i : -1;
  if (i < 0 || list.length < 2) return toast(list.length < 2 ? "The clip needs at least one part." : "Select a part of the Layout track first.", "");
  edPush();
  if (i > 0) { list[i - 1].b = list[i].b; list.splice(i, 1); ED.sel.i = i - 1; } else { list[1].a = 0; list.splice(0, 1); }
  edSegs(list);
}
function edZoomFit() { const sc = $("#edscroll"); if (sc) ED.zoom = Math.max(8, (sc.clientWidth - 30) / edLen()); }
function openEditor() {
  if (!CE.fr) return toast("This clip is still loading. Try again in a moment.", "");
  startLive();
  if (!segs().length) { edPush(); CE.fr.framing.segments = fromScenes(); edSave(); }
  ED.undo = []; ED.redo = []; ED.sel = {row: "layout", i: 0};
  const d = $("#xed");
  d.innerHTML = `<div class="ed">
    <div class="edtop"><b>Editing timeline</b><span class="sub">${esc(formNow().hook || "")}</span><span style="flex:1"></span>
      <button class="edbtn" data-ed="scenes" title="Rebuild the Layout track from the scenes PeakCut detected">${ic("eye")}Detect scenes</button>
      <button class="edbtn pri" data-ed="save">${ic("scissors")}Save and re-make clip</button><button class="edbtn" data-ed="close">${ic("x")}Close</button></div>
    <div class="edmid"><div class="edprev" id="edprev"><canvas id="edcv"></canvas></div><div class="edinsp" id="edinsp"></div></div>
    <div class="edtools">
      <button class="edbtn ic" data-ed="undo" title="Undo (Cmd+Z)">↶</button><button class="edbtn ic" data-ed="redo" title="Redo (Shift+Cmd+Z)">↷</button><span class="sep"></span>
      <button class="edbtn" data-ed="split" title="Split at the playhead (S)">${ic("scissors")}Split</button><button class="edbtn" data-ed="del" title="Delete the selected part (Delete)">${ic("trash")}Delete</button><span class="sep"></span>
      <button class="edbtn ic" data-ed="back" title="Back 1 second (Shift+←)">⏮</button><button class="edbtn ic" data-ed="play" id="edplay" title="Play / pause (Space)">${ic("play")}</button><button class="edbtn ic" data-ed="fwd" title="Forward 1 second (Shift+→)">⏭</button>
      <span class="edtime" id="edtime"></span><span class="sep"></span>
      <span class="sub" style="color:#9c968f">Zoom</span><input type="range" id="edzoom" min="8" max="240" value="${ED.zoom}" style="width:140px;accent-color:var(--brand)"><button class="edbtn" data-ed="fit">Fit</button>
      <span class="keys">Space play · S split · Delete · ←/→ frame · Shift+←/→ 1 s · Double-click the Layout track to add a keyframe</span></div>
    <div class="edtl"><div class="edheads">
        <div></div><div>${ic("sliders")}Layout</div><div>${ic("chat")}Big text</div><div>${ic("receipt")}Captions</div><div>${ic("film")}Video</div><div>${ic("play")}Audio</div></div>
      <div class="edscroll" id="edscroll"><div class="edcontent" id="edcontent"></div></div></div></div>`;
  d.showModal();
  if (CE.vid) CE.vid.muted = false;
  requestAnimationFrame(() => { edZoomFit(); $("#edzoom").value = ED.zoom; edDraw(); edLoop(); });
}
function edDraw() {
  const box = $("#edcontent"); if (!box || !CE.fr) return;
  const len = edLen(), z = ED.zoom, W2 = len * z, list = segs(), n = formNow();
  const steps = [0.5, 1, 2, 5, 10, 15, 30, 60], step = steps.find(s2 => s2 * z >= 70) || 60;
  let ruler = "";
  for (let t = 0; t <= len + .001; t += step / 2) {
    const major = Math.abs(t / step - Math.round(t / step)) < 1e-6;
    ruler += `<i style="left:${t * z}px;height:${major ? 12 : 6}px"></i>${major ? `<span style="left:${t * z}px">${edFmt(t).slice(0, 5)}</span>` : ""}`;
  }
  const blk = (x, i) => `<div class="edblk ${ED.sel.row === "layout" && ED.sel.i === i ? "on" : ""}" data-edb="${i}" style="left:${x.a * z}px;width:${Math.max(4, (x.b - x.a) * z)}px;background:${SEG[x.layout]?.[1] || "#888"}">
      ${i > 0 ? `<span class="edh l" data-edk="${i}"></span>` : ""}${i < list.length - 1 ? `<span class="edh r" data-edk="${i + 1}"></span>` : ""}<span>${esc(SEG[x.layout]?.[0] || x.layout)}</span></div>`;
  const kfs = list.map((x, i) => `<span class="edkf ${i === 0 ? "fixed" : ""}" ${i ? `data-edk="${i}"` : ""} style="left:${x.a * z}px" title="Keyframe ${edFmt(x.a)}: ${esc(SEG[x.layout]?.[0] || x.layout)}"></span>`).join("");
  const N = Math.max(8, Math.min(120, Math.round(len)));
  const film = `<div class="edfilm" style="width:${W2}px">${Array.from({length: N}, (_, i) => `<div style="width:${W2 / N}px;background-image:url('/api/x/strip/${D.jid}/${D.cid}?n=${N}');background-size:${N * 100}% 100%;background-position:${N > 1 ? i / (N - 1) * 100 : 0}% 0"></div>`).join("")}</div>`;
  box.style.width = W2 + 40 + "px";
  box.innerHTML = `<div class="edruler" data-edrow="ruler">${ruler}</div>
    <div class="edrow" data-edrow="layout">${list.map(blk).join("")}${kfs}</div>
    <div class="edrow" data-edrow="hook">${n.hook ? `<div class="edblk ${ED.sel.row === "hook" ? "on" : ""}" data-edsel="hook" style="left:0;width:${W2}px;background:#5b4bc4"><span>Big text · ${esc(n.hook)}</span></div>` : `<div class="edblk" data-edsel="hook" style="left:0;width:${W2}px;background:#3a3a43"><span>No big text: click to add</span></div>`}</div>
    <div class="edrow" data-edrow="caps"><div class="edblk ${ED.sel.row === "caps" ? "on" : ""}" data-edsel="caps" style="left:0;width:${W2}px;background:${n.captions ? "#b0458a" : "#3a3a43"}"><span>${n.captions ? "Captions · " + esc((S.status.styles || {})[n.style] || n.style) : "Captions off: click to turn on"}</span></div></div>
    <div class="edrow" data-edrow="video">${film}</div>
    <div class="edrow" data-edrow="audio"><div class="edwave" style="width:${W2}px"><img src="/api/x/wave/${D.jid}/${D.cid}" alt="" draggable="false"></div></div>
    <div class="edph" id="edph"><b data-edph></b></div>`;
  edInspector(); edHead();
}
function edHead() {
  const t = edT(), ph = $("#edph"); if (ph) ph.style.left = t * ED.zoom + "px";
  const tm = $("#edtime"); if (tm) tm.textContent = `${edFmt(t)} / ${edFmt(edLen())}`;
  const pl = $("#edplay"); if (pl) pl.innerHTML = ic(CE.vid && !CE.vid.paused ? "pause" : "play");
}
function edInspector() {
  const box = $("#edinsp"); if (!box) return;
  const f = CE.fr.framing, n = formNow(), list = segs(), sel = ED.sel;
  const pos = (k, label, v, def) => `<label>${label}<span style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-edauto="${k}" ${v == null ? "checked" : ""}> Auto
      <input type="range" min="4" max="92" data-edpos="${k}" value="${Math.round((v ?? def) * 100)}" style="flex:1"><b style="color:#e9e6e3;min-width:36px;text-align:right">${v == null ? "auto" : Math.round(v * 100) + "%"}</b></span></label>`;
  if (sel.row === "layout" && list[sel.i]) {
    const x = list[sel.i];
    box.innerHTML = `<h3>Layout · ${edFmt(x.a)} → ${edFmt(x.b)}</h3><span class="sub" style="color:#9c968f">From this keyframe to the next, the clip looks like this:</span>
      <div class="edchips">${Object.entries(SEG).map(([k, [l, col]]) => `<button data-edlay="${k}" class="${k === x.layout ? "on" : ""}"><i style="background:${col}"></i>${esc(l)}</button>`).join("")}</div>
      <div class="edcrop"><b>Crop for this part</b>
        <span class="sub" style="color:#9c968f">${x.face || x.game || x.size ? "This part has its own crop." : "Uses the automatic crop."} Set where the facecam and the gameplay are in the stream picture.</span>
        <div class="row2"><button class="edbtn ${ED.adjust ? "pri" : ""}" data-ed="adjust">${ic("sliders")}${ED.adjust ? "Done adjusting" : "Adjust crop on the picture"}</button></div>
        ${ED.adjust ? `<div class="row2"><button class="edbtn ${ED.box === "face" ? "pri" : ""}" data-ed="boxface">▣ Facecam box</button><button class="edbtn ${ED.box === "game" ? "pri" : ""}" data-ed="boxgame">▣ Gameplay box</button></div>
          <span class="sub" style="color:#9c968f">Drag a box to move it, its corner to resize, or drag on the picture to draw the chosen box.</span>` : ""}
        <label>Facecam size for this part<span style="display:flex;gap:8px;align-items:center"><input type="range" min="12" max="60" data-edsize value="${Math.round((x.size || f.size || .32) * 100)}" style="flex:1"><b style="color:#e9e6e3">${Math.round((x.size || f.size || .32) * 100)}%</b></span></label>
        <div class="row2"><button class="edbtn" data-ed="cropall" title="Use this part's crop and facecam size for every part">Use for all parts</button>${x.face || x.game || x.size ? `<button class="edbtn" data-ed="cropreset">Back to automatic</button>` : ""}</div></div>
      <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="edbtn" data-ed="split">${ic("scissors")}Split at playhead</button>${list.length > 1 ? `<button class="edbtn" data-ed="del">${ic("trash")}Delete part</button>` : ""}</div>`;
  } else if (sel.row === "hook") {
    box.innerHTML = `<h3>Big text</h3><label>Text<input type="text" data-edhook value="${esc(n.hook)}" maxlength="60" placeholder="WAIT FOR IT"></label>${pos("hook_pos", "Height on the video", f.hook_pos ?? null, .16)}
      <span class="sub" style="color:#9c968f">Tip: drag the text up or down on the preview.</span>`;
  } else if (sel.row === "caps") {
    box.innerHTML = `<h3>Captions</h3><label style="flex-direction:row;align-items:center;gap:8px;color:#e9e6e3"><input type="checkbox" data-edcap ${n.captions ? "checked" : ""}> Show captions</label>
      <label>Style<select data-edstyle>${Object.entries(S.status.styles || {}).map(([k, l]) => `<option value="${esc(k)}" ${k === n.style ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>${pos("cap_pos", "Height on the video", f.cap_pos ?? null, .72)}`;
  } else box.innerHTML = `<h3>Select something</h3><span class="sub">Click a part of a track.</span>`;
}
function edCropOf(seg) {     // the boxes shown for a part: its own, else what the clip uses
  const f = CE.fr.framing || {};
  return {face: seg?.face || CE.plan?.cam_box || f.face || [0.02, 0.02, 0.26, 0.3], game: seg?.game || f.game || [0, 0, 1, 1]};
}
function edSrcView() {
  const pv = $("#edprev"); if (!pv) return;
  const img = CE.vid && CE.vid.readyState >= 2 ? CE.vid : CE.img, iw = img?.videoWidth || img?.naturalWidth || 16, ih = img?.videoHeight || img?.naturalHeight || 9;
  if (!ED.adjust) { if (!$("#edcv") || $("#edsrc")) pv.innerHTML = `<canvas id="edcv"></canvas>`; return; }
  let wrap = $("#edsrc");
  if (!wrap) {      // the stream picture with the crop boxes, and the finished vertical frame next to it
    pv.innerHTML = `<div class="edsplit"><div class="edsrc" id="edsrc"><canvas id="edsrccv"></canvas><div class="edbox face" data-edbox="face"><span class="tag">Facecam</span><span class="hd" data-edhd="face"></span></div><div class="edbox game" data-edbox="game"><span class="tag">Gameplay</span><span class="hd" data-edhd="game"></span></div></div>
      <div class="edres"><canvas id="edcv"></canvas><span>Result</span></div></div>`;
    wrap = $("#edsrc");
  }
  const pr = pv.getBoundingClientRect(), resW = (pr.height - 40) * 9 / 16, k = Math.min((pr.width - resW - 50) / iw, (pr.height - 20) / ih);
  wrap.style.width = iw * k + "px"; wrap.style.height = ih * k + "px";
  const rc = $("#edcv"); if (rc) rc.style.height = (pr.height - 40) + "px";
  const cv = $("#edsrccv"); if (cv.width !== iw) { cv.width = iw; cv.height = ih; }
  if (img) cv.getContext("2d").drawImage(img, 0, 0, iw, ih);
  const seg = segs()[ED.sel.i], c = ED.live || edCropOf(seg);
  for (const kind of ["face", "game"]) { const b = c[kind], el = wrap.querySelector(`[data-edbox="${kind}"]`);
    Object.assign(el.style, {left: b[0] * 100 + "%", top: b[1] * 100 + "%", width: b[2] * 100 + "%", height: b[3] * 100 + "%", zIndex: ED.box === kind ? 3 : 2}); }
}
function edLoop() {
  cancelAnimationFrame(ED.raf);
  if (!$("#xed").open) return;
  edSrcView();
  const cv = $("#edcv"); if (!cv) return;
  const f = CE.fr.framing || {};
  let list = f.segments || null, t = edT();
  if (ED.adjust && list && list[ED.sel.i]) {
    // while adjusting, the result shows the part being adjusted, with the boxes exactly as they are right now
    const sel = list[ED.sel.i];
    if (t < sel.a || t >= sel.b) t = sel.a + Math.min(.5, (sel.b - sel.a) / 2);
    if (ED.live) list = list.map((x, i) => i === ED.sel.i ? {...x, face: ED.live.face, game: ED.live.game} : x);
  }
  paint(cv, CE.vid && CE.vid.readyState >= 2 ? CE.vid : CE.img, {...formNow(), face: f.face, game: f.game, size: f.size, res: f.res, scale: .5,
    hook_pos: f.hook_pos ?? null, cap_pos: f.cap_pos ?? null, plan: CE.plan, t, segments: list, guides: !!ED.textDrag});
  edHead();
  ED.raf = requestAnimationFrame(edLoop);
}
function edSeek(t) { t = Math.max(0, Math.min(edLen(), t)); TL.cur = t; if (CE.vid && CE.vid.readyState >= 1) CE.vid.currentTime = CE.fr.start + t; edHead(); }
// clicks: toolbar, blocks, inspector
document.addEventListener("click", e => {
  if (!$("#xed").open) { if (e.target.closest("[data-edopen]")) { e.preventDefault(); openEditor(); } return; }
  const b = e.target.closest("[data-ed], [data-edb], [data-edsel], [data-edlay]"); if (!b) return;
  if (b.dataset.edb != null && !ED.moved) { ED.sel = {row: "layout", i: +b.dataset.edb}; const sgx = segs()[ED.sel.i]; if (sgx) edSeek(sgx.a + .05); return edDraw(); }
  if (b.dataset.edsel) {
    if (b.dataset.edsel === "caps" && !formNow().captions) { edPush(); edSetField("captions", true); }
    ED.sel = {row: b.dataset.edsel, i: 0}; return edDraw();
  }
  if (b.dataset.edlay) {
    const l = segs().map(x => ({...x})), cur = l[ED.sel.i]; if (!cur) return;
    edPush(); cur.layout = b.dataset.edlay;
    const t = edT(); if (t < cur.a || t >= cur.b) edSeek(cur.a + Math.min(.5, (cur.b - cur.a) / 2));     // show the part you just changed
    return edSegs(l);
  }
  const a = b.dataset.ed;
  if (a === "close") { $("#xed").close(); return; }
  if (a === "save") { $("#xed").close(); setTimeout(() => $('#clipdlg [data-act="remake"]')?.click(), 50); return; }
  if (a === "undo") return edUndo();
  if (a === "redo") return edRedo();
  if (a === "split") return edSplit();
  if (a === "del") return edDelete();
  if (a === "play") { if (!CE.vid) return; CE.vid.paused ? CE.vid.play().catch(() => {}) : CE.vid.pause(); return edHead(); }
  if (a === "back" || a === "fwd") return edSeek(edT() + (a === "back" ? -1 : 1));
  if (a === "fit") { edZoomFit(); $("#edzoom").value = ED.zoom; return edDraw(); }
  if (a === "scenes") { edPush(); ED.sel = {row: "layout", i: 0}; return edSegs(fromScenes()); }
  if (a === "adjust") { ED.adjust = !ED.adjust; ED.box = ED.box || "face"; if (CE.vid && ED.adjust) CE.vid.pause(); $("#edprev").innerHTML = ""; edInspector(); return edLoop(); }
  if (a === "boxface" || a === "boxgame") { ED.box = a === "boxface" ? "face" : "game"; return edInspector(); }
  if (a === "cropall") { const l = segs().map(x => ({...x})), cur = l[ED.sel.i]; if (!cur) return; edPush();
    const c = edCropOf(cur); l.forEach(x => { x.face = cur.face || c.face; x.game = cur.game || c.game; if (cur.size) x.size = cur.size; }); toast("Every part now uses this crop", "ok"); return edSegs(l); }
  if (a === "cropreset") { const l = segs().map(x => ({...x})), cur = l[ED.sel.i]; if (!cur) return; edPush(); delete cur.face; delete cur.game; delete cur.size; return edSegs(l); }
});
document.addEventListener("input", e => {
  if (!$("#xed").open) return;
  const t = e.target;
  if (t.id === "edzoom") { const sc = $("#edscroll"), mid = (sc.scrollLeft + sc.clientWidth / 2) / ED.zoom; ED.zoom = +t.value; edDraw(); sc.scrollLeft = mid * ED.zoom - sc.clientWidth / 2; return; }
  if (t.matches("[data-edhook]")) { if (!ED.typing) { edPush(); ED.typing = true; } edSetField("hook", t.value); clearTimeout(ED.tt); ED.tt = setTimeout(() => { ED.typing = false; edDraw(); $("[data-edhook]")?.focus(); }, 900); return; }
  if (t.matches("[data-edsize]")) {
    const l = segs(), cur = ED.sel.row === "layout" ? l[ED.sel.i] : null;
    if (cur) cur.size = +t.value / 100; else CE.fr.framing.size = +t.value / 100;
    t.nextElementSibling.textContent = t.value + "%"; edSave(); return;
  }
  if (t.matches("[data-edpos]")) { const k = t.dataset.edpos; CE.fr.framing[k] = +t.value / 100; t.nextElementSibling.textContent = t.value + "%"; const a = $(`[data-edauto="${k}"]`); if (a) a.checked = false; edSave(); }
});
document.addEventListener("change", e => {
  if (!$("#xed").open) return;
  const t = e.target;
  if (t.matches("[data-edsize], [data-edpos]")) edPush();
  if (t.matches("[data-edauto]")) { edPush(); const k = t.dataset.edauto; CE.fr.framing[k] = t.checked ? null : +$(`[data-edpos="${k}"]`).value / 100; edSave(); edInspector(); }
  if (t.matches("[data-edcap]")) { edPush(); edSetField("captions", t.checked); edDraw(); }
  if (t.matches("[data-edstyle]")) { edPush(); edSetField("style", t.value); edDraw(); }
});
// dragging: playhead / ruler scrub, keyframes and block edges, text on the preview
document.addEventListener("pointerdown", e => {
  if (!$("#xed").open) return;
  const src = e.target.closest?.("#edsrc");
  if (src && ED.adjust) {
    const seg = segs()[ED.sel.i]; if (!seg) return;
    const r = src.getBoundingClientRect(), P = ev => [Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height))];
    const start = P(e), hd = e.target.closest("[data-edhd]"), bx = e.target.closest("[data-edbox]");
    const kind = hd ? hd.dataset.edhd : bx ? bx.dataset.edbox : ED.box, how = hd ? "size" : bx ? "move" : "draw";
    ED.live = edCropOf(seg); const o = [...ED.live[kind]]; ED.box = kind; edPush();
    const move = ev => { const p2 = P(ev); let b;
      if (how === "draw") b = [Math.min(start[0], p2[0]), Math.min(start[1], p2[1]), Math.abs(p2[0] - start[0]), Math.abs(p2[1] - start[1])];
      else if (how === "move") b = [Math.max(0, Math.min(1 - o[2], o[0] + p2[0] - start[0])), Math.max(0, Math.min(1 - o[3], o[1] + p2[1] - start[1])), o[2], o[3]];
      else b = [o[0], o[1], Math.max(.03, Math.min(1 - o[0], o[2] + p2[0] - start[0])), Math.max(.03, Math.min(1 - o[1], o[3] + p2[1] - start[1]))];
      ED.live[kind] = b.map(v => Math.round(v * 10000) / 10000); };
    const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up);
      const b = ED.live[kind]; if (b[2] < .02 || b[3] < .02) { ED.live = null; ED.undo.pop(); return; }
      const l = segs().map(x => ({...x})); l[ED.sel.i][kind] = b; ED.live = null; edSegs(l); };
    addEventListener("pointermove", move); addEventListener("pointerup", up); e.preventDefault(); return;
  }
  const content = $("#edcontent"), cv = e.target.closest?.("#edcv");
  if (cv) {     // grab the big text or captions on the preview
    const r = cv.getBoundingClientRect(), shown = Math.min(r.height, r.width * 16 / 9), top = r.top + (r.height - shown) / 2, yOf = ev => Math.max(.04, Math.min(.92, (ev.clientY - top) / shown));
    const f = CE.fr.framing, at = textAt({layout: formNow().layout, size: f.size, hook_pos: f.hook_pos, cap_pos: f.cap_pos}), y = yOf(e);
    const which = Math.abs(y - at.hook) <= Math.abs(y - at.cap) ? "hook_pos" : "cap_pos";
    if (Math.min(Math.abs(y - at.hook), Math.abs(y - at.cap)) > .12) return;
    edPush(); ED.textDrag = true;
    const move = ev => { const v = yOf(ev); f[which] = Math.round((which === "hook_pos" ? Math.max(.04, v - 32 / H) : v) * 1000) / 1000; };
    const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); ED.textDrag = false; edSave(); edInspector(); };
    addEventListener("pointermove", move); addEventListener("pointerup", up); e.preventDefault(); return;
  }
  if (!content || !content.contains(e.target)) return;
  const r = content.getBoundingClientRect(), tAt = ev => Math.max(0, Math.min(edLen(), (ev.clientX - r.left) / ED.zoom));
  const k = e.target.closest("[data-edk]");
  ED.moved = false;
  if (k) {      // move a keyframe (the change from one layout to the next)
    const i = +k.dataset.edk, list = segs().map(x => ({...x})); edPush();
    const move = ev => { const t = Math.max(list[i - 1].a + .2, Math.min(list[i].b - .2, tAt(ev))); list[i - 1].b = t; list[i].a = t; ED.moved = true;
      CE.fr.framing.segments = list; edDraw(); edSeek(t); };
    const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); if (ED.moved) edSegs(list); else ED.undo.pop(); setTimeout(() => ED.moved = false, 0); };
    addEventListener("pointermove", move); addEventListener("pointerup", up); e.preventDefault(); return;
  }
  if (e.target.closest("[data-edb], [data-edsel]") && !e.target.closest("[data-edph]")) { edSeek(tAt(e)); return; }
  // ruler, empty track space or the playhead: scrub
  edSeek(tAt(e));
  const was = CE.vid && !CE.vid.paused; if (was) CE.vid.pause();
  const move = ev => edSeek(tAt(ev));
  const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); if (was) CE.vid.play().catch(() => {}); };
  addEventListener("pointermove", move); addEventListener("pointerup", up);
});
document.addEventListener("dblclick", e => {
  if (!$("#xed").open || !e.target.closest('[data-edrow="layout"]')) return;
  const r = $("#edcontent").getBoundingClientRect(); edSeek((e.clientX - r.left) / ED.zoom); edSplit();
});
document.addEventListener("keydown", e => {
  if (!$("#xed").open || e.target.matches?.("input[type=text], textarea, select")) return;
  const k = e.key.toLowerCase(), mod = e.metaKey || e.ctrlKey;
  if (k === " ") { e.preventDefault(); if (CE.vid) { CE.vid.paused ? CE.vid.play().catch(() => {}) : CE.vid.pause(); } }
  else if (k === "s" && !mod) { e.preventDefault(); edSplit(); }
  else if (k === "delete" || k === "backspace") { e.preventDefault(); edDelete(); }
  else if (k === "z" && mod) { e.preventDefault(); e.shiftKey ? edRedo() : edUndo(); }
  else if (k === "y" && mod) { e.preventDefault(); edRedo(); }
  else if (k === "arrowleft" || k === "arrowright") { e.preventDefault(); if (CE.vid) CE.vid.pause(); edSeek(edT() + (k === "arrowleft" ? -1 : 1) * (e.shiftKey ? 1 : 1 / 30)); }
  else if (k === "=" || k === "+") { ED.zoom = Math.min(240, ED.zoom * 1.25); $("#edzoom").value = ED.zoom; edDraw(); }
  else if (k === "-") { ED.zoom = Math.max(8, ED.zoom / 1.25); $("#edzoom").value = ED.zoom; edDraw(); }
});
$("#xed").addEventListener("close", () => { ED.adjust = false; ED.live = null; cancelAnimationFrame(ED.raf); if (CE.vid) { CE.vid.muted = true; } drawTimeline(); startLive(); });

/* ------------------------------------------------------------ streamer setup and the add bar: picture cards too */
const _drawCreatorForm = drawCreatorForm;
window.drawCreatorForm = function () {
  _drawCreatorForm();
  const box = $("#cform"), c = creator(); if (!box || !c) return;
  if (!$("#cform [data-xframec]")) box.insertAdjacentHTML("afterbegin", `<div class="card"><h2>Framing</h2><p class="help">Where the facecam and the game are, the layout (face + gameplay, camera corners, circle, side by side…), resolution and frame rate for this streamer's clips.</p>
    <button class="btn primary" data-xframec>${ic("sliders")}Open the framing editor</button></div>`);
  const sel = box.querySelector('select[data-k="layout"]');
  if (sel && !box.querySelector(".laycards")) {
    const lab = sel.closest("label"); lab.style.display = "none";
    lab.insertAdjacentHTML("afterend", `<div class="f span" style="grid-column:1/-1;display:flex;flex-direction:column;gap:6px"><span style="font-weight:600;font-size:13px;color:var(--dim)">Layout</span>${layoutCards("data-slay", sel.value)}</div>`);
    paintCards(box, null);
  }
};
document.addEventListener("click", e => {
  const card = e.target.closest("[data-slay]"); if (!card) return;
  const sel = $('#cform select[data-k="layout"]'); sel.value = card.dataset.slay;
  $$("#cform [data-slay]").forEach(b => b.classList.toggle("on", b === card));
  sel.dispatchEvent(new Event("input", {bubbles: true})); sel.dispatchEvent(new Event("change", {bubbles: true}));
});
const _drawAdd = drawAdd;
window.drawAdd = function (variant) {
  _drawAdd(variant);
  $$('.tile-o[data-seg="o_layout"]').forEach(t => {
    const k = t.dataset.v, p = t.querySelector(".lay-prev"); if (!p || p.querySelector("canvas")) return;
    p.innerHTML = `<canvas data-lay="${esc(k)}" style="height:52px;border-radius:5px"></canvas>`;
    t.title = (LAYOUT_SHORT[k] || k) + ": " + (DESC[k] || "");
  });
  paintCards(document, null);
};
document.addEventListener("click", e => {
  if (e.target.closest("[data-xframe]")) { e.preventDefault(); openFrame({jid: D.jid, cid: D.cid, label: "This clip"}); }
  if (e.target.closest("[data-xframec]")) { e.preventDefault(); const c = creator(); openFrame({creator: c.id, label: c.name}); }
});
})();
