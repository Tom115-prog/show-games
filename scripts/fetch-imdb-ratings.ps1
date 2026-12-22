<#
.SYNOPSIS
  Lädt die offiziellen, kostenlosen IMDb-Datensätze (title.episode.tsv.gz + title.ratings.tsv.gz)
  temporär herunter, streamt sie speicherschonend Zeile für Zeile und schreibt kompakte,
  hochwertige Episoden-Ratings in data/<show>/ratings.json.

  Wiederverwendbare IMDb-Serien-IDs:
    Friends:               tt0108778
    Brooklyn Nine-Nine:    tt2467372
    How I Met Your Mother: tt0460649

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\scripts\fetch-imdb-ratings.ps1
  powershell -ExecutionPolicy Bypass -File .\scripts\fetch-imdb-ratings.ps1 -ImdbShowId tt2467372 -OutputPath .\data\brooklyn-99\ratings.json
#>

param(
  [string]$ImdbShowId = 'tt0108778',
  [string]$OutputPath = (Join-Path $PSScriptRoot '..\data\friends\ratings.json')
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$ResolvedOutput = [System.IO.Path]::GetFullPath($OutputPath)
$OutputDir = Split-Path -Parent $ResolvedOutput
if (-not (Test-Path $OutputDir)) {
  New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}

$TmpEpisodeGz = Join-Path $env:TEMP "imdb_episode_$PID.tsv.gz"
$TmpRatingsGz = Join-Path $env:TEMP "imdb_ratings_$PID.tsv.gz"

try {
  Write-Host "Lade title.episode.tsv.gz von datasets.imdbws.com ..." -ForegroundColor Cyan
  $wc = New-Object System.Net.WebClient
  $wc.DownloadFile('https://datasets.imdbws.com/title.episode.tsv.gz', $TmpEpisodeGz)

  Write-Host "Filtere Episoden für $ImdbShowId im Streaming-Modus ..." -ForegroundColor Cyan
  $epMap = @{} # tconst -> @{ season; episode }
  $fsEp = [System.IO.File]::OpenRead($TmpEpisodeGz)
  $gzEp = New-Object System.IO.Compression.GZipStream($fsEp, [System.IO.Compression.CompressionMode]::Decompress)
  $srEp = New-Object System.IO.StreamReader($gzEp, [System.Text.Encoding]::UTF8)
  try {
    $null = $srEp.ReadLine() # header
    while (-not $srEp.EndOfStream) {
      $line = $srEp.ReadLine()
      if ($line.Contains($ImdbShowId)) {
        $parts = $line -split "`t"
        if ($parts.Length -ge 4 -and $parts[1] -eq $ImdbShowId) {
          $sStr = $parts[2]
          $eStr = $parts[3]
          if ($sStr -ne '\N' -and $eStr -ne '\N') {
            $epMap[$parts[0]] = @{
              season  = [int]$sStr
              episode = [int]$eStr
            }
          }
        }
      }
    }
  } finally {
    $srEp.Dispose()
    $gzEp.Dispose()
    $fsEp.Dispose()
  }

  Write-Host "Gefundene Episoden: $($epMap.Count)" -ForegroundColor Green

  Write-Host "Lade title.ratings.tsv.gz von datasets.imdbws.com ..." -ForegroundColor Cyan
  $wc.DownloadFile('https://datasets.imdbws.com/title.ratings.tsv.gz', $TmpRatingsGz)

  Write-Host "Ordne IMDb-Ratings & Stimmenzahlen zu ..." -ForegroundColor Cyan
  $ratingsOut = [ordered]@{}
  $rawList = New-Object 'System.Collections.Generic.List[object]'
  $fsR = [System.IO.File]::OpenRead($TmpRatingsGz)
  $gzR = New-Object System.IO.Compression.GZipStream($fsR, [System.IO.Compression.CompressionMode]::Decompress)
  $srR = New-Object System.IO.StreamReader($gzR, [System.Text.Encoding]::UTF8)
  try {
    $null = $srR.ReadLine() # header
    while (-not $srR.EndOfStream) {
      $line = $srR.ReadLine()
      $tabIdx = $line.IndexOf("`t")
      if ($tabIdx -le 0) { continue }
      $tconst = $line.Substring(0, $tabIdx)
      if ($epMap.ContainsKey($tconst)) {
        $parts = $line -split "`t"
        if ($parts.Length -ge 3) {
          $meta = $epMap[$tconst]
          $ratingVal = [double]::Parse($parts[1], [System.Globalization.CultureInfo]::InvariantCulture)
          $votesVal = [int]$parts[2]
          $rawList.Add([pscustomobject]@{
            season  = $meta.season
            episode = $meta.episode
            rating  = [Math]::Round($ratingVal, 1)
            votes   = $votesVal
          })
        }
      }
    }
  } finally {
    $srR.Dispose()
    $gzR.Dispose()
    $fsR.Dispose()
  }

  foreach ($item in ($rawList | Sort-Object season, episode)) {
    $key = "$($item.season)-$($item.episode)"
    $ratingsOut[$key] = [ordered]@{
      rating = $item.rating
      votes  = $item.votes
    }
  }

  $payload = [ordered]@{
    source    = 'imdb'
    imdbId    = $ImdbShowId
    updatedAt = (Get-Date).ToUniversalTime().ToString('o')
    count     = $rawList.Count
    ratings   = $ratingsOut
  }

  $json = $payload | ConvertTo-Json -Depth 4
  [System.IO.File]::WriteAllText($ResolvedOutput, $json, (New-Object System.Text.UTF8Encoding($false)))

  Write-Host "`nFertig! $($rawList.Count) IMDb-Ratings gespeichert in: $ResolvedOutput" -ForegroundColor Yellow
} finally {
  if (Test-Path $TmpEpisodeGz) { Remove-Item -Force $TmpEpisodeGz -ErrorAction SilentlyContinue }
  if (Test-Path $TmpRatingsGz) { Remove-Item -Force $TmpRatingsGz -ErrorAction SilentlyContinue }
}
