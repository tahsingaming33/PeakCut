# Connect YouTube, Instagram and TikTok on Windows

## First: you may not need to do anything

If you moved **`PeakCut data for Windows.zip`** from the Mac (step 5 of [WINDOWS-SETUP.md](WINDOWS-SETUP.md)), your
app keys and your logins come with it. The logins belong to your accounts, not to the computer, so they keep working
on Windows.

Open PeakCut (http://127.0.0.1:8765), go to **Settings**, and look at YouTube, Instagram and TikTok:

- **Connected** means you're done.
- **Not connected** or **login expired**: follow that platform's steps below. Your app keys (ID and secret) are already
  saved in PeakCut if you moved the zip, so you only press **Connect** and log in again.

Never send your app secret, passwords or codes to anyone, including Claude. You paste them only into PeakCut or into
the developer website.

---

## YouTube

YouTube does not need a tunnel. Its return address is the same on every computer:
`http://127.0.0.1:8765/oauth/youtube/callback`.

1. Start PeakCut (double-click **Start PeakCut.bat**).
2. Go to **Settings, Connected apps, YouTube**. If the Client ID and secret are empty, paste them from
   [Google Cloud Console](https://console.cloud.google.com/), under **APIs & Services, Credentials**, your OAuth client.
   Press **Save**.
3. Press **Connect**, choose the Google account that owns your YouTube channel, and press **Allow**.
4. If Google says *redirect_uri_mismatch*: in Google Cloud Console open your OAuth client, add
   `http://127.0.0.1:8765/oauth/youtube/callback` under **Authorized redirect URIs**, Save, wait a minute, and try again.

Good to know: if your Google app is still in **Testing** (Google Auth Platform, Audience), Google signs you out after
7 days and you press Connect again. Pressing **Publish app** there stops that. For your own channel you don't need
Google's review.

---

## Instagram

Instagram only accepts an **https** return address while you connect. On the Mac that was the *Connect
Instagram.command* helper. On Windows it is **Connect Instagram.bat**.

You need `cloudflared` once (it's in step 2 of WINDOWS-SETUP.md):

```powershell
winget install --id Cloudflare.cloudflared -e
```

Then:

1. Close PeakCut if it's open. The helper starts it for you.
2. In the PeakCut folder (`C:\peakcut`), double-click **Connect Instagram.bat**. If Windows shows "Windows protected
   your PC", click **More info**, then **Run anyway**.
3. Wait for the blue **READY** box. The Instagram redirect URL is already copied for you. It looks like
   `https://something-random.trycloudflare.com/oauth/instagram/callback`.
4. Open [developers.facebook.com/apps](https://developers.facebook.com/apps), then your app, then **Instagram**,
   **API setup with Instagram login**, and **Business login settings**. Under **OAuth redirect URIs**, press Ctrl+V to
   paste the new URL (remove the old trycloudflare one) and press **Save**.
5. In the PeakCut tab the helper opened, go to **Settings, Connected apps, Instagram**. If the App ID, App secret or
   Configuration ID are empty, paste them from the Meta app and press **Save**. Then press **Connect**.
6. Log in as your Instagram account and press **Allow**. PeakCut shows Instagram **Connected**.
7. Go back to the helper window and press **Enter**. The tunnel closes and PeakCut starts normally. Nothing stays open
   to the internet.

The random address changes every time you run the helper, so redo step 4 each time you connect. Once connected,
posting works without the helper.

If it says *Invalid redirect URI* or *URL blocked*, the URL in Meta doesn't exactly match the one in the READY box.
Paste it again and Save. If the helper says the tunnel stopped by itself, close the window and run it again.

---

## TikTok

TikTok also needs https, so use the same helper:

1. Double-click **Connect Instagram.bat**. In the READY box, copy the **TikTok** line:
   `https://something-random.trycloudflare.com/oauth/tiktok/callback`.
2. Open [developers.tiktok.com](https://developers.tiktok.com/), go to your app, then **Login Kit, Redirect URI**,
   paste it, and Save. In the **Sandbox**, make sure your TikTok account is added as a target user.
3. In PeakCut go to **Settings, Connected apps, TikTok** and press **Connect**. Log in with your TikTok account, press
   **Authorize**, then go back to the helper and press **Enter**.

TikTok only lets an app that hasn't passed its audit post to **private** accounts. Until TikTok approves your app,
public posts to TikTok fail. That's TikTok's rule, not a PeakCut or Windows problem. Use Buffer for TikTok until then.

---

## Something else went wrong?

- **PeakCut won't open**: make sure only one PeakCut window is running, then double-click Start PeakCut.bat again.
- **"cloudflared is not installed"**: run the winget line above, close the helper and run it again.
- **Accounts gone after moving**: the zip went into the wrong folder. `C:\peakcut\data\apps.json` must exist. Ask
  Claude to check step 5 of WINDOWS-SETUP.md.
