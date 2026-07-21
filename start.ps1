# SANCTVM://STUDIO — one-shot launcher for Windows.
# Creates the venv on first run, installs dependencies (preferring a
# sibling ../sanctum checkout for the engine), then opens the chamber.

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

if (-not (Test-Path ".venv")) {
    Write-Host "> conjuring the virtual environment..."
    py -3 -m venv .venv
    & .venv\Scripts\python.exe -m pip install --quiet --upgrade pip
    & .venv\Scripts\python.exe -m pip install --quiet "flask>=3.0"
    if (Test-Path "..\sanctum\pyproject.toml") {
        Write-Host "> binding the engine from ..\sanctum (editable)..."
        & .venv\Scripts\python.exe -m pip install --quiet -e "..\sanctum[openai-compat]"
    } else {
        Write-Host "> binding the engine from GitHub..."
        & .venv\Scripts\python.exe -m pip install --quiet `
            "sanctum-engine[openai-compat] @ git+https://github.com/zquintero246/sanctum-engine"
    }
}

Write-Host "> the chamber opens at http://127.0.0.1:7457"
Start-Process "http://127.0.0.1:7457"
& .venv\Scripts\python.exe -m studio.app
