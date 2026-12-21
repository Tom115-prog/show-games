<#
.SYNOPSIS
  Sammelt einmalig offizielle Episoden-Stills (Szenenbilder) von TMDB für Friends (TV-ID 1668)
  und speichert NUR die öffentlichen Bild-URLs in data/friends/stills.json.
  Dein TMDB API-Key bleibt lokal und landet NIEMALS im Git-Repository oder Frontend!

.EXAMPLE
  $env:TMDB_API_KEY = "DEIN_KOSTENLOSER_TMDB_KEY"
  powershell -ExecutionPolicy Bypass -File .\scripts\fetch-tmdb-stills.ps1
#>

param(
  [string]$ApiKey = $env:TMDB_API_KEY,
  [int]$ShowId = 1668,
  [int]$MaxPerEpisode = 8,
  [string]$OutputPath = (Join-Path $PSScriptRoot '..\data\friends\stills.json')
)

$ErrorActionPreference = 'Stop'

if (-not $ApiKey) {
  Write-Host @"
Fehlender TMDB API-Key!

So holst du dir in 2 Minuten einen kostenlosen Key:
  1. Konto anlegen auf https://www.themoviedb.org/signup
  2. Einstellungen -> API -> "API-Schlüssel (v3 auth)" erstellen (Option: Developer, nicht-kommerziell)
  3. In PowerShell setzen (nur für diese Sitzung):
       `$env:TMDB_API_KEY = "DEIN_KEY"
  4. Skript erneut ausführen:
       powershell -ExecutionPolicy Bypass -File .\scripts\fetch-tmdb-stills.ps1

Hinweis: Der Key wird NUR lokal für diesen Abruf benutzt und niemals hochgeladen.
"@ -ForegroundColor Yellow
  exit 1
}

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ResolvedOutput = [System.IO.Path]::GetFullPath($OutputPath)
$allStills = New-Object 'System.Collections.Generic.List[object]'
$seenPaths = New-Object 'System.Collections.Generic.HashSet[string]'

for ($season = 1; $season -le 10; $season++) {
  $seasonUrl = "https://api.themoviedb.org/3/tv/$ShowId/season/$season`?api_key=$ApiKey"
  Write-Host "Frage Staffel $season ab ..." -ForegroundColor Cyan
  $seasonInfo = (Invoke-WebRequest -Uri $seasonUrl -UseBasicParsing -TimeoutSec 30).Content | ConvertFrom-Json

  foreach ($ep in $seasonInfo.episodes) {
    $epNum = [int]$ep.episode_number
    $imgUrl = "https://api.themoviedb.org/3/tv/$ShowId/season/$season/episode/$epNum/images?api_key=$ApiKey"
    try {
      $imgData = (Invoke-WebRequest -Uri $imgUrl -UseBasicParsing -TimeoutSec 30).Content | ConvertFrom-Json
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
Write-Host "Danach einfach git add data/friends/stills.json && git commit && git push." -ForegroundColor Gray
