<#
.SYNOPSIS
  Erzeugt data/<showId>/subplots.json für 'himym' (EN) oder 'brooklyn-99' (DE).
  Zerlegt Multi-Plot-Beschreibungen sauber in eigenständige Plot-A- und Plot-B-Stränge.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\scripts\build-subplots.ps1 -ShowId himym
  powershell -ExecutionPolicy Bypass -File .\scripts\build-subplots.ps1 -ShowId brooklyn-99
#>

param(
  [ValidateSet('himym', 'brooklyn-99')]
  [string]$ShowId = 'himym',
  [string]$EnvFile = (Join-Path $PSScriptRoot '..\.env')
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

function Clean-Clause([string]$Text, [string]$Lang) {
  if (-not $Text) { return '' }
  $t = $Text.Trim()
  $t = $t -replace '\s*\([A-Z][a-z]+(?:\s+[A-Z][a-z\.\-]+){1,2}\)', ''
  if ($Lang -eq 'de') {
    $t = $t -replace '^(?i)(währenddessen|unterdessen|derweil|indessen|außerdem|gleichzeitig|inzwischen|zugleich|zur gleichen zeit|zudem|daneben|parallel dazu)[,\s]+', ''
    $t = $t -replace '^(?i)(und|während|indem)\s+', ''
  } else {
    $t = $t -replace '^(?i)(meanwhile|in the meantime|elsewhere|also|plus|and meanwhile|later|back at the apartment|back at the bar|at maclaren''s|at the same time)[,\s]+', ''
    $t = $t -replace '^(?i)(and|while|whereas|as)\s+', ''
  }
  $t = $t.Trim(" `t`r`n;,")
  if ($t.Length -gt 0) {
    $t = $t.Substring(0, 1).ToUpperInvariant() + $t.Substring(1)
  }
  if ($t.Length -gt 0 -and $t -notmatch '[\.\!\?]$') {
    $t = "$t."
  }
  return $t
}

if ($ShowId -eq 'brooklyn-99') {
  $Lang = 'de'
  $CharNames = @('jake', 'peralta', 'amy', 'santiago', 'holt', 'raymond', 'rosa', 'diaz', 'terry', 'jeffords', 'boyle', 'charles', 'gina', 'linetti', 'scully', 'hitchcock')
  $CharGroupPattern = '(?:Jake|Peralta|Amy|Santiago|Holt|Captain Holt|Rosa|Diaz|Terry|Jeffords|Charles|Boyle|Gina|Linetti|Scully|Hitchcock)'
  $DanglingPattern = '^(Er|Sie|Es|Dies|Diese|Dieser|Das|Sein|Seine|Ihr|Ihre|Ihm|Ihnen|Dabei|Doch|Aber|Denn|Deshalb|Daraufhin|Danach|Als er|Als sie|Später|Zudem|Außerdem|Also|Andernfalls|Sonst|Stattdessen|Dadurch|Jedoch|Nun|Dort|Damit|Allerdings|Trotzdem|Deswegen|Daher|Darum|Immerhin|Kurz darauf|Wenig später|Am Ende|Hierbei|Zugleich)\b'
  $SkipPattern = '(?i)\b(teil 1|teil 2|part one|part two|fortsetzung folgt)\b'
} else {
  $Lang = 'en'
  $CharNames = @('ted', 'marshall', 'lily', 'robin', 'barney')
  $CharGroupPattern = '(?:Ted|Marshall|Lily|Robin|Barney)'
  $DanglingPattern = '^(He|She|They|It|This|That|These|Those|His|Her|Their|Him|Them|Because|However|So|Then|When she|When he|When they|But|And|Or|Yet|Still|Afterwards|Soon|Instead|Unfortunately|Eventually|Fortunately|Later|Meanwhile,\s+when)\b'
  $SkipPattern = '(?i)\b(the two|part one|part two|to be continued|clip show|let''s go to the mall)\b'
}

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
  if (-not $clean -or $clean.Length -lt 55) { return $null }

  $protected = $clean -replace '\b(Mr|Mrs|Ms|Dr|Jr|Sr|St|Lt|Sgt|Capt|Det|bzw|usw|ca|inkl)\.\s+', '$1<DOT> '
  $sentences = @($protected -split '(?<=[\.\!\?])\s+(?=[A-ZÄÖÜ])' | ForEach-Object { $_ -replace '<DOT>', '.' } | Where-Object { $_.Trim().Length -ge 20 })
  $clauses = @()

  if ($sentences.Count -ge 2) {
    foreach ($s in $sentences) {
      if ($s -match ';\s+[A-ZÄÖÜ]') {
        $clauses += @($s -split ';\s+')
      } elseif ($Lang -eq 'de' -and $s -match ',\s+(?:währenddessen|unterdessen|derweil|indessen)\s+') {
        $clauses += @($s -split ',\s+(?:währenddessen|unterdessen|derweil|indessen)\s+')
      } elseif ($Lang -eq 'en' -and $s -match ',\s+(?:meanwhile|while)\s+(?=[A-Z])') {
        $clauses += @($s -split ',\s+(?:meanwhile|while)\s+')
      } elseif ($Lang -eq 'de' -and $s -match ',\s+während\s+(?=[A-ZÄÖÜ])') {
        $clauses += @($s -split ',\s+während\s+')
      } else {
        $clauses += $s
      }
    }
  } else {
    if ($clean -match ';\s+') {
      $clauses = @($clean -split ';\s+')
    } elseif ($Lang -eq 'de' -and $clean -match ',\s+(?:währenddessen|unterdessen|derweil|indessen|während)\s+') {
      $clauses = @($clean -split ',\s+(?:währenddessen|unterdessen|derweil|indessen|während)\s+')
    } elseif ($Lang -eq 'en' -and $clean -match ',\s+(?:meanwhile|while|as)\s+(?=[A-Z])') {
      $clauses = @($clean -split ',\s+(?:meanwhile|while|as)\s+')
    } elseif ($Lang -eq 'de' -and $clean -match ",\s+und\s+(?=$CharGroupPattern\s+[a-zäöüß])") {
      $clauses = @($clean -split ",\s+und\s+(?=$CharGroupPattern\s+[a-zäöüß])")
    } elseif ($Lang -eq 'en' -and $clean -match ",\s+and\s+(?=$CharGroupPattern\s+[a-z])") {
      $clauses = @($clean -split ",\s+and\s+(?=$CharGroupPattern\s+[a-z])")
    }
  }

  $cleaned = @()
  foreach ($cl in $clauses) {
    $c = Clean-Clause $cl $Lang
    if ($c.Length -lt 26 -or $c.Length -gt 220) { continue }
    $wordCount = ($c -split '\s+').Count
    if ($wordCount -lt 5) { continue }
    if ($c -match $DanglingPattern) { continue }
    if ($c -match $SkipPattern) { continue }
    # Guard against trailing dangling name fragments from split conjunctions (e.g. "... as Lily.")
    if ($c -match "(?i)\b(and|or|with|as|und|mit|für|von|bei)\s+$CharGroupPattern[\.\!\?]?$") { continue }
    # Guard against infinitive fragments starting lowercase-ish verbs or bare nouns with no subject
    if ($Lang -eq 'de' -and $c -match '\b(zu\s+\w+|möchte|sollte|will)\.$' -and $c -notmatch '^(Jake|Amy|Holt|Rosa|Terry|Charles|Boyle|Gina|Scully|Hitchcock|Captain|Die|Der|Das|Ein|Eine|Im|Nach|Bei|Während|Zu|Als|Um|In)\b') { continue }
    $cleaned += $c
  }

  if ($cleaned.Count -lt 2) { return $null }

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

      # Require at least one distinct character or explicit independent marker so plots truly feel like A vs B
      $score = 0
      if ($charsA.Count -gt 0 -and $charsB.Count -gt 0) { $score += 4 }
      if ($overlap.Count -eq 0 -and $charsA.Count -gt 0 -and $charsB.Count -gt 0) { $score += 8 }
      elseif ($distinctA.Count -gt 0 -and $distinctB.Count -gt 0) { $score += 4 }
      if ($overlap.Count -gt 1) { $score -= 3 }
      if ($overlap.Count -ge 1 -and $distinctA.Count -eq 0 -and $distinctB.Count -eq 0) { $score -= 5 }
      if ($a.Length -ge 40 -and $a.Length -le 165) { $score += 2 }
      if ($b.Length -ge 40 -and $b.Length -le 165) { $score += 2 }
      # Slight penalty if clause B starts with "seine/ihre" referencing clause A
      if ($Lang -eq 'de' -and $b -match '\b(seine[rnms]?|ihre[rnms]?|ihn|ihm)\b' -and $charsB.Count -eq 0) { $score -= 6 }
      if ($Lang -eq 'en' -and $b -match '\b(his|her|their|him|them)\b' -and $charsB.Count -eq 0) { $score -= 6 }

      if ($score -gt $bestScore) {
        $bestScore = $score
        $bestPair = @{ plotA = $a; plotB = $b; score = $score }
      }
    }
  }
  if ($bestPair -and $bestPair.score -lt 4) { return $null }
  return $bestPair
}

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$OutputPath = Join-Path $RepoRoot "data\$ShowId\subplots.json"
$epMap = @{}

if ($ShowId -eq 'brooklyn-99') {
  $epJsonPath = Join-Path $RepoRoot 'data\brooklyn-99\episodes.json'
  if (-not (Test-Path $epJsonPath)) {
    throw "Bitte zuerst fetch-tmdb-episodes.ps1 ausführen ($epJsonPath fehlt)."
  }
  $epPayload = Get-Content -Encoding UTF8 -Raw -Path $epJsonPath | ConvertFrom-Json
  foreach ($ep in $epPayload.episodes) {
    $key = "$($ep.season)-$($ep.number)"
    $epMap[$key] = @{
      season    = [int]$ep.season
      episode   = [int]$ep.number
      title     = [string]$ep.name
      tvSummary = Strip-Html ([string]$ep.summary)
      tmSummary = ''
    }
  }
} else {
  # HIMYM: load local fallback + optional TMDB enrichment
  $fallbackPath = Join-Path $RepoRoot 'data\himym\fallback-episodes.json'
  if (Test-Path $fallbackPath) {
    $fb = Get-Content -Encoding UTF8 -Raw -Path $fallbackPath | ConvertFrom-Json
    foreach ($ep in $fb.episodes) {
      $key = "$($ep.season)-$($ep.number)"
      $epMap[$key] = @{
        season    = [int]$ep.season
        episode   = [int]$ep.number
        title     = [string]$ep.name
        tvSummary = Strip-Html ([string]$ep.summary)
        tmSummary = ''
      }
    }
  } else {
    Write-Host "Lade TVMaze Episoden (Show-ID 171) ..." -ForegroundColor Cyan
    $resp = Invoke-WebRequest -Uri "https://api.tvmaze.com/shows/171?embed[]=episodes" -UseBasicParsing -TimeoutSec 30
    $ms = New-Object System.IO.MemoryStream
    $resp.RawContentStream.Position = 0
    $resp.RawContentStream.CopyTo($ms)
    $tvmaze = [System.Text.Encoding]::UTF8.GetString($ms.ToArray()) | ConvertFrom-Json
    $ms.Dispose()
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
  }

  # Optional TMDB enrichment for HIMYM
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
    Write-Host "Ergänze HIMYM Episoden-Beschreibungen aus TMDB (via .env) ..." -ForegroundColor Cyan
    for ($s = 1; $s -le 9; $s++) {
      try {
        $url = "https://api.themoviedb.org/3/tv/1100/season/${s}?language=en-US"
        if ($UseBearer) {
          $raw = Invoke-WebRequest -Uri $url -Headers @{ Authorization = "Bearer $AuthToken"; Accept = 'application/json' } -UseBasicParsing -TimeoutSec 30
        } else {
          $raw = Invoke-WebRequest -Uri "$url&api_key=$AuthToken" -Headers @{ Accept = 'application/json' } -UseBasicParsing -TimeoutSec 30
        }
        $ms = New-Object System.IO.MemoryStream
        $raw.RawContentStream.Position = 0
        $raw.RawContentStream.CopyTo($ms)
        $resp = [System.Text.Encoding]::UTF8.GetString($ms.ToArray()) | ConvertFrom-Json
        $ms.Dispose()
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
}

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

$OutputDir = Split-Path -Parent $OutputPath
if (-not (Test-Path $OutputDir)) {
  New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}
$jsonOut = $finalList | ConvertTo-Json -Depth 4
[System.IO.File]::WriteAllText($OutputPath, $jsonOut, (New-Object System.Text.UTF8Encoding($false)))

Write-Host "`nFertig! $($finalList.Count) A/B-Plot-Episoden gespeichert in: $OutputPath" -ForegroundColor Green
