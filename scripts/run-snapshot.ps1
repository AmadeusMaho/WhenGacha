# Lo ejecuta la tarea programada "WhenGacha snapshots": genera las copias de los juegos desde este equipo y las publica en la rama `data`.
# El resultado queda en .cache\snapshot.log (se recorta solo). Ver docs\fuentes-y-proxy.md.
# La ventana (minimizada en la barra de tareas) muestra qué hace y una barra de progreso por juego; el log guarda lo mismo sin la barra.
# Este archivo va en UTF-8 con BOM: sin él, PowerShell 5.1 lee mal las tildes.
param([switch]$NoPublish) # -NoPublish: prueba sin subir nada a la rama `data`
$ErrorActionPreference = 'Continue'
# Node escribe en UTF-8: sin esto, las tildes llegan rotas a la ventana y al log ("respondi├│").
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
try { $Host.UI.RawUI.WindowTitle = 'WhenGacha: copias de los juegos' } catch { }

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
New-Item -ItemType Directory -Force -Path (Join-Path $root '.cache') | Out-Null
$log = Join-Path $root '.cache\snapshot.log'
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = 'C:\Program Files\nodejs\node.exe' }

function Write-Step([string]$text, [string]$color = 'Gray') {
  Write-Host ("[{0}] {1}" -f (Get-Date -Format 'HH:mm:ss'), $text) -ForegroundColor $color
}

$activity = 'WhenGacha: recolectando copias'
$start = Get-Date
Write-Host ''
Write-Host '  === WhenGacha: copias de los juegos ===' -ForegroundColor Cyan
Write-Host "  No cierres esta ventana: se cierra sola al terminar (suele tardar 10-15 min)." -ForegroundColor DarkGray
Write-Host ''
Write-Step "Carpeta: $root"
Write-Step "Node: $node"
Write-Step "Log: $log"
Write-Step 'Arrancando el recolector...' 'Cyan'
Write-Progress -Activity $activity -Status 'Arrancando el recolector...' -PercentComplete 0

"=== $(Get-Date -Format 's') ===" | Add-Content -Path $log -Encoding utf8
$env:SNAPSHOT_PROGRESS = '1'
$errors = 0; $kept = 0; $ok = 0
$nodeArgs = @((Join-Path $root 'scripts\snapshot.mjs'))
if (-not $NoPublish) { $nodeArgs += '--publish' }
& $node $nodeArgs 2>&1 | ForEach-Object {
  $line = "$_"
  # Avance que emite snapshot.mjs: "@@progress <paso> <total> <texto>" -> barra de progreso (no va al log).
  if ($line -match '^@@progress (\d+) (\d+) (.*)$') {
    $i = [int]$Matches[1]; $n = [int]$Matches[2]; $label = $Matches[3]
    $p = @{ Activity = $activity; Status = "$i de $n  |  $label"; PercentComplete = [math]::Min(100, [int](100 * $i / [math]::Max(1, $n))) }
    $elapsed = ((Get-Date) - $start).TotalSeconds
    if ($i -gt 0 -and $i -lt $n) { $p.SecondsRemaining = [int]($elapsed / $i * ($n - $i)) }
    Write-Progress @p
    return
  }
  Add-Content -Path $log -Value $line -Encoding utf8
  $color = 'Gray'
  if ($line -match 'ERROR|upstream [45]\d\d|Error:') { $color = 'Red'; if ($line -match 'ERROR') { $errors++ } }
  elseif ($line -match 'se conserva|se mantienen|vac[ií]a') { $color = 'Yellow'; if ($line -match 'se conserva') { $kept++ } }
  elseif ($line -match '^\d{4}-\d\d-\d\dT[\d:]+ \S+: \d+ elementos$') { $color = 'Green'; $ok++ }
  elseif ($line -match 'publicadas en la rama') { $color = 'Green' }
  elseif ($line -match '^\[') { $color = 'DarkGray' }
  Write-Host "  $line" -ForegroundColor $color
}
$code = $LASTEXITCODE
Write-Progress -Activity $activity -Completed

$dur = (Get-Date) - $start
$durText = '{0} min {1:00} s' -f [int][math]::Floor($dur.TotalMinutes), $dur.Seconds
Write-Host ''
if ($code -eq 0) {
  Write-Step "Terminado en $durText. Juegos actualizados: $ok, con la copia anterior: $kept, con error: $errors." 'Green'
  "=== fin $(Get-Date -Format 's'): OK en $durText (actualizados $ok, anteriores $kept, errores $errors) ===" | Add-Content -Path $log -Encoding utf8
} else {
  Write-Step "FALLO (codigo $code) tras $durText. Revisa el log: $log" 'Red'
  "=== fin $(Get-Date -Format 's'): FALLO codigo $code tras $durText ===" | Add-Content -Path $log -Encoding utf8
}

# Recorta el log para que no crezca sin límite.
$lines = Get-Content -Path $log -Encoding utf8 -ErrorAction SilentlyContinue
if ($lines.Count -gt 600) { $lines | Select-Object -Last 400 | Set-Content -Path $log -Encoding utf8 }

# Deja ver el resumen un momento antes de cerrar (con error, más rato).
$wait = if ($code -eq 0) { 20 } else { 120 }
for ($s = $wait; $s -gt 0; $s--) {
  Write-Host ("`r  Esta ventana se cierra en $s s...  ") -NoNewline -ForegroundColor DarkGray
  Start-Sleep -Seconds 1
}
Write-Host ''
exit $code
