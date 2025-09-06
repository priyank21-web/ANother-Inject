"""Requirements management service for Resume Customizer application."""
from typing import List, Dict, Any, Optional
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID

from app.models.requirement import JobRequirement, RequirementStatus
from app.core.database import get_db_session


# Singleton instance
_requirements_service = None


class RequirementsService:
    """Service for managing job requirements."""
    
    def __init__(self, db_session=None):
        """Initialize the requirements service."""
        self.db_session = db_session
        
    async def create_requirement(self, 
                               db: AsyncSession,
                               user_id: str,
                               job_title: str,
                               client: str,
                               prime_vendor: Optional[str] = None,
                               status: RequirementStatus = RequirementStatus.APPLIED,
                               next_steps: Optional[str] = None,
                               interview_id: Optional[str] = None,
                               vendor_info: Optional[Dict[str, str]] = None,
                               consultants: Optional[List[str]] = None,
                               notes: Optional[str] = None,
                               metadata: Optional[Dict[str, Any]] = None) -> JobRequirement:
        """Create a new job requirement."""
        return await JobRequirement.create(
            db=db,
            user_id=user_id,
            job_title=job_title,
            client=client,
            prime_vendor=prime_vendor,
            status=status,
            next_steps=next_steps,
            interview_id=interview_id,
            vendor_info=vendor_info or {},
            consultants=consultants or [],
            notes=notes,
            metadata=metadata or {}
        )
    
    async def get_requirement(self, db: AsyncSession, requirement_id: str) -> Optional[JobRequirement]:
        """Get a requirement by ID."""
        return await JobRequirement.get_by_id(db, requirement_id)
    
    async def get_requirements_by_user(self, 
                                     db: AsyncSession, 
                                     user_id: str, 
                                     skip: int = 0, 
                                     limit: int = 100) -> List[JobRequirement]:
        """Get all requirements for a user."""
        return await JobRequirement.get_by_user(db, user_id, skip, limit)
    
    async def get_requirements_by_status(self, 
                                       db: AsyncSession, 
                                       user_id: str, 
                                       status: RequirementStatus) -> List[JobRequirement]:
        """Get requirements by status for a user."""
        return await JobRequirement.get_by_status(db, user_id, status)
    
    async def search_requirements(self, 
                               db: AsyncSession, 
                               user_id: str, 
                               query: str) -> List[JobRequirement]:
        """Search requirements by job title, client, or prime vendor."""
        return await JobRequirement.search(db, user_id, query)
    
    async def update_requirement(self, 
                              db: AsyncSession, 
                              requirement_id: str, 
                              update_data: Dict[str, Any]) -> Optional[JobRequirement]:
        """Update a requirement."""
        requirement = await self.get_requirement(db, requirement_id)
        if not requirement:
            return None
        
        return await requirement.update(db, **update_data)
    
    async def delete_requirement(self, db: AsyncSession, requirement_id: str) -> bool:
        """Delete a requirement."""
        requirement = await self.get_requirement(db, requirement_id)
        if not requirement:
            return False
        
        await db.delete(requirement)
        await db.commit()
        return True
    
    async def get_requirement_stats(self, db: AsyncSession, user_id: str) -> Dict[str, Any]:
        """Get requirement statistics for a user."""
        return await JobRequirement.get_stats(db, user_id)
    
    async def generate_interview_id(self, client_name: str, job_title: str) -> str:
        """Generate a unique interview ID based on client name and job title."""
        import random
        import string
        from datetime import datetime
        
        # Get current timestamp
        timestamp = datetime.now().strftime("%Y%m%d%H%M")
        
        # Get initials from client name and job title
        client_initial = client_name[0].upper() if client_name else 'X'
        job_initial = job_title[0].upper() if job_title else 'J'
        
        # Generate random string
        random_str = ''.join(random.choices(string.ascii_uppercase + string.digits, k=4))
        
        # Combine to create interview ID
        interview_id = f"{client_initial}{job_initial}-{timestamp}-{random_str}"
        
        return interview_id


def get_requirements_service() -> RequirementsService:
    """Get or create the requirements service instance."""
    global _requirements_service
    if _requirements_service is None:
        _requirements_service = RequirementsService()
    return _requirements_service