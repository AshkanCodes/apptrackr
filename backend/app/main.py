from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.v1.api import router as api_v1_router
from app.schemas.error import ErrorDetail, ErrorResponse

app = FastAPI(title="AppTrackr API")


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    detail = exc.detail
    if isinstance(detail, dict) and "code" in detail and "message" in detail:
        error = ErrorDetail(
            code=detail["code"], message=detail["message"], details=detail.get("details")
        )
    else:
        error = ErrorDetail(code="http_error", message=str(detail), details=None)
    body = ErrorResponse(error=error)
    return JSONResponse(status_code=exc.status_code, content=body.model_dump())


app.include_router(api_v1_router, prefix="/api/v1")


@app.get("/health/live")
async def health_live() -> dict[str, str]:
    return {"status": "ok"}
