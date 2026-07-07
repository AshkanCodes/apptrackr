from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi.errors import RateLimitExceeded
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.sessions import SessionMiddleware

from app.api.v1.api import router as api_v1_router
from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.schemas.error import ErrorDetail, ErrorResponse

settings = get_settings()

app = FastAPI(title="AppTrackr API")
app.state.limiter = limiter

# Middleware is applied outermost-first in the order added (Starlette builds
# the stack in reverse), so CORS must be added before SessionMiddleware to
# actually be outermost — it needs to see (and answer) preflight OPTIONS
# requests before anything else runs.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Authorization", "X-Requested-With", "Content-Type"],
)
# Authlib's own session (state + PKCE code_verifier between /login and
# /callback) — distinct from our refresh_token cookie. This one must be
# SameSite=Lax: it has to survive a genuine cross-site top-level redirect
# from accounts.google.com back to us, which a Strict cookie would not.
app.add_middleware(
    SessionMiddleware,
    secret_key=settings.session_secret_key,
    same_site="lax",
    https_only=settings.cookie_secure,
)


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


@app.exception_handler(RateLimitExceeded)
async def rate_limit_exceeded_handler(request: Request, exc: RateLimitExceeded) -> JSONResponse:
    body = ErrorResponse(
        error=ErrorDetail(code="rate_limited", message="Too many requests", details=None)
    )
    return JSONResponse(status_code=429, content=body.model_dump())


app.include_router(api_v1_router, prefix="/api/v1")


@app.get("/health/live")
async def health_live() -> dict[str, str]:
    return {"status": "ok"}
