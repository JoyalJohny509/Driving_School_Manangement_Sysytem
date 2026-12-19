from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.routers import stubs

app = FastAPI(
    title="Driving School Management API",
    version="0.1.0",
    description="Backend API for scheduling, learners, licensing, billing, and owner analytics.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(stubs.router, prefix="/api/v1")