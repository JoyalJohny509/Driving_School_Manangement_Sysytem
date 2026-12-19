"""Driving School Management System — FastAPI entrypoint (Platform base)."""

from __future__ import annotations

import logging
import os
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("firstgear.api")

DATABASE_URL = os.getenv("DATABASE_URL")
engine = (
    create_async_engine(DATABASE_URL, pool_pre_ping=True)
    if DATABASE_URL
    else None
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("API starting up (TZ=%s)", os.getenv("TZ", "UTC"))
    yield
    if engine is not None:
        await engine.dispose()
    logger.info("API shut down cleanly")


app = FastAPI(title="Driving School Management System API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def log_requests(request: Request, call_next):
    start = time.perf_counter()
    response = await call_next(request)
    ms = (time.perf_counter() - start) * 1000
    logger.info(
        "%s %s -> %s (%.1f ms)",
        request.method,
        request.url.path,
        response.status_code,
        ms,
    )
    return response


@app.get("/health")
async def health():
    db_status = "disconnected"
    db_tz = None
    if engine is not None:
        try:
            async with engine.connect() as conn:
                row = await conn.execute(text("SELECT 1, current_setting('TIMEZONE')"))
                _, db_tz = row.one()
                db_status = "ok"
        except Exception as exc:
            db_status = f"error: {exc}"

    return {
        "status": "ok" if db_status == "ok" else "degraded",
        "db": db_status,
        "db_timezone": db_tz,
        "app_timezone": os.getenv("TZ", "UTC"),
    }
