from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    identifier: str | None = Field(default=None)
    email: str | None = Field(default=None)
    password: str = Field(..., min_length=1)


class SignupRequest(BaseModel):
    role: str = Field(default="learner", description="Public signup allows 'learner' only")
    full_name: str = Field(..., min_length=1)
    phone: str = Field(..., min_length=1)
    email: str | None = Field(default=None)
    password: str = Field(..., min_length=1)
    guardian_name: str | None = Field(default=None)
    guardian_phone: str | None = Field(default=None)


class ActivateRequest(BaseModel):
    phone: str = Field(..., min_length=1)
    full_name: str = Field(..., min_length=1)
    password: str = Field(..., min_length=1)
    email: str | None = Field(default=None)
