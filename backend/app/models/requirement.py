"""
Job Requirements model for Resume Customizer application.
"""
from sqlalchemy import Column, String, Text, DateTime, JSON, ForeignKey, Enum as SQLEnum
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
import uuid
from datetime import datetime
from typing import Dict, Any, Optional, List
import enum

from app.core.database import Base


class RequirementStatus(enum.Enum):
    """Enum for requirement status values."""
    APPLIED = "Applied"
    NO_RESPONSE = "No Response"
    SUBMITTED = "Submitted"
    ON_HOLD = "On Hold"
    INTERVIEWED = "Interviewed"


class JobRequirement(Base):
    """Job requirement model for tracking job applications and requirements."""
    
    __tablename__ = "job_requirements"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    
    # Basic job information
    job_title = Column(String(200), nullable=False)
    client = Column(String(200), nullable=False)
    prime_vendor = Column(String(200), nullable=True)
    
    # Status and tracking
    status = Column(SQLEnum(RequirementStatus), nullable=False, default=RequirementStatus.APPLIED)
    next_steps = Column(Text, nullable=True)
    interview_id = Column(String(100), nullable=True)
    
    # Vendor information (stored as JSON)
    vendor_info = Column(JSON, nullable=True, default=lambda: {
        "name": "",
        "company": "",
        "phone": "",
        "email": ""
    })
    
    # Consultants assigned (stored as JSON array)
    consultants = Column(JSON, nullable=True, default=lambda: [])
    
    # Additional metadata
    notes = Column(Text, nullable=True)
    extra_metadata = Column(JSON, nullable=True, default=dict)
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    
    # Relationships
    user = relationship("User", back_populates="requirements")
    
    def __repr__(self):
        return f"<JobRequirement(id='{self.id}', job_title='{self.job_title}', client='{self.client}', status='{self.status.value}')>"
    
    def to_dict(self) -> Dict[str, Any]:
        """Convert requirement to dictionary for API responses."""
        return {
            "id": str(self.id),
            "user_id": str(self.user_id),
            "job_title": self.job_title,
            "client": self.client,
            "prime_vendor": self.prime_vendor,
            "status": self.status.value,
            "next_steps": self.next_steps,
            "interview_id": self.interview_id,
            "vendor_info": self.vendor_info or {
                "name": "",
                "company": "",
                "phone": "",
                "email": ""
            },
            "consultants": self.consultants or [],
            "notes": self.notes,
            "metadata": self.extra_metadata or {},
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
    
    @classmethod
    async def create(cls, db, user_id: str, **kwargs) -> "JobRequirement":
        """Create a new job requirement."""
        # Generate interview ID if status is SUBMITTED
        if kwargs.get('status') == RequirementStatus.SUBMITTED and not kwargs.get('interview_id'):
            kwargs['interview_id'] = cls.generate_interview_id(
                kwargs.get('job_title', ''), 
                kwargs.get('client', '')
            )
        
        requirement = cls(
            user_id=user_id,
            **kwargs
        )
        db.add(requirement)
        await db.commit()
        await db.refresh(requirement)
        return requirement
    
    @classmethod
    async def get_by_id(cls, db, requirement_id: str) -> Optional["JobRequirement"]:
        """Get requirement by ID."""
        from sqlalchemy import select
        result = await db.execute(
            select(cls).where(cls.id == requirement_id)
        )
        return result.scalar_one_or_none()
    
    @classmethod
    async def get_by_user(cls, db, user_id: str, skip: int = 0, limit: int = 100) -> List["JobRequirement"]:
        """Get all requirements for a user."""
        from sqlalchemy import select
        result = await db.execute(
            select(cls)
            .where(cls.user_id == user_id)
            .order_by(cls.created_at.desc())
            .offset(skip)
            .limit(limit)
        )
        return result.scalars().all()
    
    @classmethod
    async def get_by_status(cls, db, user_id: str, status: RequirementStatus) -> List["JobRequirement"]:
        """Get requirements by status for a user."""
        from sqlalchemy import select
        result = await db.execute(
            select(cls)
            .where(cls.user_id == user_id, cls.status == status)
            .order_by(cls.created_at.desc())
        )
        return result.scalars().all()
    
    @classmethod
    async def search(cls, db, user_id: str, query: str) -> List["JobRequirement"]:
        """Search requirements by job title or client."""
        from sqlalchemy import select, or_
        result = await db.execute(
            select(cls)
            .where(
                cls.user_id == user_id,
                or_(
                    cls.job_title.ilike(f"%{query}%"),
                    cls.client.ilike(f"%{query}%"),
                    cls.prime_vendor.ilike(f"%{query}%")
                )
            )
            .order_by(cls.created_at.desc())
        )
        return result.scalars().all()
    
    async def update(self, db, **kwargs) -> "JobRequirement":
        """Update requirement fields."""
        # Generate interview ID if status is being changed to SUBMITTED
        if kwargs.get('status') == RequirementStatus.SUBMITTED and not self.interview_id:
            kwargs['interview_id'] = self.generate_interview_id(
                kwargs.get('job_title', self.job_title), 
                kwargs.get('client', self.client)
            )
        
        for key, value in kwargs.items():
            if hasattr(self, key):
                setattr(self, key, value)
        
        self.updated_at = datetime.utcnow()
        await db.commit()
        await db.refresh(self)
        return self
    
    async def delete(self, db) -> bool:
        """Delete requirement."""
        try:
            await db.delete(self)
            await db.commit()
            return True
        except Exception:
            await db.rollback()
            return False
    
    @staticmethod
    def generate_interview_id(job_title: str, client: str) -> str:
        """Generate interview ID based on job title and client."""
        date_str = datetime.now().strftime('%Y%m%d')
        
        # Create abbreviation from job title and client
        job_words = len(job_title.split()) if job_title else 0
        client_words = len(client.split()) if client else 0
        
        return f"INT-{date_str}-{job_words}{client_words}"
    
    @classmethod
    async def get_stats(cls, db, user_id: str) -> Dict[str, Any]:
        """Get requirement statistics for a user."""
        from sqlalchemy import select, func
        
        # Total requirements
        total_result = await db.execute(
            select(func.count(cls.id)).where(cls.user_id == user_id)
        )
        total = total_result.scalar() or 0
        
        # Status breakdown
        stats = {"total": total}
        for status in RequirementStatus:
            status_result = await db.execute(
                select(func.count(cls.id))
                .where(cls.user_id == user_id, cls.status == status)
            )
            stats[status.value.lower().replace(' ', '_')] = status_result.scalar() or 0
        
        # Recent activity (last 30 days)
        from datetime import timedelta
        thirty_days_ago = datetime.utcnow() - timedelta(days=30)
        recent_result = await db.execute(
            select(func.count(cls.id))
            .where(cls.user_id == user_id, cls.created_at >= thirty_days_ago)
        )
        stats['recent_activity'] = recent_result.scalar() or 0
        
        return stats


# Update User model to include requirements relationship
def add_requirements_to_user():
    """Add requirements relationship to User model."""
    from app.models.user import User
    
    # Add the relationship if it doesn't exist
    if not hasattr(User, 'requirements'):
        User.requirements = relationship("JobRequirement", back_populates="user", cascade="all, delete-orphan")
