<#
.SYNOPSIS
  Lädt lokalisierte Episoden- und Cast-Daten von TMDB (z. B. Brooklyn Nine-Nine auf Deutsch)
  und speichert sie im kompakten Format von tvmaze.js unter data/<showId>/episodes.json.
  Liest TMDB_READ_TOKEN / TMDB_API_KEY aus der lokalen .env (niemals ausgeben!).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\scripts\fetch-tmdb-episodes.ps1 -TmdbShowId 48891 -TvmazeShowId 49 -Language de-DE -OutputPath .\data\brooklyn-99\episodes.json
#>

param(
  [int]$TmdbShowId = 48891,
  [int]$TvmazeShowId = 49,
  [string]$Language = 'de-DE',
  [string]$EnvFile = (Join-Path $PSScriptRoot '..\.env'),
  [string]$OutputPath = (Join-Path $PSScriptRoot '..\data\brooklyn-99\episodes.json')
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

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

$ReadToken = $env:TMDB_READ_TOKEN
$ApiKey = $env:TMDB_API_KEY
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
  } else {
    $AuthToken = $trimmedKey
  }
}

if (-not $AuthToken) {
  throw 'Kein TMDB_READ_TOKEN oder TMDB_API_KEY in .env gefunden.'
}

function Invoke-TmdbJson([string]$Path) {
  $baseUrl = "https://api.themoviedb.org/3$Path"
  if ($UseBearer) {
    $headers = @{
      Authorization = "Bearer $AuthToken"
      Accept        = 'application/json'
    }
    $raw = Invoke-WebRequest -Uri $baseUrl -Headers $headers -UseBasicParsing -TimeoutSec 30
  } else {
    $sep = if ($baseUrl.Contains('?')) { '&' } else { '?' }
    $raw = Invoke-WebRequest -Uri "$baseUrl${sep}api_key=$AuthToken" -Headers @{ Accept = 'application/json' } -UseBasicParsing -TimeoutSec 30
  }
  $utf8Bytes = [System.Text.Encoding]::GetEncoding(28591).GetBytes($raw.Content)
  if ($raw.Headers['Content-Type'] -match 'charset=utf-8' -or $raw.RawContentStream) {
    $ms = New-Object System.IO.MemoryStream
    $raw.RawContentStream.Position = 0
    $raw.RawContentStream.CopyTo($ms)
    $text = [System.Text.Encoding]::UTF8.GetString($ms.ToArray())
    $ms.Dispose()
    return ($text | ConvertFrom-Json)
  }
  return ([System.Text.Encoding]::UTF8.GetString($utf8Bytes) | ConvertFrom-Json)
}

Write-Host "Lade Show-Infos von TMDB ($TmdbShowId, $Language) ..." -ForegroundColor Cyan
$showInfo = Invoke-TmdbJson "/tv/$TmdbShowId`?language=$Language"
$seasonCount = [int]$showInfo.number_of_seasons
Write-Host "Staffeln erkannt: $seasonCount" -ForegroundColor Cyan

$episodesList = New-Object 'System.Collections.Generic.List[object]'
$deTitleCount = 0
$deSummaryCount = 0
$enFallbackTitleCount = 0
$enFallbackSummaryCount = 0
$emptySummaryCount = 0
$missingDeTitleSamples = New-Object 'System.Collections.Generic.List[string]'
$missingDeSummarySamples = New-Object 'System.Collections.Generic.List[string]'

for ($s = 1; $s -le $seasonCount; $s++) {
  Write-Host "  Lade Staffel $s ($Language + en-US) ..." -ForegroundColor Cyan
  $seasonDe = Invoke-TmdbJson "/tv/$TmdbShowId/season/$s`?language=$Language"
  $seasonEn = Invoke-TmdbJson "/tv/$TmdbShowId/season/$s`?language=en-US"

  $enByEp = @{}
  foreach ($epEn in $seasonEn.episodes) {
    $enByEp[[int]$epEn.episode_number] = $epEn
  }

  foreach ($ep in $seasonDe.episodes) {
    $epNum = [int]$ep.episode_number
    $epEn = $enByEp[$epNum]

    $deName = ([string]$ep.name).Trim()
    $enName = if ($epEn) { ([string]$epEn.name).Trim() } else { '' }
    $deOverview = ([string]$ep.overview).Trim()
    $enOverview = if ($epEn) { ([string]$epEn.overview).Trim() } else { '' }

    $finalName = $deName
    if (-not $finalName -or $finalName -match '^Folge \d+$' -or $finalName -match '^Episode \d+$') {
      if ($enName) {
        $finalName = $enName
        $enFallbackTitleCount++
        if ($missingDeTitleSamples.Count -lt 8) { $missingDeTitleSamples.Add("S$s E$epNum ($enName)") }
      }
    } elseif ($enName -and $deName -eq $enName -and $enName -notmatch '^(Halloween|Pilot|DFW|NutriBoom|Safe House|Show Me Going|Cinco de Mayo|Ransom|Valloweaster|Blue Flu|PB & J|Balancing|Renewal|Game of Boyles|The Oolong Slayer|The Pontiac Bandit|Coral Palms|The Fugitive|The Box|The Therapist|The Set Up|The Honeypot|The Lake House|The Good Ones)$') {
      # Track exact EN=DE matches separately if needed, still count as present title
      $deTitleCount++
    } else {
      $deTitleCount++
    }

    $finalSummary = $deOverview
    if ($deOverview -and (-not $enOverview -or $deOverview -ne $enOverview)) {
      $deSummaryCount++
    } elseif ($deOverview -and $enOverview -and $deOverview -eq $enOverview) {
      # TMDB fell back to English overview in de-DE response
      $enFallbackSummaryCount++
      if ($missingDeSummarySamples.Count -lt 8) { $missingDeSummarySamples.Add("S$s E$epNum ($finalName)") }
    } elseif ($enOverview) {
      $finalSummary = $enOverview
      $enFallbackSummaryCount++
      if ($missingDeSummarySamples.Count -lt 8) { $missingDeSummarySamples.Add("S$s E$epNum ($finalName)") }
    } else {
      $emptySummaryCount++
      if ($missingDeSummarySamples.Count -lt 8) { $missingDeSummarySamples.Add("S$s E$epNum [EMPTY]") }
    }

    $stillPath = [string]$ep.still_path
    if (-not $stillPath -and $epEn) { $stillPath = [string]$epEn.still_path }
    $imgSmall = if ($stillPath) { "https://image.tmdb.org/t/p/w300$stillPath" } else { $null }
    $imgLarge = if ($stillPath) { "https://image.tmdb.org/t/p/w780$stillPath" } else { $null }

    $ratingVal = $null
    if ($ep.vote_average -ne $null -and [double]$ep.vote_average -gt 0) {
      $ratingVal = [Math]::Round([double]$ep.vote_average, 1)
    }

    $runtimeVal = if ($ep.runtime -and [int]$ep.runtime -gt 0) { [int]$ep.runtime } else { 22 }

    $episodesList.Add([pscustomobject][ordered]@{
      id            = [int]$ep.id
      name          = $finalName
      originalName  = $enName
      season        = $s
      number        = $epNum
      airdate       = [string]$ep.air_date
      runtime       = $runtimeVal
      rating        = $ratingVal
      summary       = $finalSummary
      image         = $imgSmall
      imageOriginal = $imgLarge
    })
  }
  Start-Sleep -Milliseconds 120
}

# Fetch Cast from TMDB aggregate_credits (with TVMaze fallback for portraits)
Write-Host "Lade Cast-Porträts von TMDB aggregate_credits ..." -ForegroundColor Cyan
$castList = New-Object 'System.Collections.Generic.List[object]'
$seenChars = New-Object 'System.Collections.Generic.HashSet[string]'
try {
  $credits = Invoke-TmdbJson "/tv/$TmdbShowId/aggregate_credits?language=en-US"
  foreach ($person in ($credits.cast | Sort-Object { -([int]$_.total_episode_count) } | Select-Object -First 25)) {
    $charName = ''
    if ($person.roles -and $person.roles.Count -gt 0) {
      $charName = ([string]$person.roles[0].character).Trim()
    }
    if (-not $charName) { continue }
    $key = $charName.ToLowerInvariant()
    if ($seenChars.Contains($key)) { continue }
    [void]$seenChars.Add($key)
    $profilePath = [string]$person.profile_path
    $img = if ($profilePath) { "https://image.tmdb.org/t/p/w300$profilePath" } else { $null }
    $castList.Add([pscustomobject][ordered]@{
      characterName = $charName
      actorName     = ([string]$person.name).Trim()
      image         = $img
    })
  }
} catch {
  Write-Host "  TMDB aggregate_credits fehlgeschlagen, versuche TVMaze-Cast ..." -ForegroundColor DarkYellow
}

if ($castList.Count -lt 5 -and $TvmazeShowId -gt 0) {
  try {
    $tvm = Invoke-WebRequest -Uri "https://api.tvmaze.com/shows/$TvmazeShowId`?embed[]=cast" -UseBasicParsing -TimeoutSec 30
    $ms = New-Object System.IO.MemoryStream
    $tvm.RawContentStream.Position = 0
    $tvm.RawContentStream.CopyTo($ms)
    $tvmData = [System.Text.Encoding]::UTF8.GetString($ms.ToArray()) | ConvertFrom-Json
    $ms.Dispose()
    foreach ($entry in $tvmData._embedded.cast) {
      $charName = ([string]$entry.character.name).Trim()
      if (-not $charName) { continue }
      $key = $charName.ToLowerInvariant()
      if ($seenChars.Contains($key)) { continue }
      [void]$seenChars.Add($key)
      $img = $entry.character.image.medium
      if (-not $img) { $img = $entry.person.image.medium }
      if ($img -and $img.StartsWith('http://')) { $img = 'https://' + $img.Substring(7) }
      $castList.Add([pscustomobject][ordered]@{
        characterName = $charName
        actorName     = ([string]$entry.person.name).Trim()
        image         = $img
      })
    }
  } catch {
    Write-Host "  TVMaze-Cast-Fallback fehlgeschlagen." -ForegroundColor DarkYellow
  }
}

$posterPath = [string]$showInfo.poster_path
$showPoster = if ($posterPath) { "https://image.tmdb.org/t/p/w500$posterPath" } else { $null }

$payload = [ordered]@{
  source    = 'tmdb'
  language  = $Language
  updatedAt = (Get-Date).ToUniversalTime().ToString('o')
  show      = [ordered]@{
    id        = [int]$showInfo.id
    name      = [string]$showInfo.name
    premiered = [string]$showInfo.first_air_date
    ended     = [string]$showInfo.last_air_date
    rating    = if ($showInfo.vote_average) { [Math]::Round([double]$showInfo.vote_average, 1) } else { $null }
    image     = $showPoster
  }
  episodes  = $episodesList
  cast      = $castList
}

$ResolvedOutput = [System.IO.Path]::GetFullPath($OutputPath)
$OutputDir = Split-Path -Parent $ResolvedOutput
if (-not (Test-Path $OutputDir)) {
  New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}
$jsonOut = $payload | ConvertTo-Json -Depth 5
[System.IO.File]::WriteAllText($ResolvedOutput, $jsonOut, (New-Object System.Text.UTF8Encoding($false)))

$total = $episodesList.Count
Write-Host "`n=== Qualitätsbericht ($Language) ===" -ForegroundColor Yellow
Write-Host "Episoden gesamt:           $total"
Write-Host "Titel (DE/vorhanden):      $deTitleCount ($enFallbackTitleCount EN-Fallback)"
Write-Host "Beschreibungen (DE):       $deSummaryCount"
Write-Host "Beschreibungen (EN-Fallb.): $enFallbackSummaryCount"
Write-Host "Beschreibungen (leer):     $emptySummaryCount"
Write-Host "Cast-Einträge:             $($castList.Count)"
if ($missingDeTitleSamples.Count -gt 0) {
  Write-Host "Beispiele EN-Fallback-Titel: $($missingDeTitleSamples -join ', ')" -ForegroundColor DarkYellow
}
if ($missingDeSummarySamples.Count -gt 0) {
  Write-Host "Beispiele fehlende/EN-Beschr.: $($missingDeSummarySamples -join ', ')" -ForegroundColor DarkYellow
}
Write-Host "Gespeichert in: $ResolvedOutput" -ForegroundColor Green
