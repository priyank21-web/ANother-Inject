"""
Resume model for storing resume data and metadata.
"""
import uuid
from datetime import datetime
from typing import Optional, List, Dict, Any
from sqlalchemy import Column, String, Boolean, DateTime, Integer, Text, ForeignKey, JSON
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
import enum

from app.core.database import Base


class ResumeStatus(str, enum.Enum):
    """Resume status enumeration."""
    UPLOADED = "uploaded"
    PROCESSING = "processing"
    PROCESSED = "processed"
    FAILED = "failed"
    ARCHIVED = "archived"


class Resume(Base):
    """Resume model."""
    
    __tablename__ = "resumes"
    
    # Primary key
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    
    # Foreign key to user
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    
    # File information
    filename = Column(String(255), nullable=False)
    original_filename = Column(String(255), nullable=False)
    file_size = Column(Integer, nullable=False)
    file_path = Column(String(500), nullable=True)  # Path to stored file
    content_hash = Column(String(64), nullable=True)  # SHA-256 hash for deduplication
    
    # Resume metadata
    title = Column(String(200), nullable=True)
    description = Column(Text, nullable=True)
    status = Column(String(20), default=ResumeStatus.UPLOADED.value, nullable=False)
    
    # Processing information
    projects_found = Column(Integer, default=0, nullable=False)
    tech_stacks_applied = Column(JSON, nullable=True)  # Store tech stacks as JSON
    processing_notes = Column(Text, nullable=True)
    
    # Statistics
    times_processed = Column(Integer, default=0, nullable=False)
    last_processed_at = Column(DateTime(timezone=True), nullable=True)
    
    # Tags for organization
    tags = Column(JSON, nullable=True)  # List of tags
    
    # Privacy settings
    is_public = Column(Boolean, default=False, nullable=False)
    is_template = Column(Boolean, default=False, nullable=False)
    
    # Timestamps
    uploaded_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)
    
    # Relationships
    owner = relationship("User", back_populates="resumes")
    processing_jobs = relationship("ProcessingJob", back_populates="resume", cascade="all, delete-orphan")
    
    def __repr__(self) -> str:
        return f"<Resume {self.filename} ({self.status})>"
    
    @property
    def file_size_mb(self) -> float:
        """Get file size in MB."""
        return round(self.file_size / (1024 * 1024), 2)
    
    def is_processed(self) -> bool:
        """Check if resume has been processed."""
        return self.status == ResumeStatus.PROCESSED.value
    
    def is_processing(self) -> bool:
        """Check if resume is currently processing."""
        return self.status == ResumeStatus.PROCESSING.value
    
    def can_be_processed(self) -> bool:
        """Check if resume can be processed."""
        return self.status in [ResumeStatus.UPLOADED.value, ResumeStatus.FAILED.value]
    
    def mark_as_processing(self) -> None:
        """Mark resume as processing."""
        self.status = ResumeStatus.PROCESSING.value
        self.updated_at = datetime.utcnow()
    
    def mark_as_processed(self, projects_found: int = 0, tech_stacks: Dict[str, Any] = None) -> None:
        """Mark resume as processed."""
        self.status = ResumeStatus.PROCESSED.value
        self.projects_found = projects_found
        self.tech_stacks_applied = tech_stacks or {}
        self.times_processed += 1
        self.last_processed_at = datetime.utcnow()
        self.updated_at = datetime.utcnow()
    
    def mark_as_failed(self, error_message: str = None) -> None:
        """Mark resume as failed."""
        self.status = ResumeStatus.FAILED.value
        if error_message:
            self.processing_notes = error_message
        self.updated_at = datetime.utcnow()
    
    def add_tag(self, tag: str) -> None:
        """Add a tag to the resume."""
        if self.tags is None:
            self.tags = []
        if tag not in self.tags:
            self.tags.append(tag)
            self.updated_at = datetime.utcnow()
    
    def remove_tag(self, tag: str) -> None:
        """Remove a tag from the resume."""
        if self.tags and tag in self.tags:
            self.tags.remove(tag)
            self.updated_at = datetime.utcnow()
    
    def has_tag(self, tag: str) -> bool:
        """Check if resume has a specific tag."""
        return self.tags is not None and tag in self.tags
    
    def to_dict(self) -> dict:
        """Convert resume to dictionary."""
        return {
            "id": str(self.id),
            "user_id": str(self.user_id),
            "filename": self.filename,
            "original_filename": self.original_filename,
            "file_size": self.file_size,
            "file_size_mb": self.file_size_mb,
            "title": self.title,
            "description": self.description,
            "status": self.status,
            "projects_found": self.projects_found,
            "tech_stacks_applied": self.tech_stacks_applied,
            "processing_notes": self.processing_notes,
            "times_processed": self.times_processed,
            "last_processed_at": self.last_processed_at.isoformat() if self.last_processed_at else None,
            "tags": self.tags or [],
            "is_public": self.is_public,
            "is_template": self.is_template,
            "uploaded_at": self.uploaded_at.isoformat() if self.uploaded_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class ResumeVersion(Base):
    """Resume version for tracking changes."""
    
    __tablename__ = "resume_versions"
    
    # Primary key
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    
    # Foreign key to resume
    resume_id = Column(UUID(as_uuid=True), ForeignKey("resumes.id"), nullable=False, index=True)
    
    # Version information
    version_number = Column(Integer, nullable=False)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    
    # File information
    file_path = Column(String(500), nullable=False)
    file_size = Column(Integer, nullable=False)
    content_hash = Column(String(64), nullable=False)
    
    # Processing information
    tech_stacks_used = Column(JSON, nullable=True)
    projects_enhanced = Column(Integer, default=0, nullable=False)
    points_added = Column(Integer, default=0, nullable=False)
    
    # Metadata
    processing_time_seconds = Column(Integer, nullable=True)
    created_by = Column(UUID(as_uuid=True), nullable=False)  # User who created this version
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    
    # Relationships
    resume = relationship("Resume")
    
    def __repr__(self) -> str:
        return f"<ResumeVersion {self.version_number} for resume {self.resume_id}>"
    
    @property
    def file_size_mb(self) -> float:
        """Get file size in MB."""
        return round(self.file_size / (1024 * 1024), 2)
    
    def to_dict(self) -> dict:
        """Convert version to dictionary."""
        return {
            "id": str(self.id),
            "resume_id": str(self.resume_id),
            "version_number": self.version_number,
            "title": self.title,
            "description": self.description,
            "file_size": self.file_size,
            "file_size_mb": self.file_size_mb,
            "tech_stacks_used": self.tech_stacks_used,
            "projects_enhanced": self.projects_enhanced,
            "points_added": self.points_added,
            "processing_time_seconds": self.processing_time_seconds,
            "created_by": str(self.created_by),
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class ResumeTemplate(Base):
    """Resume template for reusable formats."""
    
    __tablename__ = "resume_templates"
    
    # Primary key
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    
    # Template information
    name = Column(String(100), nullable=False)
    description = Column(Text, nullable=True)
    category = Column(String(50), nullable=True)  # e.g., "Software Engineer", "Manager"
    
    # Template data
    tech_stacks = Column(JSON, nullable=False)  # Predefined tech stacks
    bullet_points = Column(JSON, nullable=False)  # Predefined bullet points
    
    # Usage tracking
    usage_count = Column(Integer, default=0, nullable=False)
    
    # Template settings
    is_public = Column(Boolean, default=False, nullable=False)
    is_featured = Column(Boolean, default=False, nullable=False)
    
    # Creator information
    created_by = Column(UUID(as_uuid=True), nullable=False)
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)
    
    def __repr__(self) -> str:
        return f"<ResumeTemplate {self.name}>"
    
    def increment_usage(self) -> None:
        """Increment usage count."""
        self.usage_count += 1
        self.updated_at = datetime.utcnow()
    
    def to_dict(self) -> dict:
        """Convert template to dictionary."""
        return {
            "id": str(self.id),
            "name": self.name,
            "description": self.description,
            "category": self.category,
            "tech_stacks": self.tech_stacks,
            "bullet_points": self.bullet_points,
            "usage_count": self.usage_count,
            "is_public": self.is_public,
            "is_featured": self.is_featured,
            "created_by": str(self.created_by),
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
