# SANCTVM://STUDIO — self-contained image.
#
#   docker build -t sanctum-studio .
#   docker run -p 7457:7457 -v sanctum-data:/data sanctum-studio
#
# The engine is installed from GitHub (join="all" is newer than the
# PyPI 0.2.0 release) and the AgentGrimoire spellbook is baked in, so
# spell nodes work out of the box. All state (history, library, traces,
# providers) lives in the /data volume.

FROM python:3.12-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends git \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

RUN pip install --no-cache-dir flask>=3.0 \
    "sanctum-engine[openai-compat] @ git+https://github.com/zquintero246/sanctum-engine" \
    && git clone --depth 1 https://github.com/zquintero246/AgentGrimoire /grimoire \
    && rm -rf /grimoire/.git

COPY studio ./studio
COPY static ./static
COPY examples ./examples

ENV SANCTUM_STUDIO_HOST=0.0.0.0 \
    SANCTUM_STUDIO_PORT=7457 \
    SANCTUM_STUDIO_DATA=/data \
    SANCTUM_STUDIO_GRIMOIRE=/grimoire

VOLUME /data
EXPOSE 7457

CMD ["python", "-m", "studio.app"]
