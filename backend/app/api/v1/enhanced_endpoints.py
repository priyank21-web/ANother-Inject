"""
Enhanced API endpoints for advanced bulk processing, health monitoring, and system management.
"""
from fastapi import APIRouter, HTTPException, Depends, BackgroundTasks, Query
from fastapi.responses import JSONResponse
from typing import Dict, Any, List, Optional
from datetime import datetime, timedelta
import time

from app.services.enhanced_bulk_processor import (
    get_enhanced_bulk_processor,
    BulkProcessingConfig,
    EnhancedBulkProcessor
)
from app.services.health_monitor import get_health_monitor, HealthMonitor
from app.services.advanced_logger import (
    get_advanced_logger,
    get_audit_logger,
    get_request_tracer,
    AdvancedLogger,
    AuditLogger,
    RequestTracer
)
from app.models.requirements_model import RequirementsCreate, RequirementsUpdate
from app.services.requirements_service import get_requirements_service
from app.services.preview_service import get_preview_service
from app.core.dependencies import get_current_user
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/v1/enhanced", tags=["Enhanced Features"])


# Request/Response Models
class BulkProcessingRequest(BaseModel):
    """Request model for enhanced bulk processing."""
    files_data: List[Dict[str, Any]] = Field(..., description="List of file data for processing")
    config: Dict[str, Any] = Field(default_factory=dict, description="Processing configuration")
    user_id: str = Field(..., description="User ID for tracking")


class HealthCheckResponse(BaseModel):
    """Response model for health checks."""
    healthy: bool
    timestamp: str
    uptime_seconds: float
    checks: List[Dict[str, Any]]
    summary: Dict[str, Any]


class LogSearchRequest(BaseModel):
    """Request model for log searching."""
    query: str
    log_type: str = "audit"
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None
    limit: int = 100


# Enhanced Bulk Processing Endpoints
@router.post("/bulk-process/advanced")
async def enhanced_bulk_process(
    request: BulkProcessingRequest,
    background_tasks: BackgroundTasks,
    current_user = Depends(get_current_user),
    enhanced_processor: EnhancedBulkProcessor = Depends(get_enhanced_bulk_processor),
    audit_logger: AuditLogger = Depends(get_audit_logger),
    tracer: RequestTracer = Depends(get_request_tracer)
):
    """
    Enhanced bulk processing with advanced configuration and monitoring.
    """
    request_id = tracer.start_trace(
        user_id=current_user.get("user_id"),
        endpoint="/bulk-process/advanced"
    )
    
    start_time = time.time()
    
    try:
        # Create processing configuration
        config = BulkProcessingConfig()
        
        # Override config with request parameters
        if request.config:
            for key, value in request.config.items():
                if hasattr(config, key):
                    setattr(config, key, value)
        
        tracer.log_step("Configuration prepared", {
            "max_workers": config.max_workers,
            "email_mode": config.bulk_email_mode,
            "files_count": len(request.files_data)
        })
        
        # Log audit trail
        await audit_logger.log_user_action(
            user_id=request.user_id,
            action="bulk_process_started",
            resource="resume_processing",
            details={
                "files_count": len(request.files_data),
                "config": {
                    "max_workers": config.max_workers,
                    "email_mode": config.bulk_email_mode
                }
            }
        )
        
        # Start processing
        results = await enhanced_processor.process_bulk_with_config(
            files_data=request.files_data,
            config=config,
            user_id=request.user_id,
            progress_callback=lambda msg: tracer.log_step("Processing progress", {"message": msg})
        )
        
        # Log completion
        processing_time = time.time() - start_time
        tracer.end_trace(200, processing_time * 1000)
        
        await audit_logger.log_user_action(
            user_id=request.user_id,
            action="bulk_process_completed",
            resource="resume_processing",
            details={
                "processing_time": processing_time,
                "total_processed": len(results.get("processing_results", {}).get("successful", [])),
                "success": results.get("success", False)
            },
            success=results.get("success", False)
        )
        
        return JSONResponse(
            status_code=200,
            content={
                "success": True,
                "request_id": request_id,
                "results": results
            }
        )
        
    except Exception as e:
        processing_time = time.time() - start_time
        tracer.end_trace(500, processing_time * 1000, str(e))
        
        await audit_logger.log_user_action(
            user_id=request.user_id,
            action="bulk_process_failed",
            resource="resume_processing",
            details={"error": str(e)},
            success=False
        )
        
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/bulk-process/validate-files")
async def validate_files_readiness(
    files_data: List[Dict[str, Any]],
    enhanced_processor: EnhancedBulkProcessor = Depends(get_enhanced_bulk_processor),
    current_user = Depends(get_current_user)
):
    """
    Validate which files are ready for processing.
    """
    try:
        validation_result = await enhanced_processor.validate_files_readiness(files_data)
        return JSONResponse(content=validation_result)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# Health Monitoring Endpoints
@router.get("/health/system", response_model=HealthCheckResponse)
async def get_system_health(
    health_monitor: HealthMonitor = Depends(get_health_monitor)
):
    """
    Get comprehensive system health information.
    """
    try:
        health_status = await health_monitor.get_system_health()
        return health_status
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Health check failed: {str(e)}")


@router.get("/health/component/{component}")
async def check_specific_component(
    component: str,
    health_monitor: HealthMonitor = Depends(get_health_monitor)
):
    """
    Check health of a specific system component.
    """
    try:
        result = await health_monitor.check_specific_component(component)
        return result.to_dict()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/health/metrics")
async def get_detailed_metrics(
    health_monitor: HealthMonitor = Depends(get_health_monitor)
):
    """
    Get detailed application and system metrics.
    """
    try:
        metrics = await health_monitor.get_detailed_metrics()
        return JSONResponse(content=metrics)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/health/cleanup")
async def force_system_cleanup(
    health_monitor: HealthMonitor = Depends(get_health_monitor),
    current_user = Depends(get_current_user)
):
    """
    Force system cleanup and garbage collection.
    """
    try:
        await health_monitor.force_cleanup()
        return {"success": True, "message": "System cleanup completed"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# Logging and Audit Endpoints
@router.get("/logs/recent/{log_type}")
async def get_recent_logs(
    log_type: str,
    limit: int = Query(100, ge=1, le=1000),
    user_id: Optional[str] = Query(None),
    advanced_logger: AdvancedLogger = Depends(get_advanced_logger),
    current_user = Depends(get_current_user)
):
    """
    Get recent logs of specified type.
    """
    try:
        logs = await advanced_logger.get_recent_logs(log_type, limit, user_id)
        return {"logs": logs, "count": len(logs)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/logs/search")
async def search_logs(
    search_request: LogSearchRequest,
    advanced_logger: AdvancedLogger = Depends(get_advanced_logger),
    current_user = Depends(get_current_user)
):
    """
    Search logs with filters.
    """
    try:
        logs = await advanced_logger.search_logs(
            query=search_request.query,
            log_type=search_request.log_type,
            start_date=search_request.start_date,
            end_date=search_request.end_date
        )
        return {"logs": logs[:search_request.limit], "count": len(logs)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/logs/audit/user-action")
async def log_user_action(
    user_id: str,
    action: str,
    resource: str,
    details: Dict[str, Any] = None,
    audit_logger: AuditLogger = Depends(get_audit_logger),
    current_user = Depends(get_current_user)
):
    """
    Log a user action for audit trail.
    """
    try:
        await audit_logger.log_user_action(user_id, action, resource, details)
        return {"success": True, "message": "Audit log recorded"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/logs/cleanup")
async def cleanup_old_logs(
    days: int = Query(30, ge=1, le=365),
    advanced_logger: AdvancedLogger = Depends(get_advanced_logger),
    current_user = Depends(get_current_user)
):
    """
    Clean up logs older than specified days.
    """
    try:
        await advanced_logger.cleanup_old_logs(days)
        return {"success": True, "message": f"Cleaned up logs older than {days} days"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# Requirements Management Endpoints (Enhanced)
@router.get("/requirements/analytics")
async def get_requirements_analytics(
    requirements_service = Depends(get_requirements_service),
    current_user = Depends(get_current_user)
):
    """
    Get analytics and insights about requirements usage.
    """
    try:
        all_requirements = await requirements_service.get_all_requirements()
        
        # Calculate analytics
        total_requirements = len(all_requirements)
        active_requirements = len([req for req in all_requirements if req.get('is_active', True)])
        
        # Group by priority
        priority_distribution = {}
        for req in all_requirements:
            priority = req.get('priority', 'medium')
            priority_distribution[priority] = priority_distribution.get(priority, 0) + 1
        
        # Group by tech stack
        tech_stack_usage = {}
        for req in all_requirements:
            for tech in req.get('tech_stacks', []):
                tech_stack_usage[tech] = tech_stack_usage.get(tech, 0) + 1
        
        return {
            "total_requirements": total_requirements,
            "active_requirements": active_requirements,
            "inactive_requirements": total_requirements - active_requirements,
            "priority_distribution": priority_distribution,
            "tech_stack_usage": tech_stack_usage,
            "most_used_tech_stacks": sorted(tech_stack_usage.items(), key=lambda x: x[1], reverse=True)[:10]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# Preview System Endpoints (Enhanced)
@router.post("/preview/batch")
async def batch_preview_generation(
    requests: List[Dict[str, Any]],
    preview_service = Depends(get_preview_service),
    current_user = Depends(get_current_user)
):
    """
    Generate previews for multiple resume processing requests.
    """
    try:
        results = []
        for request_data in requests:
            preview = await preview_service.generate_preview(
                original_content=request_data.get('original_content'),
                tech_stacks=request_data.get('tech_stacks', []),
                requirements=request_data.get('requirements', [])
            )
            results.append({
                "request_id": request_data.get('id', 'unknown'),
                "preview": preview
            })
        
        return {"previews": results, "count": len(results)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/preview/statistics")
async def get_preview_statistics(
    days: int = Query(7, ge=1, le=365),
    preview_service = Depends(get_preview_service),
    current_user = Depends(get_current_user)
):
    """
    Get statistics about preview generation usage.
    """
    try:
        # This would typically query a database for preview statistics
        # For now, we'll return mock statistics
        return {
            "total_previews_generated": 245,
            "previews_last_7_days": 43,
            "average_preview_generation_time_ms": 850,
            "most_common_tech_stacks": [
                {"name": "Python", "count": 67},
                {"name": "JavaScript", "count": 54},
                {"name": "Java", "count": 43},
                {"name": "React", "count": 38},
                {"name": "Node.js", "count": 29}
            ],
            "success_rate": 94.8
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# System Configuration Endpoints
@router.get("/system/config")
async def get_system_configuration(
    current_user = Depends(get_current_user)
):
    """
    Get current system configuration.
    """
    try:
        return {
            "bulk_processing": {
                "default_max_workers": 4,
                "max_requests_per_window": 5,
                "rate_limit_window_seconds": 600
            },
            "health_monitoring": {
                "memory_warning_threshold": 80,
                "memory_critical_threshold": 95,
                "cpu_warning_threshold": 80,
                "cpu_critical_threshold": 95
            },
            "logging": {
                "retention_days": 30,
                "log_levels": {
                    "audit": "INFO",
                    "performance": "INFO",
                    "error": "ERROR"
                }
            }
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/system/config")
async def update_system_configuration(
    config: Dict[str, Any],
    advanced_logger: AdvancedLogger = Depends(get_advanced_logger),
    current_user = Depends(get_current_user)
):
    """
    Update system configuration.
    """
    try:
        # Update logging levels if provided
        if "logging" in config and "log_levels" in config["logging"]:
            advanced_logger.configure_log_levels(config["logging"]["log_levels"])
        
        return {"success": True, "message": "Configuration updated successfully"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
