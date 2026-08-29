# Kills anything stuck on the dev ports, then relaunches backend + frontend
# each in their own new window. Run from anywhere:
#   powershell -ExecutionPolicy Bypass -File .\scripts\dev-reset.ps1

$BackendPort = 8001
$FrontendPort = 3000
$Root = Split-Path -Parent $PSScriptRoot
$Backend = Join-Path $Root "backend"
$Frontend = Join-Path $Root "frontend"

function Stop-Port($port) {
    $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $conns) {
        Write-Host "Stopping PID $($c.OwningProcess) on port $port"
        Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
    }
}

Write-Host "Freeing port $FrontendPort (frontend)..."
Stop-Port $FrontendPort
Write-Host "Freeing port $BackendPort (backend)..."
Stop-Port $BackendPort

Start-Sleep -Seconds 1

Write-Host "Starting backend on port $BackendPort..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Backend'; .\venv\Scripts\python.exe -m uvicorn app.main:app --port $BackendPort"

Write-Host "Starting frontend on port $FrontendPort..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Frontend'; npm run dev"

Write-Host ""
Write-Host "Both are launching in new windows. Once they say 'Application startup complete' / 'Ready', open:"
Write-Host "  http://localhost:$FrontendPort"
