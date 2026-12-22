<#
.SYNOPSIS
  Lädt Episoden- & Cast-Daten von TVMaze und speichert eine kompakte Offline-Fallback-Datei
  unter data/<showId>/fallback-episodes.json.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\scripts\fetch-tvmaze-fallback.ps1 -TvmazeShowId 171 -OutputPath .\data\himym\fallback-episodes.json
#>

param(
  [int]$TvmazeShowId = 171,
  [string]$OutputPath = (Join-Path $PSScriptRoot '..\data\himym\fallback-episodes.json')
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Strip-Html([string]$Html) {
  if (-not $Html) { return '' }
  $t = $Html -replace '<[^>]+>', ' '
  $t = [System.Net.WebUtility]::HtmlDecode($t)
  return (($t -replace '\s+', ' ').Trim())
}

function Normalize-Https([string]$Url) {
  if (-not $Url) { return $null }
  if ($Url.StartsWith('http://')) { return 'https://' + $Url.Substring(7) }
  return $Url
}

Write-Host "Lade TVMaze-Daten für Show-ID $TvmazeShowId ..." -ForegroundColor Cyan
$resp = Invoke-WebRequest -Uri "https://api.tvmaze.com/shows/$TvmazeShowId`?embed[]=episodes&embed[]=cast" -UseBasicParsing -TimeoutSec 30
$ms = New-Object System.IO.MemoryStream
$resp.RawContentStream.Position = 0
$resp.RawContentStream.CopyTo($ms)
$raw = [System.Text.Encoding]::UTF8.GetString($ms.ToArray()) | ConvertFrom-Json
$ms.Dispose()

$episodes = New-Object 'System.Collections.Generic.List[object]'
foreach ($ep in $raw._embedded.episodes) {
  $imgMed = if ($ep.image -and $ep.image.medium) { Normalize-Https ([string]$ep.image.medium) } else { $null }
  $imgOrig = if ($ep.image -and $ep.image.original) { Normalize-Https ([string]$ep.image.original) } else { $imgMed }
  $episodes.Add([pscustomobject][ordered]@{
    id            = [int]$ep.id
    name          = ([string]$ep.name).Trim()
    season        = [int]$ep.season
    number        = [int]$ep.number
    airdate       = [string]$ep.airdate
    runtime       = if ($ep.runtime) { [int]$ep.runtime } else { 30 }
    rating        = if ($ep.rating -and $ep.rating.average -ne $null) { [double]$ep.rating.average } else { $null }
    summary       = Strip-Html ([string]$ep.summary)
    image         = $imgMed
    imageOriginal = $imgOrig
  })
}

$cast = New-Object 'System.Collections.Generic.List[object]'
$seenChars = New-Object 'System.Collections.Generic.HashSet[string]'
foreach ($entry in $raw._embedded.cast) {
  $charName = ([string]$entry.character.name).Trim()
  if (-not $charName) { continue }
  $key = $charName.ToLowerInvariant()
  if ($seenChars.Contains($key)) { continue }
  [void]$seenChars.Add($key)
  $img = $entry.character.image.medium
  if (-not $img) { $img = $entry.person.image.medium }
  if (-not $img) { $img = $entry.character.image.original }
  $cast.Add([pscustomobject][ordered]@{
    characterName = $charName
    actorName     = ([string]$entry.person.name).Trim()
    image         = Normalize-Https ([string]$img)
  })
}

$payload = [ordered]@{
  show     = [ordered]@{
    id        = [int]$raw.id
    name      = ([string]$raw.name).Trim()
    premiered = [string]$raw.premiered
    ended     = [string]$raw.ended
    rating    = if ($raw.rating -and $raw.rating.average -ne $null) { [double]$raw.rating.average } else { $null }
    image     = Normalize-Https ([string]($raw.image.medium))
  }
  episodes = $episodes
  cast     = $cast
}

$ResolvedOutput = [System.IO.Path]::GetFullPath($OutputPath)
$OutputDir = Split-Path -Parent $ResolvedOutput
if (-not (Test-Path $OutputDir)) {
  New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}
$jsonOut = $payload | ConvertTo-Json -Depth 5
[System.IO.File]::WriteAllText($ResolvedOutput, $jsonOut, (New-Object System.Text.UTF8Encoding($false)))

Write-Host "Fertig! $($episodes.Count) Episoden & $($cast.Count) Cast-Einträge gespeichert in: $ResolvedOutput" -ForegroundColor Green
