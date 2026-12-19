from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.errors import AppError, app_error_handler, validation_error_handler
from app.routers import admin, auth, billing, dashboard, fleet, leads, learners, operations, progress, scheduling

app = FastAPI(
    title="Driving School Management System API",
    version="1.0.0",
    swagger_ui_parameters={"persistAuthorization": True},
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=getattr(
        settings,
        "cors_origins",
        ["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000"],
    ),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_exception_handler(AppError, app_error_handler)
app.add_exception_handler(RequestValidationError, validation_error_handler)

app.include_router(admin.router, prefix="/api/v1")
app.include_router(auth.router, prefix="/api/v1")
app.include_router(progress.router, prefix="/api/v1")
app.include_router(leads.router, prefix="/api/v1")
app.include_router(learners.router, prefix="/api/v1")
app.include_router(scheduling.router, prefix="/api/v1")
app.include_router(fleet.router, prefix="/api/v1")
app.include_router(billing.router, prefix="/api/v1")
app.include_router(operations.router, prefix="/api/v1")
app.include_router(dashboard.router, prefix="/api/v1")