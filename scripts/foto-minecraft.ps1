# Fotografa SOLO la finestra di Minecraft (Bedrock), rimpicciolita, per controllare la grafica nel gioco vero
# (per esempio le armi in prima persona). Se in primo piano c'e' un'altra finestra non scatta niente: niente
# foto di altre cose sullo schermo. Le foto vanno in out/foto-minecraft/ (cartella esclusa da git).
#
# Uso: powershell -NoProfile -ExecutionPolicy Bypass -File scripts/foto-minecraft.ps1 [-Nome arma] [-Scatti 1] [-Intervallo 6] [-Attesa 0] [-Larghezza 960]
#   -Scatti/-Intervallo: piu' foto di fila (es. la Vetrina armi del Deathmatch cambia arma ogni 6 secondi)
#   -Attesa: secondi prima della prima foto
#   -AspettaMinecraft: aspetta fino a tanti secondi che Minecraft torni in primo piano, poi comincia
param(
  [string]$Nome = "foto",
  [int]$Scatti = 1,
  [double]$Intervallo = 6,
  [double]$Attesa = 0,
  [int]$Larghezza = 960,
  [double]$AspettaMinecraft = 0
)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class Finestra {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, ref POINT p);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
}
"@
[void][Finestra]::SetProcessDPIAware()

$cartella = Join-Path (Split-Path $PSScriptRoot -Parent) "out\foto-minecraft"
New-Item -ItemType Directory -Force -Path $cartella | Out-Null
function MinecraftDavanti {
  $procId = 0
  [void][Finestra]::GetWindowThreadProcessId([Finestra]::GetForegroundWindow(), [ref]$procId)
  $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue
  return ($proc -and $proc.ProcessName -match "^Minecraft")
}
if ($AspettaMinecraft -gt 0) {
  $fine = (Get-Date).AddSeconds($AspettaMinecraft)
  while (-not (MinecraftDavanti) -and (Get-Date) -lt $fine) { Start-Sleep -Milliseconds 500 }
  if (-not (MinecraftDavanti)) { Write-Output "NIENTE FOTO: Minecraft non e' tornato in primo piano entro $AspettaMinecraft secondi."; exit 0 }
}
if ($Attesa -gt 0) { Start-Sleep -Milliseconds ([int]($Attesa * 1000)) }

for ($i = 1; $i -le $Scatti; $i++) {
  if ($i -gt 1) { Start-Sleep -Milliseconds ([int]($Intervallo * 1000)) }
  $h = [Finestra]::GetForegroundWindow()
  $procId = 0
  [void][Finestra]::GetWindowThreadProcessId($h, [ref]$procId)
  $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue
  if (-not $proc -or $proc.ProcessName -notmatch "^Minecraft") {
    Write-Output "SALTATA ${i}: in primo piano non c'e' Minecraft ($($proc.ProcessName))."
    continue
  }
  $r = New-Object Finestra+RECT
  [void][Finestra]::GetClientRect($h, [ref]$r)
  $p = New-Object Finestra+POINT
  [void][Finestra]::ClientToScreen($h, [ref]$p)
  $w = $r.Right - $r.Left; $hh = $r.Bottom - $r.Top
  if ($w -le 0 -or $hh -le 0) { Write-Output "SALTATA ${i}: finestra di Minecraft ridotta a icona."; continue }
  $img = New-Object System.Drawing.Bitmap $w, $hh
  $g = [System.Drawing.Graphics]::FromImage($img)
  $g.CopyFromScreen($p.X, $p.Y, 0, 0, (New-Object System.Drawing.Size $w, $hh))
  $g.Dispose()
  $scala = [Math]::Min(1.0, $Larghezza / $w)
  $piccola = New-Object System.Drawing.Bitmap ([int]($w * $scala)), ([int]($hh * $scala))
  $g2 = [System.Drawing.Graphics]::FromImage($piccola)
  $g2.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g2.DrawImage($img, 0, 0, $piccola.Width, $piccola.Height)
  $g2.Dispose(); $img.Dispose()
  $file = Join-Path $cartella ("{0}-{1}.png" -f $Nome, $i)
  $piccola.Save($file, [System.Drawing.Imaging.ImageFormat]::Png)
  $piccola.Dispose()
  Write-Output "FOTO $file"
}
