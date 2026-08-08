"""
Infrastructure shim only — contains ZERO application logic.

This pod's process manager is read-only and hard-wired to run
`uvicorn server:app` on port 8001. This file therefore does two things:
  1. boots the Node/Express (MERN) API on 127.0.0.1:$NODE_PORT
  2. transparently forwards every request to it

All application code lives in /app/server (Express + Mongoose).
"""
import atexit
import os
import socket
import subprocess
import time

import httpx
from fastapi import FastAPI, Request, Response

NODE_DIR = "/app/server"
NODE_PORT = int(os.environ.get("NODE_PORT", "8002"))
HOP_HEADERS = {"content-encoding", "transfer-encoding", "content-length", "connection", "keep-alive"}


def _is_up(port: int) -> bool:
    with socket.socket() as s:
        s.settimeout(0.3)
        return s.connect_ex(("127.0.0.1", port)) == 0


def _boot_node():
    if _is_up(NODE_PORT):
        return
    proc = subprocess.Popen(
        ["node", "src/index.js"],
        cwd=NODE_DIR,
        env={**os.environ, "PORT": str(NODE_PORT)},
    )
    atexit.register(proc.terminate)
    for _ in range(60):
        if _is_up(NODE_PORT):
            return
        time.sleep(0.25)


_boot_node()

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
client = httpx.AsyncClient(base_url=f"http://127.0.0.1:{NODE_PORT}", timeout=300.0)


@app.api_route("/{path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"])
async def forward(path: str, request: Request):
    if not _is_up(NODE_PORT):
        _boot_node()
    upstream = await client.request(
        request.method,
        "/" + path,
        content=await request.body(),
        headers={k: v for k, v in request.headers.items() if k.lower() not in {"host", "content-length"}},
        params=request.query_params,
    )
    return Response(
        content=upstream.content,
        status_code=upstream.status_code,
        headers={k: v for k, v in upstream.headers.items() if k.lower() not in HOP_HEADERS},
    )


@app.on_event("shutdown")
async def _close():
    await client.aclose()
