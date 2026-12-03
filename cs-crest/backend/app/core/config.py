from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    DATABASE_URL: str = "sqlite:///./database/cscrest.db"
    JWT_SECRET: str = "change-me-in-production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    UPLOAD_DIR: str = "./uploads"
    SIGNED_URL_SECRET: str = "change-me-in-production-signed-url-secret"
    SIGNED_URL_EXPIRE_SECONDS: int = 300
    OD_SLA_ESCALATION_HOURS: int = 48

    class Config:
        env_file = ".env"


settings = Settings()
