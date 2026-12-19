from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.errors import register_exception_handlers
from app.routers import auth, stubs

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

register_exception_handlers(app)

app.include_router(auth.router, prefix="/api/v1")
app.include_router(stubs.router, prefix="/api/v1")


@app.get("/")
async def root():
    return {"message": "Driving School API is running", "docs": "/docs"}