"""
Simple FastAPI backend for Resume Customizer development
Minimal version without complex dependencies
"""

from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import asyncio
from typing import List, Dict, Any, Optional
import uuid
import json
from datetime import datetime
import os
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# Initialize FastAPI app
app = FastAPI(
    title="Resume Customizer API",
    description="Simple resume customization backend",
    version="2.0.0-dev",
    docs_url="/api/docs",
    redoc_url="/api/redoc"
)

# CORS middleware for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],  # Frontend URL
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Simple in-memory storage for development
jobs_storage = {}
resumes_storage = {}

@app.get("/")
async def root():
    """Root endpoint"""
    return {
        "message": "Resume Customizer API v2.0.0-dev",
        "status": "running",
        "docs": "/api/docs"
    }

@app.get("/api/health")
async def health_check():
    """Application health check"""
    return {
        "status": "healthy",
        "timestamp": datetime.utcnow(),
        "services": {
            "api": "connected",
            "storage": "in-memory"
        }
    }

@app.post("/api/auth/login")
async def login(credentials: dict):
    """Simple login endpoint"""
    # For development, accept any credentials
    return {
        "access_token": "dev-token-" + str(uuid.uuid4()),
        "token_type": "bearer",
        "user_id": "dev-user-123",
        "expires_in": 3600
    }

@app.post("/api/upload/resume")
async def upload_resume(file: UploadFile = File(...)):
    """Upload and validate resume file"""
    if not file.filename.lower().endswith(('.docx', '.pdf', '.txt')):
        raise HTTPException(status_code=400, detail="Supported formats: DOCX, PDF, TXT")
    
    if file.size and file.size > 10 * 1024 * 1024:  # 10MB limit
        raise HTTPException(status_code=400, detail="File too large. Maximum size is 10MB")
    
    try:
        resume_id = str(uuid.uuid4())
        file_content = await file.read()
        
        # Store in memory for development
        resumes_storage[resume_id] = {
            "id": resume_id,
            "filename": file.filename,
            "file_size": len(file_content),
            "content": file_content,
            "uploaded_at": datetime.utcnow()
        }
        
        return {
            "resume_id": resume_id,
            "filename": file.filename,
            "size": len(file_content),
            "status": "uploaded"
        }
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Upload failed: {str(e)}")

@app.post("/api/process/resume/{resume_id}")
async def process_resume(resume_id: str, tech_stacks: Dict[str, List[str]]):
    """Process a single resume with tech stack enhancements"""
    if resume_id not in resumes_storage:
        raise HTTPException(status_code=404, detail="Resume not found")
    
    try:
        job_id = str(uuid.uuid4())
        
        # Simulate processing
        jobs_storage[job_id] = {
            "id": job_id,
            "resume_id": resume_id,
            "status": "processing",
            "progress": 0,
            "tech_stacks": tech_stacks,
            "created_at": datetime.utcnow(),
            "completed_at": None
        }
        
        # Simulate completion after a delay
        asyncio.create_task(simulate_processing(job_id))
        
        return {
            "job_id": job_id,
            "status": "queued",
            "message": "Resume processing started"
        }
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Processing failed: {str(e)}")

async def simulate_processing(job_id: str):
    """Simulate resume processing"""
    await asyncio.sleep(2)  # Simulate processing time
    
    if job_id in jobs_storage:
        jobs_storage[job_id].update({
            "status": "completed",
            "progress": 100,
            "completed_at": datetime.utcnow()
        })

@app.get("/api/jobs/{job_id}/status")
async def get_job_status(job_id: str):
    """Get processing job status"""
    if job_id not in jobs_storage:
        raise HTTPException(status_code=404, detail="Job not found")
    
    job = jobs_storage[job_id]
    return {
        "job_id": job["id"],
        "status": job["status"],
        "progress": job["progress"],
        "created_at": job["created_at"],
        "completed_at": job.get("completed_at")
    }

@app.get("/api/user/stats")
async def get_user_statistics():
    """Get user processing statistics"""
    completed_jobs = sum(1 for job in jobs_storage.values() if job["status"] == "completed")
    failed_jobs = sum(1 for job in jobs_storage.values() if job["status"] == "failed")
    
    return {
        "total_jobs": len(jobs_storage),
        "completed_jobs": completed_jobs,
        "failed_jobs": failed_jobs,
        "total_resumes_processed": len(resumes_storage),
        "average_processing_time": 2.5  # Simulated
    }

@app.get("/api/requirements")
async def get_requirements():
    """Get available requirements"""
    return {
        "categories": ["Frontend", "Backend", "Database", "DevOps"],
        "technologies": {
            "Frontend": ["React", "Vue.js", "Angular", "Svelte"],
            "Backend": ["Node.js", "Python", "Java", "C#"],
            "Database": ["PostgreSQL", "MySQL", "MongoDB", "Redis"],
            "DevOps": ["Docker", "Kubernetes", "AWS", "Azure"]
        }
    }

@app.post("/api/requirements")
async def create_requirement(requirement: dict):
    """Create a new requirement"""
    requirement_id = str(uuid.uuid4())
    requirement["id"] = requirement_id
    requirement["created_at"] = datetime.utcnow()
    
    return {
        "id": requirement_id,
        "message": "Requirement created successfully"
    }

# Analytics endpoints
@app.get("/api/analytics/usage")
async def get_usage_analytics():
    """Get usage analytics"""
    return {
        "daily_uploads": 15,
        "weekly_uploads": 89,
        "monthly_uploads": 342,
        "success_rate": 94.5,
        "average_processing_time": 2.3
    }

@app.get("/api/analytics/performance")
async def get_performance_analytics():
    """Get performance analytics"""
    return {
        "response_times": [120, 150, 98, 234, 167],
        "error_rates": [0.5, 1.2, 0.8, 2.1, 0.9],
        "throughput": [45, 52, 38, 67, 49]
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "simple_main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        log_level="info"
    )
