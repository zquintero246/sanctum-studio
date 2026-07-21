#!/usr/bin/env sh
# SANCTVM://STUDIO — one-shot launcher for Linux/macOS.
set -e
cd "$(dirname "$0")"

if [ ! -d .venv ]; then
    echo "> conjuring the virtual environment..."
    python3 -m venv .venv
    .venv/bin/python -m pip install --quiet --upgrade pip
    .venv/bin/python -m pip install --quiet "flask>=3.0"
    if [ -f ../sanctum/pyproject.toml ]; then
        echo "> binding the engine from ../sanctum (editable)..."
        .venv/bin/python -m pip install --quiet -e "../sanctum[openai-compat]"
    else
        echo "> binding the engine from GitHub..."
        .venv/bin/python -m pip install --quiet \
            "sanctum-engine[openai-compat] @ git+https://github.com/zquintero246/sanctum-engine"
    fi
fi

echo "> the chamber opens at http://127.0.0.1:7457"
.venv/bin/python -m studio.app
