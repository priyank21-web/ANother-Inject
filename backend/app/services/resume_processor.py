"""
Resume processing service - migrated and enhanced from original Streamlit app.
"""
import asyncio
import hashlib
from typing import List, Dict, Any, Tuple, Optional
from io import BytesIO
from docx import Document
import json
import re
from datetime import datetime

from app.core.config import settings, DOC_PROCESSING_CONFIG, ERROR_MESSAGES
from app.services.text_parser import TechStackParser
from app.services.document_processor import DocumentProcessor
from app.models.resume import Resume, ResumeStatus
from app.models.job import ProcessingJob, JobStatus
from app.core.redis_client import get_redis


class ResumeProcessorService:
    """Service for processing resumes with tech stack enhancements."""
    
    def __init__(self):
        self.text_parser = TechStackParser()
        self.doc_processor = DocumentProcessor()
        self.redis = None
    
    async def _get_redis(self):
        """Get Redis connection."""
        if not self.redis:
            self.redis = await get_redis()
        return self.redis
    
    async def process_resume_async(
        self,
        job_id: str,
        resume_id: str,
        tech_stacks_data: Dict[str, Any],
        user_id: str
    ) -> Dict[str, Any]:
        """
        Process a single resume asynchronously.
        This is the main entry point for Celery tasks.
        """
        try:
            # Update job status to running
            redis = await self._get_redis()
            await self._update_job_progress(redis, job_id, 10, "Loading resume file...")
            
            # Load resume data from Redis
            resume_data = await redis.get(f"resume:{resume_id}")
            if not resume_data:
                raise ValueError("Resume file not found in cache")
            
            await self._update_job_progress(redis, job_id, 20, "Parsing document structure...")
            
            # Process the document
            result = await self._process_document_content(
                resume_data, tech_stacks_data, job_id
            )
            
            await self._update_job_progress(redis, job_id, 80, "Saving processed document...")
            
            # Store processed document in Redis
            processed_key = f"processed:{job_id}"
            await redis.setex(processed_key, 3600, result["processed_content"])
            
            await self._update_job_progress(redis, job_id, 100, "Processing completed!")
            
            return {
                "success": True,
                "job_id": job_id,
                "resume_id": resume_id,
                "projects_enhanced": result["projects_enhanced"],
                "points_added": result["points_added"],
                "tech_stacks_used": result["tech_stacks_used"],
                "processing_time": result["processing_time"]
            }
            
        except Exception as e:
            await self._update_job_error(redis, job_id, str(e))
            raise
    
    async def _process_document_content(
        self,
        file_data: bytes,
        tech_stacks_data: Dict[str, Any],
        job_id: str
    ) -> Dict[str, Any]:
        """Process the actual document content."""
        start_time = datetime.utcnow()
        
        # Load document
        doc = Document(BytesIO(file_data))
        
        # Parse tech stacks
        redis = await self._get_redis()
        await self._update_job_progress(redis, job_id, 30, "Parsing tech stacks...")
        
        parsed_stacks = self.text_parser.parse_tech_stacks_from_dict(tech_stacks_data)
        if not parsed_stacks:
            raise ValueError("No valid tech stacks found in input")
        
        # Find projects in document
        await self._update_job_progress(redis, job_id, 40, "Detecting projects...")
        
        projects = self.doc_processor.find_projects_in_document(doc)
        if not projects:
            raise ValueError(ERROR_MESSAGES["no_projects_found"])
        
        # Limit to top N projects
        max_projects = settings.MAX_PROJECTS_TO_ENHANCE
        top_projects = projects[:max_projects]
        
        await self._update_job_progress(redis, job_id, 50, "Distributing tech points...")
        
        # Distribute points across projects using round-robin
        distribution = self._distribute_points_round_robin(parsed_stacks, len(top_projects))
        
        await self._update_job_progress(redis, job_id, 60, "Enhancing projects...")
        
        # Add points to document
        points_added = 0
        for i, project in enumerate(top_projects):
            if i < len(distribution):
                project_points = distribution[i]
                added = self.doc_processor.add_points_to_project(doc, project, project_points)
                points_added += added
        
        await self._update_job_progress(redis, job_id, 70, "Finalizing document...")
        
        # Save processed document to bytes
        output_buffer = BytesIO()
        doc.save(output_buffer)
        processed_content = output_buffer.getvalue()
        
        processing_time = (datetime.utcnow() - start_time).total_seconds()
        
        return {
            "processed_content": processed_content,
            "projects_enhanced": len(top_projects),
            "points_added": points_added,
            "tech_stacks_used": list(parsed_stacks.keys()),
            "processing_time": processing_time
        }
    
    def _distribute_points_round_robin(
        self, 
        tech_stacks: Dict[str, List[str]], 
        num_projects: int
    ) -> List[List[Dict[str, Any]]]:
        """
        Distribute tech stack points across projects using round-robin.
        Migrated from original Streamlit app logic.
        """
        if num_projects <= 0:
            return []
        
        # Initialize distribution lists
        distribution = [[] for _ in range(num_projects)]
        
        # Flatten all points with their tech stack info
        all_points = []
        for tech_name, points in tech_stacks.items():
            for point in points:
                all_points.append({
                    "text": point,
                    "tech": tech_name,
                    "type": "bullet_point"
                })
        
        # Distribute points in round-robin fashion
        for i, point in enumerate(all_points):
            project_idx = i % num_projects
            distribution[project_idx].append(point)
        
        return distribution
    
    async def generate_preview(
        self,
        resume_data: bytes,
        tech_stacks_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        Generate a preview of changes without modifying the original document.
        """
        try:
            # Create a copy of the document
            doc = Document(BytesIO(resume_data))
            
            # Parse tech stacks
            parsed_stacks = self.text_parser.parse_tech_stacks_from_dict(tech_stacks_data)
            if not parsed_stacks:
                return {
                    "success": False,
                    "error": "No valid tech stacks found"
                }
            
            # Find projects
            projects = self.doc_processor.find_projects_in_document(doc)
            if not projects:
                return {
                    "success": False,
                    "error": ERROR_MESSAGES["no_projects_found"]
                }
            
            # Limit to top projects
            max_projects = settings.MAX_PROJECTS_TO_ENHANCE
            top_projects = projects[:max_projects]
            
            # Calculate distribution
            distribution = self._distribute_points_round_robin(parsed_stacks, len(top_projects))
            
            # Generate preview data
            preview_data = {
                "projects_to_enhance": len(top_projects),
                "total_points_to_add": sum(len(points) for points in distribution),
                "tech_stacks_used": list(parsed_stacks.keys()),
                "project_enhancements": []
            }
            
            for i, project in enumerate(top_projects):
                if i < len(distribution):
                    project_points = distribution[i]
                    preview_data["project_enhancements"].append({
                        "project_name": project.get("title", f"Project {i+1}"),
                        "points_to_add": len(project_points),
                        "tech_stacks": list(set(point["tech"] for point in project_points)),
                        "sample_points": [point["text"] for point in project_points[:3]]  # First 3 points as sample
                    })
            
            return {
                "success": True,
                "preview": preview_data
            }
            
        except Exception as e:
            return {
                "success": False,
                "error": str(e)
            }
    
    async def bulk_process_resumes(
        self,
        resume_configs: List[Dict[str, Any]],
        user_id: str,
        max_workers: int = 4
    ) -> Dict[str, Any]:
        """
        Process multiple resumes in parallel.
        """
        try:
            # Create processing jobs for each resume
            job_ids = []
            for config in resume_configs:
                job_id = f"bulk_{datetime.utcnow().timestamp()}_{len(job_ids)}"
                job_ids.append(job_id)
            
            # Process resumes concurrently
            tasks = []
            for i, config in enumerate(resume_configs):
                task = self.process_resume_async(
                    job_ids[i],
                    config["resume_id"],
                    config["tech_stacks"],
                    user_id
                )
                tasks.append(task)
            
            # Limit concurrent tasks
            results = []
            for i in range(0, len(tasks), max_workers):
                batch = tasks[i:i+max_workers]
                batch_results = await asyncio.gather(*batch, return_exceptions=True)
                results.extend(batch_results)
            
            # Separate successful and failed results
            successful = []
            failed = []
            
            for i, result in enumerate(results):
                if isinstance(result, Exception):
                    failed.append({
                        "job_id": job_ids[i],
                        "resume_id": resume_configs[i]["resume_id"],
                        "error": str(result)
                    })
                elif result and result.get("success"):
                    successful.append(result)
                else:
                    failed.append({
                        "job_id": job_ids[i],
                        "resume_id": resume_configs[i]["resume_id"],
                        "error": result.get("error", "Unknown error")
                    })
            
            return {
                "success": True,
                "total_processed": len(successful),
                "total_failed": len(failed),
                "successful_jobs": successful,
                "failed_jobs": failed,
                "processing_time": sum(r.get("processing_time", 0) for r in successful if isinstance(r, dict))
            }
            
        except Exception as e:
            return {
                "success": False,
                "error": str(e)
            }
    
    async def _update_job_progress(
        self, 
        redis, 
        job_id: str, 
        progress: float, 
        step: str
    ) -> None:
        """Update job progress in Redis."""
        try:
            progress_data = {
                "progress": progress,
                "current_step": step,
                "updated_at": datetime.utcnow().isoformat()
            }
            await redis.setex(
                f"job_progress:{job_id}",
                3600,  # 1 hour expiry
                json.dumps(progress_data)
            )
        except Exception:
            pass  # Don't fail the job if progress update fails
    
    async def _update_job_error(
        self, 
        redis, 
        job_id: str, 
        error_message: str
    ) -> None:
        """Update job error status in Redis."""
        try:
            error_data = {
                "status": "failed",
                "error": error_message,
                "updated_at": datetime.utcnow().isoformat()
            }
            await redis.setex(
                f"job_progress:{job_id}",
                3600,
                json.dumps(error_data)
            )
        except Exception:
            pass
    
    async def get_job_progress(self, job_id: str) -> Dict[str, Any]:
        """Get job progress from Redis."""
        try:
            redis = await self._get_redis()
            progress_data = await redis.get(f"job_progress:{job_id}")
            
            if progress_data:
                return json.loads(progress_data)
            else:
                return {
                    "progress": 0,
                    "current_step": "Queued",
                    "status": "queued"
                }
        except Exception:
            return {
                "progress": 0,
                "current_step": "Unknown",
                "status": "unknown",
                "error": "Failed to get progress"
            }
    
    def calculate_file_hash(self, file_data: bytes) -> str:
        """Calculate SHA-256 hash of file content."""
        return hashlib.sha256(file_data).hexdigest()
    
    async def validate_resume_file(
        self, 
        file_data: bytes, 
        filename: str
    ) -> Dict[str, Any]:
        """
        Validate resume file before processing.
        """
        try:
            # Check file size
            if len(file_data) > settings.UPLOAD_MAX_SIZE:
                return {
                    "valid": False,
                    "error": ERROR_MESSAGES["file_too_large"].format(
                        max_size=settings.UPLOAD_MAX_SIZE // (1024 * 1024)
                    )
                }
            
            # Check file extension
            if not any(filename.lower().endswith(ext) for ext in settings.UPLOAD_ALLOWED_EXTENSIONS):
                return {
                    "valid": False,
                    "error": ERROR_MESSAGES["invalid_file_type"]
                }
            
            # Try to load document
            try:
                doc = Document(BytesIO(file_data))
                paragraph_count = len(doc.paragraphs)
                
                if paragraph_count == 0:
                    return {
                        "valid": False,
                        "error": "Document appears to be empty"
                    }
                
            except Exception as e:
                return {
                    "valid": False,
                    "error": f"Invalid document format: {str(e)}"
                }
            
            return {
                "valid": True,
                "file_hash": self.calculate_file_hash(file_data),
                "paragraph_count": paragraph_count,
                "file_size_mb": len(file_data) / (1024 * 1024)
            }
            
        except Exception as e:
            return {
                "valid": False,
                "error": f"Validation failed: {str(e)}"
            }
