"""Requirements management API endpoints."""
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List, Optional, Dict, Any
from pydantic import BaseModel

from app.core.database import get_db_session
from app.api.auth import get_current_user
from app.models.user import User
from app.models.requirement import RequirementStatus
from app.services.requirements_service import RequirementsService, get_requirements_service

router = APIRouter(prefix="/requirements", tags=["requirements"])


# Pydantic models for request/response
class VendorInfo(BaseModel):
    name: Optional[str] = ""
    company: Optional[str] = ""
    phone: Optional[str] = ""
    email: Optional[str] = ""


class RequirementCreate(BaseModel):
    job_title: str
    client: str
    prime_vendor: Optional[str] = None
    status: RequirementStatus = RequirementStatus.APPLIED
    next_steps: Optional[str] = None
    interview_id: Optional[str] = None
    vendor_info: Optional[VendorInfo] = VendorInfo()
    consultants: Optional[List[str]] = []
    notes: Optional[str] = None
    metadata: Optional[Dict[str, Any]] = {}


class RequirementUpdate(BaseModel):
    job_title: Optional[str] = None
    client: Optional[str] = None
    prime_vendor: Optional[str] = None
    status: Optional[RequirementStatus] = None
    next_steps: Optional[str] = None
    interview_id: Optional[str] = None
    vendor_info: Optional[VendorInfo] = None
    consultants: Optional[List[str]] = None
    notes: Optional[str] = None
    metadata: Optional[Dict[str, Any]] = None


class RequirementResponse(BaseModel):
    id: str
    user_id: str
    job_title: str
    client: str
    prime_vendor: Optional[str]
    status: str
    next_steps: Optional[str]
    interview_id: Optional[str]
    vendor_info: Dict[str, str]
    consultants: List[str]
    notes: Optional[str]
    metadata: Dict[str, Any]
    created_at: str
    updated_at: str


@router.post("/", response_model=RequirementResponse)
async def create_requirement(
    requirement: RequirementCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
    requirements_service: RequirementsService = Depends(get_requirements_service)
):
    """Create a new job requirement."""
    try:
        # Convert vendor_info to dict if provided
        vendor_info_dict = requirement.vendor_info.dict() if requirement.vendor_info else {}
        
        new_requirement = await requirements_service.create_requirement(
            db=db,
            user_id=str(current_user.id),
            job_title=requirement.job_title,
            client=requirement.client,
            prime_vendor=requirement.prime_vendor,
            status=requirement.status,
            next_steps=requirement.next_steps,
            interview_id=requirement.interview_id,
            vendor_info=vendor_info_dict,
            consultants=requirement.consultants or [],
            notes=requirement.notes,
            metadata=requirement.metadata or {}
        )
        
        return RequirementResponse(**new_requirement.to_dict())
        
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create requirement: {str(e)}"
        )


@router.get("/", response_model=List[RequirementResponse])
async def get_requirements(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=1000),
    status_filter: Optional[RequirementStatus] = Query(None),
    search: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
    requirements_service: RequirementsService = Depends(get_requirements_service)
):
    """Get all requirements for the current user."""
    try:
        if search:
            requirements = await requirements_service.search_requirements(db, str(current_user.id), search)
        elif status_filter:
            requirements = await requirements_service.get_requirements_by_status(db, str(current_user.id), status_filter)
        else:
            requirements = await requirements_service.get_requirements_by_user(db, str(current_user.id), skip, limit)
        
        return [RequirementResponse(**req.to_dict()) for req in requirements]
        
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve requirements: {str(e)}"
        )


@router.get("/stats", response_model=Dict[str, Any])
async def get_requirement_stats(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
    requirements_service: RequirementsService = Depends(get_requirements_service)
):
    """Get requirement statistics for the current user."""
    try:
        stats = await requirements_service.get_requirement_stats(db, str(current_user.id))
        return stats
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve requirement statistics: {str(e)}"
        )


@router.get("/generate-interview-id")
async def generate_interview_id(
    client: str = Query(..., description="Client name"),
    job_title: str = Query(..., description="Job title"),
    requirements_service: RequirementsService = Depends(get_requirements_service)
):
    """Generate a unique interview ID."""
    try:
        interview_id = await requirements_service.generate_interview_id(client, job_title)
        return {"interview_id": interview_id}
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to generate interview ID: {str(e)}"
        )


@router.get("/{requirement_id}", response_model=RequirementResponse)
async def get_requirement(
    requirement_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
    requirements_service: RequirementsService = Depends(get_requirements_service)
):
    """Get a specific requirement by ID."""
    requirement = await requirements_service.get_requirement(db, requirement_id)
    
    if not requirement:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Requirement not found"
        )
    
    # Check ownership
    if str(requirement.user_id) != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied"
        )
    
    return RequirementResponse(**requirement.to_dict())


@router.put("/{requirement_id}", response_model=RequirementResponse)
async def update_requirement(
    requirement_id: str,
    requirement_update: RequirementUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
    requirements_service: RequirementsService = Depends(get_requirements_service)
):
    """Update a specific requirement."""
    requirement = await requirements_service.get_requirement(db, requirement_id)
    
    if not requirement:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Requirement not found"
        )
    
    # Check ownership
    if str(requirement.user_id) != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied"
        )
    
    # Prepare update data
    update_data = {}
    for field, value in requirement_update.dict(exclude_unset=True).items():
        if field == "vendor_info" and value:
            update_data[field] = value.dict()
        elif value is not None:
            update_data[field] = value
    
    try:
        updated_requirement = await requirements_service.update_requirement(db, requirement_id, update_data)
        return RequirementResponse(**updated_requirement.to_dict())
        
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to update requirement: {str(e)}"
        )


@router.delete("/{requirement_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_requirement(
    requirement_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session),
    requirements_service: RequirementsService = Depends(get_requirements_service)
):
    """Delete a specific requirement."""
    requirement = await requirements_service.get_requirement(db, requirement_id)
    
    if not requirement:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Requirement not found"
        )
    
    # Check ownership
    if str(requirement.user_id) != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied"
        )
    
    success = await requirements_service.delete_requirement(db, requirement_id)
    
    if not success:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to delete requirement"
        )