<#
.SYNOPSIS
  Lädt echte Friends-Transkripte (emorynlp/character-mining auf GitHub) herunter,
  filtert anspruchsvolle, spoilerfreie Zitate über alle 6 Hauptfiguren und 10 Staffeln
  und ergänzt data/friends/quotes.json (kuratierte Klassiker bleiben erhalten).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\scripts\build-friends-quotes.ps1
#>

param(
  [int]$TargetPerCharacter = 55,
  [string]$OutputPath = (Join-Path $PSScriptRoot '..\data\friends\quotes.json')
)

$ErrorActionPreference = 'Stop'
$ResolvedOutput = [System.IO.Path]::GetFullPath($OutputPath)

$SpeakerMap = @{
  'Rachel Green'    = 'rachel'
  'Monica Geller'   = 'monica'
  'Phoebe Buffay'   = 'phoebe'
  'Joey Tribbiani'  = 'joey'
  'Chandler Bing'   = 'chandler'
  'Ross Geller'     = 'ross'
}

$SpoilerPattern = '(?i)\b(rachel|monica|phoebe|joey|chandler|ross|rach|mon|pheebs|chan|gunther|janice|ben|emma|geller|tribbiani|buffay|bing|green)\b'
$ArtifactPattern = '[\[\]\(\)\{\}\*_<>]|https?://|www\.'
$WeakOpenerPattern = '^(Yeah|Yes|No|Oh|Hey|Hi|Okay|Ok|Well|Um|Uh|Wait|Look|Listen|Sorry|Thanks|Thank you|Please|What|Who|Where|Why|Come on|All right|Alright|So|And|But|Uh-huh|Mm-hmm)\b[,\.\!\?]?\s'

function Normalize-QuoteText([string]$text) {
  if (-not $text) { return '' }
  return (($text.ToLowerInvariant() -replace '[^a-z0-9]+', ' ').Trim())
}

function Clean-Transcript([string]$text) {
  if (-not $text) { return '' }
  $t = $text -replace '\s+', ' '
  $t = $t -replace '\s+([,\.\!\?\;\:])', '$1'
  $t = $t -replace '\s+(''s|''t|''re|''ve|''ll|''d|''m)\b', '$1'
  return $t.Trim()
}

function Parse-EpisodeNumber([string]$episodeId) {
  if ($episodeId -match '_e(\d+)') {
    return [int]$Matches[1]
  }
  return 0
}

# 1. Load existing curated quotes and preserve them
$curatedQuotes = @()
$seenNorm = New-Object 'System.Collections.Generic.HashSet[string]'

if (Test-Path $ResolvedOutput) {
  $existing = Get-Content -Raw -Encoding UTF8 $ResolvedOutput | ConvertFrom-Json
  foreach ($q in $existing) {
    # Keep only originally curated quotes when re-running the script
    $isTranscript = ($q.PSObject.Properties['source'] -and $q.source -eq 'transcript') -or ($q.id -match '-t\d+$')
    if (-not $isTranscript) {
      $norm = Normalize-QuoteText $q.quote
      if ($norm) { [void]$seenNorm.Add($norm) }
      $obj = [ordered]@{
        id         = [string]$q.id
        quote      = [string]$q.quote
        speaker    = [string]$q.speaker
        season     = [int]$q.season
        difficulty = [string]$q.difficulty
        context    = [string]$q.context
        curated    = $true
      }
      if ($q.PSObject.Properties['episode'] -and $q.episode) {
        $obj['episode'] = [int]$q.episode
      }
      $curatedQuotes += [pscustomobject]$obj
    }
  }
}

Write-Host "Kuratierte Zitate erhalten: $($curatedQuotes.Count)" -ForegroundColor Cyan

# 2. Download & parse all 10 seasons from emorynlp/character-mining
$candidates = @{
  rachel   = New-Object 'System.Collections.Generic.List[object]'
  monica   = New-Object 'System.Collections.Generic.List[object]'
  phoebe   = New-Object 'System.Collections.Generic.List[object]'
  joey     = New-Object 'System.Collections.Generic.List[object]'
  chandler = New-Object 'System.Collections.Generic.List[object]'
  ross     = New-Object 'System.Collections.Generic.List[object]'
}

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

for ($season = 1; $season -le 10; $season++) {
  $sPad = $season.ToString('00')
  $url = "https://raw.githubusercontent.com/emorynlp/character-mining/master/json/friends_season_$sPad.json"
  Write-Host "Lade Staffel $season ($sPad) ..." -ForegroundColor Gray
  $jsonText = (Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 45).Content
  $seasonData = $jsonText | ConvertFrom-Json

  foreach ($ep in $seasonData.episodes) {
    $epNum = Parse-EpisodeNumber ([string]$ep.episode_id)
    foreach ($scene in $ep.scenes) {
      foreach ($utt in $scene.utterances) {
        if (-not $utt.speakers -or $utt.speakers.Count -ne 1) { continue }
        $rawSpeaker = [string]$utt.speakers[0]
        if (-not $SpeakerMap.ContainsKey($rawSpeaker)) { continue }
        $charId = $SpeakerMap[$rawSpeaker]

        $text = Clean-Transcript ([string]$utt.transcript)
        if ($text.Length -lt 52 -or $text.Length -gt 155) { continue }
        $wordCount = ($text -split '\s+').Count
        if ($wordCount -lt 9) { continue }

        # Must start with capital letter and end cleanly with sentence punctuation
        if ($text -notmatch '^[A-Z]') { continue }
        if ($text -notmatch '[\.\!\?]$') { continue }

        # Reject stage directions, brackets, URLs, double-dash interruptions, ellipses & garbled repeats
        if ($text -match $ArtifactPattern) { continue }
        if ($text -match '\.\.\.|--|\.{4,}') { continue }
        if ($text -match '(?i)([a-z])\1{2,}') { continue }
        if ($text -match '[\.\!\?][A-Za-z]') { continue }
        if ($text -match '(?i)\b(um|uh|ah|er|hmm|ooh|ew|a-ha)\b') { continue }

        # Reject quotes containing character names (spoilers!)
        if ($text -match $SpoilerPattern) { continue }

        # Reject weak filler openers
        if ($text -match $WeakOpenerPattern) { continue }

        # Avoid duplicate / already curated quotes
        $norm = Normalize-QuoteText $text
        if (-not $norm -or $seenNorm.Contains($norm)) { continue }

        # Reject overly generic question fragments or quotes full of quotes/numbers
        if (($text.ToCharArray() | Where-Object { $_ -eq '"' }).Count -gt 2) { continue }

        # Light quality score favoring punchy self-contained lines
        $score = 0
        if ($text.Length -ge 65 -and $text.Length -le 130) { $score += 3 }
        if ($text -match '[!\?]$') { $score += 2 }
        if ($text -match '\b(never|always|every|totally|really|actually|weird|crazy|love|hate|secret|married|job|food|coffee|apartment|dating|wedding|baby|sandwich|sofa|shoes)\b') { $score += 2 }
        if ($text -match ',') { $score += 1 }
        if ($text -match '\b(I''m|I |my |you''re|don''t|can''t|didn''t)\b') { $score += 1 }

        $candidates[$charId].Add([pscustomobject]@{
          quote   = $text
          norm    = $norm
          speaker = $charId
          season  = $season
          episode = $epNum
          score   = $score
        })
      }
    }
  }
}

# 3. Deterministic balanced selection across all 10 seasons per character
$rng = New-Object System.Random 42
$selectedTranscript = @()

foreach ($charId in @('rachel', 'monica', 'phoebe', 'joey', 'chandler', 'ross')) {
  $pool = $candidates[$charId]
  # Deduplicate within character pool
  $unique = @{}
  foreach ($item in $pool) {
    if (-not $unique.ContainsKey($item.norm) -and -not $seenNorm.Contains($item.norm)) {
      $unique[$item.norm] = $item
    }
  }

  $bySeason = @{}
  for ($s = 1; $s -le 10; $s++) { $bySeason[$s] = New-Object 'System.Collections.Generic.List[object]' }
  foreach ($item in $unique.Values) {
    $bySeason[$item.season].Add($item)
  }

  # Shuffle each season bucket after sorting top quality candidates
  for ($s = 1; $s -le 10; $s++) {
    $sorted = $bySeason[$s] | Sort-Object @{Expression='score'; Descending=$true}, @{Expression={$rng.Next()}} | Select-Object -First 30
    $list = New-Object 'System.Collections.Generic.List[object]'
    foreach ($it in ($sorted | Sort-Object {$rng.Next()})) { $list.Add($it) }
    $bySeason[$s] = $list
  }

  # Round-robin across seasons 1..10 for maximum variety
  $picked = New-Object 'System.Collections.Generic.List[object]'
  $round = 0
  while ($picked.Count -lt $TargetPerCharacter -and $round -lt 30) {
    for ($s = 1; $s -le 10; $s++) {
      if ($picked.Count -ge $TargetPerCharacter) { break }
      $bucket = $bySeason[$s]
      if ($round -lt $bucket.Count) {
        $cand = $bucket[$round]
        if (-not $seenNorm.Contains($cand.norm)) {
          [void]$seenNorm.Add($cand.norm)
          $picked.Add($cand)
        }
      }
    }
    $round++
  }

  # Assign ~16 medium (punchier/shorter) and ~39 hard (deeper cuts) per character
  $mediumTarget = [Math]::Floor($picked.Count * 0.29)
  $ranked = $picked | Sort-Object @{Expression={$_.quote.Length}}, @{Expression={$_.score}; Descending=$true}
  $mediumNorms = New-Object 'System.Collections.Generic.HashSet[string]'
  for ($i = 0; $i -lt $mediumTarget -and $i -lt $ranked.Count; $i++) {
    [void]$mediumNorms.Add($ranked[$i].norm)
  }

  $idx = 1
  foreach ($item in $picked) {
    $diff = if ($mediumNorms.Contains($item.norm)) { 'medium' } else { 'hard' }
    $ctx = if ($item.episode -gt 0) {
      "Aus Staffel $($item.season), Folge $($item.episode) (Original-Transkript)."
    } else {
      "Aus Staffel $($item.season) (Original-Transkript)."
    }
    $selectedTranscript += [pscustomobject][ordered]@{
      id         = "$charId-t$($idx.ToString('000'))"
      quote      = $item.quote
      speaker    = $item.speaker
      season     = [int]$item.season
      episode    = [int]$item.episode
      difficulty = $diff
      context    = $ctx
      source     = 'transcript'
    }
    $idx++
  }

  Write-Host "  $charId : $($picked.Count) neue Zitate (aus $($unique.Count) Kandidaten)" -ForegroundColor Green
}

# 4. Merge & write UTF-8 JSON (without BOM)
$allQuotes = @($curatedQuotes) + @($selectedTranscript)
$jsonOut = $allQuotes | ConvertTo-Json -Depth 4
[System.IO.File]::WriteAllText($ResolvedOutput, $jsonOut, (New-Object System.Text.UTF8Encoding($false)))

Write-Host "`nFertig! $($allQuotes.Count) Zitate gespeichert in: $ResolvedOutput" -ForegroundColor Yellow
