"""
Enhanced bulk processing service with advanced controls and monitoring.
"""
import asyncio
import logging
from typing import Dict, Any, List, Optional, Callable
from datetime import datetime
import time

from app.services.resume_processor import ResumeProcessorService
from app.services.email_service import EmailService
from app.services.websocket_manager import get_websocket_manager
from app.services.health_monitor import get_health_monitor
from app.core.redis_client import get_redis

logger = logging.getLogger(__name__)


class BulkProcessingConfig:
    """Configuration for bulk processing operations."""
    
    def __init__(self):
        self.max_workers = 4
        self.show_progress = True
        self.performance_stats = True
        self.bulk_email_mode = "send_parallel"  # "send_parallel", "send_sequential", "no_email"
        self.enable_rate_limiting = True
        self.max_requests_per_window = 5
        self.rate_limit_window_seconds = 600  # 10 minutes
        self.auto_cleanup = True
        self.memory_threshold = 85  # Percentage


class EnhancedBulkProcessor:
    """Enhanced bulk processing service with advanced controls."""
    
    def __init__(self):
        self.resume_processor = ResumeProcessorService()
        self.email_service = EmailService()
        self.health_monitor = get_health_monitor()
        
    async def validate_files_readiness(
        self, 
        files_data: List[Dict[str, Any]]
    ) -> Dict[str, Any]:
        """
        Validate which files are ready for processing and which have missing data.
        
        Args:
            files_data: List of file data dictionaries
            
        Returns:
            Dictionary with ready_files and missing_data_files lists
        """
        ready_files = []
        missing_data_files = []
        validation_results = []
        
        for file_data in files_data:
            filename = file_data.get('filename', 'unknown')
            validation_result = {
                'filename': filename,
                'ready': True,
                'issues': []
            }
            
            # Check if file has content
            if not file_data.get('file_content'):
                validation_result['ready'] = False
                validation_result['issues'].append('Missing file content')
            
            # Check if tech stack data is provided
            if not file_data.get('tech_stacks'):
                validation_result['ready'] = False
                validation_result['issues'].append('Missing tech stack configuration')
            
            # Check if email configuration is present (if email sending is enabled)
            email_config = file_data.get('email_config', {})
            if not email_config.get('to_email'):
                validation_result['ready'] = False
                validation_result['issues'].append('Missing recipient email address')
            
            # Validate email format if present
            if email_config.get('to_email') and '@' not in email_config['to_email']:
                validation_result['ready'] = False
                validation_result['issues'].append('Invalid email format')
            
            validation_results.append(validation_result)
            
            if validation_result['ready']:
                ready_files.append(filename)
            else:
                missing_data_files.append(filename)
        
        return {
            'ready_files': ready_files,
            'missing_data_files': missing_data_files,
            'validation_results': validation_results,
            'total_files': len(files_data),
            'ready_count': len(ready_files),
            'missing_count': len(missing_data_files)
        }
    
    async def process_bulk_with_config(
        self,
        files_data: List[Dict[str, Any]],
        config: BulkProcessingConfig,
        user_id: str,
        progress_callback: Optional[Callable] = None
    ) -> Dict[str, Any]:
        """
        Process multiple resumes with advanced configuration options.
        
        Args:
            files_data: List of file data dictionaries
            config: Bulk processing configuration
            user_id: User ID for tracking and notifications
            progress_callback: Optional progress callback
            
        Returns:
            Comprehensive processing results
        """
        start_time = time.time()
        processing_id = f"bulk_{user_id}_{int(start_time)}"
        
        try:
            # Rate limiting check
            if config.enable_rate_limiting:
                if await self._check_rate_limit(user_id, config):
                    raise Exception("Rate limit exceeded. Please wait before starting another bulk operation.")
            
            # Validate file readiness
            validation_result = await self.validate_files_readiness(files_data)
            if validation_result['ready_count'] == 0:
                return {
                    'success': False,
                    'error': 'No files are ready for processing',
                    'validation_result': validation_result
                }
            
            # Filter to ready files only
            ready_files_data = [
                f for f in files_data 
                if f.get('filename') in validation_result['ready_files']
            ]
            
            # Initialize progress tracking
            websocket_manager = get_websocket_manager()
            if websocket_manager:
                await websocket_manager.send_personal_message({
                    'type': 'bulk_processing_started',
                    'processing_id': processing_id,
                    'total_files': len(ready_files_data),
                    'config': {
                        'max_workers': config.max_workers,
                        'show_progress': config.show_progress,
                        'email_mode': config.bulk_email_mode
                    }
                }, user_id)
            
            # Process resumes with specified worker count
            processing_results = await self._process_resumes_parallel(
                ready_files_data,
                config,
                user_id,
                processing_id,
                progress_callback
            )
            
            # Handle email sending based on configuration
            email_results = []
            if config.bulk_email_mode != "no_email" and processing_results['successful']:
                email_results = await self._handle_bulk_emails(
                    processing_results['successful'],
                    config,
                    user_id,
                    processing_id
                )
            
            # Performance cleanup if enabled
            if config.auto_cleanup:
                await self._perform_cleanup()
            
            total_time = time.time() - start_time
            
            # Compile comprehensive results
            results = {
                'success': True,
                'processing_id': processing_id,
                'total_time_seconds': total_time,
                'validation_result': validation_result,
                'processing_results': processing_results,
                'email_results': email_results,
                'performance_stats': await self._generate_performance_stats(
                    total_time, len(ready_files_data), config
                ) if config.performance_stats else None,
                'config_used': {
                    'max_workers': config.max_workers,
                    'bulk_email_mode': config.bulk_email_mode,
                    'show_progress': config.show_progress,
                    'auto_cleanup': config.auto_cleanup
                }
            }
            
            # Record successful operation
            self.health_monitor.record_request(total_time * 1000)
            
            # Final notification
            if websocket_manager:
                await websocket_manager.send_personal_message({
                    'type': 'bulk_processing_completed',
                    'processing_id': processing_id,
                    'results_summary': {
                        'total_processed': len(processing_results['successful']),
                        'total_failed': len(processing_results['failed']),
                        'emails_sent': len([r for r in email_results if r.get('success')]),
                        'total_time': total_time
                    }
                }, user_id)
            
            return results
            
        except Exception as e:
            logger.error(f"Enhanced bulk processing failed: {str(e)}")
            self.health_monitor.record_error()
            
            # Error notification
            if websocket_manager:
                await websocket_manager.send_personal_message({
                    'type': 'bulk_processing_failed',
                    'processing_id': processing_id,
                    'error': str(e)
                }, user_id)
            
            return {
                'success': False,
                'error': str(e),
                'processing_id': processing_id,
                'total_time_seconds': time.time() - start_time
            }
    
    async def _process_resumes_parallel(
        self,
        files_data: List[Dict[str, Any]],
        config: BulkProcessingConfig,
        user_id: str,
        processing_id: str,
        progress_callback: Optional[Callable]
    ) -> Dict[str, Any]:
        """Process resumes in parallel with progress tracking."""
        
        successful = []
        failed = []
        
        # Create semaphore to limit concurrent processing
        semaphore = asyncio.Semaphore(config.max_workers)
        websocket_manager = get_websocket_manager()
        
        async def process_single_file(file_data: Dict[str, Any], index: int):
            async with semaphore:
                try:
                    # Progress update
                    if config.show_progress and websocket_manager:
                        await websocket_manager.send_personal_message({
                            'type': 'bulk_progress_update',
                            'processing_id': processing_id,
                            'current_file': file_data.get('filename'),
                            'completed': len(successful) + len(failed),
                            'total': len(files_data),
                            'progress_percent': ((len(successful) + len(failed)) / len(files_data)) * 100
                        }, user_id)
                    
                    # Process resume
                    result = await self.resume_processor.process_resume_async(
                        file_data['file_content'],
                        file_data['tech_stacks']
                    )
                    
                    if result.get('success'):
                        successful.append({
                            'filename': file_data.get('filename'),
                            'result': result,
                            'email_config': file_data.get('email_config', {})
                        })
                    else:
                        failed.append({
                            'filename': file_data.get('filename'),
                            'error': result.get('error', 'Processing failed')
                        })
                    
                    # Progress callback
                    if progress_callback:
                        progress_callback(f"Processed {file_data.get('filename')}")
                    
                except Exception as e:
                    logger.error(f"Failed to process {file_data.get('filename')}: {str(e)}")
                    failed.append({
                        'filename': file_data.get('filename'),
                        'error': str(e)
                    })
        
        # Execute all processing tasks
        await asyncio.gather(*[
            process_single_file(file_data, i) 
            for i, file_data in enumerate(files_data)
        ])
        
        return {
            'successful': successful,
            'failed': failed,
            'total_processed': len(successful) + len(failed),
            'success_rate': len(successful) / len(files_data) * 100 if files_data else 0
        }
    
    async def _handle_bulk_emails(
        self,
        successful_resumes: List[Dict[str, Any]],
        config: BulkProcessingConfig,
        user_id: str,
        processing_id: str
    ) -> List[Dict[str, Any]]:
        """Handle bulk email sending based on configuration."""
        
        email_results = []
        websocket_manager = get_websocket_manager()
        
        if not successful_resumes:
            return email_results
        
        try:
            if config.bulk_email_mode == "send_parallel":
                # Send emails in parallel
                email_tasks = []
                for resume_data in successful_resumes:
                    email_config = resume_data.get('email_config', {})
                    if email_config.get('to_email'):
                        task = self.email_service.send_resume_email_async(
                            email_config['to_email'],
                            email_config.get('subject', 'Your Customized Resume'),
                            email_config.get('body', 'Please find your customized resume attached.'),
                            resume_data['result']['processed_content'],
                            resume_data['filename']
                        )
                        email_tasks.append(task)
                
                # Execute all email tasks
                email_results = await asyncio.gather(*email_tasks, return_exceptions=True)
                
                # Process results
                processed_email_results = []
                for i, result in enumerate(email_results):
                    if isinstance(result, Exception):
                        processed_email_results.append({
                            'success': False,
                            'error': str(result),
                            'filename': successful_resumes[i]['filename']
                        })
                    else:
                        processed_email_results.append({
                            'success': True,
                            'filename': successful_resumes[i]['filename'],
                            'result': result
                        })
                
                email_results = processed_email_results
                
            elif config.bulk_email_mode == "send_sequential":
                # Send emails one by one
                for resume_data in successful_resumes:
                    email_config = resume_data.get('email_config', {})
                    if email_config.get('to_email'):
                        try:
                            result = await self.email_service.send_resume_email_async(
                                email_config['to_email'],
                                email_config.get('subject', 'Your Customized Resume'),
                                email_config.get('body', 'Please find your customized resume attached.'),
                                resume_data['result']['processed_content'],
                                resume_data['filename']
                            )
                            email_results.append({
                                'success': True,
                                'filename': resume_data['filename'],
                                'result': result
                            })
                        except Exception as e:
                            email_results.append({
                                'success': False,
                                'error': str(e),
                                'filename': resume_data['filename']
                            })
                        
                        # Progress update for sequential sending
                        if websocket_manager:
                            await websocket_manager.send_personal_message({
                                'type': 'bulk_email_progress',
                                'processing_id': processing_id,
                                'emails_sent': len(email_results),
                                'total_emails': len(successful_resumes)
                            }, user_id)
            
            return email_results
            
        except Exception as e:
            logger.error(f"Bulk email sending failed: {str(e)}")
            return [{
                'success': False,
                'error': f'Bulk email operation failed: {str(e)}',
                'filename': 'all'
            }]
    
    async def _check_rate_limit(self, user_id: str, config: BulkProcessingConfig) -> bool:
        """Check if user has exceeded rate limits."""
        try:
            redis = await get_redis()
            key = f"rate_limit:bulk:{user_id}"
            
            # Get current count
            current_count = await redis.get(key)
            if current_count is None:
                current_count = 0
            else:
                current_count = int(current_count)
            
            # Check if limit exceeded
            if current_count >= config.max_requests_per_window:
                return True
            
            # Increment counter
            await redis.incr(key)
            await redis.expire(key, config.rate_limit_window_seconds)
            
            return False
            
        except Exception as e:
            logger.error(f"Rate limit check failed: {str(e)}")
            return False  # Don't block on rate limit failures
    
    async def _perform_cleanup(self):
        """Perform automatic cleanup operations."""
        try:
            await self.health_monitor.force_cleanup()
        except Exception as e:
            logger.error(f"Auto cleanup failed: {str(e)}")
    
    async def _generate_performance_stats(
        self,
        total_time: float,
        files_count: int,
        config: BulkProcessingConfig
    ) -> Dict[str, Any]:
        """Generate detailed performance statistics."""
        
        # Get system health
        health_status = await self.health_monitor.get_system_health()
        
        return {
            'total_processing_time_seconds': total_time,
            'files_processed': files_count,
            'average_time_per_file': total_time / max(files_count, 1),
            'workers_used': config.max_workers,
            'estimated_sequential_time': total_time * config.max_workers,
            'time_saved_seconds': (total_time * config.max_workers) - total_time,
            'efficiency_improvement': f"{((config.max_workers - 1) / config.max_workers) * 100:.1f}%",
            'memory_usage': health_status.get('checks', [{}])[0].get('details', {}).get('percent_used', 0),
            'cpu_usage_during_processing': health_status.get('checks', [{}])[1].get('details', {}).get('cpu_percent', 0),
            'throughput_files_per_minute': (files_count / total_time) * 60 if total_time > 0 else 0
        }


# Singleton instance
_enhanced_bulk_processor = None


def get_enhanced_bulk_processor() -> EnhancedBulkProcessor:
    """Get or create the enhanced bulk processor instance."""
    global _enhanced_bulk_processor
    if _enhanced_bulk_processor is None:
        _enhanced_bulk_processor = EnhancedBulkProcessor()
    return _enhanced_bulk_processor
