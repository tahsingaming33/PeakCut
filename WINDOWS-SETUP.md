# Set up this PeakCut on a Windows PC

This file is written for an AI assistant (Claude) setting PeakCut up on Windows for its owner, and for the owner to
follow along. It is this copy of PeakCut: the original [PeakCut](https://github.com/haziqahmedqasmi/PeakCut) plus the
extra features listed in [EXTRAS.md](EXTRAS.md) (Streamers, Campaigns, Schedule, framing and the editing timeline).

Follow the steps in order. Explain each step to the owner in simple English before running it.

## Rules for the assistant

- **Never ask the owner for passwords, app secrets, API keys or tokens**, and never type them anywhere. The owner pastes
  those into PeakCut themselves. The saved keys normally arrive in the data bundle (step 5), so nobody retypes them.
- **Never upload the data bundle or the `data` folder anywhere**: it holds the owner's keys and logins.
- **Do not open a public tunnel yourself.** The owner double-clicks `Connect Instagram.bat` when (and only when) they
  need to connect Instagram or TikTok again.
- Ask before installing anything larger than 500 MB, and never turn off antivirus or the firewall.
- If PeakCut is busy making clips (the dashboard shows a video still working), ask before stopping or restarting it.

## 1. Pick the folder

Ask the owner where to put PeakCut and suggest `C:\peakcut`. Use a short folder that stays put: not Downloads, not
the Desktop inside OneDrive, not a temporary or assistant workspace. Windows cannot open files whose full path is over
260 characters, and the speech model fails to load in a deep folder ("DLL load failed ... filename too long").

## 2. Install the tools (once)

In PowerShell:

```powershell
winget install --id Python.Python.3.12 -e
winget install --id Git.Git -e
winget install --id Gyan.FFmpeg -e
winget install --id Cloudflare.cloudflared -e
```

Then **close and reopen PowerShell** so the new programs are found. Check:

```powershell
py -3.12 --version; git --version; ffmpeg -version | Select-Object -First 1; cloudflared --version
```

`cloudflared` is only used while connecting Instagram or TikTok (see [CONNECT-ACCOUNTS-WINDOWS.md](CONNECT-ACCOUNTS-WINDOWS.md)).

## 3. Get PeakCut

**If the owner gave you `PeakCut for Windows.zip`** (the usual way; it already holds their settings and connected
accounts), ask where it is (usually `Downloads`), then unzip it to `C:\`. The zip holds one `PeakCut` folder, so this
makes `C:\PeakCut`:

```powershell
Expand-Archive -Path "$env:USERPROFILE\Downloads\PeakCut for Windows.zip" -DestinationPath C:\ -Force
cd C:\PeakCut
```

Check that `C:\PeakCut\studio\server.py` and `C:\PeakCut\data\apps.json` exist (not `C:\PeakCut\PeakCut\...`). If
Windows says the zip is blocked, run `Unblock-File` on it first. Then skip step 5: the settings are already inside.

**Otherwise, from GitHub** (if the owner gave you a repository link):

```powershell
git clone https://github.com/tahsingaming33/PeakCut.git C:\peakcut
cd C:\peakcut
```

## 4. Install what it needs

```powershell
py -3.12 -m venv .venv
.venv\Scripts\python.exe -m pip install --upgrade pip
.venv\Scripts\python.exe -m pip install -r requirements.txt
```

## 5. Bring the owner's settings and connected accounts from the Mac

Skip this if you unzipped `PeakCut for Windows.zip` in step 3 and `C:\PeakCut\data\apps.json` exists.

The owner has a file named **`PeakCut data for Windows.zip`** (made on the Mac, moved by USB stick, Google Drive or
similar; it is never on GitHub). Ask where it is, then unzip it so its contents land directly in `C:\peakcut\data`:

```powershell
Expand-Archive -Path "<where the zip is>\PeakCut data for Windows.zip" -DestinationPath C:\peakcut\data -Force
```

Check it looks right: `C:\peakcut\data\apps.json`, `C:\peakcut\data\ai.json`, `C:\peakcut\data\peakcut.db` and
`C:\peakcut\data\users\` must exist (not `C:\peakcut\data\data\...`). If they ended up one folder too deep, move them up.

This brings over: the AI service and its key, the YouTube / Instagram / TikTok app keys, the connected accounts and
their logins, streamers, campaigns (briefs, kits, setups), framing settings and the post list. No clips or videos.

If the owner has no bundle, skip this step: they enter the keys and connect the accounts again in PeakCut (see
[CONNECT-ACCOUNTS-WINDOWS.md](CONNECT-ACCOUNTS-WINDOWS.md)).

Once PeakCut runs and the owner confirms everything is there (step 8), suggest deleting the zip (either one) from Downloads, the
USB stick or Google Drive, since it holds their keys.

## 6. Get the speech model (about 480 MB, once)

```powershell
.venv\Scripts\python.exe -m studio.fetch_model
```

Ask the owner first if their internet is slow. (PeakCut also downloads it by itself on the first start if this step is skipped.)

## 7. Check it works

```powershell
.venv\Scripts\python.exe tests\run.py
```

It runs on a spare port with an empty, throwaway data folder, so it never touches the owner's data. One check,
"queue under load", depends on CPU speed and may fail on a slow or busy PC; that one is harmless.

## 8. Start it

Double-click **`Start PeakCut.bat`** in `C:\peakcut` (or run `.venv\Scripts\python.exe -m studio.server`), then open
http://127.0.0.1:8765. It opens straight into the dashboard (no sign-in).

With the owner, check:

- **Settings, AI** shows their AI service (press **Save and test**).
- **Settings, Connected apps / accounts**: YouTube, Instagram (and TikTok) show as connected. If one says it is not
  connected or its login expired, follow [CONNECT-ACCOUNTS-WINDOWS.md](CONNECT-ACCOUNTS-WINDOWS.md).
- **Streamers**, **Campaigns** and **Schedule** in the sidebar show their streamers and campaigns.

Offer to put a shortcut to `Start PeakCut.bat` on the Desktop:

```powershell
$s = (New-Object -ComObject WScript.Shell).CreateShortcut("$env:USERPROFILE\Desktop\PeakCut.lnk")
$s.TargetPath = "C:\peakcut\Start PeakCut.bat"; $s.WorkingDirectory = "C:\peakcut"; $s.Save()
```

## Updating later

**Installed from the zip:** there is no git. A new version comes as a new zip from the Mac. Stop PeakCut (close its
window), then unzip the new one into a temporary folder, and copy everything except its `data` folder over
`C:\PeakCut` (keep the existing `C:\PeakCut\data`: it holds the owner's clips, keys and logins). Then run
`.venv\Scripts\python.exe -m pip install -r requirements.txt` and start PeakCut again.

**Installed from GitHub:**

```powershell
cd C:\peakcut
git pull
.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Stop PeakCut first (close its window) and start it again afterwards. `git pull` never touches the `data` folder.
