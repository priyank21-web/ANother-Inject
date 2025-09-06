"""
Database connection and session management.
"""
import asyncio
from typing import AsyncGenerator, Optional
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine, async_sessionmaker
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.pool import StaticPool
from sqlalchemy import event
from sqlalchemy.engine import Engine
import sqlite3

from app.core.config import settings

# Create async engine
engine = create_async_engine(
    settings.DATABASE_URL,
    echo=settings.DEBUG,
    pool_size=settings.DATABASE_POOL_SIZE,
    max_overflow=settings.DATABASE_MAX_OVERFLOW,
    pool_pre_ping=True,
    pool_recycle=3600,  # Recycle connections every hour
)

# Create session factory
AsyncSessionLocal = async_sessionmaker(
    engine, 
    class_=AsyncSession, 
    expire_on_commit=False,
    autocommit=False,
    autoflush=False
)

# Base class for models
Base = declarative_base()


class DatabaseManager:
    """Database connection manager."""
    
    def __init__(self):
        self.engine = engine
        self.session_factory = AsyncSessionLocal
        self._is_connected = False
    
    async def connect(self) -> None:
        """Initialize database connection."""
        try:
            async with self.engine.begin() as conn:
                # Test connection
                await conn.execute("SELECT 1")
            self._is_connected = True
            print("✅ Database connected successfully")
        except Exception as e:
            print(f"❌ Database connection failed: {e}")
            raise
    
    async def disconnect(self) -> None:
        """Close database connection."""
        if self.engine:
            await self.engine.dispose()
            self._is_connected = False
            print("🔌 Database disconnected")
    
    async def ping(self) -> bool:
        """Check database connectivity."""
        try:
            async with self.engine.begin() as conn:
                await conn.execute("SELECT 1")
            return True
        except Exception:
            return False
    
    def is_connected(self) -> bool:
        """Check if database is connected."""
        return self._is_connected


# Global database manager instance
db_manager = DatabaseManager()


async def get_db_session() -> AsyncGenerator[AsyncSession, None]:
    """
    Get database session dependency for FastAPI.
    """
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()


async def get_database() -> DatabaseManager:
    """Get database manager instance."""
    return db_manager


class DatabaseHealthCheck:
    """Database health check utilities."""
    
    @staticmethod
    async def check_tables_exist() -> bool:
        """Check if required tables exist."""
        try:
            async with engine.begin() as conn:
                # Check if users table exists
                result = await conn.execute(
                    "SELECT COUNT(*) FROM information_schema.tables WHERE table_name = 'users'"
                )
                return (await result.fetchone())[0] > 0
        except Exception:
            return False
    
    @staticmethod
    async def check_connection_pool() -> dict:
        """Get connection pool statistics."""
        pool = engine.pool
        return {
            "size": pool.size(),
            "checked_in": pool.checkedin(),
            "checked_out": pool.checkedout(),
            "overflow": pool.overflow(),
            "invalid": getattr(pool, '_invalidated', 0)
        }
    
    @staticmethod
    async def get_database_info() -> dict:
        """Get database information."""
        try:
            async with engine.begin() as conn:
                # Get database version
                version_result = await conn.execute("SELECT version()")
                version = (await version_result.fetchone())[0]
                
                # Get database size
                size_result = await conn.execute(
                    "SELECT pg_size_pretty(pg_database_size(current_database()))"
                )
                size = (await size_result.fetchone())[0]
                
                # Get table count
                table_result = await conn.execute(
                    """
                    SELECT COUNT(*) 
                    FROM information_schema.tables 
                    WHERE table_schema = 'public'
                    """
                )
                table_count = (await table_result.fetchone())[0]
                
                return {
                    "version": version,
                    "size": size,
                    "table_count": table_count,
                    "connection_url": settings.DATABASE_URL.split('@')[1] if '@' in settings.DATABASE_URL else "N/A"
                }
        except Exception as e:
            return {"error": str(e)}


# Database event listeners
@event.listens_for(Engine, "connect")
def set_sqlite_pragma(dbapi_connection, connection_record):
    """Set SQLite pragma for development/testing."""
    if isinstance(dbapi_connection, sqlite3.Connection):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


async def create_tables():
    """Create all tables."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def drop_tables():
    """Drop all tables (use with caution)."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


class TransactionManager:
    """Transaction management utility."""
    
    def __init__(self, session: AsyncSession):
        self.session = session
    
    async def __aenter__(self):
        await self.session.begin()
        return self.session
    
    async def __aexit__(self, exc_type, exc_val, exc_tb):
        if exc_type is not None:
            await self.session.rollback()
        else:
            await self.session.commit()


# Database initialization
async def init_database():
    """Initialize database with tables and initial data."""
    try:
        # Connect to database
        await db_manager.connect()
        
        # Create tables
        await create_tables()
        
        # Check if tables were created
        tables_exist = await DatabaseHealthCheck.check_tables_exist()
        if tables_exist:
            print("✅ Database tables created successfully")
        else:
            print("⚠️ Warning: Some tables may not have been created")
        
        return True
    except Exception as e:
        print(f"❌ Database initialization failed: {e}")
        return False


# Cleanup
async def cleanup_database():
    """Cleanup database connections."""
    await db_manager.disconnect()
