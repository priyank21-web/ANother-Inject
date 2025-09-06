"""
Application configuration and settings.
"""
import os
from typing import List, Optional
from pydantic_settings import BaseSettings
from pydantic import validator
from functools import lru_cache


class Settings(BaseSettings):
    # Application
    APP_NAME: str = "Resume Customizer Pro"
    APP_VERSION: str = "2.0.0"
    DEBUG: bool = False
    ENVIRONMENT: str = "development"
    
    # Security
    SECRET_KEY: str = "your-secret-key-here-change-in-production"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days
    ALGORITHM: str = "HS256"
    
    # Database
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres123@localhost:5432/resume_customizer"
    DATABASE_POOL_SIZE: int = 20
    DATABASE_MAX_OVERFLOW: int = 10
    
    # Redis
    REDIS_URL: str = "redis://localhost:6379/0"
    REDIS_CACHE_TTL: int = 3600  # 1 hour
    
    # Celery
    CELERY_BROKER_URL: str = "redis://localhost:6379/0"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6379/1"
    
    # CORS
    ALLOWED_ORIGINS: List[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]
    
    # File Upload
    UPLOAD_MAX_SIZE: int = 10 * 1024 * 1024  # 10MB
    UPLOAD_ALLOWED_EXTENSIONS: List[str] = [".docx"]
    UPLOAD_PATH: str = "/app/uploads"
    PROCESSED_PATH: str = "/app/processed"
    
    # Email
    SMTP_DEFAULT_SERVER: str = "smtp.gmail.com"
    SMTP_DEFAULT_PORT: int = 587
    SMTP_TIMEOUT: int = 30
    
    # Processing
    MAX_CONCURRENT_JOBS: int = 10
    JOB_TIMEOUT: int = 300  # 5 minutes
    MAX_PROJECTS_TO_ENHANCE: int = 3
    
    # Rate Limiting
    RATE_LIMIT_PER_MINUTE: int = 60
    BULK_RATE_LIMIT_PER_HOUR: int = 100
    
    # Monitoring
    ENABLE_METRICS: bool = True
    LOG_LEVEL: str = "INFO"
    SENTRY_DSN: Optional[str] = None
    
    @validator("ALLOWED_ORIGINS", pre=True)
    def assemble_cors_origins(cls, v):
        if isinstance(v, str):
            return [i.strip() for i in v.split(",")]
        elif isinstance(v, list):
            return v
        raise ValueError("CORS origins must be a string or list")
    
    @validator("DATABASE_URL", pre=True)
    def assemble_db_connection(cls, v):
        if isinstance(v, str):
            return v
        return str(v)
    
    class Config:
        env_file = ".env"
        case_sensitive = True


class DevelopmentSettings(Settings):
    DEBUG: bool = True
    LOG_LEVEL: str = "DEBUG"
    ENVIRONMENT: str = "development"


class ProductionSettings(Settings):
    DEBUG: bool = False
    LOG_LEVEL: str = "INFO"
    ENVIRONMENT: str = "production"
    
    # Production security
    SECRET_KEY: str = os.getenv("SECRET_KEY", "")
    
    @validator("SECRET_KEY", pre=True)
    def secret_key_required(cls, v):
        if not v:
            raise ValueError("SECRET_KEY is required in production")
        return v


class TestSettings(Settings):
    DEBUG: bool = True
    ENVIRONMENT: str = "testing"
    DATABASE_URL: str = "postgresql://postgres:postgres123@localhost:5432/resume_customizer_test"
    REDIS_URL: str = "redis://localhost:6379/15"


@lru_cache()
def get_settings() -> Settings:
    """
    Get application settings based on environment.
    """
    env = os.getenv("ENVIRONMENT", "development").lower()
    
    if env == "production":
        return ProductionSettings()
    elif env == "testing":
        return TestSettings()
    else:
        return DevelopmentSettings()


# Global settings instance
settings = get_settings()


# Document processing configuration (migrated from original)
DOC_PROCESSING_CONFIG = {
    "bullet_markers": ['-', '•', '*', '◦', '▪', '▫', '‣'],
    "tech_exclude_words": [
        'developed', 'created', 'implemented', 'designed', 
        'built', 'worked', 'managed', 'used', 'wrote', 'configured'
    ],
    "project_exclude_keywords": [
        "summary", "skills", "education", "achievements", "responsibilities:"
    ],
    "job_title_keywords": [
        "manager", "developer", "engineer", "analyst", "lead", 
        "senior", "junior", "architect", "consultant", "specialist", 
        "coordinator", "supervisor", "director", "designer", 
        "tester", "qa", "devops"
    ],
    "section_end_keywords": [
        "achievements", "technologies", "tools", "key"
    ]
}


# SMTP server configurations
SMTP_CONFIGS = {
    "gmail": {"server": "smtp.gmail.com", "port": 587, "use_tls": True},
    "office365": {"server": "smtp.office365.com", "port": 587, "use_tls": True},
    "yahoo": {"server": "smtp.mail.yahoo.com", "port": 587, "use_tls": True},
    "outlook": {"server": "smtp-mail.outlook.com", "port": 587, "use_tls": True},
}


# Error messages
ERROR_MESSAGES = {
    "invalid_file_type": "Only DOCX files are supported",
    "file_too_large": "File size exceeds maximum limit of {max_size}MB",
    "no_projects_found": "No projects found in resume. Please ensure your resume has clear project sections.",
    "parsing_failed": "Failed to parse tech stacks. Please check the input format.",
    "processing_timeout": "Processing timed out. Please try again with a smaller file.",
    "email_failed": "Failed to send email. Please check your email configuration.",
    "invalid_credentials": "Invalid authentication credentials",
    "rate_limit_exceeded": "Rate limit exceeded. Please try again later.",
}


# Success messages
SUCCESS_MESSAGES = {
    "file_uploaded": "File uploaded successfully",
    "processing_started": "Resume processing started",
    "processing_completed": "Resume processed successfully",
    "email_sent": "Email sent successfully",
    "bulk_completed": "Bulk processing completed",
}
