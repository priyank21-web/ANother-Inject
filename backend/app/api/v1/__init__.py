"""API v1 router package."""
from fastapi import APIRouter

from app.api.v1.requirements import router as requirements_router
from app.api.v1.enhanced_endpoints import router as enhanced_router

# Create main v1 router
router = APIRouter(prefix="/api/v1")

# Include all v1 routers
router.include_router(requirements_router)
router.include_router(enhanced_router)