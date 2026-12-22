<#
.SYNOPSIS
  Erzeugt data/friends/subplots.json aus echten Episoden-Beschreibungen (TVMaze + optional TMDB
  über lokale .env). Zerlegt Multi-Plot-Beschreibungen sauber in eigenständige Plot-A- und
  Plot-B-Stränge für das Minispiel "Parallel-Plot".

  Wichtig: .env wird niemals ausgegeben oder ins Git-Repository geschrieben.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\scripts\build-friends-subplots.ps1
#>

param(
  [int]$TvmazeShowId = 431,
  [int]$TmdbShowId = 1668,
  [string]$EnvFile = (Join-Path $PSScriptRoot '..\.env'),
  [string]$OutputPath = (Join-Path $PSScriptRoot '..\data\friends\subplots.json')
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

function Strip-Html([string]$Html) {
  if (-not $Html) { return '' }
  $t = $Html -replace '<[^>]+>', ' '
  $t = [System.Net.WebUtility]::HtmlDecode($t)
  return (($t -replace '\s+', ' ').Trim())
}

function Clean-Clause([string]$Text) {
  if (-not $Text) { return '' }
  $t = $Text.Trim()
  $t = $t -replace '\s*\([A-Z][a-z]+(?:\s+[A-Z][a-z\.\-]+){1,2}\)', ''
  $t = $t -replace '^(?i)(meanwhile|in the meantime|elsewhere|also|plus|and meanwhile|later|back at the apartment|back at home|at the same time)[,\s]+', ''
  $t = $t -replace '^(?i)(and|while|whereas|as)\s+', ''
  $t = $t.Trim(" `t`r`n;,")
  if ($t.Length -gt 0) {
    $t = $t.Substring(0, 1).ToUpperInvariant() + $t.Substring(1)
  }
  if ($t.Length -gt 0 -and $t -notmatch '[\.\!\?]$') {
    $t = "$t."
  }
  return $t
}

$CharNames = @('rachel', 'monica', 'phoebe', 'joey', 'chandler', 'ross')

function Get-MentionedChars([string]$Text) {
  $lower = $Text.ToLowerInvariant()
  $found = @()
  foreach ($c in $CharNames) {
    if ($lower -match "\b$c\b") { $found += $c }
  }
  return $found
}

function Try-SplitSummary([string]$RawSummary) {
  $clean = Strip-Html $RawSummary
  if (-not $clean -or $clean.Length -lt 60) { return $null }

  # Protect common abbreviations before splitting on sentence boundaries
  $protected = $clean -replace '\b(Mr|Mrs|Ms|Dr|Jr|Sr|St)\.\s+', '$1<DOT> '
  $sentences = @($protected -split '(?<=[\.\!\?])\s+(?=[A-Z])' | ForEach-Object { $_ -replace '<DOT>', '.' } | Where-Object { $_.Trim().Length -ge 20 })
  $clauses = @()

  if ($sentences.Count -ge 2) {
    foreach ($s in $sentences) {
      # Also split long single sentences that combine two distinct subplots with "; " or ", while "
      if ($s -match ';\s+[A-Z]') {
        $clauses += @($s -split ';\s+')
      } elseif ($s -match ',\s+(?:while|meanwhile)\s+') {
        $clauses += @($s -split ',\s+(?:while|meanwhile)\s+')
      } else {
        $clauses += $s
      }
    }
  } else {
    # Strategy 2: Single-sentence summary containing parallel conjunction
    if ($clean -match ';\s+') {
      $clauses = @($clean -split ';\s+')
    } elseif ($clean -match ',\s+(?:while|meanwhile)\s+') {
      $clauses = @($clean -split ',\s+(?:while|meanwhile)\s+')
    } elseif ($clean -match '\s+and\s+(?=(?:Rachel|Monica|Phoebe|Joey|Chandler|Ross)\b)') {
      $clauses = @($clean -split '\s+and\s+(?=(?:Rachel|Monica|Phoebe|Joey|Chandler|Ross)\b)')
    }
  }

  $cleaned = @()
  foreach ($cl in $clauses) {
    $c = Clean-Clause $cl
    if ($c.Length -lt 26 -or $c.Length -gt 200) { continue }
    $wordCount = ($c -split '\s+').Count
    if ($wordCount -lt 5) { continue }
    # Skip dangling pronouns that lose meaning without the previous sentence
    if ($c -match '^(He|She|They|It|This|That|These|Those|His|Her|Their|Him|Them|Because|However|So|Then|When she|When he|When they)\b') { continue }
    if ($c -match '(?i)\b(the two|part one|part two|to be continued|clip show)\b') { continue }
    $cleaned += $c
  }

  if ($cleaned.Count -lt 2) { return $null }

  # Score all pairs to prefer independent subplots featuring different characters
  $bestPair = $null
  $bestScore = -999
  for ($i = 0; $i -lt $cleaned.Count; $i++) {
    for ($j = $i + 1; $j -lt $cleaned.Count; $j++) {
      $a = $cleaned[$i]
      $b = $cleaned[$j]
      if ($a.ToLowerInvariant() -eq $b.ToLowerInvariant()) { continue }

      $charsA = Get-MentionedChars $a
      $charsB = Get-MentionedChars $b
      $overlap = @($charsA | Where-Object { $charsB -contains $_ })
      $distinctA = @($charsA | Where-Object { $charsB -notcontains $_ })
      $distinctB = @($charsB | Where-Object { $charsA -notcontains $_ })

      $score = 0
      if ($charsA.Count -gt 0 -and $charsB.Count -gt 0) { $score += 4 }
      if ($overlap.Count -eq 0 -and $charsA.Count -gt 0 -and $charsB.Count -gt 0) { $score += 8 }
      elseif ($distinctA.Count -gt 0 -and $distinctB.Count -gt 0) { $score += 4 }
      if ($overlap.Count -gt 1) { $score -= 3 }
      if ($a.Length -ge 42 -and $a.Length -le 155) { $score += 2 }
      if ($b.Length -ge 42 -and $b.Length -le 155) { $score += 2 }

      if ($score -gt $bestScore) {
        $bestScore = $score
        $bestPair = @{ plotA = $a; plotB = $b; score = $score }
      }
    }
  }

  return $bestPair
}

# 1. Load TVMaze episodes
Write-Host "Lade TVMaze Episoden (Show-ID $TvmazeShowId) ..." -ForegroundColor Cyan
$tvmaze = (Invoke-WebRequest -Uri "https://api.tvmaze.com/shows/$TvmazeShowId`?embed[]=episodes" -UseBasicParsing -TimeoutSec 30).Content | ConvertFrom-Json
$epMap = @{}
foreach ($ep in $tvmaze._embedded.episodes) {
  $key = "$($ep.season)-$($ep.number)"
  $epMap[$key] = @{
    season    = [int]$ep.season
    episode   = [int]$ep.number
    title     = [string]$ep.name
    tvSummary = Strip-Html ([string]$ep.summary)
    tmSummary = ''
  }
}

# 2. Optionally enrich summaries from TMDB using local .env
Import-DotEnv ([System.IO.Path]::GetFullPath($EnvFile))
$ReadToken = $env:TMDB_READ_TOKEN
$ApiKey = $env:TMDB_API_KEY
$UseBearer = $false
$AuthToken = ''
if ($ReadToken -and $ReadToken.Trim()) {
  $UseBearer = $true; $AuthToken = $ReadToken.Trim()
} elseif ($ApiKey -and $ApiKey.Trim()) {
  if ($ApiKey.Trim().StartsWith('eyJ') -or $ApiKey.Trim().Length -gt 60) {
    $UseBearer = $true; $AuthToken = $ApiKey.Trim()
  } else {
    $AuthToken = $ApiKey.Trim()
  }
}

if ($AuthToken) {
  Write-Host "Ergänze Episoden-Beschreibungen aus TMDB (via lokaler .env) ..." -ForegroundColor Cyan
  for ($s = 1; $s -le 10; $s++) {
    try {
      $url = "https://api.themoviedb.org/3/tv/$TmdbShowId/season/$s"
      if ($UseBearer) {
        $resp = (Invoke-WebRequest -Uri $url -Headers @{ Authorization = "Bearer $AuthToken"; Accept = 'application/json' } -UseBasicParsing -TimeoutSec 30).Content | ConvertFrom-Json
      } else {
        $resp = (Invoke-WebRequest -Uri "$url`?api_key=$AuthToken" -Headers @{ Accept = 'application/json' } -UseBasicParsing -TimeoutSec 30).Content | ConvertFrom-Json
      }
      foreach ($tep in $resp.episodes) {
        $k = "$s-$([int]$tep.episode_number)"
        if ($epMap.ContainsKey($k) -and $tep.overview) {
          $epMap[$k].tmSummary = Strip-Html ([string]$tep.overview)
        }
      }
    } catch {
      Write-Host "  TMDB Staffel $s übersprungen." -ForegroundColor DarkYellow
    }
  }
}

# 3. Extract the best A/B plot pair per episode
$results = New-Object 'System.Collections.Generic.List[object]'
foreach ($entry in ($epMap.Values | Sort-Object { $_.season }, { $_.episode })) {
  $candTV = Try-SplitSummary $entry.tvSummary
  $candTM = Try-SplitSummary $entry.tmSummary

  $chosen = $null
  if ($candTV -and $candTM) {
    $chosen = if ($candTM.score -gt $candTV.score) { $candTM } else { $candTV }
  } elseif ($candTV) {
    $chosen = $candTV
  } elseif ($candTM) {
    $chosen = $candTM
  }

  if ($chosen) {
    $results.Add([pscustomobject][ordered]@{
      id      = "sp-$($entry.season)-$($entry.episode)"
      season  = $entry.season
      episode = $entry.episode
      title   = $entry.title
      plotA   = $chosen.plotA
      plotB   = $chosen.plotB
      score   = $chosen.score
    })
  }
}

# Strip helper score and sort chronologically (keep ALL clean A/B-plot episodes across all 10 seasons)
$finalList = $results |
  Sort-Object season, episode |
  ForEach-Object {
    [pscustomobject][ordered]@{
      id      = $_.id
      season  = $_.season
      episode = $_.episode
      title   = $_.title
      plotA   = $_.plotA
      plotB   = $_.plotB
    }
  }

$ResolvedOutput = [System.IO.Path]::GetFullPath($OutputPath)
$jsonOut = $finalList | ConvertTo-Json -Depth 4
[System.IO.File]::WriteAllText($ResolvedOutput, $jsonOut, (New-Object System.Text.UTF8Encoding($false)))

Write-Host "`nFertig! $($finalList.Count) A/B-Plot-Episoden gespeichert in: $ResolvedOutput" -ForegroundColor Green
