from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+asyncpg://apptrackr:apptrackr@localhost:5432/apptrackr"

    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = "http://localhost:8000/api/v1/auth/google/callback"

    jwt_secret_key: str = "dev-only-insecure-secret-change-me"
    session_secret_key: str = "dev-only-insecure-secret-change-me"

    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 7

    frontend_origin: str = "http://localhost:5173"
    cookie_secure: bool = True


@lru_cache
def get_settings() -> Settings:
    return Settings()
