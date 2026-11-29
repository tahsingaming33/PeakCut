# What this copy adds to PeakCut

This is [PeakCut](https://github.com/haziqahmedqasmi/PeakCut) (MIT) with extra features added as add-on modules, so
the original code stays almost untouched. Setting it up on Windows: [WINDOWS-SETUP.md](WINDOWS-SETUP.md). Connecting
social accounts on Windows: [CONNECT-ACCOUNTS-WINDOWS.md](CONNECT-ACCOUNTS-WINDOWS.md).

## Features

- **Home, Streamers**:
  - trending and live Twitch streams,
  - famous streamers and search,
  - one-click "add streamer" with auto-record.
- **Campaigns**:
  - a live list of Content Rewards clipping campaigns.
  - **My campaigns** are workspaces, each with:
    - streamers, live clipping and auto-record,
    - paste a video link,
    - a **brief** that guides the AI's clip choices,
    - a **campaign kit**: assets, links, videos to clip and requirements,
    - a logo or small text on every clip,
    - hashtags, accounts and posting windows.
- **Schedule**: every planned post on a calendar. You can move posts around.
- **Framing**:
  - layout picture cards (stack, PiP corners, circle camera, side by side, game only and more),
  - draw the facecam and gameplay boxes,
  - resolution and fps,
  - facecam size slider,
  - drag the big text and captions on a live preview.
- **Automatic scene switching**: split layout while the webcam and the game are both on screen, and full screen when
  the stream shows only the camera or only the game. Uses the YuNet face detector, adapted from
  [NeonClipping](https://github.com/iamajmeena/neonclipping) (MIT).
- **Editing timeline**:
  - a large window with layout keyframes, split and delete, undo and redo, zoom, and a scrubbable playhead,
  - waveform and filmstrip,
  - per-part crop boxes and facecam size,
  - a live 9:16 result while you adjust.
- **Make clips options**: how many clips, their length, and a from–to range of the video.
- **Stop clipping** per video, and **Stop all**.
- **Delete removes every trace**: deleting the last clip removes the downloaded video and temporary files, so nothing
  keeps using disk space.
- **Sound always in sync**: the sound starts with the picture (`aresample=async=1:first_pts=0`), with a check after
  every render.
- **Coloured live log** in the terminal.

## Where the code is

| File | What |
| --- | --- |
| `studio/discover.py`, `web/discover.js` | Streamers, Campaigns, kit, Schedule, Make-clips options, Stop buttons |
| `studio/framing.py`, `web/framing.js` | layouts, scene planner, framing editor, editing timeline |
| `studio/cleanup.py` | delete-everything and Stop clipping |
| `studio/livelog.py` | coloured terminal log |
| `studio/nc_facecam.py`, `studio/nc_models/` | YuNet facecam detector |
| `Start PeakCut.bat`, `Connect Instagram.bat`, `windows/` | Windows launchers |
| `Start PeakCut.command`, `Connect Instagram.command` | Mac launchers |

The add-ons attach in `studio/server.py` (`discover.attach(app)`, `framing.attach(app)`, `cleanup.attach(app)`). Their
data lives next to PeakCut's own, in `data/` (`x_campaigns.json`, `x_framing.json`, `x_kits/`), which is never committed.
