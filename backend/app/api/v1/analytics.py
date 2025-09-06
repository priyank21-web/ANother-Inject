"""
Analytics API endpoints
"""
from fastapi import APIRouter, HTTPException, Depends, Query
from typing import Dict, List, Any, Optional
from datetime import datetime, timedelta
import json

from ...core.database import get_database
from ...core.redis_client import get_redis
from ...models.user import User
from ...models.job import ProcessingJob
from ...models.resume import Resume
from ..auth import get_current_user

router = APIRouter()

@router.get("")
async def get_analytics(
    range: str = Query("30d", description="Time range: 7d, 30d, 90d, 1y"),
    user: User = Depends(get_current_user)
):
    """Get comprehensive analytics data"""
    try:
        # Parse time range
        if range == "7d":
            start_date = datetime.now() - timedelta(days=7)
        elif range == "30d":
            start_date = datetime.now() - timedelta(days=30)
        elif range == "90d":
            start_date = datetime.now() - timedelta(days=90)
        elif range == "1y":
            start_date = datetime.now() - timedelta(days=365)
        else:
            start_date = datetime.now() - timedelta(days=30)
        
        # Get overview statistics
        total_jobs = await ProcessingJob.count_by_user_and_date(user.id, start_date)
        completed_jobs = await ProcessingJob.count_by_user_status_and_date(user.id, "completed", start_date)
        failed_jobs = await ProcessingJob.count_by_user_status_and_date(user.id, "failed", start_date)
        
        # Get processing statistics
        processing_stats = await ProcessingJob.get_processing_stats(user.id, start_date)
        
        # Generate time-based metrics
        daily_metrics = []
        for i in range(7):
            date = datetime.now() - timedelta(days=i)
            day_jobs = await ProcessingJob.count_by_user_and_date(user.id, date, date + timedelta(days=1))
            daily_metrics.append({
                "date": date.strftime("%Y-%m-%d"),
                "resumes": day_jobs,
                "emails": int(day_jobs * 0.8)  # Approximate email count
            })
        daily_metrics.reverse()
        
        # Mock tech stack analytics (in production, this would come from actual usage data)
        tech_stack_analytics = [
            {"name": "React", "usage": 45, "success_rate": 96.8, "avg_impact": 4.2},
            {"name": "Python", "usage": 38, "success_rate": 94.1, "avg_impact": 4.5},
            {"name": "Node.js", "usage": 32, "success_rate": 92.3, "avg_impact": 4.1},
            {"name": "AWS", "usage": 28, "success_rate": 89.5, "avg_impact": 4.7},
            {"name": "TypeScript", "usage": 25, "success_rate": 97.2, "avg_impact": 4.3}
        ]
        
        # Performance metrics
        performance_metrics = {
            "avg_processing_time": processing_stats.get("avg_time", 8.3),
            "avg_email_delivery_time": 2.1,
            "bulk_processing_efficiency": 87.4,
            "error_rate": (failed_jobs / max(total_jobs, 1)) * 100
        }
        
        # User behavior patterns
        user_behavior = {
            "most_active_hours": [
                {"hour": 9, "activity": 15},
                {"hour": 10, "activity": 23},
                {"hour": 11, "activity": 18},
                {"hour": 14, "activity": 25},
                {"hour": 15, "activity": 22},
                {"hour": 16, "activity": 16}
            ],
            "popular_features": [
                {"feature": "Resume Processing", "usage": 100},
                {"feature": "Email Sending", "usage": 78},
                {"feature": "Bulk Processing", "usage": 45},
                {"feature": "Preview System", "usage": 89},
                {"feature": "Tech Stack Config", "usage": 92}
            ],
            "conversion_rates": {
                "upload_to_process": 87.3,
                "process_to_email": 71.5,
                "overall_success": (completed_jobs / max(total_jobs, 1)) * 100
            }
        }
        
        return {
            "overview": {
                "total_resumes": total_jobs,
                "total_emails_sent": int(completed_jobs * 0.8),
                "total_tech_stacks": len(tech_stack_analytics),
                "avg_processing_time": processing_stats.get("avg_time", 8.3),
                "success_rate": (completed_jobs / max(total_jobs, 1)) * 100
            },
            "time_based_metrics": {
                "daily": daily_metrics,
                "weekly": [],  # Would be populated with weekly data
                "monthly": []  # Would be populated with monthly data
            },
            "tech_stack_analytics": tech_stack_analytics,
            "performance_metrics": performance_metrics,
            "user_behavior": user_behavior
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Analytics retrieval failed: {str(e)}")

@router.get("/user/stats")
async def get_user_stats(user: User = Depends(get_current_user)):
    """Get user-specific statistics"""
    try:
        # Get comprehensive user statistics
        total_jobs = await ProcessingJob.count_by_user(user.id)
        completed_jobs = await ProcessingJob.count_by_user_status(user.id, "completed")
        failed_jobs = await ProcessingJob.count_by_user_status(user.id, "failed")
        
        # Get processing time statistics
        avg_time = await ProcessingJob.get_avg_processing_time(user.id)
        
        # Get resume count
        total_resumes = await Resume.count_by_user(user.id)
        
        return {
            "total_jobs": total_jobs,
            "completed_jobs": completed_jobs,
            "failed_jobs": failed_jobs,
            "total_resumes_processed": total_resumes,
            "average_processing_time": avg_time or 0
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"User stats retrieval failed: {str(e)}")

@router.get("/jobs/recent")
async def get_recent_jobs(
    limit: int = Query(5, description="Number of recent jobs to return"),
    user: User = Depends(get_current_user)
):
    """Get recent processing jobs"""
    try:
        jobs = await ProcessingJob.get_recent_by_user(user.id, limit)
        
        job_list = []
        for job in jobs:
            # Get associated resume
            resume = await Resume.get_by_id(job.resume_id)
            
            job_list.append({
                "id": job.id,
                "resume_filename": resume.filename if resume else "Unknown",
                "status": job.status,
                "tech_stacks_applied": job.metadata.get("tech_stacks", []) if job.metadata else [],
                "created_at": job.created_at.isoformat(),
                "completed_at": job.completed_at.isoformat() if job.completed_at else None
            })
        
        return {"jobs": job_list}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Recent jobs retrieval failed: {str(e)}")

@router.get("/dashboard")
async def get_dashboard_data(user: User = Depends(get_current_user)):
    """Get dashboard summary data"""
    try:
        # Get current statistics
        total_jobs = await ProcessingJob.count_by_user(user.id)
        completed_jobs = await ProcessingJob.count_by_user_status(user.id, "completed")
        failed_jobs = await ProcessingJob.count_by_user_status(user.id, "failed")
        processing_jobs = await ProcessingJob.count_by_user_status(user.id, "processing")
        
        # Get today's activity
        today_start = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
        today_jobs = await ProcessingJob.count_by_user_and_date(user.id, today_start)
        
        # Get recent activity
        recent_jobs = await ProcessingJob.get_recent_by_user(user.id, 5)
        
        return {
            "summary": {
                "total_jobs": total_jobs,
                "completed_jobs": completed_jobs,
                "failed_jobs": failed_jobs,
                "processing_jobs": processing_jobs,
                "today_jobs": today_jobs,
                "success_rate": (completed_jobs / max(total_jobs, 1)) * 100
            },
            "recent_activity": [
                {
                    "id": job.id,
                    "status": job.status,
                    "created_at": job.created_at.isoformat(),
                    "resume_id": job.resume_id
                }
                for job in recent_jobs
            ]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Dashboard data retrieval failed: {str(e)}")

@router.get("/export")
async def export_analytics(
    format: str = Query("json", description="Export format: json, csv"),
    range: str = Query("30d", description="Time range: 7d, 30d, 90d, 1y"),
    user: User = Depends(get_current_user)
):
    """Export analytics data"""
    try:
        # Get analytics data
        analytics_data = await get_analytics(range, user)
        
        if format.lower() == "json":
            return analytics_data
        elif format.lower() == "csv":
            # Convert to CSV format (simplified)
            import csv
            import io
            
            output = io.StringIO()
            writer = csv.writer(output)
            
            # Write headers
            writer.writerow(["Date", "Resumes Processed", "Success Rate"])
            
            # Write data
            for day in analytics_data["time_based_metrics"]["daily"]:
                writer.writerow([day["date"], day["resumes"], "95.0%"])  # Mock success rate
            
            csv_content = output.getvalue()
            output.close()
            
            from fastapi.responses import Response
            return Response(
                content=csv_content,
                media_type="text/csv",
                headers={"Content-Disposition": f"attachment; filename=analytics_{range}.csv"}
            )
        else:
            raise HTTPException(status_code=400, detail="Unsupported format")
            
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Export failed: {str(e)}")
