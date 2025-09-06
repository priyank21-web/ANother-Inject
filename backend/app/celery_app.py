"""
Celery configuration for background task processing
"""
from celery import Celery
from celery.signals import worker_ready
import asyncio
import logging

from app.core.config import settings

# Create Celery instance
celery_app = Celery(
    "resume_customizer",
    broker=settings.REDIS_URL,
    backend=settings.REDIS_URL,
    include=[
        'app.tasks.resume_tasks',
        'app.tasks.email_tasks',
        'app.tasks.bulk_tasks'
    ]
)

# Celery configuration
celery_app.conf.update(
    task_serializer='json',
    accept_content=['json'],
    result_serializer='json',
    timezone='UTC',
    enable_utc=True,
    task_track_started=True,
    task_time_limit=30 * 60,  # 30 minutes
    task_soft_time_limit=25 * 60,  # 25 minutes
    worker_prefetch_multiplier=1,
    result_expires=3600,  # 1 hour
    worker_max_tasks_per_child=1000,
    worker_disable_rate_limits=False,
    task_acks_late=True,
    task_reject_on_worker_lost=True,
    task_routes={
        'app.tasks.resume_tasks.process_resume': {'queue': 'resume_processing'},
        'app.tasks.email_tasks.send_email': {'queue': 'email_sending'},
        'app.tasks.bulk_tasks.process_bulk': {'queue': 'bulk_processing'},
    },
    task_annotations={
        'app.tasks.resume_tasks.process_resume': {'rate_limit': '10/m'},
        'app.tasks.email_tasks.send_email': {'rate_limit': '50/m'},
        'app.tasks.bulk_tasks.process_bulk': {'rate_limit': '5/m'},
    }
)

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

@worker_ready.connect
def worker_ready_handler(sender, **kwargs):
    """Initialize worker when it's ready"""
    logger.info("✅ Celery worker is ready and waiting for tasks")

# Task retry configuration
class BaseTaskWithRetry(celery_app.Task):
    """Base task class with retry configuration"""
    autoretry_for = (Exception,)
    retry_kwargs = {'max_retries': 3, 'countdown': 60}
    retry_backoff = True
    retry_backoff_max = 700
    retry_jitter = False

# Set base task class
celery_app.Task = BaseTaskWithRetry
