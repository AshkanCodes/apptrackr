from typing import cast

from authlib.integrations.base_client.errors import OAuthError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import JSONResponse, RedirectResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.deps import get_current_user
from app.core.config import get_settings
from app.core.oauth import oauth
from app.core.rate_limit import limiter
from app.core.security import create_access_token
from app.db.session import get_db
from app.models.user import User
from app.schemas.auth import TokenResponse
from app.schemas.user import UserRead
from app.services import auth as auth_service

router = APIRouter(prefix="/auth", tags=["auth"])

settings = get_settings()

REFRESH_COOKIE_NAME = "refresh_token"
# Scoped to /api/v1/auth so the browser doesn't attach it to every API call.
REFRESH_COOKIE_PATH = "/api/v1/auth"
CSRF_HEADER_NAME = "x-requested-with"
CSRF_HEADER_VALUE = "xmlhttprequest"


def _set_refresh_cookie(response: Response, raw_token: str) -> None:
    # SameSite=Strict is correct here because local dev and the primary
    # production path (Azure SWA proxying /api/* to the backend, see DESIGN
    # §12) are both same-site: localhost:5173 vs localhost:8000 differ only by
    # port (site = scheme-less registrable domain, port doesn't count), and
    # the SWA proxy makes frontend+API genuinely same-origin. If a cross-host
    # deployment fallback is ever used (frontend and API on different
    # registrable domains, no proxy), this cookie must switch to
    # SameSite=None; Secure instead, since Strict/Lax cookies are not sent on
    # genuinely cross-site fetch/XHR requests. That fallback is not
    # implemented — the same-origin proxy is the primary path.
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=raw_token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="strict",
        path=REFRESH_COOKIE_PATH,
        max_age=settings.refresh_token_expire_days * 24 * 3600,
    )


def _clear_refresh_cookie(response: Response) -> None:
    response.delete_cookie(key=REFRESH_COOKIE_NAME, path=REFRESH_COOKIE_PATH)


def _require_csrf_header(request: Request) -> None:
    # SameSite=Strict already blocks the cookie on genuinely cross-site
    # requests; this is defense in depth against same-site-but-not-our-page
    # attacks (e.g. a malicious page on another origin still can't set this
    # header without a CORS-approved preflight, which our CORS config won't
    # grant to arbitrary origins).
    if request.headers.get(CSRF_HEADER_NAME, "").lower() != CSRF_HEADER_VALUE:
        raise HTTPException(
            status_code=403,
            detail={"code": "csrf_check_failed", "message": "Missing required header"},
        )


@router.get("/google/login")
@limiter.limit("5/minute")
async def google_login(request: Request) -> Response:
    # Authlib has no type stubs; it does return a RedirectResponse at runtime.
    return cast(
        Response, await oauth.google.authorize_redirect(request, settings.google_redirect_uri)
    )


@router.get("/google/callback")
async def google_callback(request: Request, db: AsyncSession = Depends(get_db)) -> Response:
    try:
        token = await oauth.google.authorize_access_token(request)
    except OAuthError:
        return JSONResponse(
            status_code=400,
            content={
                "error": {
                    "code": "oauth_failed",
                    "message": "Google sign-in failed. Please try again.",
                    "details": None,
                }
            },
        )

    userinfo = token["userinfo"]
    user = await auth_service.upsert_user_from_google(
        db,
        google_sub=userinfo["sub"],
        email=userinfo["email"],
        name=userinfo.get("name"),
        avatar_url=userinfo.get("picture"),
    )
    raw_refresh_token, _ = await auth_service.create_refresh_token(db, user.id)
    await db.commit()

    # Redirect target is always the server-configured FRONTEND_ORIGIN — never
    # a request-supplied next/redirect param, which would be an open redirect.
    response = RedirectResponse(url=settings.frontend_origin, status_code=302)
    _set_refresh_cookie(response, raw_refresh_token)
    return response


@router.post("/refresh", response_model=TokenResponse)
@limiter.limit("20/minute")
async def refresh(request: Request, db: AsyncSession = Depends(get_db)) -> Response:
    _require_csrf_header(request)

    raw_token = request.cookies.get(REFRESH_COOKIE_NAME)
    if raw_token is None:
        raise HTTPException(
            status_code=401,
            detail={"code": "unauthorized", "message": "No refresh token"},
        )

    result = await auth_service.rotate_refresh_token(db, raw_token)
    if result is None:
        raise HTTPException(
            status_code=401,
            detail={"code": "unauthorized", "message": "Invalid or expired refresh token"},
        )

    new_raw_token, user_id = result
    access_token = create_access_token(user_id)

    body = TokenResponse(
        access_token=access_token,
        expires_in=settings.access_token_expire_minutes * 60,
    )
    response = JSONResponse(content=body.model_dump())
    _set_refresh_cookie(response, new_raw_token)
    return response


@router.post("/logout", status_code=204)
@limiter.limit("20/minute")
async def logout(request: Request, db: AsyncSession = Depends(get_db)) -> Response:
    _require_csrf_header(request)

    raw_token = request.cookies.get(REFRESH_COOKIE_NAME)
    if raw_token is not None:
        await auth_service.revoke_refresh_token(db, raw_token)

    response = Response(status_code=204)
    _clear_refresh_cookie(response)
    return response


@router.get("/me", response_model=UserRead)
async def me(user: User = Depends(get_current_user)) -> User:
    return user
