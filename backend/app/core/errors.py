from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError


class AppError(Exception):
    def __init__(
        self,
        code: str,
        message: str,
        status_code: int = 400,
        field: str | None = None,
        fields: list | None = None,
    ):
        self.code = code
        self.message = message
        self.status_code = status_code
        self.field = field
        self.fields = fields
        super().__init__(message)


async def app_error_handler(_: Request, exc: AppError) -> JSONResponse:
    payload: dict = {"code": exc.code, "message": exc.message, "field": exc.field}
    if exc.fields:
        payload["fields"] = exc.fields
    return JSONResponse(status_code=exc.status_code, content=payload)


async def validation_error_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    fields = [
        {"field": ".".join(str(loc) for loc in err["loc"] if loc != "body"), "message": err["msg"]}
        for err in exc.errors()
    ]
    first_field = fields[0]["field"] if fields and fields[0]["field"] else None
    first_msg = fields[0]["message"] if fields else "Invalid request data"
    return JSONResponse(
        status_code=422,
        content={
            "code": "VALIDATION_ERROR",
            "message": f"{first_field}: {first_msg}" if first_field else first_msg,
            "field": first_field,
            "fields": fields,
        },
    )


def get_sqlstate(err: IntegrityError) -> str | None:
    orig = err.orig
    if orig is None:
        return None
    sqlstate = getattr(orig, "sqlstate", None) or getattr(orig, "pgcode", None)
    if sqlstate:
        return str(sqlstate)
    cause = getattr(orig, "__cause__", None)
    if cause is not None:
        return getattr(cause, "sqlstate", None) or getattr(cause, "pgcode", None)
    return None
