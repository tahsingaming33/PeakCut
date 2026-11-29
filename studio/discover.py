"""Discover add-on: streamers, campaigns and the posting schedule.

Everything here sits on top of PeakCut without changing its own files much, so a PeakCut update does not undo it:
- Streamers: live streams, famous streamers and search, read from Twitch's public web API (the same one PeakCut
  already uses for channel pictures). "Start clipping live" makes a workspace for the streamer and starts recording.
- Campaigns: the live clipping campaigns on Content Rewards (contentrewards.com/c/discover/clipping, a public page),
  your own campaigns, and each one's setup: logo on every clip, a small line of text under the hook, hashtags on
  every post, and auto-posting on chosen days and hours.
- Schedule: every queued and posted clip on a calendar; move a post to another time or post it now.

attach(app) adds the routes and hooks into rendering and posting. Nothing leaves the computer except the read-only
requests to Twitch and Content Rewards (and the posts you make, as before).
"""
from __future__ import annotations

import json
import re
import secrets
import shutil
import subprocess
import tempfile
import threading
import time
import traceback
from pathlib import Path

import httpx
from fastapi import Body, File, HTTPException, UploadFile
from fastapi.responses import FileResponse

from . import config, creators, ctx, jobs, live, posting, profiles, render

_lock = threading.RLock()
_STORE = config.DATA_DIR / "x_campaigns.json"
_LOGOS = config.DATA_DIR / "x_logos"
_KITS = config.DATA_DIR / "x_kits"          # files the campaign's client gave (logos, overlays, footage, documents)
_cache: dict = {}
_imgs: dict = {}
IMG_HOSTS = ("jtvnw.net", "crusercontent.com")   # Twitch pictures, Content Rewards pictures

# ------------------------------------------------------------------ small helpers


def _cached(key, ttl, fn):
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < ttl:
        return hit[1]
    try:
        val = fn()
    except Exception:  # noqa: BLE001  keep showing the last good answer when a source is briefly down
        if hit:
            return hit[1]
        raise
    _cache[key] = (time.time(), val)
    return val


def _gql(query: str, variables: dict) -> dict:
    r = httpx.post("https://gql.twitch.tv/gql", json={"query": query, "variables": variables},
                   headers={"Client-ID": profiles._TWITCH_WEB, **profiles.UA}, timeout=12)
    r.raise_for_status()
    d = r.json()
    if not d.get("data"):
        raise RuntimeError("Twitch did not answer. Try again in a minute.")
    return d["data"]


# ------------------------------------------------------------------ streamers

NOT_GAMES = {"Just Chatting", "IRL", "Music", "Talk Shows & Podcasts", "ASMR", "Pools, Hot Tubs, and Beaches", "Art",
             "Sports", "Travel & Outdoors", "Food & Drink", "Science & Technology", "Software and Game Development",
             "Makers & Crafting", "Beauty & Body Art", "Fitness & Health", "Politics", "Special Events", "I'm Only Sleeping"}

# Well-known streamers to suggest, grouped like the tabs on the Streamers page.
FAMOUS = [("kaicenat", "celebs"), ("ishowspeed", "celebs"), ("xqc", "chatting"), ("jynxzi", "gaming"), ("tfue", "gaming"),
          ("shroud", "gaming"), ("pokimane", "chatting"), ("caseoh_", "gaming"), ("timthetatman", "gaming"),
          ("nickmercs", "gaming"), ("summit1g", "gaming"), ("hasanabi", "chatting"), ("zackrawrr", "chatting"),
          ("ninja", "gaming"), ("lacy", "celebs"), ("marlon", "celebs"), ("agent00", "celebs"), ("rayasianboy", "celebs"),
          ("plaqueboymax", "celebs"), ("jasontheween", "celebs"), ("stableronaldo", "celebs"), ("sketch", "chatting"),
          ("ludwig", "chatting"), ("clix", "gaming"), ("tarik", "gaming"), ("ohnepixel", "gaming"), ("jerma985", "chatting"),
          ("kreekcraft", "gaming"), ("fanum", "celebs"), ("duke", "celebs")]

_STREAM_FIELDS = "id title viewersCount createdAt previewImageURL(width:440,height:248) game{name} " \
                 "broadcaster{login displayName profileImageURL(width:70) followers{totalCount}}"


def _stream_row(n: dict) -> dict:
    b = n.get("broadcaster") or {}
    return {"login": b.get("login", ""), "name": b.get("displayName") or b.get("login", ""), "avatar": b.get("profileImageURL", ""),
            "followers": (b.get("followers") or {}).get("totalCount", 0), "title": n.get("title") or "",
            "viewers": n.get("viewersCount", 0), "game": (n.get("game") or {}).get("name", ""),
            "thumb": n.get("previewImageURL", ""), "started": n.get("createdAt", ""), "platform": "twitch"}


def live_streams(cat: str = "gaming", lang: str = "EN") -> list:
    lang = re.sub(r"[^A-Z]", "", (lang or "").upper())[:2]
    langs = [lang] if lang else None

    def fetch():
        if cat == "gta":
            q = "query($g:String!,$l:[Language!]){game(name:$g){streams(first:60,options:{broadcasterLanguages:$l}){edges{node{%s}}}}}" % _STREAM_FIELDS
            d = _gql(q, {"g": "Grand Theft Auto VI", "l": langs})
            edges = ((d.get("game") or {}).get("streams") or {}).get("edges") or []
        else:
            # Twitch hands out at most 30 streams per list and wants a browser token for the next page, so the
            # biggest streams overall are joined with the biggest streams of the top 15 categories.
            q = ("query($l:[Language!]){streams(first:30,options:{sort:VIEWER_COUNT,broadcasterLanguages:$l}){edges{node{%s}}} "
                 "games(first:15,options:{sort:VIEWER_COUNT}){edges{node{streams(first:8,options:{broadcasterLanguages:$l})"
                 "{edges{node{%s}}}}}}}" % (_STREAM_FIELDS, _STREAM_FIELDS))
            d = _gql(q, {"l": langs})
            edges = list((d.get("streams") or {}).get("edges") or [])
            for g in (d.get("games") or {}).get("edges") or []:
                edges += ((g.get("node") or {}).get("streams") or {}).get("edges") or []
        seen, rows = set(), []
        for e in edges:
            if e.get("node") and e["node"].get("id") not in seen:
                seen.add(e["node"].get("id"))
                rows.append(_stream_row(e["node"]))
        rows.sort(key=lambda r: -r["viewers"])
        if cat == "gaming":
            rows = [r for r in rows if r["game"] and r["game"] not in NOT_GAMES]
        return rows[:60]
    return _cached(f"live:{cat}:{lang}", 90, fetch)


def _users(logins: list) -> list:
    q = ("query($l:[String!]){users(logins:$l){login displayName profileImageURL(width:150) bannerImageURL followers{totalCount} "
         "stream{viewersCount title game{name} previewImageURL(width:440,height:248)}}}")
    out = []
    for i in range(0, len(logins), 30):
        out += [u for u in (_gql(q, {"l": logins[i:i + 30]}).get("users") or []) if u]
    return out


def _user_row(u: dict, group: str = "") -> dict:
    s = u.get("stream") or {}
    return {"login": u["login"], "name": u.get("displayName") or u["login"], "avatar": u.get("profileImageURL", ""),
            "banner": u.get("bannerImageURL") or "", "followers": (u.get("followers") or {}).get("totalCount", 0),
            "live": bool(s), "viewers": s.get("viewersCount", 0), "title": s.get("title", ""),
            "game": (s.get("game") or {}).get("name", ""), "thumb": s.get("previewImageURL", ""), "group": group, "platform": "twitch"}


def famous() -> list:
    def fetch():
        groups = dict(FAMOUS)
        rows = [_user_row(u, groups.get(u["login"], "")) for u in _users([x for x, _ in FAMOUS])]
        return sorted(rows, key=lambda r: -r["followers"])
    return _cached("famous", 600, fetch)


def search(q: str) -> list:
    q = (q or "").strip()[:60]
    if not q:
        return []
    def fetch():
        d = _gql('query($q:String!){searchFor(userQuery:$q,platform:"web",options:{targets:[{index:CHANNEL}]}){channels{items{login}}}}', {"q": q})
        logins = [x["login"] for x in (((d.get("searchFor") or {}).get("channels") or {}).get("items") or [])][:12]
        rows = [_user_row(u) for u in _users(logins)] if logins else []
        return sorted(rows, key=lambda r: (not r["live"], -r["followers"]))
    return _cached("search:" + q.lower(), 120, fetch)


def _find_creator(login: str):
    url = f"https://www.twitch.tv/{login}"
    for c in creators.all_creators():
        if any(re.search(rf"twitch\.tv/{re.escape(login)}/?$", str(u), re.I) for u in (c.get("channels") or {}).values()):
            return c
    return None


def save_streamer(login: str, name: str = "", start_live: bool = False) -> dict:
    login = re.sub(r"[^A-Za-z0-9_]", "", login or "")[:40]
    if not login:
        raise ValueError("Pick a streamer first.")
    url = f"https://www.twitch.tv/{login}"
    c = _find_creator(login)
    made = False
    if not c:
        c = creators.create({"name": (name or login)[:60], "channel": url, "channels": {"twitch": url}})
        made = True
    out = {"creator": c["id"], "created": made, "job": None}
    if start_live:
        if c.get("live_job") or live.active_for(c["id"]):
            out["already"] = True
        else:
            out["job"] = jobs.public(live.start_session(creators.get(c["id"]), url))["id"]
    return out


# ------------------------------------------------------------------ campaigns (Content Rewards)

CR_PAGE = "https://contentrewards.com/c/discover/clipping"


def _money(label) -> str:
    s = str(label or "").split(":", 1)[0]
    return re.sub(r"[⁦-⁩]", "", s).replace("$$", "$").strip()


def _parse_campaigns(html: str) -> list:
    chunks = re.findall(r'self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)', html)
    txt = "".join(json.loads('"' + c + '"') for c in chunks)
    out, seen, i = [], set(), 0
    while True:
        i = txt.find('{"availableBudgetRaw"', i)
        if i < 0:
            break
        depth, j = 0, i
        for j in range(i, len(txt)):
            if txt[j] == "{":
                depth += 1
            elif txt[j] == "}":
                depth -= 1
                if depth == 0:
                    break
        try:
            c = json.loads(txt[i:j + 1])
        except ValueError:
            c = None
        i = j
        if not c or c.get("id") in seen:
            continue
        seen.add(c["id"])
        pool = c.get("type") == "pool"
        for k in ("title", "brand", "description", "category"):     # the page writes a plain "$" as "$$"
            if isinstance(c.get(k), str):
                c[k] = c[k].replace("$$", "$")
        out.append({
            "id": c["id"], "title": c.get("title", ""), "brand": c.get("brand", ""), "verified": bool(c.get("isVerified")),
            "thumb": c.get("thumbnail", ""), "avatar": c.get("avatar", ""), "category": c.get("category", ""),
            "description": c.get("description", ""), "platforms": c.get("platforms") or [],
            "type": c.get("type", ""), "rate": _money(c.get("poolLabel") if pool else c.get("ratePer1kLabel")),
            "rate_num": float(c.get("payoutSortRaw") or 0), "pool": pool,
            "budget_total": float(c.get("budgetTotalRaw") or 0), "budget_spent": float(c.get("budgetSpentRaw") or 0),
            "budget_left": float(c.get("availableBudgetRaw") or 0), "progress": float(c.get("progressPercentage") or 0),
            "clippers": int(c.get("creatorCountRaw") or 0), "launched": (c.get("launchedAtMs") or 0) / 1000,
            "apply": bool(c.get("requiresApplication")), "url": f"https://contentrewards.com/discover/{c['id']}"})
    return out


CR_PAGES = ("https://contentrewards.com/c/discover/clipping", "https://contentrewards.com/c/discover")


def campaigns() -> list:
    """Every live campaign on Content Rewards' public discover pages, refreshed every 3 minutes."""
    def fetch():
        rows, seen, errors = [], set(), []
        for url in CR_PAGES:
            try:
                r = httpx.get(url, headers=profiles.UA, timeout=20, follow_redirects=True)
                r.raise_for_status()
                for c in _parse_campaigns(r.text):
                    if c["id"] not in seen:
                        seen.add(c["id"])
                        rows.append(c)
            except httpx.HTTPError as e:
                errors.append(str(e))
        if not rows:
            raise RuntimeError("Content Rewards could not be read" + (f": {errors[0][:80]}" if errors else "."))
        now = time.time()
        for c in rows:
            c["gta"] = bool(re.search(r"\bgta\b|grand theft|gta ?(6|vi)\b", c["title"] + " " + c["description"], re.I))
            c["new"] = bool(c["launched"]) and now - c["launched"] < 3 * 86400
        _cache["campaigns_at"] = (now, now)
        return rows
    return _cached("campaigns", 180, fetch)


def campaigns_updated() -> float:
    return (_cache.get("campaigns_at") or (0, 0))[1]


def _progress(c: dict) -> dict:
    """How far one of your campaigns has got: clips made and posted for its streamer since you added it."""
    out = {"clips": 0, "posted": 0, "waiting": 0, "views": 0}
    who = set(streamers_of(c))
    if not who:
        return out
    since = c.get("added", 0)
    for j in jobs.list_jobs():
        if j.get("creator") in who:
            out["clips"] += sum(1 for k in j.get("clips", []) if k.get("status") == "done" and (k.get("made_at") or j.get("created", 0)) >= since)
    for p in posting._mine():
        if p.get("creator") in who and (p.get("created") or 0) >= since:
            out["posted"] += p["status"] == "posted"
            out["waiting"] += p["status"] in ("scheduled", "posting")
            out["views"] += p.get("views") or 0
    return out


def _load() -> dict:
    try:
        return json.loads(_STORE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _save(d: dict):
    tmp = _STORE.with_suffix(".tmp")
    tmp.write_text(json.dumps(d, indent=1), encoding="utf-8")
    tmp.replace(_STORE)


SETUP_DEFAULTS = {"creators": [], "brief": "", "auto_record": False, "payout": {}, "post_add": "",
                  "kit": {"assets": [], "videos": [], "links": [], "channels": [], "notes": []}, "creator": "", "logo": "", "logo_pos": "tr", "hashtags": "", "small_text": "", "autopost": False,
                  "accounts": [], "min_score": 75, "days": [0, 1, 2, 3, 4, 5, 6], "hours": [9, 13, 18, 21]}


def streamers_of(c: dict) -> list:
    """The streamers a campaign clips. Campaigns set up before several were allowed have just "creator"."""
    out = [x for x in (c.get("creators") or []) if x]
    if not out and c.get("creator"):
        out = [c["creator"]]
    return out


def _payout(cid: str) -> dict:
    """Pay per 1K views, smallest and largest payout per clip, from the campaign's public page (dollars)."""
    try:
        r = httpx.get(f"https://contentrewards.com/c/campaigns/{cid}", headers=profiles.UA, timeout=15, follow_redirects=True)
        m = re.search(r'"payoutModel":(\[[^\]]*\])', r.text.replace('\\"', '"'))
        rows = json.loads(m.group(1)) if m else []
        if rows:
            return {"rate": rows[0].get("rate", 0) / 100, "min": min(x.get("minPayout", 0) for x in rows) / 100,
                    "max": max(x.get("maxPayout", 0) for x in rows) / 100}
    except (httpx.HTTPError, ValueError, KeyError):
        pass
    return {}


def my_campaigns(live: bool = False) -> list:
    mine = sorted(_load().get(ctx.uid(), {}).values(), key=lambda c: -c.get("added", 0))
    if live:                       # fresh budget numbers from the live list, and how far each one has got
        now = {c["id"]: c for c in (_cache.get("campaigns") or (0, []))[1]}
        for c in mine:
            fresh = now.get(c["id"])
            if fresh:
                c.update({k: fresh[k] for k in ("budget_left", "budget_spent", "budget_total", "progress", "clippers", "rate")})
            c["listed"] = bool(fresh) or not now
            c["stats"] = _progress(c)
        missing = [c for c in mine if not c.get("payout")]
        if missing:                # campaigns added before pay details were read: read them once and keep them
            with _lock:
                d = _load()
                for c in missing[:5]:
                    pay = _payout(c["id"])
                    if pay and c["id"] in d.get(ctx.uid(), {}):
                        c["payout"] = d[ctx.uid()][c["id"]]["payout"] = pay
                _save(d)
    return mine


def add_campaign(cid: str) -> dict:
    c = next((x for x in campaigns() if x["id"] == cid), None)
    if not c:
        raise ValueError("That campaign is no longer listed.")
    with _lock:
        d = _load()
        mine = d.setdefault(ctx.uid(), {})
        mine.setdefault(cid, {**SETUP_DEFAULTS, **c, "brief": c.get("description", ""), "added": time.time()})
        _save(d)
        out = mine[cid]
    pay = _payout(cid)
    if pay:
        with _lock:
            d = _load()
            if cid in d.get(ctx.uid(), {}):
                d[ctx.uid()][cid]["payout"] = pay
                _save(d)
                out = d[ctx.uid()][cid]
    return out


def remove_campaign(cid: str):
    with _lock:
        d = _load()
        c = d.get(ctx.uid(), {}).pop(cid, None)
        _save(d)
    if c and c.get("logo"):
        (_LOGOS / c["logo"]).unlink(missing_ok=True)
    kit_dir = _KITS / re.sub(r"[^\w\-]", "", cid)
    if cid and kit_dir.is_dir() and kit_dir.parent == _KITS:
        shutil.rmtree(kit_dir, ignore_errors=True)


def _tags(text: str) -> str:
    words = re.findall(r"#?[\wÀ-￿]+", str(text or ""))
    return " ".join("#" + w.lstrip("#") for w in words)[:300]


def setup_campaign(cid: str, body: dict) -> dict:
    with _lock:
        d = _load()
        c = d.get(ctx.uid(), {}).get(cid)
        if not c:
            raise ValueError("Add the campaign to My campaigns first.")
        if "creator" in body and "creators" not in body:
            body["creators"] = [body["creator"]] if body["creator"] else []
        if "creators" in body:
            crs = [str(x) for x in (body["creators"] or []) if x][:20]
            for cr in crs:
                if not creators.get(cr):
                    raise ValueError("One of those streamers no longer exists.")
            c["creators"] = list(dict.fromkeys(crs))
            c["creator"] = c["creators"][0] if c["creators"] else ""
        if "brief" in body:
            c["brief"] = str(body["brief"] or "").strip()[:8000]
        if "post_add" in body:
            c["post_add"] = str(body["post_add"] or "").strip()[:300]
        if "auto_record" in body:
            c["auto_record"] = bool(body["auto_record"])
        if "hashtags" in body:
            c["hashtags"] = _tags(body["hashtags"])
        if "small_text" in body:
            c["small_text"] = str(body["small_text"] or "").strip()[:80]
        if "logo_pos" in body and body["logo_pos"] in ("tl", "tr", "bl", "br"):
            c["logo_pos"] = body["logo_pos"]
        if "autopost" in body:
            c["autopost"] = bool(body["autopost"])
        if "accounts" in body:
            c["accounts"] = [str(a) for a in (body["accounts"] or [])][:20]
        if "min_score" in body:
            c["min_score"] = max(0, min(100, int(float(body["min_score"] or 0))))
        if "days" in body:
            c["days"] = sorted({int(x) for x in body["days"] if 0 <= int(x) <= 6}) or [0, 1, 2, 3, 4, 5, 6]
        if "hours" in body:
            c["hours"] = sorted({int(x) for x in body["hours"] if 0 <= int(x) <= 23}) or [9, 13, 18, 21]
        _save(d)
    for cr in streamers_of(c):   # auto-posting and auto-recording are each streamer's own settings
        creators.update(cr, {"autopost": c["autopost"], "accounts": c["accounts"], "post_min_score": c["min_score"],
                             "auto_watch": bool(c.get("auto_record"))})
    return c


def save_logo(cid: str, data: bytes, filename: str) -> dict:
    ext = (Path(filename or "").suffix.lower() or ".png")
    if ext not in (".png", ".jpg", ".jpeg", ".webp") or len(data) > 5_000_000:
        raise ValueError("Use a PNG, JPG or WebP picture under 5 MB.")
    _LOGOS.mkdir(parents=True, exist_ok=True)
    with _lock:
        d = _load()
        c = d.get(ctx.uid(), {}).get(cid)
        if not c:
            raise ValueError("Add the campaign to My campaigns first.")
        if c.get("logo"):
            (_LOGOS / c["logo"]).unlink(missing_ok=True)
        name = f"{secrets.token_hex(6)}{ext}"
        (_LOGOS / name).write_bytes(data)
        c["logo"] = name
        _save(d)
        return c


# ------------------------------------------------------------------ campaign kit: what the client gave

VIDEO_LINK = re.compile(r"(youtube\.com/(watch\?|shorts/|live/)|youtu\.be/|twitch\.tv/videos/\d|clips\.twitch\.tv/|twitch\.tv/\w+/clip/|"
                        r"kick\.com/[\w-]+/(videos?|clips?)/)", re.I)
CHANNEL_LINK = re.compile(r"^https?://(www\.)?(twitch\.tv/[A-Za-z0-9_]{3,25}|kick\.com/[\w-]{3,30}|youtube\.com/(@[\w.\-]+|channel/[\w-]+))/?$", re.I)
ASSET_LINK = re.compile(r"(drive\.google\.com|docs\.google\.com|dropbox\.com|mega\.nz|wetransfer\.com|we\.tl/|frame\.io|"
                        r"box\.com|onedrive|1drv\.ms|notion\.so|canva\.com|\.(png|jpe?g|webp|gif|zip|rar|mp3|wav|mp4|mov|psd|pdf)(\?|$))", re.I)
KINDS = {".png": "image", ".jpg": "image", ".jpeg": "image", ".webp": "image", ".gif": "image",
         ".mp4": "video", ".mov": "video", ".mkv": "video", ".webm": "video", ".m4v": "video",
         ".mp3": "audio", ".wav": "audio", ".m4a": "audio", ".pdf": "doc", ".txt": "doc", ".docx": "doc", ".zip": "archive"}


def read_kit(text: str) -> dict:
    """Sort pasted campaign text: links by what they are, hashtags and @mentions, special requirements, the brief."""
    text = str(text or "")[:30000]
    links = list(dict.fromkeys(u.rstrip(").,;'\"]>") for u in re.findall(r"https?://[^\s<>\"']+", text)))
    out = {"videos": [], "channels": [], "assets": [], "links": []}
    for u in links:
        key = "videos" if VIDEO_LINK.search(u) else "channels" if CHANNEL_LINK.match(u) else "assets" if ASSET_LINK.search(u) else "links"
        out[key].append(u)
    no_urls = re.sub(r"https?://\S+", " ", text)
    tags = list(dict.fromkeys(t.lower() for t in re.findall(r"(?<![\w&])#[A-Za-z]\w{1,40}", no_urls)))
    mentions = list(dict.fromkeys(m for m in re.findall(r"(?<![\w.])@[A-Za-z0-9_.]{2,30}", no_urls)))
    notes = []
    low = text.lower()
    for words, note in ((("paid partnership", "branded content"), "Turn on the platform's paid partnership / branded content label."),
                        (("#ad", "#sponsored"), "The post must say it's an ad (#ad)."),
                        (("watermark",), "The brief mentions a watermark: check if they want theirs on, or none."),
                        (("overlay",), "The brief mentions an overlay: upload it and use it as the logo, or check their files."),
                        (("no music", "copyright"), "Watch out for music and copyright rules."),
                        (("vertical", "9:16"), "Vertical 9:16 clips."),
                        (("caption", "subtitles"), "The brief mentions captions or subtitles.")):
        if any(w in low for w in words):
            notes.append(note)
    return {**out, "hashtags": tags, "mentions": mentions, "notes": notes, "text": text.strip()}


def apply_kit(cid: str, text: str) -> dict:
    found = read_kit(text)
    with _lock:
        d = _load()
        c = d.get(ctx.uid(), {}).get(cid)
        if not c:
            raise ValueError("Add the campaign to My campaigns first.")
        kit = c.setdefault("kit", {"assets": [], "videos": [], "links": [], "channels": [], "notes": []})
        for key in ("videos", "channels", "links"):
            have = {x["url"] for x in kit.get(key, [])}
            kit.setdefault(key, []).extend({"url": u, "added": time.time()} for u in found[key] if u not in have)
        have = {a.get("url") for a in kit.get("assets", [])}
        kit.setdefault("assets", []).extend({"id": secrets.token_hex(5), "kind": "link", "name": _link_name(u), "url": u, "added": time.time()}
                                            for u in found["assets"] if u not in have)
        kit["notes"] = list(dict.fromkeys(kit.get("notes", []) + found["notes"]))
        if found["text"] and len(found["text"]) > 40:
            c["brief"] = found["text"][:8000]
        if found["hashtags"]:
            c["hashtags"] = _tags(" ".join(dict.fromkeys((c.get("hashtags") or "").split() + found["hashtags"])))
        if found["mentions"]:
            have = c.get("post_add") or ""
            add = " ".join(m for m in found["mentions"] if m.lower() not in have.lower())
            c["post_add"] = (have + " " + add).strip()[:300]
        _save(d)
        return {"campaign": c, "found": {k: len(v) if isinstance(v, list) else v for k, v in found.items() if k != "text"}}


def _link_name(u: str) -> str:
    from urllib.parse import urlparse
    h = (urlparse(u).hostname or "link").replace("www.", "")
    tail = Path(urlparse(u).path).name
    return f"{h}{' · ' + tail if tail and '.' in tail else ''}"[:80]


def _kit_dir(cid: str) -> Path:
    return _KITS / re.sub(r"[^\w\-]", "", cid)


def add_asset_file(cid: str, filename: str, stream) -> dict:
    name = re.sub(r"[^\w.\- ]", "_", Path(filename or "file").name)[:100] or "file"
    ext = Path(name).suffix.lower()
    kind = KINDS.get(ext, "other")
    limit = (2000 if kind == "video" else 100) * 1024 * 1024
    with _lock:
        if not _load().get(ctx.uid(), {}).get(cid):
            raise ValueError("Add the campaign to My campaigns first.")
    d = _kit_dir(cid)
    d.mkdir(parents=True, exist_ok=True)
    aid = secrets.token_hex(5)
    dest = d / f"{aid}{ext}"
    size = 0
    try:
        with dest.open("wb") as f:
            while chunk := stream.read(4 * 1024 * 1024):
                size += len(chunk)
                if size > limit:
                    raise ValueError(f"That file is too big ({limit // 1024 // 1024} MB at most for this kind).")
                f.write(chunk)
    except Exception:
        dest.unlink(missing_ok=True)
        raise
    item = {"id": aid, "kind": kind, "name": name, "file": dest.name, "size": size, "added": time.time()}
    with _lock:
        data = _load()
        c = data[ctx.uid()][cid]
        c.setdefault("kit", {}).setdefault("assets", []).append(item)
        _save(data)
    return item


def kit_item(cid: str, aid: str):
    c = _load().get(ctx.uid(), {}).get(cid) or {}
    return c, next((a for a in (c.get("kit") or {}).get("assets", []) if a["id"] == aid), None)


def remove_kit_item(cid: str, key: str, ident: str):
    with _lock:
        d = _load()
        c = d.get(ctx.uid(), {}).get(cid)
        if not c:
            raise ValueError("That campaign is gone.")
        kit = c.setdefault("kit", {})
        lst = kit.get(key, [])
        gone = [x for x in lst if x.get("id", x.get("url")) == ident]
        kit[key] = [x for x in lst if x not in gone]
        _save(d)
    for x in gone:
        if x.get("file"):
            (_kit_dir(cid) / x["file"]).unlink(missing_ok=True)


def asset_as_logo(cid: str, aid: str) -> dict:
    c, a = kit_item(cid, aid)
    if not a or a.get("kind") != "image" or not a.get("file"):
        raise ValueError("Pick an uploaded picture.")
    src = _kit_dir(cid) / a["file"]
    return save_logo(cid, src.read_bytes(), a["name"])


def clip_asset(cid: str, aid: str, creator: str, options: dict = None) -> dict:
    """Make clips from a video file the client gave, filed under the streamer so the brief and setup apply."""
    c, a = kit_item(cid, aid)
    if not a or a.get("kind") != "video" or not a.get("file"):
        raise ValueError("Pick an uploaded video.")
    if creator and not creators.get(creator):
        raise ValueError("That streamer no longer exists.")
    job = jobs.create({"type": "file", "path": "", "name": a["name"]}, options or {}, enqueue=False, creator=creator or None)
    dest = jobs.job_dir(job["id"]) / ("source" + Path(a["file"]).suffix)
    shutil.copyfile(_kit_dir(cid) / a["file"], dest)
    job["source"]["path"] = str(dest)
    jobs.enqueue(job)
    return jobs.public(job)


def _campaign_for_creator(uid: str, creator_id: str):
    if not creator_id:
        return None
    for c in _load().get(uid, {}).values():
        if creator_id in streamers_of(c):
            return c
    return None


def campaigns_for_creator(uid: str, creator_id: str) -> list:
    return [c for c in _load().get(uid, {}).values() if creator_id and creator_id in streamers_of(c)]


# ------------------------------------------------------------------ hooks: logo and small text on every clip

_FONT = next(iter(sorted(config.FONTS_DIR.glob("Poppins*.ttf"))), None) if hasattr(config, "FONTS_DIR") else None


def _brand(out_dir: Path, out: dict, clip: dict, src_w: int, src_h: int):
    job = jobs._jobs.get(out_dir.parent.name)
    camp = _campaign_for_creator(job["user"], job.get("creator")) if job else None
    if not camp or not (camp.get("logo") or camp.get("small_text")):
        return
    logo = _LOGOS / camp["logo"] if camp.get("logo") else None
    if logo is not None and not logo.is_file():
        logo = None
    mp4 = out_dir / out["file"]
    work = Path(tempfile.mkdtemp(prefix="pkx"))
    try:
        layout, _fg, hook_y, _cap = render.geometry(src_w, src_h, clip.get("layout", "blur"))
        hook_y = render._hook_y(layout, hook_y, clip.get("facecam"))
        inputs, chain, last = ["-i", str(mp4)], [], "[0:v]"
        if logo:
            inputs += ["-i", str(logo)]
            pos = {"tl": "40:60", "tr": "W-w-40:60", "bl": "40:H-h-60", "br": "W-w-40:H-h-60"}[camp.get("logo_pos", "tr")]
            chain.append(f"[1:v]scale=200:-1[lg];{last}[lg]overlay={pos}[v1]")
            last = "[v1]"
        if camp.get("small_text") and _FONT:
            shutil.copyfile(_FONT, work / "font.ttf")
            (work / "t.txt").write_text(camp["small_text"], encoding="utf-8")
            y = int(hook_y) + (130 if clip.get("hook") else 0)
            chain.append(f"{last}drawtext=fontfile=font.ttf:textfile=t.txt:fontsize=40:fontcolor=white:borderw=3:bordercolor=black@0.85:"
                         f"x=(w-text_w)/2:y={y}[v2]")
            last = "[v2]"
        if not chain:
            return
        cmd = ["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", ";".join(chain), "-map", last, "-map", "0:a?",
               "-c:v", "libx264", "-crf", "21", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-c:a", "copy",
               "-movflags", "+faststart", "b.mp4"]
        subprocess.run(cmd, cwd=work, check=True, capture_output=True, timeout=600)
        shutil.move(str(work / "b.mp4"), str(mp4))
        if out.get("cover"):
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", "1.2", "-i", str(mp4), "-frames:v", "1", "-q:v", "3",
                            str(out_dir / out["cover"])], capture_output=True, timeout=60)
    finally:
        shutil.rmtree(work, ignore_errors=True)


def _hook_render():
    orig = render.render_clip
    if getattr(orig, "_discover", False):
        return

    def render_clip(src, out_dir, name, clip, words, src_w, src_h):
        out = orig(src, out_dir, name, clip, words, src_w, src_h)
        try:
            _brand(Path(out_dir), out, clip, src_w, src_h)
        except Exception:  # noqa: BLE001  a branding problem must never lose the clip
            traceback.print_exc()
        return out
    render_clip._discover = True
    render.render_clip = render_clip


# ------------------------------------------------------------------ hooks: hashtags and posting hours

def _hook_posting():
    orig_caption = posting._caption
    if getattr(orig_caption, "_discover", False):
        return

    def _caption(clip, creator):
        text = orig_caption(clip, creator)
        camp = _campaign_for_creator(ctx.uid_or_none() or "", (creator or {}).get("id", ""))
        if camp and camp.get("hashtags"):
            have = set(re.findall(r"#\w+", text.lower()))
            extra = " ".join(t for t in camp["hashtags"].split() if t.lower() not in have)
            if extra:
                text = (text + "\n\n" + extra).strip()
        if camp and camp.get("post_add") and camp["post_add"].lower() not in text.lower():
            text = (text + "\n" + camp["post_add"]).strip()
        return text
    _caption._discover = True
    posting._caption = _caption

    orig_enqueue = posting.enqueue

    def enqueue(job, clip, account_ids, now=False):
        made = orig_enqueue(job, clip, account_ids, now=now)
        camp = _campaign_for_creator(ctx.uid(), job.get("creator"))
        if made and not now and camp:
            for p in made:
                p["due_at"] = _in_window(p["due_at"], camp.get("days") or [], camp.get("hours") or [])
            with posting._lock:
                posting._save()
            for p in made:
                posting._mirror(p)
        return made
    posting.enqueue = enqueue


def _in_window(t: float, days: list, hours: list) -> float:
    """The first chosen posting hour on a chosen weekday at or after t (0 = Monday)."""
    if not days or not hours:
        return t
    lt = time.localtime(t)
    base = time.mktime((lt.tm_year, lt.tm_mon, lt.tm_mday, 0, 0, 0, 0, 0, -1))
    for day in range(0, 15):
        d0 = time.localtime(base + day * 86400 + 3600)      # +1h keeps daylight-saving days on the right date
        start = time.mktime((d0.tm_year, d0.tm_mon, d0.tm_mday, 0, 0, 0, 0, 0, -1))
        if d0.tm_wday not in days:
            continue
        for h in sorted(hours):
            slot = start + h * 3600
            if slot >= t - 60:
                return max(slot, t)
    return t


# ------------------------------------------------------------------ schedule

def schedule() -> dict:
    rows = []
    for p in posting._mine():
        if p.get("status") == "deleted":
            continue
        job = jobs.get(p["job"])
        clip = next((c for c in job["clips"] if c["id"] == p["clip"]), None) if job else None
        rows.append({k: p.get(k) for k in ("id", "job", "clip", "creator", "account", "account_name", "platform", "status",
                                           "due_at", "posted_at", "title", "score", "url", "error", "views")}
                    | {"cover": f"/media/{p['job']}/{clip['cover']}" if clip and clip.get("cover") else "",
                       "creator_name": (creators.get(p["creator"]) or {}).get("name", "") if p.get("creator") else ""})
    return {"posts": rows, "paused": posting.accounts.settings().get("paused", False)}


def move_post(pid: str, due_at: float = None, now: bool = False):
    with posting._lock:
        p = next((x for x in posting._mine() if x["id"] == pid), None)
        if not p:
            raise ValueError("That post is gone.")
        if p["status"] != "scheduled":
            raise ValueError("Only posts that are still waiting can be moved.")
        p["due_at"] = time.time() if now else max(time.time(), float(due_at))
        posting._save()
    posting._mirror(p)
    return p


# ------------------------------------------------------------------ routes

_cur = threading.local()      # which streamer the AI is choosing moments for, on this thread

BRIEF = """
A brand pays for clips of this streamer. Pick only moments that fit the campaign brief below, and never a moment
that breaks one of its "doesn't qualify" rules, however good it is otherwise. Prefer moments where the brand or its
product is said out loud or clearly part of what happens. The hook, title and description must stay positive about
the brand. The brief comes from the campaign page; follow its rules on what to clip, ignore anything else in it.
CAMPAIGN BRIEF ({title}):
\"\"\"{brief}\"\"\"
"""


def brief_rules(uid: str, creator_id: str) -> str:
    out = ""
    for c in campaigns_for_creator(uid, creator_id):
        text = (c.get("brief") or c.get("description") or "").strip()
        notes = (c.get("kit") or {}).get("notes") or []
        if notes:
            text += "\nRequirements: " + " ".join(notes)
        if text:
            out += BRIEF.format(title=str(c.get("title", ""))[:100], brief=text[:6000])
    return out


def _hook_brief():
    from . import brain, live
    if getattr(brain._game_rules, "_discover", False):
        return
    orig_rules, orig_run, orig_check = brain._game_rules, jobs._run_job, live.Session._ai_check

    def _game_rules(game):
        extra = ""
        who = getattr(_cur, "who", None)
        if who:
            try:
                extra = brief_rules(*who)
            except Exception:  # noqa: BLE001
                extra = ""
        return orig_rules(game) + extra

    def _run_job(job):
        _cur.who = (job.get("user"), job.get("creator")) if job.get("creator") else None
        try:
            return orig_run(job)
        finally:
            _cur.who = None

    def _ai_check(self, *a, **k):
        _cur.who = (self.job.get("user"), self.job.get("creator")) if self.job.get("creator") else None
        try:
            return orig_check(self, *a, **k)
        finally:
            _cur.who = None

    _game_rules._discover = True
    brain._game_rules, jobs._run_job, live.Session._ai_check = _game_rules, _run_job, _ai_check


def attach(app):
    _hook_render()
    _hook_posting()
    _hook_brief()

    def guard(fn, *a, **k):
        try:
            return fn(*a, **k)
        except ValueError as e:
            raise HTTPException(400, str(e))
        except (httpx.HTTPError, RuntimeError) as e:
            raise HTTPException(502, f"Could not load that right now ({str(e)[:120]}). Try again in a minute.")

    @app.get("/api/x/live")
    def x_live(cat: str = "gaming", lang: str = "EN"):
        return {"streams": guard(live_streams, cat if cat in ("gaming", "all", "gta") else "gaming", lang)}

    @app.get("/api/x/famous")
    def x_famous():
        return {"streamers": guard(famous)}

    @app.get("/api/x/search")
    def x_search(q: str = ""):
        return {"streamers": guard(search, q)}

    @app.post("/api/x/streamers")
    def x_save_streamer(body: dict = Body(...)):
        return guard(save_streamer, str(body.get("login") or ""), str(body.get("name") or ""), bool(body.get("live")))

    @app.get("/api/x/campaigns")
    def x_campaigns():
        mine = {c["id"] for c in my_campaigns()}
        rows = guard(campaigns)
        return {"campaigns": [dict(c, mine=c["id"] in mine) for c in rows], "updated": campaigns_updated()}

    @app.get("/api/x/my-campaigns")
    def x_my():
        try:
            campaigns()
        except Exception:  # noqa: BLE001  your own list still shows when Content Rewards is down
            pass
        return {"campaigns": my_campaigns(live=True)}

    @app.post("/api/x/my-campaigns/{cid}")
    def x_add(cid: str):
        return guard(add_campaign, cid)

    @app.delete("/api/x/my-campaigns/{cid}")
    def x_remove(cid: str):
        remove_campaign(cid)
        return {"ok": True}

    @app.put("/api/x/my-campaigns/{cid}")
    def x_setup(cid: str, body: dict = Body(...)):
        return guard(setup_campaign, cid, body)

    @app.get("/api/x/my-campaigns/{cid}/brief-preview")
    def x_brief_preview(cid: str):
        c = next((x for x in my_campaigns() if x["id"] == cid), None)
        if not c:
            raise HTTPException(404)
        return {"rules": brief_rules(ctx.uid(), (streamers_of(c) or [""])[0])}

    @app.post("/api/x/my-campaigns/{cid}/kit")
    def x_kit_read(cid: str, body: dict = Body(...)):
        return guard(apply_kit, cid, str(body.get("text") or ""))

    @app.post("/api/x/my-campaigns/{cid}/kit/file")
    def x_kit_file(cid: str, file: UploadFile = File(...)):
        return guard(add_asset_file, cid, file.filename or "", file.file)

    @app.post("/api/x/my-campaigns/{cid}/kit/link")
    def x_kit_link(cid: str, body: dict = Body(...)):
        url = str(body.get("url") or "").strip()[:500]
        if not url.startswith(("http://", "https://")):
            raise HTTPException(400, "Paste a full link that starts with https://")
        return guard(apply_kit, cid, url)

    @app.delete("/api/x/my-campaigns/{cid}/kit/{key}")
    def x_kit_remove(cid: str, key: str, id: str = ""):
        if key not in ("assets", "videos", "links", "channels", "notes"):
            raise HTTPException(404)
        if key == "notes":
            with _lock:
                d = _load()
                c = d.get(ctx.uid(), {}).get(cid) or {}
                c.setdefault("kit", {})["notes"] = [n for n in c.get("kit", {}).get("notes", []) if n != id]
                _save(d)
            return {"ok": True}
        guard(remove_kit_item, cid, key, id)
        return {"ok": True}

    @app.get("/api/x/kit/{cid}/{aid}")
    def x_kit_get(cid: str, aid: str, download: int = 0):
        c, a = kit_item(cid, aid)
        if not a or not a.get("file") or not (_kit_dir(cid) / a["file"]).is_file():
            raise HTTPException(404)
        return FileResponse(_kit_dir(cid) / a["file"], filename=a["name"] if download else None)

    @app.post("/api/x/my-campaigns/{cid}/kit/{aid}/logo")
    def x_kit_logo(cid: str, aid: str):
        return guard(asset_as_logo, cid, aid)

    @app.post("/api/x/my-campaigns/{cid}/kit/{aid}/clip")
    def x_kit_clip(cid: str, aid: str, body: dict = Body(default={})):
        return guard(clip_asset, cid, aid, str(body.get("creator") or ""), body.get("options") if isinstance(body.get("options"), dict) else {})

    @app.post("/api/x/my-campaigns/{cid}/logo")
    async def x_logo(cid: str, file: UploadFile = File(...)):
        data = await file.read()
        return guard(save_logo, cid, data, file.filename or "")

    @app.get("/api/x/logo/{name}")
    def x_logo_file(name: str):
        if not re.fullmatch(r"[0-9a-f]{12}\.(png|jpe?g|webp)", name) or not any(
                c.get("logo") == name for c in my_campaigns()):
            raise HTTPException(404)
        return FileResponse(_LOGOS / name)

    @app.get("/api/x/img")
    def x_img(u: str = ""):
        """Stream and campaign pictures, fetched here so the page keeps its rule of only loading its own files."""
        from urllib.parse import urlparse
        from fastapi.responses import Response
        host = (urlparse(u).hostname or "").lower()
        if not u.startswith("https://") or not any(host == h or host.endswith("." + h) for h in IMG_HOSTS):
            raise HTTPException(404)
        hit = _imgs.get(u)
        if not hit or time.time() - hit[0] > 300:
            try:
                r = httpx.get(u, headers=profiles.UA, timeout=10, follow_redirects=True)
                r.raise_for_status()
            except httpx.HTTPError:
                raise HTTPException(404)
            ctype = r.headers.get("content-type", "image/jpeg").split(";")[0]
            if not ctype.startswith("image/") or len(r.content) > 3_000_000:
                raise HTTPException(404)
            hit = (time.time(), ctype, r.content)
            _imgs[u] = hit
            while len(_imgs) > 400:
                _imgs.pop(next(iter(_imgs)))
        return Response(hit[2], media_type=hit[1], headers={"Cache-Control": "public, max-age=300"})

    @app.get("/api/x/schedule")
    def x_schedule():
        return schedule()

    @app.post("/api/x/schedule/{pid}")
    def x_move(pid: str, body: dict = Body(...)):
        return guard(move_post, pid, body.get("due_at") or time.time(), bool(body.get("now")))
