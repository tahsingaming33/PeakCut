"""Framing add-on: NeonClipping's layouts and hand-drawn facecam / gameplay boxes, in PeakCut.

New layouts (they join PeakCut's own list, so every layout picker shows them):
  stack     Face + gameplay       camera above the action
  bottom    Gameplay + face       camera below the action
  gameonly  Gameplay only         just the chosen game area
  pip_tl .. pip_br                camera floating in a corner
  circle    Circle camera         round camera above the gameplay
  side      Side by side          camera and gameplay in two columns

Where the camera and the game are in the source comes from, in this order: boxes drawn for this clip, boxes saved
for the streamer, the webcam PeakCut found by itself, or (when asked) a fresh look for it. Boxes are stored as parts
of the frame (0..1), so they still fit when a stream changes size.

Each streamer can also pick an output resolution (720 or 1080) and frame rate (keep, 24, 30 or 60); that applies to
every layout, PeakCut's own too. attach(app) adds the routes and hooks into render.py without editing it.
"""
from __future__ import annotations

import json
import math
import re
import subprocess
import threading
import time
import traceback
from pathlib import Path

from fastapi import Body, HTTPException
from fastapi.responses import Response

from . import brain, config, creators, ctx, facecam, jobs, render

NEW = {"stack": "Face + gameplay: camera above the action", "bottom": "Gameplay + face: camera below the action",
       "gameonly": "Gameplay only: just your chosen game area",
       "pip_tl": "Gameplay, camera top-left", "pip_tr": "Gameplay, camera top-right",
       "pip_bl": "Gameplay, camera bottom-left", "pip_br": "Gameplay, camera bottom-right",
       "circle": "Gameplay with a round camera", "side": "Side by side: camera and gameplay columns"}
NEEDS_CAM = {"stack", "bottom", "pip_tl", "pip_tr", "pip_bl", "pip_br", "circle", "side"}
_STORE = config.DATA_DIR / "x_framing.json"
_lock = threading.RLock()
_tl = threading.local()
W, H = render.W, render.H
DEFAULT = {"face": None, "game": None, "size": 0.32, "res": 1080, "fps": 30, "auto": True, "switch": True,
           "hook_pos": None, "cap_pos": None}   # None: PeakCut places the big text and captions itself


# ------------------------------------------------------------------ saved framing per streamer

def _load() -> dict:
    try:
        return json.loads(_STORE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _box(v):
    """A box as parts of the frame: [x, y, w, h], each 0..1, or None."""
    if not v:
        return None
    try:
        x, y, w, h = (float(a) for a in v)
    except (TypeError, ValueError):
        raise ValueError("A box needs four numbers.")
    if not all(math.isfinite(a) for a in (x, y, w, h)):
        raise ValueError("That box isn't valid.")
    x, y = max(0.0, min(0.98, x)), max(0.0, min(0.98, y))
    w, h = max(0.02, min(1 - x, w)), max(0.02, min(1 - y, h))
    return [round(x, 4), round(y, 4), round(w, 4), round(h, 4)]


def clean(body: dict) -> dict:
    out = {}
    if "face" in body:
        out["face"] = _box(body["face"])
    if "game" in body:
        out["game"] = _box(body["game"])
    if "size" in body:
        s = float(body["size"] or 0.32)
        out["size"] = round(max(0.12, min(0.6, s)), 3) if math.isfinite(s) else 0.32
    if "res" in body:
        out["res"] = 720 if int(body["res"] or 1080) == 720 else 1080
    if "fps" in body:
        f = int(body["fps"] or 0)
        out["fps"] = f if f in (0, 24, 30, 60) else 0
    if "auto" in body:
        out["auto"] = bool(body["auto"])
    if "switch" in body:
        out["switch"] = bool(body["switch"])
    if "segments" in body:
        out["segments"] = clean_segments(body["segments"])
    for key in ("hook_pos", "cap_pos"):
        if key in body:
            v = body[key]
            try:
                v = None if v in (None, "", "auto") else round(max(.04, min(.92, float(v))), 3)
            except (TypeError, ValueError):
                v = None
            out[key] = v
    return out


SEG_KINDS = set(NEW) | {"full_face", "full", "blur"}


def clean_segments(v) -> list:
    """A clip's layout timeline: parts of the clip (seconds from its start), each with its own layout."""
    out = []
    for x in (v if isinstance(v, list) else [])[:40]:
        try:
            a, b, kind = float(x.get("a", 0)), float(x.get("b", 0)), str(x.get("layout") or "")
        except (AttributeError, TypeError, ValueError):
            continue
        if kind in SEG_KINDS and math.isfinite(a) and math.isfinite(b) and 0 <= a < b <= 600:
            seg = {"a": round(a, 2), "b": round(b, 2), "layout": kind}
            for k in ("face", "game"):           # this part's own crop: where the camera / the game is (parts of the frame)
                try:
                    if x.get(k):
                        seg[k] = _box(x[k])
                except ValueError:
                    pass
            try:
                if x.get("size") is not None:
                    seg["size"] = round(max(.12, min(.6, float(x["size"]))), 3)
            except (TypeError, ValueError):
                pass
            out.append(seg)
    out.sort(key=lambda x: x["a"])
    return out


def for_creator(uid: str, cid: str) -> dict:
    return {**DEFAULT, **(_load().get(uid, {}).get(cid or "_none") or {})}


def save_creator(cid: str, body: dict) -> dict:
    if cid and not creators.get(cid):
        raise ValueError("That streamer no longer exists.")
    with _lock:
        d = _load()
        mine = d.setdefault(ctx.uid(), {})
        mine[cid or "_none"] = {**for_creator(ctx.uid(), cid), **clean(body)}
        tmp = _STORE.with_suffix(".tmp")
        tmp.write_text(json.dumps(d, indent=1), encoding="utf-8")
        tmp.replace(_STORE)
    if cid and body.get("layout") in render.LAYOUTS:
        creators.update(cid, {"layout": body["layout"]})
    return for_creator(ctx.uid(), cid)


# ------------------------------------------------------------------ geometry (NeonClipping's, at 1080x1920)

def geometry(name: str, top: float = .32, width: int = W, height: int = H) -> dict:
    h = int(top * height) // 2 * 2
    game = {"source": "game", "x": 0, "y": 0, "w": width, "h": height}
    if name == "gameonly":
        layers = [game]
    elif name in ("stack", "bottom"):
        cam = {"source": "cam", "x": 0, "y": 0 if name == "stack" else height - h, "w": width, "h": h}
        layers = [{**game, "y": h if name == "stack" else 0, "h": height - h}, cam]
    elif name == "side":
        w = int(top * width) // 2 * 2
        layers = [{**game, "x": w, "w": width - w}, {"source": "cam", "x": 0, "y": 0, "w": w, "h": height}]
    else:
        w = min(int(top * width) // 2 * 2, int(height * .45) // 2 * 2)
        size = w if name == "circle" else int(w * .9) // 2 * 2
        margin = int(width * 36 / 1080) // 2 * 2
        layers = [game, {"source": "cam", "x": width - w - margin if name in ("pip_tr", "pip_br") else margin,
                         "y": height - size - round(180 * height / 1920) if name in ("pip_bl", "pip_br") else round(72 * height / 1920),
                         "w": w, "h": size, "circle": name == "circle"}]
    return {"layers": layers, "width": width, "height": height}


def text_positions(name: str, top: float = .32) -> tuple[int, int]:
    """Where the hook and the captions go so they do not cover the camera."""
    cams = [l for l in geometry(name, top)["layers"] if l["source"] == "cam"]
    cam = cams[0] if cams else None
    hook_y, cap_y = 300, 1380
    if cam and cam["y"] < 100 and name != "side":
        hook_y = cam["y"] + cam["h"] + 30
    if cam and cam["y"] > 900:
        cap_y = min(cap_y, cam["y"] - 140)
    if name in ("stack",):
        cap_y = max(cap_y, hook_y + 400)
    return hook_y, cap_y


def graph(name: str, face_px, game_px, top: float, fps: int, spans=None) -> str:  # spans: kept for old callers
    """The ffmpeg filter that builds the frame. Ends in [v0]; like render._filter.
    spans: moments (seconds into the clip) when the stream shows only the camera or only the game: the whole picture
    then fills the screen instead of the split layout."""
    spec = geometry(name, top)
    layers = spec["layers"]
    if not face_px:     # no camera found: the game area (or the whole picture) fills the screen
        layers = [{"source": "game", "x": 0, "y": 0, "w": W, "h": H}]
        spans = None
    head = f"[0:v]{'fps=' + str(fps) + ',' if fps else ''}null[sx];"
    parts = []
    n = len(layers) + (1 if spans else 0)
    if n > 1:
        parts.append("[sx]split=" + str(n) + "".join(f"[s{i}]" for i in range(n)))
    for i, layer in enumerate(layers):
        src = f"[s{i}]" if len(layers) > 1 else "[sx]"
        x, y, w, h = face_px if layer["source"] == "cam" else game_px
        crop = f"crop={w}:{h}:{x}:{y},"
        mask = (",format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lte(pow(X-W/2,2)+pow(Y-H/2,2),pow(min(W,H)/2,2)),255,0)'"
                if layer.get("circle") else "")
        parts.append(f"{src}{crop}scale={layer['w']}:{layer['h']}:force_original_aspect_ratio=increase,crop={layer['w']}:{layer['h']},setsar=1{mask}[p{i}]")
    first = layers[0]
    parts.append(f"[p0]pad={W}:{H}:{first['x']}:{first['y']}:black[b0]")
    for i, layer in enumerate(layers[1:], 1):
        parts.append(f"[b{i - 1}][p{i}]overlay={layer['x']}:{layer['y']}:shortest=1[b{i}]")
    if spans:
        when = "+".join(f"between(t,{a:.2f},{b:.2f})" for a, b in spans)
        parts.append(f"[s{len(layers)}]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1,format=yuv420p[full]")
        parts.append(f"[b{len(layers) - 1}]format=yuv420p,setsar=1[base]")
        parts.append(f"[base][full]overlay=0:0:enable='{when}'[v0]")
    else:
        parts.append(f"[b{len(layers) - 1}]format=yuv420p,setsar=1[v0]")
    return head + ";".join(parts) + ";"


# ------------------------------------------------------------------ the stream switches scenes

def plan_scenes(src, start: float, dur: float, hint_face, src_w: int, src_h: int) -> dict:
    """What the stream shows, moment by moment, in this clip (looked at twice a second with the face finder):
      split  the game with a small webcam overlay  -> the chosen camera layout, camera box found in this clip
      cam    a big face: the streamer switched to a full-screen camera  -> full screen, centred on the face
      none   no face for 3+ seconds: only the game  -> full screen
    Returns the time spans of each kind, the webcam box for split moments and where the face is for cam moments."""
    try:
        import numpy as np
        from . import nc_facecam
        faces = nc_facecam.Faces()
    except Exception:  # noqa: BLE001  without the face finder the layout simply stays as chosen
        return {}
    sw = 480
    sh = int(round(src_h * sw / src_w / 2)) * 2
    k = sw / src_w
    p = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{max(0.0, start):.2f}", "-t", f"{dur:.2f}", "-i", str(src),
                        "-vf", f"fps=2,scale={sw}:{sh}", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], capture_output=True, timeout=300)
    fb = sw * sh * 3
    count = len(p.stdout) // fb
    if count < 3:
        return {}
    labels, small, big_x = [], [], []
    for i in range(count):
        img = np.frombuffer(p.stdout[i * fb:(i + 1) * fb], dtype=np.uint8).reshape(sh, sw, 3)
        found = [r for r in faces.find(img) if r[4] >= .6 and r[3] >= 6]
        if not found:
            labels.append("none")
            continue
        x, y, w, h, _ = max(found, key=lambda r: r[2] * r[3])
        if h >= sh * .13:
            labels.append("cam")
            big_x.append((x + w / 2) / k)
        else:
            labels.append("split")
            small += [r for r in found if r[3] < sh * .13]
    sm = []
    for i in range(count):                     # each moment takes the most common label of the 2.5 seconds around it
        win = labels[max(0, i - 2): i + 3]
        sm.append(max(set(win), key=win.count))
    runs, i = [], 0
    while i < count:
        j = i
        while j < count and sm[j] == sm[i]:
            j += 1
        runs.append([sm[i], i / 2, min(dur, j / 2)])
        i = j
    for r in runs:                              # too short to be a real scene change: count it as its neighbour
        if (r[0] == "cam" and r[2] - r[1] < 1.5) or (r[0] == "none" and r[2] - r[1] < 3):
            r[0] = "?"
    kinds = [r[0] for r in runs if r[0] != "?"] or ["split"]
    for idx, r in enumerate(runs):
        if r[0] == "?":
            before = next((x[0] for x in reversed(runs[:idx]) if x[0] != "?"), None)
            after = next((x[0] for x in runs[idx + 1:] if x[0] != "?"), None)
            r[0] = before or after or kinds[0]
    spans = {"split": [], "cam": [], "none": []}
    for kind, a, b in runs:
        lst = spans[kind]
        if lst and a - lst[-1][1] < .6:
            lst[-1] = (lst[-1][0], b)
        else:
            lst.append((a, b))
    # the webcam box for split moments: the box drawn or found before, if this clip's small faces are inside it;
    # otherwise the webcam found in this very clip, or a box around the small faces
    cam_box = None
    if small:
        cxs = sorted((r[0] + r[2] / 2) / k for r in small)
        cys = sorted((r[1] + r[3] / 2) / k for r in small)
        mx, my = cxs[len(cxs) // 2], cys[len(cys) // 2]
        if hint_face and hint_face[0] <= mx <= hint_face[0] + hint_face[2] and hint_face[1] <= my <= hint_face[1] + hint_face[3] \
                and hint_face[3] < src_h * .6:
            cam_box = list(hint_face)
        if not cam_box:
            try:
                from . import nc_facecam
                r = nc_facecam.detect(str(src))
                c = (r or {}).get("cam") if (r or {}).get("found") else None
                if c and c["w"] < .6 and c["h"] < .6:
                    cam_box = _px([c["x"], c["y"], c["w"], c["h"]], src_w, src_h)
            except Exception:  # noqa: BLE001
                pass
        if not cam_box:
            # a webcam overlay never moves, game characters do: keep only faces seen in the same spot again and again
            fw0 = sorted(r[2] for r in small)[len(small) // 2]
            cell = max(8.0, fw0 * 1.5)
            spots = {}
            for r in small:
                key = (int((r[0] + r[2] / 2) // cell), int((r[1] + r[3] / 2) // cell))
                spots.setdefault(key, []).append(r)
            frames_split = max(1, labels.count("split"))
            steady = [v for v in spots.values() if len(v) >= frames_split * .35]
            keep = [r for v in steady for r in v]
            if keep:
                fw = sorted(r[2] / k for r in keep)[len(keep) // 2]
                fh = sorted(r[3] / k for r in keep)[len(keep) // 2]
                x0 = min(r[0] / k for r in keep) - fw * 1.3
                x1 = max((r[0] + r[2]) / k for r in keep) + fw * 1.3
                y0 = min(r[1] / k for r in keep) - fh * .9
                y1 = max((r[1] + r[3]) / k for r in keep) + fh * 1.8
                x0, y0 = max(0, x0), max(0, y0)
                cam_box = [int(x0) // 2 * 2, int(y0) // 2 * 2, int(min(src_w, x1) - x0) // 2 * 2, int(min(src_h, y1) - y0) // 2 * 2]
    if cam_box and cam_box[2] < cam_box[3] * 1.6:     # webcams are wide (16:9): widen a box found from faces
        want = min(src_w, int(cam_box[3] * 1.75))
        cx = cam_box[0] + cam_box[2] / 2
        x0 = int(max(0, min(src_w - want, cx - want / 2))) // 2 * 2
        cam_box = [x0, cam_box[1], want // 2 * 2, cam_box[3]]
    face_x = sorted(big_x)[len(big_x) // 2] if big_x else None
    total = {kd: sum(b - a for a, b in v) for kd, v in spans.items()}
    base = max(total, key=total.get)
    if base == "split" and not cam_box:
        base = "none"
    return {"spans": spans, "cam_box": cam_box, "face_x": face_x, "base": base}


def _full(src_w: int, src_h: int, face_x=None) -> str:
    """Fill the 9:16 frame with the whole picture, centred on the face when there is one."""
    cw = min(src_w, int(src_h * W / H) // 2 * 2)
    x = (src_w - cw) // 2 if face_x is None else int(max(0, min(src_w - cw, face_x - cw / 2))) // 2 * 2
    return f"crop={cw}:{src_h - src_h % 2}:{x}:0,scale={W}:{H},setsar=1,format=yuv420p"


def graph_scenes(name: str, plan: dict, game_px, top: float, fps: int, src_w: int, src_h: int) -> str:
    """Like graph(), but the picture changes with the stream: camera layout while the webcam overlay is on, full
    screen on the face while only the camera is on, full screen while only the game is on."""
    spans, base = plan["spans"], plan["base"]
    head = f"[0:v]{'fps=' + str(fps) + ',' if fps else ''}null[sx];"
    others = [kd for kd in ("split", "cam", "none") if kd != base and spans.get(kd)]
    n = 1 + len(others)
    parts = [("[sx]split=" + str(n) + "".join(f"[q{i}]" for i in range(n))) if n > 1 else "[sx]null[q0]"]

    def build(kind, label_in, label_out):
        if kind == "split":
            g = graph(name, plan["cam_box"], game_px, top, 0).replace("[0:v]null[sx];", "")
            g = g.replace("[sx]", label_in)
            g = re.sub(r"\[(s\d+|p\d+|b\d+)\]", lambda m: f"[{label_out}_{m.group(1)}]", g)
            return g.rstrip(";").replace("[v0]", f"[{label_out}]")
        return f"{label_in}{_full(src_w, src_h, plan['face_x'] if kind == 'cam' else None)}[{label_out}]"

    parts.append(build(base, "[q0]", "base0"))
    last = "base0"
    for i, kd in enumerate(others, 1):
        parts.append(build(kd, f"[q{i}]", f"alt{i}"))
        when = "+".join(f"between(t,{a:.2f},{b:.2f})" for a, b in spans[kd])
        parts.append(f"[{last}][alt{i}]overlay=0:0:enable='{when}'[m{i}]")
        last = f"m{i}"
    parts.append(f"[{last}]format=yuv420p,setsar=1[v0]")
    return head + ";".join(parts) + ";"


def _variant(kind: str, label_in: str, label_out: str, ctx: dict) -> str:
    """One way to fill the 9:16 frame, as a filter chain from label_in to label_out."""
    if kind in NEW:
        g = graph(kind, ctx.get("cam_box"), ctx.get("game"), ctx.get("size", .32), 0).replace("[0:v]null[sx];", "")
        g = g.replace("[sx]", label_in)
        g = re.sub(r"\[(s\d+|p\d+|b\d+)\]", lambda m: f"[{label_out}_{m.group(1)}]", g)
        return g.rstrip(";").replace("[v0]", f"[{label_out}]")
    if kind == "blur":
        return (f"{label_in}split=2[{label_out}_a][{label_out}_b];"
                f"[{label_out}_a]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,boxblur=6:2,scale={W}:{H},"
                f"eq=brightness=-0.14:saturation=1.15[{label_out}_bg];"
                f"[{label_out}_b]scale={W}:-2[{label_out}_fg];[{label_out}_bg][{label_out}_fg]overlay=0:(H-h)/2,setsar=1,format=yuv420p[{label_out}]")
    face_x = ctx.get("face_x") if kind == "full_face" else None
    return f"{label_in}{_full(ctx['src_w'], ctx['src_h'], face_x)}[{label_out}]"


def _seg_ctx(seg: dict, ctx: dict) -> dict:
    """The crop for one part of the timeline: its own boxes and facecam size, else the clip's."""
    sw, sh = ctx["src_w"], ctx["src_h"]
    out = dict(ctx)
    if seg.get("face"):
        out["cam_box"] = _px(seg["face"], sw, sh)
        out["face_x"] = (seg["face"][0] + seg["face"][2] / 2) * sw
    if seg.get("game"):
        out["game"] = _px(seg["game"], sw, sh)
        if seg["layout"] == "full":
            out["face_x"] = (seg["game"][0] + seg["game"][2] / 2) * sw
    if seg.get("size"):
        out["size"] = seg["size"]
    return out


def graph_timeline(segments: list, ctx: dict, fps: int) -> str:
    """The clip follows the timeline you set: each part of the clip gets its own layout and crop."""
    key = lambda x: json.dumps([x["layout"], x.get("face"), x.get("game"), x.get("size")])
    kinds = list(dict.fromkeys(key(x) for x in segments))
    first = {key(x): x for x in reversed(segments)}
    head = f"[0:v]{'fps=' + str(fps) + ',' if fps else ''}null[sx];"
    n = len(kinds)
    parts = [("[sx]split=" + str(n) + "".join(f"[q{i}]" for i in range(n))) if n > 1 else "[sx]null[q0]"]
    def build(k, lin, lout):
        seg = first[k]
        c = _seg_ctx(seg, ctx)
        if seg["layout"] == "full" and seg.get("game"):
            return f"{lin}{_full(c['src_w'], c['src_h'], c['face_x'])}[{lout}]"
        return _variant(seg["layout"], lin, lout, c)
    parts.append(build(kinds[0], "[q0]", "base0"))
    last = "base0"
    for i, kd in enumerate(kinds[1:], 1):
        parts.append(build(kd, f"[q{i}]", f"alt{i}"))
        when = "+".join(f"between(t,{s['a']:.2f},{s['b']:.2f})" for s in segments if key(s) == kd)
        parts.append(f"[{last}][alt{i}]overlay=0:0:enable='{when}'[m{i}]")
        last = f"m{i}"
    parts.append(f"[{last}]format=yuv420p,setsar=1[v0]")
    return head + ";".join(parts) + ";"


def _px(box, sw, sh):
    if not box:
        return None
    x, y, w, h = box
    X, Y = int(x * sw) // 2 * 2, int(y * sh) // 2 * 2
    return [X, Y, max(2, min(sw - X, int(w * sw)) // 2 * 2), max(2, min(sh - Y, int(h * sh)) // 2 * 2)]


# ------------------------------------------------------------------ hooks into render.py

def _settings_for(clip: dict, out_dir: Path):
    job = jobs._jobs.get(Path(out_dir).parent.name) or {}
    fr = for_creator(job.get("user", ""), job.get("creator") or "")
    own = clip.get("frame") or {}
    return job, {**fr, **{k: v for k, v in own.items() if v is not None or k in ("face",)}}


def _hook():
    if getattr(render.render_clip, "_framing", False):
        return
    orig_clip, orig_geo, orig_filter = render.render_clip, render.geometry, render._filter

    def render_clip(src, out_dir, name, clip, words, src_w, src_h):
        job, fr = _settings_for(clip, out_dir)
        face = fr.get("face")
        face_px = _px(face, src_w, src_h) if face else None
        if own_no_face(clip):          # "No facecam" was chosen for this clip
            face_px = None
        else:
            if not face_px and clip.get("facecam") and len(clip["facecam"]) == 4:
                face_px = [int(v) for v in clip["facecam"]]
            if not face_px and clip.get("layout") in NEEDS_CAM and fr.get("auto", True):
                face_px = _find_face(job, src)
        game_px = _px(fr.get("game"), src_w, src_h) or [0, 0, src_w // 2 * 2, src_h // 2 * 2]
        plan = {}
        segments = clean_segments((clip.get("frame") or {}).get("segments"))
        if segments or clip.get("layout") in NEEDS_CAM and fr.get("switch", True) and not own_no_face(clip):
            try:
                plan = plan_scenes(src, float(clip["start"]), float(clip["end"]) - float(clip["start"]), face_px, src_w, src_h)
            except Exception:  # noqa: BLE001  the clip is still made, just without switching
                plan = {}
        _tl.state = {"layout": clip.get("layout"), "face": face_px, "game": game_px, "size": float(fr.get("size") or .32),
                     "fps": int(fr.get("fps") or 0), "res": int(fr.get("res") or 1080), "plan": plan,
                     "hook_pos": fr.get("hook_pos"), "cap_pos": fr.get("cap_pos"),
                     "src_w": src_w, "src_h": src_h, "segments": segments}
        try:
            out = orig_clip(src, out_dir, name, clip, words, src_w, src_h)
        finally:
            _tl.state = None
        out["layout"] = clip.get("layout") if clip.get("layout") in NEW else out.get("layout")
        try:
            ensure_sync(Path(out_dir) / out["file"])      # never let the sound drift from the picture
        except Exception:  # noqa: BLE001
            traceback.print_exc()
        return out

    def geometry(src_w, src_h, layout):
        st = getattr(_tl, "state", None) or {}
        if layout in NEW:
            hook_y, cap_y = text_positions(layout, st.get("size", .32))
            out = (layout, H, hook_y, cap_y)
        else:
            out = orig_geo(src_w, src_h, layout)
        if st.get("hook_pos") is not None or st.get("cap_pos") is not None:     # where you put the text
            lay, fg, hy, cy = out
            hy = int(st["hook_pos"] * H) if st.get("hook_pos") is not None else hy
            cy = int(st["cap_pos"] * H) if st.get("cap_pos") is not None else cy
            out = (lay, fg, hy, cy)
        return out

    def _filter(layout, fg_h, facecam=None):
        st = getattr(_tl, "state", None) or {}
        if st.get("segments"):                       # your own layout timeline for this clip
            plan = st.get("plan") or {}
            fps = st.get("fps") if st.get("fps") is not None else config.OUT_FPS
            fx = plan.get("face_x")
            if fx is None and st.get("face"):
                fx = st["face"][0] + st["face"][2] / 2
            g = graph_timeline(st["segments"], {"cam_box": plan.get("cam_box") or st.get("face"), "game": st.get("game"),
                                                "size": st.get("size", .32), "src_w": st["src_w"], "src_h": st["src_h"],
                                                "face_x": fx}, fps)
            if st.get("res") == 720:
                g = g[: g.rfind("[v0];")] + "[v0x];[v0x]scale=720:1280:flags=lanczos,setsar=1[v0];"
            return g
        if layout in NEW:
            fps = st.get("fps") if st.get("fps") is not None else config.OUT_FPS
            plan = st.get("plan") or {}
            if plan.get("spans") and (plan["base"] != "split" or any(plan["spans"].get(k) for k in ("cam", "none"))):
                g = graph_scenes(layout, plan, st.get("game"), st.get("size", .32), fps, st["src_w"], st["src_h"])
            else:
                g = graph(layout, plan.get("cam_box") or st.get("face"), st.get("game"), st.get("size", .32), fps)
        else:
            g = orig_filter(layout, fg_h, facecam)
            fps = st.get("fps")
            if fps == 0 and st:
                g = g.replace(f"fps={config.OUT_FPS},", "", 1)        # keep the source's own frame rate
            elif fps:
                g = g.replace(f"fps={config.OUT_FPS},", f"fps={fps},", 1)
        if st.get("res") == 720:     # captions are drawn after this, and scale with the picture
            g = g[: g.rfind("[v0];")] + "[v0x];[v0x]scale=720:1280:flags=lanczos,setsar=1[v0];"
        return g

    render_clip._framing = True
    render.render_clip, render.geometry, render._filter = render_clip, geometry, _filter


def ensure_sync(mp4: Path) -> bool:
    """Make sure a finished clip's sound starts together with its picture (both at 0). If the sound starts later,
    silence is put in front of it, so every word keeps its place against the picture but every player (not only
    browsers and Instagram) plays it in sync. The picture is copied as it is. Returns True when a fix was made."""
    def start(kind):
        r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", f"{kind}:0", "-show_entries", "stream=start_time",
                            "-of", "csv=p=0", str(mp4)], capture_output=True, text=True, timeout=30)
        try:
            return float(r.stdout.strip() or 0)
        except ValueError:
            return 0.0
    try:
        a, v = start("a"), start("v")
    except (OSError, subprocess.SubprocessError):
        return False
    if abs(a - v) < 0.02 and abs(v) < 0.02:
        return False
    tmp = mp4.with_name(mp4.stem + ".sync.mp4")
    r = subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(mp4), "-map", "0:v:0", "-map", "0:a:0", "-c:v", "copy",
                        "-af", "aresample=async=1:first_pts=0", "-c:a", "aac", "-b:a", "160k", "-ar", "48000",
                        "-map_metadata", "0", "-movflags", "+faststart", str(tmp)], capture_output=True, timeout=300)
    if r.returncode or not tmp.is_file():
        tmp.unlink(missing_ok=True)
        return False
    tmp.replace(mp4)
    return True


def own_no_face(clip) -> bool:
    return (clip.get("frame") or {}).get("face", "x") is None and "face" in (clip.get("frame") or {})


def _nc_detect(src):
    """NeonClipping's detector (webcam border + a face inside it): parts of the frame, or None."""
    try:
        from . import nc_facecam
        r = nc_facecam.detect(str(src))
        if r and r.get("found") and r.get("cam"):
            c = r["cam"]
            return [c["x"], c["y"], c["w"], c["h"]]
    except Exception:  # noqa: BLE001
        pass
    return None


def _find_face(job: dict, src) -> list | None:
    if job.get("facecam") and len(job["facecam"]) == 4:
        return [int(v) for v in job["facecam"]]
    if job.get("facecam_none"):
        return None
    sw, sh = job.get("width") or 0, job.get("height") or 0
    nc = _nc_detect(src)
    if nc and sw and sh:
        job["facecam"] = _px(nc, sw, sh)
        return job["facecam"]
    try:
        box = facecam.detect(src, ask=brain.look_for_facecam)
    except Exception:  # noqa: BLE001  no webcam is not a failure: the game then fills the screen
        box = None
    if not box:
        job["facecam_none"] = True
        return None
    job["facecam"] = [box["x"], box["y"], box["w"], box["h"]]
    return job["facecam"]


# ------------------------------------------------------------------ frames for the editor

def _source(job: dict, clip: dict | None):
    """The original video a clip was cut from, and where in it the clip starts."""
    if clip and clip.get("src") and Path(clip["src"]).is_file():
        return Path(clip["src"]), max(0.0, float(clip.get("start", 0)) - float(clip.get("src_offset", 0)))
    if job.get("source_path") and Path(job["source_path"]).is_file():
        return Path(job["source_path"]), float((clip or {}).get("start", 0))
    for c in job.get("clips", []):
        if c.get("src") and Path(c["src"]).is_file():
            return Path(c["src"]), 0.0
    return None, 0.0


def latest_source(cid: str):
    """For a streamer's framing: their most recent video that still has its original file."""
    for j in sorted((j for j in jobs.list_jobs() if j.get("creator") == cid), key=lambda j: -j.get("created", 0)):
        full = jobs._jobs.get(j["id"]) or j
        src, _ = _source(full, None)
        if src:
            return full, None
    return None, None


def still(jid: str, cid: str = "", t: float | None = None) -> bytes:
    job = jobs.get(jid)
    if not job:
        raise ValueError("That video is gone.")
    clip = next((c for c in job["clips"] if c["id"] == cid), None) if cid else None
    src, start = _source(job, clip)
    if not src:
        raise ValueError("The original video for this clip was deleted, so there is no picture to frame.")
    at = start if t is None else max(0.0, float(t))
    p = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{at:.2f}", "-i", str(src), "-frames:v", "1", "-vf", "scale=960:-2",
                        "-q:v", "4", "-f", "image2", "-"], capture_output=True, timeout=60)
    if p.returncode or not p.stdout:
        raise ValueError("Could not read a picture from the video.")
    return p.stdout


def detect_box(jid: str, cid: str = ""):
    job = jobs.get(jid)
    if not job:
        raise ValueError("That video is gone.")
    clip = next((c for c in job["clips"] if c["id"] == cid), None) if cid else None
    src, _ = _source(job, clip)
    if not src:
        raise ValueError("The original video was deleted.")
    nc = _nc_detect(src)
    if nc:
        return _box(nc)
    box = facecam.detect(src, ask=brain.look_for_facecam)
    if not box:
        return None
    sw, sh = job.get("width") or 1920, job.get("height") or 1080
    return _box([box["x"] / sw, box["y"] / sh, box["w"] / sw, box["h"] / sh])


def frame_clip(jid: str, cid: str, body: dict):
    job = jobs.get(jid)
    clip = next((c for c in job["clips"] if c["id"] == cid), None) if job else None
    if not clip:
        raise ValueError("That clip is gone.")
    if job["status"] in ("queued", "running") or clip.get("status") in ("queued", "rendering"):
        raise ValueError("This clip is still being made. Try again when it has finished.")
    fr = clean(body)
    clip["frame"] = {**(clip.get("frame") or {}), **fr}
    layout = body.get("layout") if body.get("layout") in render.LAYOUTS else clip.get("layout")
    jobs.request_render(jid, cid, {"layout": layout})
    return jobs.public(job)


# ------------------------------------------------------------------ routes

def attach(app):
    render.LAYOUTS.update(NEW)
    _hook()

    def guard(fn, *a):
        try:
            return fn(*a)
        except ValueError as e:
            raise HTTPException(400, str(e))

    @app.get("/api/x/framing/{cid}")
    def x_get(cid: str):
        cid = "" if cid == "_none" else cid
        job, _ = latest_source(cid) if cid else (None, None)
        c = creators.get(cid) if cid else None
        return {"framing": for_creator(ctx.uid(), cid), "layout": (c or {}).get("layout", "blur"),
                "job": job["id"] if job else None, "src_w": (job or {}).get("width"), "src_h": (job or {}).get("height")}

    @app.put("/api/x/framing/{cid}")
    def x_put(cid: str, body: dict = Body(...)):
        return {"framing": guard(save_creator, "" if cid == "_none" else cid, body)}

    @app.get("/api/x/still/{jid}")
    def x_still(jid: str, cid: str = "", t: float | None = None):
        return Response(guard(still, jid, cid, t), media_type="image/jpeg", headers={"Cache-Control": "no-store"})

    @app.post("/api/x/facecam/{jid}")
    def x_find(jid: str, cid: str = ""):
        return {"face": guard(detect_box, jid, cid)}

    @app.get("/api/x/clipframe/{jid}/{cid}")
    def x_clipframe(jid: str, cid: str):
        job = jobs.get(jid)
        clip = next((c for c in job["clips"] if c["id"] == cid), None) if job else None
        if not clip:
            raise HTTPException(404)
        fr = {**for_creator(ctx.uid(), job.get("creator") or ""), **(clip.get("frame") or {})}
        if not fr.get("face") and clip.get("facecam") and job.get("width"):
            x, y, w, h = clip["facecam"]
            fr["face"] = _box([x / job["width"], y / job["height"], w / job["width"], h / job["height"]])
        src, start = _source(job, clip)
        return {"framing": fr, "layout": clip.get("layout", "blur"), "src_w": job.get("width"), "src_h": job.get("height"),
                "start": start, "length": clip["end"] - clip["start"], "has_source": bool(src), "creator": job.get("creator") or ""}

    @app.get("/api/x/source/{jid}/{cid}")
    def x_source(jid: str, cid: str):
        """The original footage of a clip, for the live preview in the clip editor (seekable)."""
        from fastapi.responses import FileResponse
        job = jobs.get(jid)
        clip = next((c for c in job["clips"] if c["id"] == cid), None) if job else None
        src, _ = _source(job, clip) if clip else (None, 0)
        if not src:
            raise HTTPException(404)
        return FileResponse(src, media_type="video/mp4", headers={"Cache-Control": "no-store"})

    _plans: dict = {}

    @app.get("/api/x/clipplan/{jid}/{cid}")
    def x_clipplan(jid: str, cid: str):
        """The clip's scenes (camera layout / full-screen camera / game only), for the live preview to match the clip."""
        job = jobs.get(jid)
        clip = next((c for c in job["clips"] if c["id"] == cid), None) if job else None
        if not clip:
            raise HTTPException(404)
        src, start = _source(job, clip)
        if not src:
            return {"plan": None}
        key = f"{jid}/{cid}/{clip.get('start')}/{clip.get('end')}"
        if key not in _plans:
            sw, sh = job.get("width") or 1920, job.get("height") or 1080
            fr = {**for_creator(ctx.uid(), job.get("creator") or ""), **(clip.get("frame") or {})}
            hint = _px(fr["face"], sw, sh) if fr.get("face") else ([int(v) for v in clip["facecam"]] if clip.get("facecam") else None)
            try:
                pl = plan_scenes(src, start, float(clip["end"]) - float(clip["start"]), hint, sw, sh)
            except Exception:  # noqa: BLE001
                pl = {}
            if pl:
                cb = pl.get("cam_box")
                pl = {"spans": pl["spans"], "base": pl["base"], "cam_box": [cb[0] / sw, cb[1] / sh, cb[2] / sw, cb[3] / sh] if cb else None,
                      "face_x": pl["face_x"] / sw if pl.get("face_x") is not None else None}
            _plans[key] = pl or None
            while len(_plans) > 200:
                _plans.pop(next(iter(_plans)))
        return {"plan": _plans[key], "switch": {**for_creator(ctx.uid(), job.get("creator") or ""), **(clip.get("frame") or {})}.get("switch", True)}

    def _clip_src(jid, cid):
        job = jobs.get(jid)
        clip = next((c for c in job["clips"] if c["id"] == cid), None) if job else None
        if not clip:
            raise HTTPException(404)
        src, start = _source(job, clip)
        if not src:
            raise HTTPException(404, "The original footage of this clip was deleted.")
        return src, start, float(clip["end"]) - float(clip["start"])

    @app.get("/api/x/strip/{jid}/{cid}")
    def x_strip(jid: str, cid: str, n: int = 30):
        """The editor's video track: n small frames spread over the clip, side by side in one picture."""
        src, start, length = _clip_src(jid, cid)
        n = max(4, min(120, n))
        p = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{start:.2f}", "-t", f"{length:.2f}", "-i", str(src),
                            "-vf", f"fps={n / max(1.0, length):.4f},scale=128:72:force_original_aspect_ratio=increase,crop=128:72,tile={n}x1",
                            "-frames:v", "1", "-q:v", "5", "-f", "image2", "-"], capture_output=True, timeout=120)
        if p.returncode or not p.stdout:
            raise HTTPException(404)
        return Response(p.stdout, media_type="image/jpeg", headers={"Cache-Control": "private, max-age=3600"})

    @app.get("/api/x/wave/{jid}/{cid}")
    def x_wave(jid: str, cid: str):
        """The editor's audio track: the clip's sound as a waveform picture."""
        src, start, length = _clip_src(jid, cid)
        p = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{start:.2f}", "-t", f"{length:.2f}", "-i", str(src),
                            "-filter_complex", "[0:a:0]aformat=channel_layouts=mono,showwavespic=s=1600x80:colors=#6fe3a6:scale=sqrt",
                            "-frames:v", "1", "-f", "image2", "-c:v", "png", "-"], capture_output=True, timeout=120)
        if p.returncode or not p.stdout:
            raise HTTPException(404)
        return Response(p.stdout, media_type="image/png", headers={"Cache-Control": "private, max-age=3600"})

    @app.put("/api/x/clipframe/{jid}/{cid}")
    def x_clipframe_keep(jid: str, cid: str, body: dict = Body(...)):
        job = jobs.get(jid)
        clip = next((c for c in job["clips"] if c["id"] == cid), None) if job else None
        if not clip:
            raise HTTPException(404)
        clip["frame"] = {**(clip.get("frame") or {}), **clean(body)}
        jobs.save(job)
        return {"frame": clip["frame"]}

    @app.post("/api/x/clipframe/{jid}/{cid}")
    def x_frame_clip(jid: str, cid: str, body: dict = Body(...)):
        return guard(frame_clip, jid, cid, body)
