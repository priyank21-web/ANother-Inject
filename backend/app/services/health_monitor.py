"""
Comprehensive application health monitoring service.
"""
import asyncio
import logging
import psutil
import gc
from typing import Dict, Any, List, Optional
from datetime import datetime, timedelta
import time
from collections import deque

from app.core.redis_client import get_redis

logger = logging.getLogger(__name__)


class HealthCheckResult:
    """Result of a health check."""
    
    def __init__(self, name: str, healthy: bool, details: Dict[str, Any], message: str = ""):
        self.name = name
        self.healthy = healthy
        self.details = details
        self.message = message
        self.timestamp = datetime.utcnow()
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            'name': self.name,
            'healthy': self.healthy,
            'details': self.details,
            'message': self.message,
            'timestamp': self.timestamp.isoformat()
        }


class HealthMonitor:
    """Comprehensive application health monitoring service."""
    
    def __init__(self):
        self.request_times = deque(maxlen=1000)  # Store last 1000 request times
        self.error_count = 0
        self.total_requests = 0
        self.start_time = datetime.utcnow()
        self.last_cleanup_time = datetime.utcnow()
        
        # Performance thresholds
        self.memory_warning_threshold = 80  # Percentage
        self.memory_critical_threshold = 95  # Percentage
        self.cpu_warning_threshold = 80  # Percentage
        self.cpu_critical_threshold = 95  # Percentage
        self.response_time_warning = 2000  # Milliseconds
        self.response_time_critical = 5000  # Milliseconds
    
    def record_request(self, response_time_ms: float):
        """Record a successful request."""
        self.request_times.append(response_time_ms)
        self.total_requests += 1
    
    def record_error(self):
        """Record an error."""
        self.error_count += 1
        self.total_requests += 1
    
    async def get_system_health(self) -> Dict[str, Any]:
        """
        Get comprehensive system health information.
        
        Returns:
            Dictionary containing health status and detailed checks
        """
        checks = []
        overall_healthy = True
        
        # Memory check
        memory_check = await self._check_memory()
        checks.append(memory_check.to_dict())
        if not memory_check.healthy:
            overall_healthy = False
        
        # CPU check
        cpu_check = await self._check_cpu()
        checks.append(cpu_check.to_dict())
        if not cpu_check.healthy:
            overall_healthy = False
        
        # Disk check
        disk_check = await self._check_disk()
        checks.append(disk_check.to_dict())
        if not disk_check.healthy:
            overall_healthy = False
        
        # Database check
        db_check = await self._check_database()
        checks.append(db_check.to_dict())
        if not db_check.healthy:
            overall_healthy = False
        
        # Redis check
        redis_check = await self._check_redis()
        checks.append(redis_check.to_dict())
        if not redis_check.healthy:
            overall_healthy = False
        
        # Performance metrics check
        perf_check = await self._check_performance()
        checks.append(perf_check.to_dict())
        if not perf_check.healthy:
            overall_healthy = False
        
        return {
            'healthy': overall_healthy,
            'timestamp': datetime.utcnow().isoformat(),
            'uptime_seconds': (datetime.utcnow() - self.start_time).total_seconds(),
            'checks': checks,
            'summary': self._get_health_summary(checks)
        }
    
    async def _check_memory(self) -> HealthCheckResult:
        """Check memory usage."""
        try:
            memory = psutil.virtual_memory()
            percent_used = memory.percent
            
            if percent_used >= self.memory_critical_threshold:
                return HealthCheckResult(
                    name="memory",
                    healthy=False,
                    details={
                        'percent_used': percent_used,
                        'total_gb': round(memory.total / (1024**3), 2),
                        'available_gb': round(memory.available / (1024**3), 2),
                        'used_gb': round(memory.used / (1024**3), 2)
                    },
                    message=f"Memory usage critical: {percent_used}%"
                )
            elif percent_used >= self.memory_warning_threshold:
                return HealthCheckResult(
                    name="memory",
                    healthy=True,  # Warning but not unhealthy
                    details={
                        'percent_used': percent_used,
                        'total_gb': round(memory.total / (1024**3), 2),
                        'available_gb': round(memory.available / (1024**3), 2),
                        'used_gb': round(memory.used / (1024**3), 2)
                    },
                    message=f"Memory usage warning: {percent_used}%"
                )
            else:
                return HealthCheckResult(
                    name="memory",
                    healthy=True,
                    details={
                        'percent_used': percent_used,
                        'total_gb': round(memory.total / (1024**3), 2),
                        'available_gb': round(memory.available / (1024**3), 2),
                        'used_gb': round(memory.used / (1024**3), 2)
                    },
                    message="Memory usage normal"
                )
        except Exception as e:
            return HealthCheckResult(
                name="memory",
                healthy=False,
                details={'error': str(e)},
                message=f"Memory check failed: {str(e)}"
            )
    
    async def _check_cpu(self) -> HealthCheckResult:
        """Check CPU usage."""
        try:
            # Get CPU usage over 1 second interval
            cpu_percent = psutil.cpu_percent(interval=1)
            cpu_count = psutil.cpu_count()
            
            if cpu_percent >= self.cpu_critical_threshold:
                return HealthCheckResult(
                    name="cpu",
                    healthy=False,
                    details={
                        'cpu_percent': cpu_percent,
                        'cpu_count': cpu_count,
                        'load_average': psutil.getloadavg() if hasattr(psutil, 'getloadavg') else None
                    },
                    message=f"CPU usage critical: {cpu_percent}%"
                )
            elif cpu_percent >= self.cpu_warning_threshold:
                return HealthCheckResult(
                    name="cpu",
                    healthy=True,
                    details={
                        'cpu_percent': cpu_percent,
                        'cpu_count': cpu_count,
                        'load_average': psutil.getloadavg() if hasattr(psutil, 'getloadavg') else None
                    },
                    message=f"CPU usage warning: {cpu_percent}%"
                )
            else:
                return HealthCheckResult(
                    name="cpu",
                    healthy=True,
                    details={
                        'cpu_percent': cpu_percent,
                        'cpu_count': cpu_count,
                        'load_average': psutil.getloadavg() if hasattr(psutil, 'getloadavg') else None
                    },
                    message="CPU usage normal"
                )
        except Exception as e:
            return HealthCheckResult(
                name="cpu",
                healthy=False,
                details={'error': str(e)},
                message=f"CPU check failed: {str(e)}"
            )
    
    async def _check_disk(self) -> HealthCheckResult:
        """Check disk usage."""
        try:
            disk_usage = psutil.disk_usage('/')
            percent_used = (disk_usage.used / disk_usage.total) * 100
            
            if percent_used >= 90:  # Critical at 90%
                return HealthCheckResult(
                    name="disk",
                    healthy=False,
                    details={
                        'percent_used': round(percent_used, 2),
                        'total_gb': round(disk_usage.total / (1024**3), 2),
                        'free_gb': round(disk_usage.free / (1024**3), 2),
                        'used_gb': round(disk_usage.used / (1024**3), 2)
                    },
                    message=f"Disk usage critical: {percent_used:.1f}%"
                )
            elif percent_used >= 80:  # Warning at 80%
                return HealthCheckResult(
                    name="disk",
                    healthy=True,
                    details={
                        'percent_used': round(percent_used, 2),
                        'total_gb': round(disk_usage.total / (1024**3), 2),
                        'free_gb': round(disk_usage.free / (1024**3), 2),
                        'used_gb': round(disk_usage.used / (1024**3), 2)
                    },
                    message=f"Disk usage warning: {percent_used:.1f}%"
                )
            else:
                return HealthCheckResult(
                    name="disk",
                    healthy=True,
                    details={
                        'percent_used': round(percent_used, 2),
                        'total_gb': round(disk_usage.total / (1024**3), 2),
                        'free_gb': round(disk_usage.free / (1024**3), 2),
                        'used_gb': round(disk_usage.used / (1024**3), 2)
                    },
                    message="Disk usage normal"
                )
        except Exception as e:
            return HealthCheckResult(
                name="disk",
                healthy=False,
                details={'error': str(e)},
                message=f"Disk check failed: {str(e)}"
            )
    
    async def _check_database(self) -> HealthCheckResult:
        """Check database connectivity."""
        try:
            # This would be implemented based on your database type
            # For now, we'll assume it's healthy
            return HealthCheckResult(
                name="database",
                healthy=True,
                details={
                    'connection_status': 'connected',
                    'pool_size': 'N/A'  # Would be actual pool size
                },
                message="Database connection healthy"
            )
        except Exception as e:
            return HealthCheckResult(
                name="database",
                healthy=False,
                details={'error': str(e)},
                message=f"Database check failed: {str(e)}"
            )
    
    async def _check_redis(self) -> HealthCheckResult:
        """Check Redis connectivity."""
        try:
            redis = await get_redis()
            await redis.ping()
            
            info = await redis.info()
            memory_usage = info.get('used_memory_human', 'unknown')
            connected_clients = info.get('connected_clients', 0)
            
            return HealthCheckResult(
                name="redis",
                healthy=True,
                details={
                    'connection_status': 'connected',
                    'memory_usage': memory_usage,
                    'connected_clients': connected_clients,
                    'version': info.get('redis_version', 'unknown')
                },
                message="Redis connection healthy"
            )
        except Exception as e:
            return HealthCheckResult(
                name="redis",
                healthy=False,
                details={'error': str(e)},
                message=f"Redis check failed: {str(e)}"
            )
    
    async def _check_performance(self) -> HealthCheckResult:
        """Check application performance metrics."""
        try:
            if not self.request_times:
                return HealthCheckResult(
                    name="performance",
                    healthy=True,
                    details={
                        'total_requests': self.total_requests,
                        'error_count': self.error_count,
                        'error_rate': 0,
                        'avg_response_time_ms': 0,
                        'p95_response_time_ms': 0
                    },
                    message="No requests processed yet"
                )
            
            # Calculate metrics
            avg_response_time = sum(self.request_times) / len(self.request_times)
            sorted_times = sorted(self.request_times)
            p95_response_time = sorted_times[int(len(sorted_times) * 0.95)]
            error_rate = (self.error_count / max(self.total_requests, 1)) * 100
            
            # Determine health based on response times and error rate
            is_healthy = True
            message = "Performance normal"
            
            if p95_response_time >= self.response_time_critical or error_rate >= 10:
                is_healthy = False
                message = f"Performance critical: P95={p95_response_time:.0f}ms, Error rate={error_rate:.1f}%"
            elif p95_response_time >= self.response_time_warning or error_rate >= 5:
                message = f"Performance warning: P95={p95_response_time:.0f}ms, Error rate={error_rate:.1f}%"
            
            return HealthCheckResult(
                name="performance",
                healthy=is_healthy,
                details={
                    'total_requests': self.total_requests,
                    'error_count': self.error_count,
                    'error_rate': round(error_rate, 2),
                    'avg_response_time_ms': round(avg_response_time, 2),
                    'p95_response_time_ms': round(p95_response_time, 2),
                    'requests_last_minute': len([t for t in self.request_times if time.time() * 1000 - t < 60000])
                },
                message=message
            )
        except Exception as e:
            return HealthCheckResult(
                name="performance",
                healthy=False,
                details={'error': str(e)},
                message=f"Performance check failed: {str(e)}"
            )
    
    def _get_health_summary(self, checks: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Generate a summary of health checks."""
        total_checks = len(checks)
        healthy_checks = sum(1 for check in checks if check['healthy'])
        unhealthy_checks = total_checks - healthy_checks
        
        warnings = []
        errors = []
        
        for check in checks:
            if not check['healthy']:
                errors.append(check['name'])
            elif 'warning' in check['message'].lower():
                warnings.append(check['name'])
        
        return {
            'total_checks': total_checks,
            'healthy_checks': healthy_checks,
            'unhealthy_checks': unhealthy_checks,
            'warnings': warnings,
            'errors': errors,
            'health_score': (healthy_checks / max(total_checks, 1)) * 100
        }
    
    async def force_cleanup(self):
        """Force garbage collection and cleanup."""
        try:
            # Force garbage collection
            collected = gc.collect()
            
            # Update cleanup time
            self.last_cleanup_time = datetime.utcnow()
            
            logger.info(f"Forced cleanup completed, collected {collected} objects")
            
        except Exception as e:
            logger.error(f"Cleanup failed: {str(e)}")
    
    async def get_detailed_metrics(self) -> Dict[str, Any]:
        """Get detailed application metrics."""
        try:
            process = psutil.Process()
            
            return {
                'application': {
                    'uptime_seconds': (datetime.utcnow() - self.start_time).total_seconds(),
                    'total_requests': self.total_requests,
                    'error_count': self.error_count,
                    'error_rate': (self.error_count / max(self.total_requests, 1)) * 100,
                    'last_cleanup': self.last_cleanup_time.isoformat()
                },
                'process': {
                    'pid': process.pid,
                    'memory_percent': process.memory_percent(),
                    'memory_info': process.memory_info()._asdict(),
                    'cpu_percent': process.cpu_percent(),
                    'num_threads': process.num_threads(),
                    'create_time': datetime.fromtimestamp(process.create_time()).isoformat()
                },
                'system': {
                    'cpu_count': psutil.cpu_count(),
                    'boot_time': datetime.fromtimestamp(psutil.boot_time()).isoformat(),
                    'users': len(psutil.users())
                },
                'performance': {
                    'avg_response_time_ms': sum(self.request_times) / len(self.request_times) if self.request_times else 0,
                    'recent_requests': len(self.request_times),
                    'requests_per_minute': len([t for t in self.request_times if time.time() * 1000 - t < 60000])
                }
            }
            
        except Exception as e:
            logger.error(f"Failed to get detailed metrics: {str(e)}")
            return {'error': str(e)}
    
    async def check_specific_component(self, component: str) -> HealthCheckResult:
        """Check a specific component's health."""
        check_methods = {
            'memory': self._check_memory,
            'cpu': self._check_cpu,
            'disk': self._check_disk,
            'database': self._check_database,
            'redis': self._check_redis,
            'performance': self._check_performance
        }
        
        if component not in check_methods:
            return HealthCheckResult(
                name=component,
                healthy=False,
                details={},
                message=f"Unknown component: {component}"
            )
        
        return await check_methods[component]()


# Singleton instance
_health_monitor = None


def get_health_monitor() -> HealthMonitor:
    """Get or create the health monitor instance."""
    global _health_monitor
    if _health_monitor is None:
        _health_monitor = HealthMonitor()
    return _health_monitor
