"""
Celery tasks for email processing and sending
"""
import asyncio
import logging
from typing import Dict, List, Any
from datetime import datetime

from app.celery_app import celery_app
from app.core.database import get_db_session
from app.core.redis_client import get_redis
from app.services.email_service import EmailService
from app.services.websocket_manager import get_websocket_manager
from app.models.job import ProcessingJob

logger = logging.getLogger(__name__)

@celery_app.task(bind=True)
def send_email(self, job_id: str, email_config: Dict[str, Any], user_id: str):
    """
    Send processed resume via email
    """
    try:
        return asyncio.run(_send_email_async(self, job_id, email_config, user_id))
    except Exception as e:
        logger.error(f"Email sending failed for job {job_id}: {str(e)}")
        raise

async def _send_email_async(task, job_id: str, email_config: Dict[str, Any], user_id: str):
    """Async implementation of email sending"""
    
    email_service = EmailService()
    websocket_manager = get_websocket_manager()
    
    try:
        # Notify start
        task.update_state(state='PROGRESS', meta={'progress': 0, 'step': 'Preparing email'})
        await _notify_user(websocket_manager, user_id, {
            "type": "email_started",
            "job_id": job_id,
            "message": "Preparing to send email"
        })
        
        # Step 1: Get processed resume file
        task.update_state(state='PROGRESS', meta={'progress': 20, 'step': 'Retrieving processed resume'})
        
        redis = await get_redis()
        resume_data = await redis.get(f"processed:{job_id}")
        if not resume_data:
            raise Exception("Processed resume file not found")
        
        # Step 2: Prepare email content
        task.update_state(state='PROGRESS', meta={'progress': 40, 'step': 'Preparing email content'})
        
        # Get job details for filename
        async with get_db_session() as db:
            job = await ProcessingJob.get_by_id(db, job_id)
            if not job:
                raise Exception("Processing job not found")
        
        # Prepare attachment
        filename = f"customized_resume_{job.resume_id}.docx"
        
        # Step 3: Send email
        task.update_state(state='PROGRESS', meta={'progress': 70, 'step': 'Sending email'})
        await _notify_user(websocket_manager, user_id, {
            "type": "email_progress",
            "job_id": job_id,
            "progress": 70,
            "step": "Sending email"
        })
        
        result = await email_service.send_resume_email_async(
            to_email=email_config['to_email'],
            subject=email_config.get('subject', 'Your Customized Resume'),
            body=email_config.get('body', 'Please find your customized resume attached.'),
            resume_data=resume_data,
            filename=filename,
            cc_emails=email_config.get('cc_emails', []),
            bcc_emails=email_config.get('bcc_emails', [])
        )
        
        # Step 4: Complete
        task.update_state(state='SUCCESS', meta={'progress': 100, 'step': 'Email sent successfully'})
        await _notify_user(websocket_manager, user_id, {
            "type": "email_sent",
            "job_id": job_id,
            "message": f"Email sent successfully to {email_config['to_email']}",
            "email_id": result.get('email_id')
        })
        
        logger.info(f"Email sent successfully for job {job_id}")
        return {
            "job_id": job_id,
            "status": "sent",
            "to_email": email_config['to_email'],
            "email_id": result.get('email_id')
        }
        
    except Exception as e:
        logger.error(f"Email sending error for job {job_id}: {str(e)}")
        await _notify_user(websocket_manager, user_id, {
            "type": "email_failed",
            "job_id": job_id,
            "error": str(e)
        })
        raise

@celery_app.task(bind=True)
def send_bulk_emails(self, job_ids: List[str], email_configs: List[Dict[str, Any]], user_id: str):
    """
    Send multiple emails for bulk processing
    """
    try:
        return asyncio.run(_send_bulk_emails_async(self, job_ids, email_configs, user_id))
    except Exception as e:
        logger.error(f"Bulk email sending failed: {str(e)}")
        raise

async def _send_bulk_emails_async(task, job_ids: List[str], email_configs: List[Dict[str, Any]], user_id: str):
    """Async implementation of bulk email sending"""
    
    email_service = EmailService()
    websocket_manager = get_websocket_manager()
    
    total_emails = len(job_ids)
    sent_emails = []
    failed_emails = []
    
    try:
        await _notify_user(websocket_manager, user_id, {
            "type": "bulk_email_started",
            "total_emails": total_emails,
            "message": f"Starting to send {total_emails} emails"
        })
        
        for i, (job_id, email_config) in enumerate(zip(job_ids, email_configs)):
            try:
                progress = int((i / total_emails) * 100)
                task.update_state(
                    state='PROGRESS', 
                    meta={
                        'progress': progress, 
                        'step': f'Sending email {i+1} of {total_emails}',
                        'current_email': email_config['to_email']
                    }
                )
                
                # Send individual email
                result = await _send_single_email(job_id, email_config, email_service)
                sent_emails.append({
                    "job_id": job_id,
                    "to_email": email_config['to_email'],
                    "status": "sent",
                    "email_id": result.get('email_id')
                })
                
                await _notify_user(websocket_manager, user_id, {
                    "type": "bulk_email_progress",
                    "completed": i + 1,
                    "total": total_emails,
                    "current_email": email_config['to_email'],
                    "status": "sent"
                })
                
            except Exception as e:
                logger.error(f"Failed to send email for job {job_id}: {str(e)}")
                failed_emails.append({
                    "job_id": job_id,
                    "to_email": email_config['to_email'],
                    "error": str(e)
                })
                
                await _notify_user(websocket_manager, user_id, {
                    "type": "bulk_email_progress",
                    "completed": i + 1,
                    "total": total_emails,
                    "current_email": email_config['to_email'],
                    "status": "failed",
                    "error": str(e)
                })
        
        # Complete bulk operation
        success_rate = len(sent_emails) / total_emails * 100
        await _notify_user(websocket_manager, user_id, {
            "type": "bulk_email_completed",
            "total_emails": total_emails,
            "sent_emails": len(sent_emails),
            "failed_emails": len(failed_emails),
            "success_rate": success_rate
        })
        
        logger.info(f"Bulk email sending completed: {len(sent_emails)} sent, {len(failed_emails)} failed")
        return {
            "total_emails": total_emails,
            "sent_emails": sent_emails,
            "failed_emails": failed_emails,
            "success_rate": success_rate
        }
        
    except Exception as e:
        logger.error(f"Bulk email sending error: {str(e)}")
        await _notify_user(websocket_manager, user_id, {
            "type": "bulk_email_failed",
            "error": str(e)
        })
        raise

async def _send_single_email(job_id: str, email_config: Dict[str, Any], email_service: EmailService):
    """Send a single email"""
    
    # Get processed resume file
    redis = await get_redis()
    resume_data = await redis.get(f"processed:{job_id}")
    if not resume_data:
        raise Exception(f"Processed resume file not found for job {job_id}")
    
    # Get job details
    async with get_db_session() as db:
        job = await ProcessingJob.get_by_id(db, job_id)
        if not job:
            raise Exception(f"Processing job {job_id} not found")
    
    filename = f"customized_resume_{job.resume_id}.docx"
    
    # Send email
    return await email_service.send_resume_email_async(
        to_email=email_config['to_email'],
        subject=email_config.get('subject', 'Your Customized Resume'),
        body=email_config.get('body', 'Please find your customized resume attached.'),
        resume_data=resume_data,
        filename=filename,
        cc_emails=email_config.get('cc_emails', []),
        bcc_emails=email_config.get('bcc_emails', [])
    )

@celery_app.task(bind=True)
def send_notification_email(self, user_email: str, notification_type: str, data: Dict[str, Any]):
    """
    Send notification emails (status updates, welcome emails, etc.)
    """
    try:
        return asyncio.run(_send_notification_email_async(notification_type, user_email, data))
    except Exception as e:
        logger.error(f"Notification email failed for {user_email}: {str(e)}")
        raise

async def _send_notification_email_async(notification_type: str, user_email: str, data: Dict[str, Any]):
    """Send notification email"""
    
    email_service = EmailService()
    
    # Email templates
    templates = {
        'welcome': {
            'subject': 'Welcome to Resume Customizer!',
            'template': 'welcome_email.html'
        },
        'processing_completed': {
            'subject': 'Your Resume Processing is Complete',
            'template': 'processing_completed.html'
        },
        'bulk_processing_summary': {
            'subject': 'Bulk Processing Summary',
            'template': 'bulk_summary.html'
        },
        'password_reset': {
            'subject': 'Password Reset Request',
            'template': 'password_reset.html'
        }
    }
    
    template_config = templates.get(notification_type)
    if not template_config:
        raise Exception(f"Unknown notification type: {notification_type}")
    
    try:
        result = await email_service.send_template_email_async(
            to_email=user_email,
            subject=template_config['subject'],
            template_name=template_config['template'],
            template_data=data
        )
        
        logger.info(f"Notification email sent to {user_email}: {notification_type}")
        return {
            "user_email": user_email,
            "notification_type": notification_type,
            "status": "sent",
            "email_id": result.get('email_id')
        }
        
    except Exception as e:
        logger.error(f"Failed to send notification email to {user_email}: {str(e)}")
        raise

# Helper functions
async def _notify_user(websocket_manager, user_id: str, message: Dict[str, Any]):
    """Send WebSocket notification to user"""
    try:
        if websocket_manager and websocket_manager.is_user_connected(user_id):
            await websocket_manager.send_personal_message(message, user_id)
    except Exception as e:
        logger.error(f"Failed to notify user {user_id}: {str(e)}")
