"""
Celery tasks for bulk resume processing
"""
import asyncio
import logging
from typing import Dict, List, Any
from datetime import datetime
from concurrent.futures import ThreadPoolExecutor

from app.celery_app import celery_app
from app.core.database import get_db_session
from app.core.redis_client import get_redis
from app.services.websocket_manager import get_websocket_manager
from app.models.job import ProcessingJob
from app.tasks.resume_tasks import process_resume
from app.tasks.email_tasks import send_bulk_emails

logger = logging.getLogger(__name__)

@celery_app.task(bind=True)
def process_bulk(self, bulk_job_id: str, job_configs: List[Dict[str, Any]], user_id: str, send_emails: bool = False):
    """
    Process multiple resumes in parallel with optional email sending
    """
    try:
        return asyncio.run(_process_bulk_async(self, bulk_job_id, job_configs, user_id, send_emails))
    except Exception as e:
        logger.error(f"Bulk processing failed for {bulk_job_id}: {str(e)}")
        raise

async def _process_bulk_async(task, bulk_job_id: str, job_configs: List[Dict[str, Any]], user_id: str, send_emails: bool):
    """Async implementation of bulk processing"""
    
    websocket_manager = get_websocket_manager()
    total_jobs = len(job_configs)
    completed_jobs = []
    failed_jobs = []
    
    try:
        # Notify start
        await _notify_user(websocket_manager, user_id, {
            "type": "bulk_processing_started",
            "bulk_job_id": bulk_job_id,
            "total_jobs": total_jobs,
            "message": f"Starting bulk processing of {total_jobs} resumes"
        })
        
        # Process jobs in parallel with limited concurrency
        semaphore = asyncio.Semaphore(5)  # Limit to 5 concurrent jobs
        
        async def process_single_job(job_config, index):
            async with semaphore:
                try:
                    # Update progress
                    progress = int((index / total_jobs) * 90)  # Reserve 10% for final steps
                    task.update_state(
                        state='PROGRESS',
                        meta={
                            'progress': progress,
                            'step': f'Processing resume {index + 1} of {total_jobs}',
                            'current_resume': job_config.get('filename', 'Unknown')
                        }
                    )
                    
                    # Queue individual resume processing task
                    result = await asyncio.get_event_loop().run_in_executor(
                        None,
                        lambda: process_resume.delay(
                            job_config['job_id'],
                            job_config['resume_id'],
                            job_config['tech_stacks'],
                            user_id
                        ).get(timeout=1800)  # 30 minute timeout
                    )
                    
                    completed_jobs.append({
                        "job_id": job_config['job_id'],
                        "resume_id": job_config['resume_id'],
                        "filename": job_config.get('filename'),
                        "status": "completed",
                        "result": result
                    })
                    
                    await _notify_user(websocket_manager, user_id, {
                        "type": "bulk_job_completed",
                        "bulk_job_id": bulk_job_id,
                        "job_id": job_config['job_id'],
                        "completed": len(completed_jobs),
                        "total": total_jobs,
                        "filename": job_config.get('filename')
                    })
                    
                except Exception as e:
                    logger.error(f"Individual job processing failed {job_config['job_id']}: {str(e)}")
                    failed_jobs.append({
                        "job_id": job_config['job_id'],
                        "resume_id": job_config['resume_id'],
                        "filename": job_config.get('filename'),
                        "error": str(e)
                    })
                    
                    await _notify_user(websocket_manager, user_id, {
                        "type": "bulk_job_failed",
                        "bulk_job_id": bulk_job_id,
                        "job_id": job_config['job_id'],
                        "error": str(e),
                        "filename": job_config.get('filename')
                    })
        
        # Execute all jobs
        await asyncio.gather(*[
            process_single_job(job_config, i) 
            for i, job_config in enumerate(job_configs)
        ])
        
        # Calculate success rate
        success_rate = len(completed_jobs) / total_jobs * 100
        
        # Step 2: Send bulk emails if requested
        email_results = None
        if send_emails and completed_jobs:
            task.update_state(
                state='PROGRESS',
                meta={'progress': 95, 'step': 'Sending bulk emails'}
            )
            
            try:
                # Prepare email configurations
                email_configs = []
                job_ids = []
                
                for job_config in job_configs:
                    if any(cj['job_id'] == job_config['job_id'] for cj in completed_jobs):
                        job_ids.append(job_config['job_id'])
                        email_configs.append(job_config.get('email_config', {
                            'to_email': job_config.get('email', ''),
                            'subject': 'Your Customized Resume',
                            'body': 'Please find your customized resume attached.'
                        }))
                
                if job_ids and email_configs:
                    email_results = await asyncio.get_event_loop().run_in_executor(
                        None,
                        lambda: send_bulk_emails.delay(job_ids, email_configs, user_id).get(timeout=1800)
                    )
                    
            except Exception as e:
                logger.error(f"Bulk email sending failed: {str(e)}")
                email_results = {"error": str(e)}
        
        # Final completion
        task.update_state(
            state='SUCCESS',
            meta={'progress': 100, 'step': 'Bulk processing completed'}
        )
        
        await _notify_user(websocket_manager, user_id, {
            "type": "bulk_processing_completed",
            "bulk_job_id": bulk_job_id,
            "total_jobs": total_jobs,
            "completed_jobs": len(completed_jobs),
            "failed_jobs": len(failed_jobs),
            "success_rate": success_rate,
            "emails_sent": bool(send_emails and email_results and not email_results.get('error')),
            "email_results": email_results
        })
        
        # Store bulk job summary
        redis = await get_redis()
        summary = {
            "bulk_job_id": bulk_job_id,
            "user_id": user_id,
            "total_jobs": total_jobs,
            "completed_jobs": completed_jobs,
            "failed_jobs": failed_jobs,
            "success_rate": success_rate,
            "email_results": email_results,
            "completed_at": datetime.utcnow().isoformat()
        }
        await redis.setex(f"bulk_summary:{bulk_job_id}", 86400, summary)  # 24 hours
        
        logger.info(f"Bulk processing completed: {len(completed_jobs)} success, {len(failed_jobs)} failed")
        return summary
        
    except Exception as e:
        logger.error(f"Bulk processing error: {str(e)}")
        await _notify_user(websocket_manager, user_id, {
            "type": "bulk_processing_failed",
            "bulk_job_id": bulk_job_id,
            "error": str(e)
        })
        raise

@celery_app.task(bind=True)
def process_bulk_with_queue(self, bulk_job_id: str, job_configs: List[Dict[str, Any]], user_id: str):
    """
    Process bulk jobs by queuing them instead of processing directly
    Better for very large bulk operations
    """
    try:
        return asyncio.run(_process_bulk_with_queue_async(self, bulk_job_id, job_configs, user_id))
    except Exception as e:
        logger.error(f"Bulk queue processing failed for {bulk_job_id}: {str(e)}")
        raise

async def _process_bulk_with_queue_async(task, bulk_job_id: str, job_configs: List[Dict[str, Any]], user_id: str):
    """Queue individual jobs for bulk processing"""
    
    websocket_manager = get_websocket_manager()
    total_jobs = len(job_configs)
    queued_jobs = []
    
    try:
        await _notify_user(websocket_manager, user_id, {
            "type": "bulk_queueing_started",
            "bulk_job_id": bulk_job_id,
            "total_jobs": total_jobs,
            "message": f"Queueing {total_jobs} jobs for processing"
        })
        
        # Queue all jobs
        for i, job_config in enumerate(job_configs):
            try:
                # Queue resume processing task
                celery_task = process_resume.delay(
                    job_config['job_id'],
                    job_config['resume_id'],
                    job_config['tech_stacks'],
                    user_id
                )
                
                queued_jobs.append({
                    "job_id": job_config['job_id'],
                    "resume_id": job_config['resume_id'],
                    "celery_task_id": celery_task.id,
                    "filename": job_config.get('filename'),
                    "status": "queued"
                })
                
                progress = int(((i + 1) / total_jobs) * 100)
                task.update_state(
                    state='PROGRESS',
                    meta={
                        'progress': progress,
                        'step': f'Queued {i + 1} of {total_jobs} jobs'
                    }
                )
                
            except Exception as e:
                logger.error(f"Failed to queue job {job_config['job_id']}: {str(e)}")
                queued_jobs.append({
                    "job_id": job_config['job_id'],
                    "resume_id": job_config['resume_id'],
                    "filename": job_config.get('filename'),
                    "status": "failed_to_queue",
                    "error": str(e)
                })
        
        # Store bulk job tracking info
        redis = await get_redis()
        bulk_info = {
            "bulk_job_id": bulk_job_id,
            "user_id": user_id,
            "total_jobs": total_jobs,
            "queued_jobs": queued_jobs,
            "status": "queued",
            "created_at": datetime.utcnow().isoformat()
        }
        await redis.setex(f"bulk_info:{bulk_job_id}", 86400, bulk_info)  # 24 hours
        
        await _notify_user(websocket_manager, user_id, {
            "type": "bulk_queueing_completed",
            "bulk_job_id": bulk_job_id,
            "total_jobs": total_jobs,
            "queued_jobs": len([j for j in queued_jobs if j['status'] == 'queued']),
            "failed_to_queue": len([j for j in queued_jobs if j['status'] == 'failed_to_queue'])
        })
        
        logger.info(f"Bulk queueing completed: {len(queued_jobs)} jobs queued")
        return bulk_info
        
    except Exception as e:
        logger.error(f"Bulk queueing error: {str(e)}")
        raise

@celery_app.task(bind=True)
def monitor_bulk_progress(self, bulk_job_id: str, user_id: str):
    """
    Monitor progress of a bulk job and send updates
    """
    try:
        return asyncio.run(_monitor_bulk_progress_async(self, bulk_job_id, user_id))
    except Exception as e:
        logger.error(f"Bulk monitoring failed for {bulk_job_id}: {str(e)}")
        raise

async def _monitor_bulk_progress_async(task, bulk_job_id: str, user_id: str):
    """Monitor bulk job progress and send periodic updates"""
    
    websocket_manager = get_websocket_manager()
    redis = await get_redis()
    
    try:
        # Get bulk job info
        bulk_info = await redis.get(f"bulk_info:{bulk_job_id}")
        if not bulk_info:
            raise Exception("Bulk job info not found")
        
        queued_jobs = bulk_info['queued_jobs']
        total_jobs = len(queued_jobs)
        
        # Monitor progress
        while True:
            completed = 0
            failed = 0
            processing = 0
            
            for job_info in queued_jobs:
                if job_info['status'] == 'failed_to_queue':
                    failed += 1
                    continue
                    
                # Check job status
                job_id = job_info['job_id']
                async with get_db_session() as db:
                    job = await ProcessingJob.get_by_id(db, job_id)
                    if job:
                        if job.status == 'completed':
                            completed += 1
                        elif job.status == 'failed':
                            failed += 1
                        elif job.status == 'processing':
                            processing += 1
            
            # Send progress update
            progress = int((completed + failed) / total_jobs * 100)
            await _notify_user(websocket_manager, user_id, {
                "type": "bulk_progress_update",
                "bulk_job_id": bulk_job_id,
                "progress": progress,
                "completed": completed,
                "failed": failed,
                "processing": processing,
                "queued": total_jobs - completed - failed - processing
            })
            
            # Check if all jobs are done
            if completed + failed >= total_jobs:
                break
                
            # Wait before next check
            await asyncio.sleep(10)  # Check every 10 seconds
        
        # Final update
        success_rate = completed / total_jobs * 100 if total_jobs > 0 else 0
        await _notify_user(websocket_manager, user_id, {
            "type": "bulk_monitoring_completed",
            "bulk_job_id": bulk_job_id,
            "total_jobs": total_jobs,
            "completed": completed,
            "failed": failed,
            "success_rate": success_rate
        })
        
        logger.info(f"Bulk monitoring completed for {bulk_job_id}")
        return {
            "bulk_job_id": bulk_job_id,
            "total_jobs": total_jobs,
            "completed": completed,
            "failed": failed,
            "success_rate": success_rate
        }
        
    except Exception as e:
        logger.error(f"Bulk monitoring error: {str(e)}")
        raise

# Helper functions
async def _notify_user(websocket_manager, user_id: str, message: Dict[str, Any]):
    """Send WebSocket notification to user"""
    try:
        if websocket_manager and websocket_manager.is_user_connected(user_id):
            await websocket_manager.send_personal_message(message, user_id)
    except Exception as e:
        logger.error(f"Failed to notify user {user_id}: {str(e)}")
