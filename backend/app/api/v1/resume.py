"""
Resume processing API endpoints
"""
from fastapi import APIRouter, HTTPException, UploadFile, File, Depends, BackgroundTasks
from fastapi.responses import JSONResponse
from typing import Dict, List, Any, Optional
import uuid
from datetime import datetime

from ...core.database import get_database
from ...core.redis_client import get_redis
from ...services.resume_processor import ResumeProcessorService
from ...services.preview_service import PreviewService
from ...models.user import User
from ...models.resume import Resume
from ..auth import get_current_user

router = APIRouter()
resume_processor = ResumeProcessorService()
preview_service = PreviewService()

@router.post("/upload")
async def upload_resume(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user)
):
    """Upload and validate resume file"""
    if not file.filename.endswith('.docx'):
        raise HTTPException(status_code=400, detail="Only DOCX files are supported")
    
    if file.size > 10 * 1024 * 1024:  # 10MB limit
        raise HTTPException(status_code=400, detail="File too large. Maximum size is 10MB")
    
    try:
        resume_id = str(uuid.uuid4())
        file_content = await file.read()
        
        # Store in database
        resume = await Resume.create(
            id=resume_id,
            user_id=user.id,
            filename=file.filename,
            file_size=len(file_content),
            uploaded_at=datetime.utcnow()
        )
        
        # Store file content temporarily
        await get_redis().setex(f"resume:{resume_id}", 3600, file_content)
        
        return {
            "resume_id": resume_id,
            "filename": file.filename,
            "size": len(file_content),
            "status": "uploaded"
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Upload failed: {str(e)}")

@router.post("/preview")
async def generate_preview(
    resume_id: str,
    tech_stacks: Dict[str, List[str]],
    manual_points: Optional[List[str]] = None,
    user: User = Depends(get_current_user)
):
    """Generate preview of resume changes"""
    try:
        # Get resume file
        file_content = await get_redis().get(f"resume:{resume_id}")
        if not file_content:
            raise HTTPException(status_code=404, detail="Resume file not found")
        
        # Generate preview
        result = await preview_service.generate_preview(
            file_content=file_content,
            tech_stacks=tech_stacks,
            manual_points=manual_points or [],
            user_id=user.id
        )
        
        return {
            "success": True,
            "points_added": result["points_added"],
            "tech_stacks_used": result["tech_stacks_used"],
            "projects_count": result["projects_count"],
            "project_points_mapping": result["project_points_mapping"],
            "preview_html": result.get("preview_html"),
            "preview_content": result.get("preview_content")
        }
    except Exception as e:
        return {
            "success": False,
            "error": str(e)
        }

@router.post("/process")
async def process_resume(
    resume_id: str,
    tech_stacks: Dict[str, List[str]],
    manual_points: Optional[List[str]] = None,
    email_config: Optional[Dict[str, Any]] = None,
    background_tasks: BackgroundTasks = BackgroundTasks(),
    user: User = Depends(get_current_user)
):
    """Process resume with tech stack enhancements"""
    try:
        # Get resume file
        file_content = await get_redis().get(f"resume:{resume_id}")
        if not file_content:
            raise HTTPException(status_code=404, detail="Resume file not found")
        
        # Process resume
        result = await resume_processor.process_resume(
            file_content=file_content,
            tech_stacks=tech_stacks,
            manual_points=manual_points or [],
            user_id=user.id,
            resume_id=resume_id
        )
        
        # If email config provided, send email
        if email_config and result["success"]:
            from ...services.email_service import EmailService
            email_service = EmailService()
            
            background_tasks.add_task(
                email_service.send_resume_email,
                processed_content=result["processed_content"],
                email_config=email_config,
                filename=f"processed_{resume_id}.docx"
            )
        
        return {
            "success": result["success"],
            "points_added": result.get("points_added", 0),
            "download_url": f"/api/resume/download/{resume_id}" if result["success"] else None,
            "email_sent": bool(email_config),
            "message": "Resume processed successfully" if result["success"] else result.get("error")
        }
    except Exception as e:
        return {
            "success": False,
            "error": str(e)
        }

@router.get("/download/{resume_id}")
async def download_resume(
    resume_id: str,
    user: User = Depends(get_current_user)
):
    """Download processed resume"""
    try:
        # Get processed file
        processed_content = await get_redis().get(f"processed:{resume_id}")
        if not processed_content:
            raise HTTPException(status_code=404, detail="Processed file not found")
        
        from fastapi.responses import Response
        return Response(
            content=processed_content,
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            headers={"Content-Disposition": f"attachment; filename=processed_{resume_id}.docx"}
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Download failed: {str(e)}")

@router.get("/{resume_id}")
async def get_resume(
    resume_id: str,
    user: User = Depends(get_current_user)
):
    """Get resume details"""
    try:
        resume = await Resume.get_by_id(resume_id)
        if not resume or resume.user_id != user.id:
            raise HTTPException(status_code=404, detail="Resume not found")
        
        return {
            "id": resume.id,
            "filename": resume.filename,
            "file_size": resume.file_size,
            "uploaded_at": resume.uploaded_at,
            "status": resume.status
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.delete("/{resume_id}")
async def delete_resume(
    resume_id: str,
    user: User = Depends(get_current_user)
):
    """Delete resume"""
    try:
        resume = await Resume.get_by_id(resume_id)
        if not resume or resume.user_id != user.id:
            raise HTTPException(status_code=404, detail="Resume not found")
        
        # Delete from database
        await resume.delete()
        
        # Delete from Redis
        await get_redis().delete(f"resume:{resume_id}")
        await get_redis().delete(f"processed:{resume_id}")
        
        return {"message": "Resume deleted successfully"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
