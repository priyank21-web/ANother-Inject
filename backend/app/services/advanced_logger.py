"""
Advanced logging service with request tracing, audit trails, and structured logging.
"""
import logging
import json
import uuid
from typing import Dict, Any, Optional, List
from datetime import datetime
import traceback
import contextvars
from pathlib import Path

from app.core.redis_client import get_redis

# Context variable for request tracing
request_context = contextvars.ContextVar('request_context')


class StructuredFormatter(logging.Formatter):
    """Custom formatter for structured JSON logging."""
    
    def format(self, record: logging.LogRecord) -> str:
        """Format log record as structured JSON."""
        
        # Get request context if available
        context = {}
        try:
            context = request_context.get({})
        except LookupError:
            pass
        
        log_data = {
            'timestamp': datetime.utcnow().isoformat() + 'Z',
            'level': record.levelname,
            'logger': record.name,
            'message': record.getMessage(),
            'module': record.module,
            'function': record.funcName,
            'line': record.lineno,
            'thread': record.thread,
            'thread_name': record.threadName,
            'process': record.process,
            **context
        }
        
        # Add exception information if present
        if record.exc_info:
            log_data['exception'] = {
                'type': record.exc_info[0].__name__,
                'message': str(record.exc_info[1]),
                'traceback': traceback.format_exception(*record.exc_info)
            }
        
        # Add extra fields
        for key, value in record.__dict__.items():
            if key not in ['name', 'msg', 'args', 'levelname', 'levelno', 'pathname', 
                          'filename', 'module', 'exc_info', 'exc_text', 'stack_info',
                          'lineno', 'funcName', 'created', 'msecs', 'relativeCreated',
                          'thread', 'threadName', 'processName', 'process', 'message',
                          'getMessage']:
                log_data[key] = value
        
        return json.dumps(log_data, default=str)


class AuditLogger:
    """Audit logger for tracking important system events."""
    
    def __init__(self):
        self.logger = logging.getLogger('audit')
        
        # Create audit log handler if it doesn't exist
        if not self.logger.handlers:
            handler = logging.FileHandler('logs/audit.log')
            handler.setFormatter(StructuredFormatter())
            self.logger.addHandler(handler)
            self.logger.setLevel(logging.INFO)
    
    async def log_user_action(
        self,
        user_id: str,
        action: str,
        resource: str,
        details: Dict[str, Any] = None,
        success: bool = True
    ):
        """Log user actions for audit trail."""
        
        audit_data = {
            'event_type': 'user_action',
            'user_id': user_id,
            'action': action,
            'resource': resource,
            'success': success,
            'timestamp': datetime.utcnow().isoformat(),
            'details': details or {}
        }
        
        # Try to get request context
        try:
            context = request_context.get({})
            audit_data.update({
                'request_id': context.get('request_id'),
                'ip_address': context.get('ip_address'),
                'user_agent': context.get('user_agent')
            })
        except LookupError:
            pass
        
        self.logger.info("User action", extra={'audit_data': audit_data})
        
        # Store in Redis for real-time monitoring
        try:
            redis = await get_redis()
            await redis.lpush(f"audit:user:{user_id}", json.dumps(audit_data))
            await redis.expire(f"audit:user:{user_id}", 86400 * 30)  # Keep for 30 days
        except Exception as e:
            logging.error(f"Failed to store audit log in Redis: {str(e)}")
    
    async def log_system_event(
        self,
        event_type: str,
        component: str,
        message: str,
        severity: str = "info",
        details: Dict[str, Any] = None
    ):
        """Log system events."""
        
        system_data = {
            'event_type': 'system_event',
            'component': component,
            'severity': severity,
            'message': message,
            'timestamp': datetime.utcnow().isoformat(),
            'details': details or {}
        }
        
        level = getattr(logging, severity.upper(), logging.INFO)
        self.logger.log(level, f"System event: {message}", extra={'system_data': system_data})
    
    async def log_security_event(
        self,
        event_type: str,
        user_id: Optional[str],
        ip_address: Optional[str],
        details: Dict[str, Any] = None,
        severity: str = "warning"
    ):
        """Log security-related events."""
        
        security_data = {
            'event_type': 'security_event',
            'security_event_type': event_type,
            'user_id': user_id,
            'ip_address': ip_address,
            'severity': severity,
            'timestamp': datetime.utcnow().isoformat(),
            'details': details or {}
        }
        
        level = getattr(logging, severity.upper(), logging.WARNING)
        self.logger.log(level, f"Security event: {event_type}", extra={'security_data': security_data})


class RequestTracer:
    """Request tracing and correlation service."""
    
    def __init__(self):
        self.logger = logging.getLogger('tracer')
    
    def start_trace(
        self,
        request_id: Optional[str] = None,
        user_id: Optional[str] = None,
        ip_address: Optional[str] = None,
        user_agent: Optional[str] = None,
        endpoint: Optional[str] = None
    ) -> str:
        """Start a new request trace."""
        
        if not request_id:
            request_id = str(uuid.uuid4())
        
        context = {
            'request_id': request_id,
            'user_id': user_id,
            'ip_address': ip_address,
            'user_agent': user_agent,
            'endpoint': endpoint,
            'start_time': datetime.utcnow().isoformat()
        }
        
        request_context.set(context)
        
        self.logger.info(
            f"Request started: {endpoint}",
            extra={
                'request_id': request_id,
                'event_type': 'request_start',
                'endpoint': endpoint
            }
        )
        
        return request_id
    
    def add_context(self, **kwargs):
        """Add additional context to the current request."""
        try:
            current_context = request_context.get({})
            current_context.update(kwargs)
            request_context.set(current_context)
        except LookupError:
            # No context set, create one
            request_context.set(kwargs)
    
    def log_step(self, step: str, details: Dict[str, Any] = None):
        """Log a step in the current request."""
        try:
            context = request_context.get({})
            request_id = context.get('request_id', 'unknown')
            
            self.logger.info(
                f"Request step: {step}",
                extra={
                    'request_id': request_id,
                    'event_type': 'request_step',
                    'step': step,
                    'step_details': details or {}
                }
            )
        except LookupError:
            self.logger.warning(f"Request step logged without context: {step}")
    
    def end_trace(self, status_code: int, response_time_ms: float, error: Optional[str] = None):
        """End the current request trace."""
        try:
            context = request_context.get({})
            request_id = context.get('request_id', 'unknown')
            
            self.logger.info(
                f"Request completed: {status_code}",
                extra={
                    'request_id': request_id,
                    'event_type': 'request_end',
                    'status_code': status_code,
                    'response_time_ms': response_time_ms,
                    'error': error
                }
            )
        except LookupError:
            self.logger.warning("Request ended without context")


class AdvancedLogger:
    """Advanced logging service with multiple specialized loggers."""
    
    def __init__(self):
        self.audit_logger = AuditLogger()
        self.request_tracer = RequestTracer()
        self.performance_logger = logging.getLogger('performance')
        self.error_logger = logging.getLogger('error')
        
        self._setup_loggers()
    
    def _setup_loggers(self):
        """Set up various specialized loggers."""
        
        # Ensure logs directory exists
        Path('logs').mkdir(exist_ok=True)
        
        # Performance logger
        if not self.performance_logger.handlers:
            handler = logging.FileHandler('logs/performance.log')
            handler.setFormatter(StructuredFormatter())
            self.performance_logger.addHandler(handler)
            self.performance_logger.setLevel(logging.INFO)
        
        # Error logger
        if not self.error_logger.handlers:
            handler = logging.FileHandler('logs/errors.log')
            handler.setFormatter(StructuredFormatter())
            self.error_logger.addHandler(handler)
            self.error_logger.setLevel(logging.ERROR)
    
    async def log_performance(
        self,
        operation: str,
        duration_ms: float,
        details: Dict[str, Any] = None
    ):
        """Log performance metrics."""
        
        perf_data = {
            'operation': operation,
            'duration_ms': duration_ms,
            'timestamp': datetime.utcnow().isoformat(),
            'details': details or {}
        }
        
        # Add request context if available
        try:
            context = request_context.get({})
            perf_data['request_id'] = context.get('request_id')
        except LookupError:
            pass
        
        self.performance_logger.info(
            f"Performance: {operation} took {duration_ms}ms",
            extra={'performance_data': perf_data}
        )
    
    async def log_error(
        self,
        error: Exception,
        context: Dict[str, Any] = None,
        severity: str = "error"
    ):
        """Log errors with full context."""
        
        error_data = {
            'error_type': type(error).__name__,
            'error_message': str(error),
            'timestamp': datetime.utcnow().isoformat(),
            'context': context or {},
            'traceback': traceback.format_exc()
        }
        
        # Add request context if available
        try:
            req_context = request_context.get({})
            error_data.update(req_context)
        except LookupError:
            pass
        
        level = getattr(logging, severity.upper(), logging.ERROR)
        self.error_logger.log(
            level,
            f"Error occurred: {str(error)}",
            extra={'error_data': error_data}
        )
    
    async def get_recent_logs(
        self,
        log_type: str = "audit",
        limit: int = 100,
        user_id: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """Get recent logs from Redis cache."""
        
        try:
            redis = await get_redis()
            
            if log_type == "audit" and user_id:
                logs = await redis.lrange(f"audit:user:{user_id}", 0, limit - 1)
            else:
                logs = await redis.lrange(f"logs:{log_type}", 0, limit - 1)
            
            return [json.loads(log) for log in logs]
        
        except Exception as e:
            logging.error(f"Failed to retrieve recent logs: {str(e)}")
            return []
    
    async def search_logs(
        self,
        query: str,
        log_type: str = "audit",
        start_date: Optional[datetime] = None,
        end_date: Optional[datetime] = None
    ) -> List[Dict[str, Any]]:
        """Search logs (placeholder - would need proper log search implementation)."""
        
        # This is a basic implementation - in production you'd want to use
        # a proper log search solution like Elasticsearch
        
        recent_logs = await self.get_recent_logs(log_type, 1000)
        
        filtered_logs = []
        for log_entry in recent_logs:
            # Simple text search in log data
            if query.lower() in json.dumps(log_entry).lower():
                if start_date and end_date:
                    log_time = datetime.fromisoformat(log_entry.get('timestamp', '').replace('Z', ''))
                    if not (start_date <= log_time <= end_date):
                        continue
                
                filtered_logs.append(log_entry)
        
        return filtered_logs
    
    def configure_log_levels(self, config: Dict[str, str]):
        """Configure log levels for different loggers."""
        
        for logger_name, level in config.items():
            logger = logging.getLogger(logger_name)
            logger.setLevel(getattr(logging, level.upper(), logging.INFO))
    
    async def cleanup_old_logs(self, days: int = 30):
        """Clean up old log files and Redis entries."""
        
        try:
            redis = await get_redis()
            
            # Clean up Redis audit logs older than specified days
            cutoff_time = datetime.utcnow() - timedelta(days=days)
            
            # This is a simplified cleanup - in production you'd want more sophisticated cleanup
            keys = await redis.keys("audit:user:*")
            for key in keys:
                await redis.expire(key, 86400 * days)  # Set expiration
            
            logging.info(f"Log cleanup completed for {len(keys)} audit keys")
            
        except Exception as e:
            logging.error(f"Log cleanup failed: {str(e)}")


# Singleton instances
_advanced_logger = None
_audit_logger = None
_request_tracer = None


def get_advanced_logger() -> AdvancedLogger:
    """Get or create the advanced logger instance."""
    global _advanced_logger
    if _advanced_logger is None:
        _advanced_logger = AdvancedLogger()
    return _advanced_logger


def get_audit_logger() -> AuditLogger:
    """Get or create the audit logger instance."""
    global _audit_logger
    if _audit_logger is None:
        _audit_logger = AuditLogger()
    return _audit_logger


def get_request_tracer() -> RequestTracer:
    """Get or create the request tracer instance."""
    global _request_tracer
    if _request_tracer is None:
        _request_tracer = RequestTracer()
    return _request_tracer
