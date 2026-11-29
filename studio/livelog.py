"""A readable live log in the terminal: one coloured line each time a video moves to a new step, and every
line written to a creator's activity log. Turn it off with PEAKCUT_LIVE_LOG=0."""
import os
import sys
import time

ON = os.environ.get("PEAKCUT_LIVE_LOG", "1") != "0"
COLOR = sys.stdout.isatty() and os.environ.get("NO_COLOR") is None
_last: dict = {}


def _c(code: str, text: str) -> str:
    return f"\033[{code}m{text}\033[0m" if COLOR else text


def say(tag: str, msg: str, kind: str = "") -> None:
    if not ON:
        return
    lowered = msg.lower()
    if kind == "info":
        msg = _c("36", msg)
    elif kind == "error" or any(w in lowered for w in ("error", "failed", "stopped", "couldn't", "could not")):
        msg = _c("31", "✗ " + msg)
    elif kind == "done" or lowered.startswith(("done", "posted", "connected")):
        msg = _c("32", "✓ " + msg)
    else:
        msg = _c("36", msg)
    print(f"{_c('2', time.strftime('%H:%M:%S'))}  {_c('1;35', '[' + tag + ']')} {msg}", flush=True)


def job_step(job: dict) -> None:
    """Print when a job's step or status changes (not on every progress tick)."""
    if not ON:
        return
    key = (job.get("status"), job.get("stage"), job.get("error"))
    jid = job.get("id", "")
    if _last.get(jid) == key:
        return
    _last[jid] = key
    title = (job.get("title") or jid)[:40]
    pct = int(float(job.get("progress") or 0) * 100)
    status = job.get("status")
    if status == "error":
        say(title, f"{job.get('stage') or 'Stopped'}: {job.get('error') or ''}", "error")
    elif status == "done":
        n = len(job.get("clips") or [])
        say(title, f"{job.get('stage') or 'Done'} ({n} clip{'s' if n != 1 else ''})", "done")
    else:
        say(title, f"{job.get('stage') or status}  {pct}%", "info")
