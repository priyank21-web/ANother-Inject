"""
Redis client service for caching and queue management.
"""
import redis.asyncio as aioredis
import json
from typing import Any, Optional, Dict, List
from datetime import datetime, timedelta

from app.core.config import settings


class RedisManager:
    """Redis connection and operations manager."""
    
    def __init__(self):
        self._redis = None
        self._is_connected = False
    
    async def connect(self) -> None:
        """Initialize Redis connection."""
        try:
            self._redis = aioredis.from_url(
                settings.REDIS_URL,
                encoding="utf-8",
                decode_responses=True,
                max_connections=20
            )
            # Test connection
            await self._redis.ping()
            self._is_connected = True
            print("✅ Redis connected successfully")
        except Exception as e:
            print(f"❌ Redis connection failed: {e}")
            self._is_connected = False
            raise
    
    async def disconnect(self) -> None:
        """Close Redis connection."""
        if self._redis:
            await self._redis.close()
            self._is_connected = False
            print("🔌 Redis disconnected")
    
    async def ping(self) -> bool:
        """Check Redis connectivity."""
        try:
            if self._redis:
                result = await self._redis.ping()
                return result is True
            return False
        except Exception:
            return False
    
    def is_connected(self) -> bool:
        """Check if Redis is connected."""
        return self._is_connected
    
    # Basic operations
    async def get(self, key: str) -> Optional[str]:
        """Get value by key."""
        if not self._redis:
            return None
        try:
            return await self._redis.get(key)
        except Exception:
            return None
    
    async def set(self, key: str, value: str, expire: Optional[int] = None) -> bool:
        """Set key-value pair with optional expiration."""
        if not self._redis:
            return False
        try:
            await self._redis.set(key, value, ex=expire)
            return True
        except Exception:
            return False
    
    async def setex(self, key: str, expire: int, value: str) -> bool:
        """Set key-value with expiration."""
        if not self._redis:
            return False
        try:
            await self._redis.setex(key, expire, value)
            return True
        except Exception:
            return False
    
    async def delete(self, key: str) -> bool:
        """Delete key."""
        if not self._redis:
            return False
        try:
            result = await self._redis.delete(key)
            return result > 0
        except Exception:
            return False
    
    async def exists(self, key: str) -> bool:
        """Check if key exists."""
        if not self._redis:
            return False
        try:
            result = await self._redis.exists(key)
            return result > 0
        except Exception:
            return False
    
    async def expire(self, key: str, seconds: int) -> bool:
        """Set expiration for existing key."""
        if not self._redis:
            return False
        try:
            result = await self._redis.expire(key, seconds)
            return result
        except Exception:
            return False
    
    # Hash operations
    async def hget(self, key: str, field: str) -> Optional[str]:
        """Get hash field value."""
        if not self._redis:
            return None
        try:
            return await self._redis.hget(key, field)
        except Exception:
            return None
    
    async def hset(self, key: str, field: str, value: str) -> bool:
        """Set hash field value."""
        if not self._redis:
            return False
        try:
            await self._redis.hset(key, field, value)
            return True
        except Exception:
            return False
    
    async def hgetall(self, key: str) -> Dict[str, str]:
        """Get all hash fields and values."""
        if not self._redis:
            return {}
        try:
            result = await self._redis.hgetall(key)
            return result or {}
        except Exception:
            return {}
    
    # List operations
    async def lpush(self, key: str, *values: str) -> int:
        """Push values to left of list."""
        if not self._redis:
            return 0
        try:
            return await self._redis.lpush(key, *values)
        except Exception:
            return 0
    
    async def rpush(self, key: str, *values: str) -> int:
        """Push values to right of list."""
        if not self._redis:
            return 0
        try:
            return await self._redis.rpush(key, *values)
        except Exception:
            return 0
    
    async def lpop(self, key: str) -> Optional[str]:
        """Pop value from left of list."""
        if not self._redis:
            return None
        try:
            return await self._redis.lpop(key)
        except Exception:
            return None
    
    async def llen(self, key: str) -> int:
        """Get list length."""
        if not self._redis:
            return 0
        try:
            return await self._redis.llen(key)
        except Exception:
            return 0
    
    # Set operations
    async def sadd(self, key: str, *values: str) -> int:
        """Add values to set."""
        if not self._redis:
            return 0
        try:
            return await self._redis.sadd(key, *values)
        except Exception:
            return 0
    
    async def smembers(self, key: str) -> set:
        """Get all set members."""
        if not self._redis:
            return set()
        try:
            result = await self._redis.smembers(key)
            return result or set()
        except Exception:
            return set()
    
    # JSON operations
    async def get_json(self, key: str) -> Optional[Any]:
        """Get JSON value by key."""
        value = await self.get(key)
        if value:
            try:
                return json.loads(value)
            except json.JSONDecodeError:
                return None
        return None
    
    async def set_json(self, key: str, value: Any, expire: Optional[int] = None) -> bool:
        """Set JSON value with optional expiration."""
        try:
            json_value = json.dumps(value)
            return await self.set(key, json_value, expire)
        except (TypeError, ValueError):
            return False
    
    # Cache operations
    async def cache_get(self, key: str) -> Optional[Any]:
        """Get cached value with JSON decoding."""
        return await self.get_json(f"cache:{key}")
    
    async def cache_set(self, key: str, value: Any, expire: int = None) -> bool:
        """Set cached value with JSON encoding."""
        if expire is None:
            expire = settings.REDIS_CACHE_TTL
        return await self.set_json(f"cache:{key}", value, expire)
    
    async def cache_delete(self, key: str) -> bool:
        """Delete cached value."""
        return await self.delete(f"cache:{key}")
    
    # Session operations
    async def get_session(self, session_id: str) -> Optional[Dict[str, Any]]:
        """Get user session data."""
        return await self.get_json(f"session:{session_id}")
    
    async def set_session(self, session_id: str, data: Dict[str, Any], expire: int = 3600) -> bool:
        """Set user session data."""
        return await self.set_json(f"session:{session_id}", data, expire)
    
    async def delete_session(self, session_id: str) -> bool:
        """Delete user session."""
        return await self.delete(f"session:{session_id}")
    
    # File operations
    async def store_file_temp(self, file_id: str, content: bytes, expire: int = 3600) -> bool:
        """Store file content temporarily."""
        if not self._redis:
            return False
        try:
            await self._redis.setex(f"file:{file_id}", expire, content)
            return True
        except Exception:
            return False
    
    async def get_file_temp(self, file_id: str) -> Optional[bytes]:
        """Get temporary file content."""
        if not self._redis:
            return None
        try:
            result = await self._redis.get(f"file:{file_id}")
            if isinstance(result, str):
                return result.encode()
            return result
        except Exception:
            return None
    
    # Queue operations
    async def enqueue(self, queue_name: str, item: Dict[str, Any]) -> bool:
        """Add item to queue."""
        try:
            json_item = json.dumps(item)
            result = await self.rpush(f"queue:{queue_name}", json_item)
            return result > 0
        except Exception:
            return False
    
    async def dequeue(self, queue_name: str) -> Optional[Dict[str, Any]]:
        """Get item from queue."""
        try:
            item = await self.lpop(f"queue:{queue_name}")
            if item:
                return json.loads(item)
            return None
        except Exception:
            return None
    
    async def queue_length(self, queue_name: str) -> int:
        """Get queue length."""
        return await self.llen(f"queue:{queue_name}")
    
    # Statistics
    async def increment_counter(self, key: str, amount: int = 1) -> int:
        """Increment counter."""
        if not self._redis:
            return 0
        try:
            return await self._redis.incrby(f"counter:{key}", amount)
        except Exception:
            return 0
    
    async def get_counter(self, key: str) -> int:
        """Get counter value."""
        value = await self.get(f"counter:{key}")
        try:
            return int(value) if value else 0
        except (ValueError, TypeError):
            return 0
    
    # Health check
    async def health_check(self) -> Dict[str, Any]:
        """Get Redis health information."""
        try:
            info = await self._redis.info()
            return {
                "connected": True,
                "version": info.get("redis_version", "unknown"),
                "used_memory": info.get("used_memory_human", "unknown"),
                "connected_clients": info.get("connected_clients", 0),
                "uptime": info.get("uptime_in_seconds", 0)
            }
        except Exception as e:
            return {
                "connected": False,
                "error": str(e)
            }


# Global Redis manager instance
redis_manager = RedisManager()


async def get_redis() -> RedisManager:
    """Get Redis manager instance."""
    if not redis_manager.is_connected():
        await redis_manager.connect()
    return redis_manager


async def init_redis() -> bool:
    """Initialize Redis connection."""
    try:
        await redis_manager.connect()
        return True
    except Exception as e:
        print(f"Failed to initialize Redis: {e}")
        return False


async def cleanup_redis() -> None:
    """Cleanup Redis connections."""
    await redis_manager.disconnect()
