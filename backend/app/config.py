"""Application settings.

Every optional integration is driven by environment variables. Nothing
here invents credentials: if no assistant API key is set, checks run in
clearly-labelled demo mode and /health says so.
"""
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "sqlite:///./echorank.db"

    # Optional AI assistant key for live checks. Empty => demo mode.
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    openai_base_url: str = "https://api.openai.com/v1"

    # CORS origins for the Next.js frontend (comma separated).
    cors_origins: str = "http://localhost:3000"

    # Weekly check: Mondays at WEEKLY_TIME in WEEKLY_TIMEZONE.
    enable_weekly_job: bool = True
    weekly_time: str = "10:58"
    weekly_timezone: str = "America/Edmonton"

    @property
    def assistant_mode(self) -> str:
        return "live" if self.openai_api_key else "demo"

    class Config:
        env_file = ".env"


settings = Settings()
