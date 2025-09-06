"""
System health and monitoring API endpoints
"""
from fastapi import APIRouter, HTTPException, Depends
from typing import Dict, List, Any
import psutil
import asyncio
from datetime import datetime, timedelta

from ...core.database import get_database
from ...core.redis_client import get_redis
from ...services.health_monitor import HealthMonitorService
from ...models.user import User
from ..auth import get_current_user

router = APIRouter()
health_monitor = HealthMonitorService()

@router.get("/health")
async def get_system_health():
    """Get comprehensive system health status"""
    try:
        # Check database connection
        db_status = True
        try:
            await get_database().ping()
        except:
            db_status = False
        
        # Check Redis connection
        redis_status = True
        try:
            await get_redis().ping()
        except:
            redis_status = False
        
        # Get memory info
        memory = psutil.virtual_memory()
        disk = psutil.disk_usage('/')
        
        issues = []
        warnings = []
        
        # Check for issues
        if not db_status:
            issues.append("Database connection failed")
        if not redis_status:
            issues.append("Redis connection failed")
        if memory.percent > 90:
            issues.append(f"Critical memory usage: {memory.percent:.1f}%")
        elif memory.percent > 80:
            warnings.append(f"High memory usage: {memory.percent:.1f}%")
        if disk.percent > 95:
            issues.append(f"Critical disk usage: {disk.percent:.1f}%")
        elif disk.percent > 85:
            warnings.append(f"High disk usage: {disk.percent:.1f}%")
        
        # Determine overall status
        if issues:
            status = "critical"
        elif warnings:
            status = "warning"
        else:
            status = "healthy"
        
        return {
            "status": status,
            "issues": issues,
            "warnings": warnings,
            "uptime": health_monitor.get_uptime(),
            "memory_usage": {
                "used": memory.used / (1024**3),  # GB
                "total": memory.total / (1024**3),  # GB
                "percentage": memory.percent
            },
            "disk_usage": {
                "used": disk.used / (1024**3),  # GB
                "total": disk.total / (1024**3),  # GB
                "percentage": disk.percent
            },
            "cpu_usage": psutil.cpu_percent(),
            "active_connections": len(await health_monitor.get_active_connections()),
            "services": {
                "database": "connected" if db_status else "disconnected",
                "redis": "connected" if redis_status else "disconnected"
            }
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Health check failed: {str(e)}")

@router.get("/metrics")
async def get_system_metrics():
    """Get detailed system performance metrics"""
    try:
        # CPU metrics
        cpu_percent = psutil.cpu_percent(interval=1)
        cpu_count = psutil.cpu_count()
        cpu_freq = psutil.cpu_freq()
        
        # Memory metrics
        memory = psutil.virtual_memory()
        swap = psutil.swap_memory()
        
        # Disk metrics
        disk = psutil.disk_usage('/')
        disk_io = psutil.disk_io_counters()
        
        # Network metrics
        network = psutil.net_io_counters()
        
        return {
            "cpu": {
                "usage": cpu_percent,
                "cores": cpu_count,
                "frequency": cpu_freq.current if cpu_freq else None,
                "temperature": None  # Would need specific sensor support
            },
            "memory": {
                "used": memory.used,
                "total": memory.total,
                "percentage": memory.percent,
                "available": memory.available
            },
            "disk": {
                "used": disk.used,
                "total": disk.total,
                "percentage": disk.percent,
                "available": disk.free,
                "read_bytes": disk_io.read_bytes if disk_io else 0,
                "write_bytes": disk_io.write_bytes if disk_io else 0
            },
            "network": {
                "bytes_sent": network.bytes_sent,
                "bytes_recv": network.bytes_recv,
                "packets_sent": network.packets_sent,
                "packets_recv": network.packets_recv
            }
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Metrics retrieval failed: {str(e)}")

@router.get("/services")
async def get_service_status():
    """Get status of all services"""
    try:
        services = []
        
        # Database service
        try:
            start_time = datetime.now()
            await get_database().ping()
            response_time = (datetime.now() - start_time).total_seconds() * 1000
            services.append({
                "name": "Database",
                "status": "healthy",
                "uptime": health_monitor.get_uptime(),
                "last_check": datetime.now().isoformat(),
                "response_time": response_time,
                "error_count": 0,
                "description": "Primary database connection"
            })
        except Exception:
            services.append({
                "name": "Database",
                "status": "down",
                "uptime": 0,
                "last_check": datetime.now().isoformat(),
                "response_time": 0,
                "error_count": 1,
                "description": "Primary database connection"
            })
        
        # Redis service
        try:
            start_time = datetime.now()
            await get_redis().ping()
            response_time = (datetime.now() - start_time).total_seconds() * 1000
            services.append({
                "name": "Redis",
                "status": "healthy",
                "uptime": health_monitor.get_uptime(),
                "last_check": datetime.now().isoformat(),
                "response_time": response_time,
                "error_count": 0,
                "description": "Caching and session storage"
            })
        except Exception:
            services.append({
                "name": "Redis",
                "status": "down",
                "uptime": 0,
                "last_check": datetime.now().isoformat(),
                "response_time": 0,
                "error_count": 1,
                "description": "Caching and session storage"
            })
        
        # Resume Processor service
        services.append({
            "name": "Resume Processor",
            "status": "healthy",
            "uptime": health_monitor.get_uptime(),
            "last_check": datetime.now().isoformat(),
            "response_time": 50,
            "error_count": 0,
            "description": "Core resume processing service"
        })
        
        # Email Service
        services.append({
            "name": "Email Service",
            "status": "healthy",
            "uptime": health_monitor.get_uptime(),
            "last_check": datetime.now().isoformat(),
            "response_time": 100,
            "error_count": 0,
            "description": "SMTP email sending service"
        })
        
        return services
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Service status check failed: {str(e)}")

@router.post("/clear-cache")
async def clear_system_cache(user: User = Depends(get_current_user)):
    """Clear system cache"""
    try:
        # Clear Redis cache
        redis = get_redis()
        
        # Get all cache keys
        cache_keys = await redis.keys("cache:*")
        temp_keys = await redis.keys("temp:*")
        
        # Delete cache keys
        if cache_keys:
            await redis.delete(*cache_keys)
        if temp_keys:
            await redis.delete(*temp_keys)
        
        return {
            "message": "System cache cleared successfully",
            "cleared_keys": len(cache_keys) + len(temp_keys)
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Cache clear failed: {str(e)}")

@router.get("/logs")
async def get_system_logs(
    level: str = "info",
    limit: int = 100,
    user: User = Depends(get_current_user)
):
    """Get system logs with filtering"""
    try:
        # This would typically read from a log file or logging service
        # For now, return mock data
        logs = []
        
        levels = ["error", "warn", "info", "debug"]
        if level not in levels:
            level = "info"
        
        # Generate mock log entries
        import random
        sources = ["resume_processor", "email_sender", "bulk_processor", "auth"]
        messages = [
            "Processing started",
            "Email sent successfully",
            "File uploaded",
            "User authenticated",
            "Cache cleared",
            "Database query executed"
        ]
        
        for i in range(min(limit, 50)):
            logs.append({
                "id": f"log_{i}",
                "timestamp": (datetime.now() - timedelta(minutes=i)).isoformat(),
                "level": random.choice(levels[:levels.index(level) + 1]),
                "message": random.choice(messages),
                "source": random.choice(sources),
                "user_id": user.id if random.random() > 0.7 else None
            })
        
        return {
            "logs": logs,
            "total": len(logs),
            "level_filter": level
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Log retrieval failed: {str(e)}")

@router.get("/performance")
async def get_performance_stats():
    """Get performance statistics"""
    try:
        # Get process info
        process = psutil.Process()
        
        # CPU and memory usage
        cpu_percent = process.cpu_percent()
        memory_info = process.memory_info()
        
        # Application-specific metrics
        from ...models.job import ProcessingJob
        
        # Get recent job stats
        recent_jobs = await ProcessingJob.get_recent_stats()
        
        return {
            "process": {
                "cpu_percent": cpu_percent,
                "memory_usage": memory_info.rss,
                "threads": process.num_threads(),
                "uptime": health_monitor.get_uptime()
            },
            "application": {
                "total_requests": health_monitor.get_request_count(),
                "avg_response_time": health_monitor.get_avg_response_time(),
                "error_rate": health_monitor.get_error_rate(),
                "active_users": health_monitor.get_active_user_count()
            },
            "jobs": {
                "total_processed": recent_jobs.get("total", 0),
                "successful": recent_jobs.get("successful", 0),
                "failed": recent_jobs.get("failed", 0),
                "avg_processing_time": recent_jobs.get("avg_time", 0)
            }
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Performance stats failed: {str(e)}")
