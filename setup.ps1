$ErrorActionPreference = "Stop"

Write-Host "`n=== Agentic Starter Setup Check ===" -ForegroundColor Cyan

$skillsDir = ".agents\skills"
if (-not (Test-Path $skillsDir)) {
    Write-Error "Missing $skillsDir directory."
    exit 1
}

$skills = Get-ChildItem $skillsDir -Directory | Select-Object -ExpandProperty Name
Write-Host ("Bundled skills ({0}): {1}" -f $skills.Count, ($skills -join ", ")) -ForegroundColor Green

if (Test-Path ".mcp.json") {
    Write-Host "Refero MCP config (.mcp.json) detected: https://api.refero.design/mcp" -ForegroundColor Green
} else {
    Write-Warning ".mcp.json not found — Refero live screen search will require adding Refero MCP manually."
}

$uninit = @("SPEC.md", "DESIGN.md") | Where-Object { (Test-Path $_) -and ((Get-Content $_ -Raw) -match "UNINITIALIZED") }
if ($uninit.Count -gt 0) {
    Write-Host ("Next step: Open this repo in your AI coding agent and start Kickoff Round 1 (3-round grill + Refero UI choice) to initialize: {0}" -f ($uninit -join ", ")) -ForegroundColor Yellow
} else {
    Write-Host "SPEC.md & DESIGN.md initialized. Ready to verify with .\verify.ps1!" -ForegroundColor Green
}
