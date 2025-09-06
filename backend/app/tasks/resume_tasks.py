"""
Celery tasks for resume processing
"""
import asyncio
import logging
from typing import Dict, List, Any
from datetime import datetime

from app.celery_app import celery_app
from app.core.database import get_db_session
from app.core.redis_client import get_redis
from app.services.resume_processor import ResumeProcessorService
from app.services.text_parser import TextParserService
from app.services.document_processor import DocumentProcessorService
from app.services.websocket_manager import get_websocket_manager
from app.models.job import ProcessingJob
from app.models.resume import Resume

logger = logging.getLogger(__name__)

@celery_app.task(bind=True)
def process_resume(self, job_id: str, resume_id: str, tech_stacks: Dict[str, List[str]], user_id: str):
    """
    Process a single resume with tech stack customization
    """
    try:
        # Run async processing in sync context
        return asyncio.run(_process_resume_async(self, job_id, resume_id, tech_stacks, user_id))
    except Exception as e:
        logger.error(f"Resume processing failed for job {job_id}: {str(e)}")
        # Update job status to failed
        asyncio.run(_update_job_status(job_id, "failed", error_message=str(e)))
        raise

async def _process_resume_async(task, job_id: str, resume_id: str, tech_stacks: Dict[str, List[str]], user_id: str):
    """Async implementation of resume processing"""
    
    # Initialize services
    resume_processor = ResumeProcessorService()
    text_parser = TextParserService()
    document_processor = DocumentProcessorService()
    websocket_manager = get_websocket_manager()
    
    try:
        # Update job status to processing
        await _update_job_status(job_id, "processing", progress=0)
        await _notify_user(websocket_manager, user_id, {
            "type": "job_started",
            "job_id": job_id,
            "message": "Resume processing started"
        })
        
        # Step 1: Get resume file from Redis
        task.update_state(state='PROGRESS', meta={'progress': 10, 'step': 'Loading resume file'})
        await _update_job_status(job_id, "processing", progress=10)
        
        redis = await get_redis()
        resume_data = await redis.get(f"resume:{resume_id}")
        if not resume_data:
            raise Exception("Resume file not found in cache")
        
        # Step 2: Parse resume content
        task.update_state(state='PROGRESS', meta={'progress': 25, 'step': 'Parsing resume content'})
        await _update_job_status(job_id, "processing", progress=25)
        await _notify_user(websocket_manager, user_id, {
            "type": "job_progress",
            "job_id": job_id,
            "progress": 25,
            "step": "Parsing resume content"
        })
        
        parsed_resume = await text_parser.parse_resume_async(resume_data)
        
        # Step 3: Extract and analyze projects
        task.update_state(state='PROGRESS', meta={'progress': 40, 'step': 'Analyzing projects'})
        await _update_job_status(job_id, "processing", progress=40)
        
        projects = await text_parser.extract_projects_async(parsed_resume['content'])
        
        # Step 4: Apply tech stack enhancements
        task.update_state(state='PROGRESS', meta={'progress': 60, 'step': 'Applying tech stack enhancements'})
        await _update_job_status(job_id, "processing", progress=60)
        await _notify_user(websocket_manager, user_id, {
            "type": "job_progress",
            "job_id": job_id,
            "progress": 60,
            "step": "Customizing for tech stacks"
        })
        
        enhanced_content = await resume_processor.enhance_projects_async(
            projects, tech_stacks
        )
        
        # Step 5: Generate final document
        task.update_state(state='PROGRESS', meta={'progress': 80, 'step': 'Generating final document'})
        await _update_job_status(job_id, "processing", progress=80)
        
        final_document = await document_processor.create_customized_resume_async(
            parsed_resume, enhanced_content, tech_stacks
        )
        
        # Step 6: Save processed resume
        task.update_state(state='PROGRESS', meta={'progress': 95, 'step': 'Saving processed resume'})
        await _update_job_status(job_id, "processing", progress=95)
        
        # Store processed file in Redis with longer TTL
        await redis.setex(f"processed:{job_id}", 86400, final_document)  # 24 hours
        
        # Step 7: Complete job
        await _update_job_status(job_id, "completed", progress=100, completed_at=datetime.utcnow())
        await _notify_user(websocket_manager, user_id, {
            "type": "job_completed",
            "job_id": job_id,
            "message": "Resume processing completed successfully",
            "download_url": f"/api/download/{job_id}"
        })
        
        logger.info(f"Resume processing completed for job {job_id}")
        return {
            "job_id": job_id,
            "status": "completed",
            "processed_file_size": len(final_document),
            "tech_stacks_applied": list(tech_stacks.keys())
        }
        
    except Exception as e:
        logger.error(f"Resume processing error for job {job_id}: {str(e)}")
        await _update_job_status(job_id, "failed", error_message=str(e))
        await _notify_user(websocket_manager, user_id, {
            "type": "job_failed",
            "job_id": job_id,
            "error": str(e)
        })
        raise

@celery_app.task(bind=True)
def validate_resume_format(self, resume_data: bytes, filename: str):
    """
    Validate resume format and extract basic information
    """
    try:
        return asyncio.run(_validate_resume_async(resume_data, filename))
    except Exception as e:
        logger.error(f"Resume validation failed for {filename}: {str(e)}")
        raise

async def _validate_resume_async(resume_data: bytes, filename: str):
    """Async validation of resume format"""
    document_processor = DocumentProcessorService()
    
    try:
        # Basic format validation
        if not filename.lower().endswith('.docx'):
            raise Exception("Only DOCX format is supported")
        
        # Try to parse the document
        parsed_doc = await document_processor.parse_document_async(resume_data)
        
        # Extract basic info
        word_count = len(parsed_doc.get('content', '').split())
        has_contact_info = bool(parsed_doc.get('contact_info'))
        has_experience = bool(parsed_doc.get('experience'))
        has_skills = bool(parsed_doc.get('skills'))
        
        return {
            "valid": True,
            "word_count": word_count,
            "has_contact_info": has_contact_info,
            "has_experience": has_experience,
            "has_skills": has_skills,
            "warnings": []
        }
        
    except Exception as e:
        return {
            "valid": False,
            "error": str(e),
            "warnings": ["Document format validation failed"]
        }

# Helper functions
async def _update_job_status(job_id: str, status: str, progress: int = None, completed_at: datetime = None, error_message: str = None):
    """Update job status in database"""
    try:
        async with get_db_session() as db:
            job = await ProcessingJob.get_by_id(db, job_id)
            if job:
                job.status = status
                if progress is not None:
                    job.progress = progress
                if completed_at:
                    job.completed_at = completed_at
                if error_message:
                    job.error_message = error_message
                await db.commit()
    except Exception as e:
        logger.error(f"Failed to update job status for {job_id}: {str(e)}")

async def _notify_user(websocket_manager, user_id: str, message: Dict[str, Any]):
    """Send WebSocket notification to user"""
    try:
        if websocket_manager and websocket_manager.is_user_connected(user_id):
            await websocket_manager.send_personal_message(message, user_id)
    except Exception as e:
        logger.error(f"Failed to notify user {user_id}: {str(e)}")
