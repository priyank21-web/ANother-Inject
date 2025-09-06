"""
Processing job model for tracking background tasks.
"""
import uuid
from datetime import datetime
from typing import Optional, Dict, Any, List
from sqlalchemy import Column, String, Boolean, DateTime, Integer, Text, ForeignKey, JSON, Float
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
import enum

from app.core.database import Base


class JobStatus(str, enum.Enum):
    """Job status enumeration."""
    QUEUED = "queued"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"
    RETRYING = "retrying"


class JobType(str, enum.Enum):
    """Job type enumeration."""
    RESUME_PROCESSING = "resume_processing"
    BULK_PROCESSING = "bulk_processing"
    EMAIL_SENDING = "email_sending"
    FILE_CONVERSION = "file_conversion"
    CLEANUP = "cleanup"


class ProcessingJob(Base):
    """Processing job model."""
    
    __tablename__ = "processing_jobs"
    
    # Primary key
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    
    # Foreign keys
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    resume_id = Column(UUID(as_uuid=True), ForeignKey("resumes.id"), nullable=True, index=True)
    
    # Job information
    job_type = Column(String(50), default=JobType.RESUME_PROCESSING.value, nullable=False)
    status = Column(String(20), default=JobStatus.QUEUED.value, nullable=False, index=True)
    priority = Column(Integer, default=5, nullable=False)  # 1-10, higher is more priority
    
    # Job details
    title = Column(String(200), nullable=True)
    description = Column(Text, nullable=True)
    
    # Progress tracking
    progress = Column(Float, default=0.0, nullable=False)  # 0.0 to 100.0
    current_step = Column(String(100), nullable=True)
    total_steps = Column(Integer, nullable=True)
    
    # Input and output data
    input_data = Column(JSON, nullable=True)  # Job input parameters
    output_data = Column(JSON, nullable=True)  # Job results
    error_message = Column(Text, nullable=True)
    error_details = Column(JSON, nullable=True)  # Detailed error information
    
    # Timing information
    estimated_duration_seconds = Column(Integer, nullable=True)
    actual_duration_seconds = Column(Float, nullable=True)
    
    # Retry information
    retry_count = Column(Integer, default=0, nullable=False)
    max_retries = Column(Integer, default=3, nullable=False)
    
    # Worker information
    worker_id = Column(String(100), nullable=True)  # Celery worker ID
    celery_task_id = Column(String(100), unique=True, nullable=True, index=True)
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    started_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)
    
    # Relationships
    user = relationship("User", back_populates="processing_jobs")
    resume = relationship("Resume", back_populates="processing_jobs")
    
    def __repr__(self) -> str:
        return f"<ProcessingJob {self.id} ({self.status})>"
    
    def is_running(self) -> bool:
        """Check if job is currently running."""
        return self.status == JobStatus.RUNNING.value
    
    def is_completed(self) -> bool:
        """Check if job is completed."""
        return self.status == JobStatus.COMPLETED.value
    
    def is_failed(self) -> bool:
        """Check if job has failed."""
        return self.status == JobStatus.FAILED.value
    
    def can_be_retried(self) -> bool:
        """Check if job can be retried."""
        return (
            self.status == JobStatus.FAILED.value and 
            self.retry_count < self.max_retries
        )
    
    def start_job(self, worker_id: str = None) -> None:
        """Mark job as started."""
        self.status = JobStatus.RUNNING.value
        self.started_at = datetime.utcnow()
        self.worker_id = worker_id
        self.updated_at = datetime.utcnow()
    
    def complete_job(self, output_data: Dict[str, Any] = None) -> None:
        """Mark job as completed."""
        self.status = JobStatus.COMPLETED.value
        self.completed_at = datetime.utcnow()
        self.progress = 100.0
        if output_data:
            self.output_data = output_data
        
        # Calculate actual duration
        if self.started_at:
            duration = (self.completed_at - self.started_at).total_seconds()
            self.actual_duration_seconds = duration
        
        self.updated_at = datetime.utcnow()
    
    def fail_job(self, error_message: str, error_details: Dict[str, Any] = None) -> None:
        """Mark job as failed."""
        self.status = JobStatus.FAILED.value
        self.completed_at = datetime.utcnow()
        self.error_message = error_message
        if error_details:
            self.error_details = error_details
        
        # Calculate actual duration if started
        if self.started_at:
            duration = (self.completed_at - self.started_at).total_seconds()
            self.actual_duration_seconds = duration
        
        self.updated_at = datetime.utcnow()
    
    def retry_job(self) -> None:
        """Retry a failed job."""
        if not self.can_be_retried():
            raise ValueError("Job cannot be retried")
        
        self.status = JobStatus.RETRYING.value
        self.retry_count += 1
        self.error_message = None
        self.error_details = None
        self.progress = 0.0
        self.current_step = None
        self.updated_at = datetime.utcnow()
    
    def cancel_job(self) -> None:
        """Cancel the job."""
        self.status = JobStatus.CANCELLED.value
        self.completed_at = datetime.utcnow()
        self.updated_at = datetime.utcnow()
    
    def update_progress(self, progress: float, current_step: str = None) -> None:
        """Update job progress."""
        self.progress = max(0.0, min(100.0, progress))
        if current_step:
            self.current_step = current_step
        self.updated_at = datetime.utcnow()
    
    @property
    def is_overdue(self) -> bool:
        """Check if job is taking longer than estimated."""
        if not self.started_at or not self.estimated_duration_seconds:
            return False
        
        elapsed = (datetime.utcnow() - self.started_at).total_seconds()
        return elapsed > (self.estimated_duration_seconds * 1.5)  # 50% buffer
    
    @property
    def duration_seconds(self) -> Optional[float]:
        """Get job duration in seconds."""
        if self.actual_duration_seconds:
            return self.actual_duration_seconds
        elif self.started_at:
            end_time = self.completed_at or datetime.utcnow()
            return (end_time - self.started_at).total_seconds()
        return None
    
    def to_dict(self) -> dict:
        """Convert job to dictionary."""
        return {
            "id": str(self.id),
            "user_id": str(self.user_id),
            "resume_id": str(self.resume_id) if self.resume_id else None,
            "job_type": self.job_type,
            "status": self.status,
            "priority": self.priority,
            "title": self.title,
            "description": self.description,
            "progress": self.progress,
            "current_step": self.current_step,
            "total_steps": self.total_steps,
            "input_data": self.input_data,
            "output_data": self.output_data,
            "error_message": self.error_message,
            "error_details": self.error_details,
            "estimated_duration_seconds": self.estimated_duration_seconds,
            "actual_duration_seconds": self.actual_duration_seconds,
            "duration_seconds": self.duration_seconds,
            "retry_count": self.retry_count,
            "max_retries": self.max_retries,
            "worker_id": self.worker_id,
            "celery_task_id": self.celery_task_id,
            "is_overdue": self.is_overdue,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "started_at": self.started_at.isoformat() if self.started_at else None,
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class JobRequirement(Base):
    """Job requirement model for storing job descriptions and requirements."""
    
    __tablename__ = "job_requirements"
    
    # Primary key
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    
    # Foreign key to user
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    
    # Job information
    title = Column(String(200), nullable=False)
    company = Column(String(200), nullable=True)
    description = Column(Text, nullable=True)
    
    # Requirements data
    required_skills = Column(JSON, nullable=True)  # List of required skills
    preferred_skills = Column(JSON, nullable=True)  # List of preferred skills
    tech_stacks = Column(JSON, nullable=True)  # Required tech stacks
    
    # Job details
    job_type = Column(String(50), nullable=True)  # Full-time, Contract, etc.
    experience_level = Column(String(50), nullable=True)  # Junior, Senior, etc.
    location = Column(String(200), nullable=True)
    salary_range = Column(String(100), nullable=True)
    
    # Application information
    application_deadline = Column(DateTime(timezone=True), nullable=True)
    application_url = Column(String(500), nullable=True)
    contact_email = Column(String(255), nullable=True)
    
    # Usage tracking
    usage_count = Column(Integer, default=0, nullable=False)
    last_used_at = Column(DateTime(timezone=True), nullable=True)
    
    # Settings
    is_active = Column(Boolean, default=True, nullable=False)
    is_template = Column(Boolean, default=False, nullable=False)
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)
    
    # Relationships
    user = relationship("User", back_populates="requirements")
    
    def __repr__(self) -> str:
        return f"<JobRequirement {self.title}>"
    
    def increment_usage(self) -> None:
        """Increment usage count."""
        self.usage_count += 1
        self.last_used_at = datetime.utcnow()
        self.updated_at = datetime.utcnow()
    
    def get_all_skills(self) -> List[str]:
        """Get all skills (required + preferred)."""
        skills = []
        if self.required_skills:
            skills.extend(self.required_skills)
        if self.preferred_skills:
            skills.extend(self.preferred_skills)
        return list(set(skills))  # Remove duplicates
    
    def to_dict(self) -> dict:
        """Convert requirement to dictionary."""
        return {
            "id": str(self.id),
            "user_id": str(self.user_id),
            "title": self.title,
            "company": self.company,
            "description": self.description,
            "required_skills": self.required_skills or [],
            "preferred_skills": self.preferred_skills or [],
            "tech_stacks": self.tech_stacks or [],
            "all_skills": self.get_all_skills(),
            "job_type": self.job_type,
            "experience_level": self.experience_level,
            "location": self.location,
            "salary_range": self.salary_range,
            "application_deadline": self.application_deadline.isoformat() if self.application_deadline else None,
            "application_url": self.application_url,
            "contact_email": self.contact_email,
            "usage_count": self.usage_count,
            "last_used_at": self.last_used_at.isoformat() if self.last_used_at else None,
            "is_active": self.is_active,
            "is_template": self.is_template,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
