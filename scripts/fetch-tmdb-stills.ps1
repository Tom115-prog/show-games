<#
.SYNOPSIS
  Sammelt einmalig offizielle Episoden-Stills (Szenenbilder) von TMDB für Friends (TV-ID 1668)
  und speichert NUR die öffentlichen Bild-URLs in data/friends/stills.json.
  Liest automatisch eine lokale ".env"-Datei im Projektordner und unterstützt wahlweise
  TMDB_READ_TOKEN (v4 Bearer-Token, empfohlen) oder TMDB_API_KEY (v3 API-Schlüssel).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\scripts\fetch-tmdb-stills.ps1
#>

param(
  [string]$ReadToken = $env:TMDB_READ_TOKEN,
  [string]$ApiKey = $env:TMDB_API_KEY,
  [int]$ShowId = 1668,
  [int]$Seasons = 0,
  [int]$MaxPerEpisode = 8,
  [string]$EnvFile = (Join-Path $PSScriptRoot '..\.env'),
  [string]$OutputPath = (Join-Path $PSScriptRoot '..\data\friends\stills.json')
)

$ErrorActionPreference = 'Stop'

function Import-DotEnv([string]$Path) {
  if (-not (Test-Path $Path)) { return }
  foreach ($rawLine in (Get-Content -Encoding UTF8 -Path $Path)) {
    $line = $rawLine.Trim()
    if (-not $line -or $line.StartsWith('#')) { continue }
    $eqIdx = $line.IndexOf('=')
    if ($eqIdx -lt 1) { continue }
    $name = $line.Substring(0, $eqIdx).Trim()
    $val = $line.Substring($eqIdx + 1).Trim()
    if (($val.StartsWith('"') -and $val.EndsWith('"')) -or ($val.StartsWith("'") -and $val.EndsWith("'"))) {
      if ($val.Length -ge 2) { $val = $val.Substring(1, $val.Length - 2) }
    }
    if ($val -and -not (Get-Item -Path "Env:$name" -ErrorAction SilentlyContinue).Value) {
      Set-Item -Path "Env:$name" -Value $val
    }
  }
}

$ResolvedEnv = [System.IO.Path]::GetFullPath($EnvFile)
Import-DotEnv $ResolvedEnv

if (-not $ReadToken) { $ReadToken = $env:TMDB_READ_TOKEN }
if (-not $ApiKey) { $ApiKey = $env:TMDB_API_KEY }

# Auto-detect if a long v4 JWT Bearer token was accidentally pasted into TMDB_API_KEY
$UseBearer = $false
$AuthToken = ''
if ($ReadToken -and $ReadToken.Trim()) {
  $UseBearer = $true
  $AuthToken = $ReadToken.Trim()
} elseif ($ApiKey -and $ApiKey.Trim()) {
  $trimmedKey = $ApiKey.Trim()
  if ($trimmedKey.StartsWith('eyJ') -or $trimmedKey.Length -gt 60) {
    $UseBearer = $true
    $AuthToken = $trimmedKey
    Write-Host "Hinweis: Langer v4-Token in TMDB_API_KEY erkannt — nutze Bearer-Authentifizierung." -ForegroundColor Cyan
  } else {
    $UseBearer = $false
    $AuthToken = $trimmedKey
  }
}

if (-not $AuthToken) {
  Write-Host @"
Kein TMDB-Zugang gefunden!

So richtest du es in 2 Minuten sicher lokal ein:
  1. Kostenloses Konto auf https://www.themoviedb.org/signup anlegen
  2. Einstellungen -> API -> "Developer" (nicht-kommerziell) ausfüllen
  3. Die Datei ".env.example" kopieren und als ".env" im Hauptordner speichern:
       c:\series_games\.env
  4. EINE der beiden Zeilen ausfüllen (empfohlen: TMDB_READ_TOKEN):
       TMDB_READ_TOKEN=eyJ...   (API-Lesezugriffstoken / v4 auth)
       TMDB_API_KEY=abc123...   (API-Schlüssel / v3 auth)
  5. Skript erneut starten:
       powershell -ExecutionPolicy Bypass -File .\scripts\fetch-tmdb-stills.ps1

Hinweis: ".env" steht in .gitignore und wird niemals auf GitHub hochgeladen.
"@ -ForegroundColor Yellow
  exit 1
}

function Invoke-TmdbJson([string]$Path) {
  $baseUrl = "https://api.themoviedb.org/3$Path"
  if ($UseBearer) {
    $headers = @{
      Authorization = "Bearer $AuthToken"
      Accept        = 'application/json'
    }
    return ((Invoke-WebRequest -Uri $baseUrl -Headers $headers -UseBasicParsing -TimeoutSec 30).Content | ConvertFrom-Json)
  } else {
    $sep = if ($baseUrl.Contains('?')) { '&' } else { '?' }
    $url = "$baseUrl${sep}api_key=$AuthToken"
    return ((Invoke-WebRequest -Uri $url -Headers @{ Accept = 'application/json' } -UseBasicParsing -TimeoutSec 30).Content | ConvertFrom-Json)
  }
}

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ResolvedOutput = [System.IO.Path]::GetFullPath($OutputPath)
$OutputDir = Split-Path -Parent $ResolvedOutput
if (-not (Test-Path $OutputDir)) {
  New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}
$authLabel = if ($UseBearer) { 'TMDB_READ_TOKEN (v4 Bearer)' } else { 'TMDB_API_KEY (v3)' }
Write-Host "Authentifizierung aktiv: $authLabel" -ForegroundColor Cyan

$SeasonCount = $Seasons
if ($SeasonCount -le 0) {
  $showInfo = Invoke-TmdbJson "/tv/$ShowId"
  $SeasonCount = [int]$showInfo.number_of_seasons
  if ($SeasonCount -le 0) { $SeasonCount = 10 }
  Write-Host "Erkannte Staffeln für TMDB-ID ${ShowId}: $SeasonCount" -ForegroundColor Cyan
}

$allStills = New-Object 'System.Collections.Generic.List[object]'
$seenPaths = New-Object 'System.Collections.Generic.HashSet[string]'

for ($season = 1; $season -le $SeasonCount; $season++) {
  Write-Host "Frage Staffel $season ab ..." -ForegroundColor Cyan
  $seasonInfo = Invoke-TmdbJson "/tv/$ShowId/season/$season"

  foreach ($ep in $seasonInfo.episodes) {
    $epNum = [int]$ep.episode_number
    try {
      $imgData = Invoke-TmdbJson "/tv/$ShowId/season/$season/episode/$epNum/images"
      $ranked = $imgData.stills |
        Sort-Object @{Expression={$_.vote_average}; Descending=$true}, @{Expression={$_.vote_count}; Descending=$true}, @{Expression={$_.width}; Descending=$true} |
        Select-Object -First $MaxPerEpisode

      foreach ($still in $ranked) {
        $path = [string]$still.file_path
        if (-not $path -or $seenPaths.Contains($path)) { continue }
        [void]$seenPaths.Add($path)
        $allStills.Add([pscustomobject][ordered]@{
          season   = $season
          episode  = $epNum
          thumbUrl = "https://image.tmdb.org/t/p/w300$path"
          fullUrl  = "https://image.tmdb.org/t/p/w780$path"
        })
      }
    } catch {
      Write-Host "  Übersprungen: S$season E$epNum ($($_.Exception.Message))" -ForegroundColor DarkYellow
    }
    Start-Sleep -Milliseconds 120
  }
}

$payload = [ordered]@{
  updatedAt = (Get-Date).ToUniversalTime().ToString('o')
  source    = 'tmdb'
  stills    = $allStills
}

$jsonOut = $payload | ConvertTo-Json -Depth 4
[System.IO.File]::WriteAllText($ResolvedOutput, $jsonOut, (New-Object System.Text.UTF8Encoding($false)))

Write-Host "`nFertig! $($allStills.Count) TMDB-Stills gespeichert in: $ResolvedOutput" -ForegroundColor Green
Write-Host "Danach einfach git add data/friends/stills.json && git commit -m 'data: add TMDB Friends stills' && git push." -ForegroundColor Gray
