"""Cleanup add-on: deleting leaves no trace on the computer.

PeakCut already removes a clip's files (video, picture, captions, notes, its piece of the original video) and a whole
video's folder. On top of that:
- Deleting the last clip of a finished video also deletes the video itself (its folder, transcript and thumbnail):
  with no clips left there is nothing to keep it for, and its original download was already removed.
- Posts of a deleted clip or video are taken off the post queue and out of the post list, so nothing tries to post
  a clip that is gone.
- Render work folders left behind by a crash or a force-quit (in the system's temporary folder) are removed when
  PeakCut starts, and once a day after that.
attach(app) wraps PeakCut's own delete functions; it does not change their files.
"""
from __future__ import annotations

import re
import shutil
import tempfile
import threading
import time
from pathlib import Path

from . import account, config, creators, ctx, jobs, live, posting

_DONE = ("done", "error", "stopped", "cancelled", "failed")


def _forget_posts(jid: str, cid: str | None = None) -> int:
    """Take the posts of one clip (or of every clip of a video) off the queue and out of the list."""
    with posting._lock:
        gone = [p for p in posting._posts if p.get("job") == jid and (cid is None or p.get("clip") == cid)]
        for p in gone:
            p["status"] = "deleted"        # the posting loop may be holding one right now: it then skips it
        posting._posts[:] = [p for p in posting._posts if p not in gone]
        if gone:
            posting._save()
    return len(gone)


def _hook():
    if getattr(account.delete_clip, "_cleanup", False):
        return
    orig_clip, orig_job = account.delete_clip, jobs.delete

    def delete_clip(jid: str, cid: str) -> bool:
        ok = orig_clip(jid, cid)
        if ok:
            _forget_posts(jid, cid)
            job = jobs.get(jid)
            # nothing left of a finished video: remove the video too, so its folder does not stay behind
            if job and not job.get("clips") and job.get("status") in _DONE and jid not in live.SESSIONS:
                jobs.delete(jid)
            elif job:
                _sweep_job(job)
        return ok

    def delete(jid):
        ok = orig_job(jid)
        if ok:
            _forget_posts(jid)
        return ok

    delete_clip._cleanup = True
    account.delete_clip, jobs.delete = delete_clip, delete


def _sweep_job(job: dict):
    """Files in a video's clips folder that no clip uses any more (left by an older version or a crash)."""
    d = Path(job["dir"]) / "clips"
    if not d.is_dir():
        return
    keep = {"thumb.jpg"}
    for c in job.get("clips", []):
        for k in ("file", "cover"):
            if c.get(k):
                keep.add(Path(str(c[k])).name)
        keep |= {f"{c['id']}.ass", f"{c['id']}.json"}
        if c.get("src"):
            keep.add(Path(c["src"]).name)
    for f in d.iterdir():
        if f.is_file() and f.name not in keep and re.fullmatch(r"clip\d+[\w.\-]*\.(mp4|jpg|ass|json)", f.name):
            f.unlink(missing_ok=True)


def sweep_temp(max_age: float = 3600) -> int:
    """Work folders PeakCut made for rendering ("pk…", "pkx…") older than an hour: a render never takes that long,
    so these were left by a crash. (Unfinished uploads in data/tmp are already cleared by PeakCut at start.)"""
    n, now = 0, time.time()
    for root, pattern in ((Path(tempfile.gettempdir()), r"pkx?[a-z0-9_]{8}"),):
        if not root.is_dir():
            continue
        for p in root.iterdir():
            try:
                if re.fullmatch(pattern, p.name) and now - p.stat().st_mtime > max_age:
                    shutil.rmtree(p) if p.is_dir() else p.unlink()
                    n += 1
            except OSError:
                pass
    return n


# ------------------------------------------------------------------ stop clipping a video

class StoppedByYou(Exception):
    """Raised inside a video's work at its next progress step, after Stop was pressed."""


def _hook_stop():
    if getattr(jobs._set, "_stop", False):
        return
    orig_set, orig_run = jobs._set, jobs._run_job

    def _set(job, **kw):
        if job.get("stop_asked") and not job.get("stop_done") and kw.get("status") not in ("done", "error"):
            raise StoppedByYou()
        return orig_set(job, **kw)

    def _run_job(job):
        if job.get("stop_asked"):
            return _finish_stopped(job)
        try:
            return orig_run(job)
        except StoppedByYou:
            _finish_stopped(job)

    _set._stop = True
    jobs._set, jobs._run_job = _set, _run_job
    return orig_set


def _finish_stopped(job):
    """Keep the clips already made; the video is done, marked "Stopped by you" (not failed)."""
    job["stop_done"] = True
    for c in job.get("clips", []):
        if c.get("status") == "queued" and not c.get("file"):
            c.update(status="error", error="Not made: clipping was stopped.")
    made = sum(1 for c in job.get("clips", []) if c.get("status") == "done")
    jobs._set(job, status="done", stage="Stopped by you", progress=1.0, error=None)
    try:
        creators.log(job.get("creator"), f"Clipping stopped by you: {job.get('title') or 'video'} ({made} clip{'s' if made != 1 else ''} kept)")
    except Exception:  # noqa: BLE001
        pass


def stop_job(jid: str) -> dict:
    job = jobs.get(jid)
    if not job:
        raise ValueError("That video is gone.")
    if job.get("kind") == "live" or job.get("status") == "live":
        raise ValueError("This is a live recording: use its Stop recording button.")
    if job.get("status") not in ("queued", "running"):
        return {"ok": True, "already": True}
    job["stop_asked"] = True
    if job.get("status") == "queued":          # not started yet: stop it straight away
        _finish_stopped(job)
    else:
        jobs.save(job)
    ctx.bump()
    return {"ok": True}


def stop_all(creator_ids=None) -> dict:
    n = 0
    for j in jobs.list_jobs():
        if j.get("status") in ("queued", "running") and j.get("kind") != "live" and (not creator_ids or j.get("creator") in creator_ids):
            try:
                stop_job(j["id"])
                n += 1
            except ValueError:
                pass
    return {"stopped": n}


def attach(app):
    from fastapi import Body, HTTPException
    _hook()
    _hook_stop()

    @app.post("/api/x/jobs/{jid}/stop")
    def x_stop(jid: str):
        try:
            return stop_job(jid)
        except ValueError as e:
            raise HTTPException(400, str(e))

    @app.post("/api/x/jobs/stop-all")
    def x_stop_all(body: dict = Body(default={})):
        who = [str(x) for x in (body.get("creators") or [])][:50] or None
        return stop_all(who)

    def loop():
        while True:
            try:
                sweep_temp()
            except Exception:  # noqa: BLE001
                pass
            time.sleep(86400)
    threading.Thread(target=loop, daemon=True, name="cleanup").start()
