from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse

from app.api.v1.api import router as api_v1_router

app = FastAPI(title="AppTrackr API")


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
    detail = exc.detail
    if isinstance(detail, dict) and "code" in detail and "message" in detail:
        body = {
            "error": {
                "code": detail["code"],
                "message": detail["message"],
                "details": detail.get("details"),
            }
        }
    else:
        body = {"error": {"code": "http_error", "message": str(detail), "details": None}}
    return JSONResponse(status_code=exc.status_code, content=body)


app.include_router(api_v1_router, prefix="/api/v1")


@app.get("/health/live")
async def health_live() -> dict[str, str]:
    return {"status": "ok"}
