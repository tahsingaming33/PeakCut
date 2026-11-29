# Connect Instagram (or TikTok) to PeakCut on Windows.
# Instagram and TikTok only accept an https address while you connect, so this opens a short-lived
# Cloudflare tunnel, starts PeakCut on that address, waits while you connect, then closes the tunnel
# and starts PeakCut normally again. Nothing stays open to the internet afterwards.
# Run it by double-clicking "Connect Instagram.bat" in the PeakCut folder.

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$py = Join-Path $root ".venv\Scripts\python.exe"
$log = Join-Path $root "tunnel.log"
$srvlog = Join-Path $root "tunnel-server.log"

function Stop-PeakCut {
    Get-NetTCPConnection -LocalPort 8765 -State Listen -ErrorAction SilentlyContinue |
        ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Seconds 2
}

if (-not (Get-Command cloudflared -ErrorAction SilentlyContinue)) {
    Write-Host "`n  cloudflared is not installed. Install it once with:" -ForegroundColor Yellow
    Write-Host "     winget install --id Cloudflare.cloudflared"
    Write-Host "  then close this window and double-click Connect Instagram.bat again.`n"
    Read-Host "  Press Enter to close"
    exit 1
}
if (-not (Test-Path $py)) {
    Write-Host "`n  PeakCut is not installed in this folder yet (no .venv). See WINDOWS-SETUP.md.`n" -ForegroundColor Yellow
    Read-Host "  Press Enter to close"
    exit 1
}

$tunnel = $null
$server = $null
try {
    Write-Host "`n  1/3  Stopping PeakCut for a moment..."
    Stop-PeakCut

    Write-Host "  2/3  Opening a temporary https tunnel..."
    Remove-Item $log -ErrorAction SilentlyContinue
    $tunnel = Start-Process cloudflared -ArgumentList "tunnel --no-autoupdate --protocol http2 --url http://127.0.0.1:8765" `
        -NoNewWindow -PassThru -RedirectStandardError $log -RedirectStandardOutput "$log.out"
    $url = $null
    for ($i = 0; $i -lt 40 -and -not $url; $i++) {
        Start-Sleep -Seconds 1
        if (Test-Path $log) {
            $m = Select-String -Path $log -Pattern "https://[a-z0-9-]+\.trycloudflare\.com" | Select-Object -First 1
            if ($m) { $url = $m.Matches[0].Value }
        }
    }
    if (-not $url) { throw "Could not open the tunnel. Check your internet and try again." }
    $hostName = $url.Substring(8)
    for ($i = 0; $i -lt 40; $i++) {     # wait until the tunnel is really connected
        $ok = Select-String -Path $log -Pattern "Registered tunnel connection" -Quiet
        $dns = $null
        try { $dns = Resolve-DnsName $hostName -Server 1.1.1.1 -ErrorAction Stop } catch {}
        if ($ok -and $dns) { break }
        Start-Sleep -Seconds 2
    }

    Write-Host "  3/3  Starting PeakCut on the https address..."
    $env:PEAKCUT_PUBLIC_URL = $url
    $server = Start-Process $py -ArgumentList "-W ignore -m studio.server" -WorkingDirectory $root `
        -NoNewWindow -PassThru -RedirectStandardOutput $srvlog -RedirectStandardError "$srvlog.err"
    Start-Sleep -Seconds 6

    $redirect = "$url/oauth/instagram/callback"
    Set-Clipboard -Value $redirect
    Start-Process $url

    Write-Host @"

  ================================================================
   READY. Your Instagram redirect URL (already copied, just press Ctrl+V):

     $redirect

   (For TikTok use this one instead:  $url/oauth/tiktok/callback )

   1. In Meta (Instagram > API setup with Instagram login >
      Business login settings), paste it as the Redirect URL, Save.
   2. In the PeakCut tab that just opened: Settings > Connected apps >
      Instagram > Connect.  (App ID and secret are already saved if you
      moved your PeakCut data from the Mac.)
   3. Log in as your Instagram account and press Allow.
  ================================================================

  When PeakCut shows Instagram "Connected", come back here and press Enter.
  (The tunnel closes and PeakCut starts normally again.)
"@ -ForegroundColor Cyan

    $warned = $false
    while ($true) {
        if (-not $warned -and $tunnel.HasExited) {
            $warned = $true
            Write-Host "`n  !! The tunnel stopped by itself. Close this window and double-click Connect Instagram.bat again." -ForegroundColor Red
            Get-Content $log -Tail 5
        }
        if ([Console]::KeyAvailable) {
            $k = [Console]::ReadKey($true)
            if ($k.Key -eq "Enter") { break }
        }
        Start-Sleep -Milliseconds 300
    }
}
catch {
    Write-Host "`n  $($_.Exception.Message)`n" -ForegroundColor Red
    Read-Host "  Press Enter to close"
    exit 1
}
finally {
    if ($tunnel -and -not $tunnel.HasExited) { Stop-Process -Id $tunnel.Id -Force -ErrorAction SilentlyContinue }
    if ($server -and -not $server.HasExited) { Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue }
    Remove-Item Env:PEAKCUT_PUBLIC_URL -ErrorAction SilentlyContinue
}

Write-Host "`n  Tunnel closed. Starting PeakCut normally at http://127.0.0.1:8765 ...`n" -ForegroundColor Green
Start-Sleep -Seconds 2
& $py -W ignore::DeprecationWarning -m studio.server
