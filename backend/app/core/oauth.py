from authlib.integrations.starlette_client import OAuth

from app.core.config import get_settings

settings = get_settings()

# Google's endpoints are registered statically (not via server_metadata_url)
# so /auth/google/login never needs a discovery-document network round trip —
# it's pure local URL construction, which is also what makes it testable
# without any mocking.
oauth = OAuth()
oauth.register(
    name="google",
    client_id=settings.google_client_id,
    client_secret=settings.google_client_secret,
    authorize_url="https://accounts.google.com/o/oauth2/v2/auth",
    access_token_url="https://oauth2.googleapis.com/token",
    jwks_uri="https://www.googleapis.com/oauth2/v3/certs",
    client_kwargs={
        "scope": "openid email profile",
        "code_challenge_method": "S256",
    },
)
