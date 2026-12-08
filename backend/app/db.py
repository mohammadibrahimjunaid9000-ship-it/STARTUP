"""Singleton Supabase client initialization."""

from supabase import Client, create_client

from app.config import settings

supabase: Client | None = (
    create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_KEY)
    if settings.SUPABASE_URL and settings.SUPABASE_SERVICE_KEY
    else None
)


def get_supabase_client() -> Client:
    """Return the singleton Supabase client or raise if credentials are missing."""
    global supabase
    if supabase is None:
        if not settings.SUPABASE_URL or not settings.SUPABASE_SERVICE_KEY:
            raise RuntimeError(
                "SUPABASE_URL and SUPABASE_SERVICE_KEY must be configured in backend/.env."
            )
        supabase = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_KEY)
    return supabase
