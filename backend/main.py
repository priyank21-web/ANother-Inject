"""
FastAPI backend for Resume Customizer v2
High-performance async backend replacing Streamlit
"""

from fastapi import FastAPI, HTTPException, UploadFile, File, BackgroundTasks, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, FileResponse
from fastapi.websockets import WebSocket, WebSocketDisconnect
import asyncio
from typing import List, Dict, Any, Optional
import uuid
import json
from datetime import datetime

from app.core.config import settings
from app.core.database import get_database
from app.core.redis_client import get_redis
from app.services.resume_processor import ResumeProcessorService
from app.services.email_service import EmailService
from app.services.websocket_manager import WebSocketManager
from app.api.auth import router as auth_router, get_current_user
from app.api.v1 import router as api_v1_router
from app.models.user import User
from app.models.job import ProcessingJob
from app.models.resume import Resume

# Initialize FastAPI app
app = FastAPI(
    title="Resume Customizer API",
    description="High-performance resume customization and email automation",
    version="2.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc"
)

# CORS middleware for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(auth_router)
app.include_router(api_v1_router)

# Initialize services
resume_processor = ResumeProcessorService()
email_service = EmailService()
websocket_manager = WebSocketManager()

@app.on_event("startup")
async def startup_event():
    """Initialize connections on startup"""
    await get_database().connect()
    await get_redis().ping()
    print("✅ Backend services initialized")

@app.on_event("shutdown")
async def shutdown_event():
    """Clean up connections on shutdown"""
    await get_database().disconnect()
    await get_redis().close()
    print("🔌 Backend services shut down")

# Health check endpoint
@app.get("/api/health")
async def health_check():
    """Application health check"""
    try:
        # Check database connection
        db_status = await get_database().ping()
        
        # Check Redis connection
        redis_status = await get_redis().ping()
        
        return {
            "status": "healthy",
            "timestamp": datetime.utcnow(),
            "services": {
                "database": "connected" if db_status else "disconnected",
                "redis": "connected" if redis_status else "disconnected"
            }
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Health check failed: {str(e)}")

# WebSocket endpoint for real-time updates
@app.websocket("/ws/{user_id}")
async def websocket_endpoint(websocket: WebSocket, user_id: str):
    """WebSocket connection for real-time progress updates"""
    await websocket_manager.connect(websocket, user_id)
    try:
        while True:
            data = await websocket.receive_text()
            # Echo back for heartbeat
            await websocket_manager.send_personal_message(f"Echo: {data}", user_id)
    except WebSocketDisconnect:
        websocket_manager.disconnect(user_id)

# File upload endpoint
@app.post("/api/upload/resume")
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
        # Save file temporarily and create resume record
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
        
        # Store file content in Redis temporarily
        await get_redis().setex(f"resume:{resume_id}", 3600, file_content)
        
        return {
            "resume_id": resume_id,
            "filename": file.filename,
            "size": len(file_content),
            "status": "uploaded"
        }
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Upload failed: {str(e)}")

# Resume processing endpoint
@app.post("/api/process/resume/{resume_id}")
async def process_resume(
    resume_id: str,
    tech_stacks: Dict[str, List[str]],
    background_tasks: BackgroundTasks,
    user: User = Depends(get_current_user)
):
    """Process a single resume with tech stack enhancements"""
    try:
        # Create processing job
        job = await ProcessingJob.create(
            id=str(uuid.uuid4()),
            user_id=user.id,
            resume_id=resume_id,
            status="queued",
            created_at=datetime.utcnow()
        )
        
        # Queue background processing
        background_tasks.add_task(
            resume_processor.process_resume_async,
            job.id,
            resume_id,
            tech_stacks,
            user.id
        )
        
        return {
            "job_id": job.id,
            "status": "queued",
            "message": "Resume processing started"
        }
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Processing failed: {str(e)}")

# Bulk processing endpoint
@app.post("/api/process/bulk")
async def process_bulk_resumes(
    resume_configs: List[Dict[str, Any]],
    background_tasks: BackgroundTasks,
    user: User = Depends(get_current_user)
):
    """Process multiple resumes in parallel"""
    try:
        job_ids = []
        
        for config in resume_configs:
            # Create individual processing job
            job = await ProcessingJob.create(
                id=str(uuid.uuid4()),
                user_id=user.id,
                resume_id=config["resume_id"],
                status="queued",
                created_at=datetime.utcnow()
            )
            job_ids.append(job.id)
            
            # Queue background processing
            background_tasks.add_task(
                resume_processor.process_resume_async,
                job.id,
                config["resume_id"],
                config["tech_stacks"],
                user.id
            )
        
        return {
            "bulk_job_id": str(uuid.uuid4()),
            "job_ids": job_ids,
            "total_resumes": len(resume_configs),
            "status": "queued"
        }
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Bulk processing failed: {str(e)}")

# Email sending endpoint
@app.post("/api/email/send/{job_id}")
async def send_processed_resume(
    job_id: str,
    email_config: Dict[str, Any],
    background_tasks: BackgroundTasks,
    user: User = Depends(get_current_user)
):
    """Send processed resume via email"""
    try:
        # Verify job exists and is completed
        job = await ProcessingJob.get_by_id(job_id)
        if not job or job.status != "completed":
            raise HTTPException(status_code=400, detail="Job not found or not completed")
        
        # Queue email sending
        background_tasks.add_task(
            email_service.send_resume_email_async,
            job_id,
            email_config,
            user.id
        )
        
        return {
            "status": "queued",
            "message": "Email sending started"
        }
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Email sending failed: {str(e)}")

# Job status endpoint
@app.get("/api/jobs/{job_id}/status")
async def get_job_status(
    job_id: str,
    user: User = Depends(get_current_user)
):
    """Get processing job status"""
    try:
        job = await ProcessingJob.get_by_id(job_id)
        if not job:
            raise HTTPException(status_code=404, detail="Job not found")
        
        if job.user_id != user.id:
            raise HTTPException(status_code=403, detail="Access denied")
        
        return {
            "job_id": job.id,
            "status": job.status,
            "progress": job.progress or 0,
            "created_at": job.created_at,
            "completed_at": job.completed_at,
            "error_message": job.error_message
        }
    
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Status check failed: {str(e)}")

# Download processed resume
@app.get("/api/download/{job_id}")
async def download_processed_resume(
    job_id: str,
    user: User = Depends(get_current_user)
):
    """Download processed resume file"""
    try:
        job = await ProcessingJob.get_by_id(job_id)
        if not job or job.user_id != user.id:
            raise HTTPException(status_code=404, detail="Job not found or access denied")
        
        if job.status != "completed":
            raise HTTPException(status_code=400, detail="Job not completed")
        
        # Get processed file from Redis
        file_data = await get_redis().get(f"processed:{job_id}")
        if not file_data:
            raise HTTPException(status_code=404, detail="Processed file not found")
        
        # Return file response
        return FileResponse(
            path=f"/tmp/{job_id}_processed.docx",
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            filename=f"processed_{job.resume_id}.docx"
        )
    
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Download failed: {str(e)}")

# User statistics endpoint
@app.get("/api/user/stats")
async def get_user_statistics(
    user: User = Depends(get_current_user)
):
    """Get user processing statistics"""
    try:
        stats = await ProcessingJob.get_user_stats(user.id)
        return {
            "total_jobs": stats.get("total", 0),
            "completed_jobs": stats.get("completed", 0),
            "failed_jobs": stats.get("failed", 0),
            "total_resumes_processed": stats.get("resumes", 0),
            "average_processing_time": stats.get("avg_time", 0)
        }
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Stats retrieval failed: {str(e)}")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        log_level="info"
    )
