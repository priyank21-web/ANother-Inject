"""
Authentication API endpoints and JWT token management.
"""
from datetime import datetime, timedelta
from typing import Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, status, Form
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from jose import JWTError, jwt
from pydantic import BaseModel, EmailStr
import uuid

from app.core.config import settings
from app.core.database import get_db_session
from app.core.redis_client import get_redis
from app.models.user import User, UserSession, UserStatus, UserRole
from app.services.websocket_manager import get_websocket_manager

router = APIRouter(prefix="/api/auth", tags=["authentication"])
security = HTTPBearer()


# Pydantic models for request/response
class UserRegister(BaseModel):
    username: str
    email: EmailStr
    password: str
    first_name: Optional[str] = None
    last_name: Optional[str] = None


class UserLogin(BaseModel):
    email: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user: Dict[str, Any]


class UserProfile(BaseModel):
    id: str
    username: str
    email: str
    first_name: Optional[str]
    last_name: Optional[str]
    display_name: str
    role: str
    status: str
    email_verified: bool
    created_at: str


# JWT token utilities
class JWTManager:
    """Handles JWT token creation and validation."""
    
    @staticmethod
    def create_access_token(data: Dict[str, Any], expires_delta: Optional[timedelta] = None) -> str:
        """Create JWT access token."""
        to_encode = data.copy()
        if expires_delta:
            expire = datetime.utcnow() + expires_delta
        else:
            expire = datetime.utcnow() + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
        
        to_encode.update({"exp": expire})
        encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
        return encoded_jwt
    
    @staticmethod
    def create_refresh_token(data: Dict[str, Any], expires_delta: Optional[timedelta] = None) -> str:
        """Create JWT refresh token."""
        to_encode = data.copy()
        if expires_delta:
            expire = datetime.utcnow() + expires_delta
        else:
            expire = datetime.utcnow() + timedelta(minutes=settings.REFRESH_TOKEN_EXPIRE_MINUTES)
        
        to_encode.update({"exp": expire, "type": "refresh"})
        encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
        return encoded_jwt
    
    @staticmethod
    def verify_token(token: str) -> Dict[str, Any]:
        """Verify and decode JWT token."""
        try:
            payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
            return payload
        except JWTError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Could not validate credentials",
                headers={"WWW-Authenticate": "Bearer"},
            )


jwt_manager = JWTManager()


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: AsyncSession = Depends(get_db_session)
) -> User:
    """
    Get current authenticated user from JWT token.
    """
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    
    try:
        payload = jwt_manager.verify_token(credentials.credentials)
        user_id: str = payload.get("sub")
        if user_id is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception
    
    # Get user from database
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    
    if user is None:
        raise credentials_exception
    
    if not user.is_active():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Inactive user"
        )
    
    # Update last login timestamp
    user.update_login_timestamp()
    await db.commit()
    
    return user


async def get_current_active_user(current_user: User = Depends(get_current_user)) -> User:
    """Get current active user (additional check)."""
    if not current_user.is_active():
        raise HTTPException(status_code=400, detail="Inactive user")
    return current_user


# Authentication endpoints
@router.post("/register", response_model=TokenResponse)
async def register(
    user_data: UserRegister,
    db: AsyncSession = Depends(get_db_session),
    redis = Depends(get_redis)
):
    """
    Register a new user account.
    """
    # Check if user already exists
    result = await db.execute(select(User).where(User.email == user_data.email))
    if result.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )
    
    result = await db.execute(select(User).where(User.username == user_data.username))
    if result.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already taken"
        )
    
    # Create new user
    user = User(
        id=uuid.uuid4(),
        username=user_data.username,
        email=user_data.email,
        first_name=user_data.first_name,
        last_name=user_data.last_name,
        role=UserRole.USER,
        status=UserStatus.ACTIVE
    )
    user.set_password(user_data.password)
    
    db.add(user)
    await db.commit()
    await db.refresh(user)
    
    # Create tokens
    access_token = jwt_manager.create_access_token(data={"sub": str(user.id)})
    refresh_token = jwt_manager.create_refresh_token(data={"sub": str(user.id)})
    
    # Store session in Redis
    session_data = {
        "user_id": str(user.id),
        "access_token": access_token,
        "refresh_token": refresh_token,
        "created_at": datetime.utcnow().isoformat()
    }
    await redis.set_session(str(user.id), session_data, expire=settings.REFRESH_TOKEN_EXPIRE_MINUTES * 60)
    
    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=user.to_dict()
    )


@router.post("/login", response_model=TokenResponse)
async def login(
    user_data: UserLogin,
    db: AsyncSession = Depends(get_db_session),
    redis = Depends(get_redis)
):
    """
    Authenticate user and return JWT tokens.
    """
    # Get user by email
    result = await db.execute(select(User).where(User.email == user_data.email))
    user = result.scalar_one_or_none()
    
    if not user or not user.verify_password(user_data.password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    if not user.is_active():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Inactive user"
        )
    
    # Update login timestamp
    user.update_login_timestamp()
    await db.commit()
    
    # Create tokens
    access_token = jwt_manager.create_access_token(data={"sub": str(user.id)})
    refresh_token = jwt_manager.create_refresh_token(data={"sub": str(user.id)})
    
    # Store session in Redis
    session_data = {
        "user_id": str(user.id),
        "access_token": access_token,
        "refresh_token": refresh_token,
        "created_at": datetime.utcnow().isoformat()
    }
    await redis.set_session(str(user.id), session_data, expire=settings.REFRESH_TOKEN_EXPIRE_MINUTES * 60)
    
    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=user.to_dict()
    )


@router.post("/refresh", response_model=TokenResponse)
async def refresh_token(
    refresh_token: str = Form(...),
    db: AsyncSession = Depends(get_db_session),
    redis = Depends(get_redis)
):
    """
    Refresh access token using refresh token.
    """
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate refresh token",
        headers={"WWW-Authenticate": "Bearer"},
    )
    
    try:
        payload = jwt_manager.verify_token(refresh_token)
        if payload.get("type") != "refresh":
            raise credentials_exception
        
        user_id: str = payload.get("sub")
        if user_id is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception
    
    # Get user from database
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    
    if user is None or not user.is_active():
        raise credentials_exception
    
    # Create new tokens
    new_access_token = jwt_manager.create_access_token(data={"sub": str(user.id)})
    new_refresh_token = jwt_manager.create_refresh_token(data={"sub": str(user.id)})
    
    # Update session in Redis
    session_data = {
        "user_id": str(user.id),
        "access_token": new_access_token,
        "refresh_token": new_refresh_token,
        "created_at": datetime.utcnow().isoformat()
    }
    await redis.set_session(str(user.id), session_data, expire=settings.REFRESH_TOKEN_EXPIRE_MINUTES * 60)
    
    return TokenResponse(
        access_token=new_access_token,
        refresh_token=new_refresh_token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=user.to_dict()
    )


@router.post("/logout")
async def logout(
    current_user: User = Depends(get_current_user),
    redis = Depends(get_redis)
):
    """
    Logout user and invalidate session.
    """
    # Remove session from Redis
    await redis.delete_session(str(current_user.id))
    
    # Disconnect from WebSocket if connected
    websocket_manager = get_websocket_manager()
    if websocket_manager.is_user_connected(str(current_user.id)):
        websocket_manager.disconnect(str(current_user.id))
    
    return {"message": "Successfully logged out"}


@router.get("/me", response_model=UserProfile)
async def get_me(current_user: User = Depends(get_current_user)):
    """
    Get current user profile.
    """
    return UserProfile(
        id=str(current_user.id),
        username=current_user.username,
        email=current_user.email,
        first_name=current_user.first_name,
        last_name=current_user.last_name,
        display_name=current_user.display_name,
        role=current_user.role.value,
        status=current_user.status.value,
        email_verified=current_user.email_verified,
        created_at=current_user.created_at.isoformat()
    )


@router.put("/me")
async def update_me(
    username: Optional[str] = Form(None),
    first_name: Optional[str] = Form(None),
    last_name: Optional[str] = Form(None),
    bio: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session)
):
    """
    Update current user profile.
    """
    # Check if username is taken (if provided and different)
    if username and username != current_user.username:
        result = await db.execute(select(User).where(User.username == username))
        if result.scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Username already taken"
            )
        current_user.username = username
    
    # Update other fields
    if first_name is not None:
        current_user.first_name = first_name
    if last_name is not None:
        current_user.last_name = last_name
    if bio is not None:
        current_user.bio = bio
    
    # Update full name
    if first_name is not None or last_name is not None:
        if current_user.first_name and current_user.last_name:
            current_user.full_name = f"{current_user.first_name} {current_user.last_name}"
        else:
            current_user.full_name = current_user.first_name or current_user.last_name or ""
    
    await db.commit()
    await db.refresh(current_user)
    
    return {"message": "Profile updated successfully", "user": current_user.to_dict()}


@router.post("/change-password")
async def change_password(
    current_password: str = Form(...),
    new_password: str = Form(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db_session)
):
    """
    Change user password.
    """
    # Verify current password
    if not current_user.verify_password(current_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incorrect current password"
        )
    
    # Set new password
    current_user.set_password(new_password)
    await db.commit()
    
    return {"message": "Password changed successfully"}


@router.get("/validate-token")
async def validate_token(current_user: User = Depends(get_current_user)):
    """
    Validate JWT token and return user info.
    """
    return {
        "valid": True,
        "user": current_user.to_dict(),
        "message": "Token is valid"
    }


# Admin endpoints (require admin role)
async def get_admin_user(current_user: User = Depends(get_current_user)) -> User:
    """Get current user if they are admin."""
    if not current_user.is_admin():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )
    return current_user


@router.get("/users", dependencies=[Depends(get_admin_user)])
async def list_users(
    skip: int = 0,
    limit: int = 100,
    db: AsyncSession = Depends(get_db_session)
):
    """
    List all users (admin only).
    """
    result = await db.execute(
        select(User).offset(skip).limit(limit)
    )
    users = result.scalars().all()
    
    return {
        "users": [user.to_dict() for user in users],
        "total": len(users)
    }


@router.put("/users/{user_id}/status", dependencies=[Depends(get_admin_user)])
async def update_user_status(
    user_id: str,
    status: str = Form(...),
    db: AsyncSession = Depends(get_db_session)
):
    """
    Update user status (admin only).
    """
    try:
        status_enum = UserStatus(status)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid status value"
        )
    
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    user.status = status_enum
    await db.commit()
    
    return {"message": f"User status updated to {status}", "user": user.to_dict()}
