$ErrorActionPreference = "Stop"

Write-Host "`n=== 0/4 Pre-Flight Kickoff Gate ===" -ForegroundColor Cyan
foreach ($doc in @("SPEC.md", "DESIGN.md")) {
    if (-not (Test-Path $doc)) {
        Write-Error "Missing required specification file: $doc"
        exit 1
    }
    $content = Get-Content $doc -Raw
    if ($content -match "<!--\s*UNINITIALIZED\s*-->") {
        Write-Host "BLOCKED: $doc is still UNINITIALIZED." -ForegroundColor Red
        Write-Host "Run .agents/skills/kickoff-grill/SKILL.md (3-Round Deep Interview + Refero UI check) before coding!" -ForegroundColor Yellow
        exit 1
    }
}
Write-Host "Pre-Flight Gate unlocked." -ForegroundColor Green

Write-Host "`n=== 1/4 Skills & MCP Wiring Check ===" -ForegroundColor Cyan
$requiredSkills = @("kickoff-grill", "refero-design", "visual-taste-check", "emil-design-eng", "tdd", "implement-spec", "code-review", "ponytail")
foreach ($sk in $requiredSkills) {
    if (-not (Test-Path ".agents\skills\$sk\SKILL.md")) {
        Write-Error "Missing bundled skill: .agents/skills/$sk/SKILL.md"
        exit 1
    }
}
Write-Host "All $($requiredSkills.Count) bundled skills verified." -ForegroundColor Green

$batchFiles = Get-ChildItem -Recurse -File -Include *.bat,*.cmd | Where-Object { $_.FullName -notmatch 'node_modules|\.next|\.git|\.data' }
foreach ($bf in $batchFiles) {
    $raw = [System.IO.File]::ReadAllText($bf.FullName, [System.Text.Encoding]::UTF8)
    if ($raw -match '(?<!\r)\n') {
        Write-Error "Batch script must use CRLF line endings (found LF): $($bf.FullName)"
        exit 1
    }
    if ($raw -match '[^\x00-\x7F]') {
        Write-Error "Batch script must be pure ASCII (found non-ASCII char): $($bf.FullName)"
        exit 1
    }
}
Write-Host "Batch scripts CRLF + ASCII verified ($($batchFiles.Count) files)." -ForegroundColor Green

Write-Host "`n=== 2/4 Stack Lint & Unit/Integration Tests ===" -ForegroundColor Cyan
if (Test-Path "package.json") {
    npm run lint
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    npm test
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} else {
    Write-Host "package.json not scaffolded yet (pending Slice 1)." -ForegroundColor DarkGray
}

Write-Host "`n=== 3/4 Typecheck & Production Build ===" -ForegroundColor Cyan
if (Test-Path "package.json") {
    npx tsc --noEmit
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    npm run build
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} else {
    Write-Host "package.json not scaffolded yet (pending Slice 1)." -ForegroundColor DarkGray
}

Write-Host "`n=== 4/4 Empirical / Browser Verification Reminder ===" -ForegroundColor Cyan
Write-Host "Remember: run live service + browser check (.agents/skills/visual-taste-check) against FEATURE_MAP.md!" -ForegroundColor DarkGray

Write-Host "`nALL STARTER GATES PASSED!" -ForegroundColor Green
