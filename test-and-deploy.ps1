$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Running agent tests..."
Push-Location (Join-Path $root "agent")
try {
  npm test
  if ($LASTEXITCODE -ne 0) {
    Write-Host "Tests failed. Deploy was not started."
    exit $LASTEXITCODE
  }
}
finally {
  Pop-Location
}

Write-Host "Running UI tests..."
Push-Location (Join-Path $root "web")
try {
  npx playwright install chromium
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  npm test
  if ($LASTEXITCODE -ne 0) {
    Write-Host "Tests failed. Deploy was not started."
    exit $LASTEXITCODE
  }
}
finally {
  Pop-Location
}

Write-Host "Deploying with the AgentCore CLI..."
Push-Location (Join-Path $root "PlayClayLeadAnalysis")
try {
  agentcore deploy --target default
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
finally {
  Pop-Location
}

Write-Host "Tests passed and the agent was deployed."
