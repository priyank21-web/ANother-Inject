"""
WebSocket manager for real-time updates and notifications.
"""
import json
import asyncio
from typing import Dict, List, Any, Optional
from fastapi import WebSocket, WebSocketDisconnect
from datetime import datetime
import uuid


class ConnectionManager:
    """Manages WebSocket connections and message broadcasting."""
    
    def __init__(self):
        # Store active connections by user_id
        self.active_connections: Dict[str, WebSocket] = {}
        # Store user metadata
        self.user_metadata: Dict[str, Dict[str, Any]] = {}
        # Store room subscriptions (for group messaging)
        self.room_subscriptions: Dict[str, List[str]] = {}
    
    async def connect(self, websocket: WebSocket, user_id: str, metadata: Dict[str, Any] = None):
        """
        Accept a WebSocket connection and register the user.
        
        Args:
            websocket: WebSocket connection
            user_id: Unique user identifier
            metadata: Optional user metadata (IP, user agent, etc.)
        """
        await websocket.accept()
        
        # If user already connected, close old connection
        if user_id in self.active_connections:
            try:
                await self.active_connections[user_id].close()
            except:
                pass
        
        self.active_connections[user_id] = websocket
        self.user_metadata[user_id] = {
            "connected_at": datetime.utcnow().isoformat(),
            "last_activity": datetime.utcnow().isoformat(),
            **(metadata or {})
        }
        
        print(f"📱 WebSocket connected: {user_id}")
        
        # Send welcome message
        await self.send_personal_message({
            "type": "connection_established",
            "user_id": user_id,
            "timestamp": datetime.utcnow().isoformat(),
            "message": "WebSocket connection established"
        }, user_id)
    
    def disconnect(self, user_id: str):
        """
        Remove user connection and cleanup.
        
        Args:
            user_id: User identifier to disconnect
        """
        if user_id in self.active_connections:
            del self.active_connections[user_id]
        
        if user_id in self.user_metadata:
            del self.user_metadata[user_id]
        
        # Remove from all room subscriptions
        for room_id in self.room_subscriptions:
            if user_id in self.room_subscriptions[room_id]:
                self.room_subscriptions[room_id].remove(user_id)
        
        print(f"📱 WebSocket disconnected: {user_id}")
    
    async def send_personal_message(self, message: Any, user_id: str):
        """
        Send message to a specific user.
        
        Args:
            message: Message content (will be JSON serialized)
            user_id: Target user identifier
        """
        if user_id not in self.active_connections:
            print(f"⚠️ User {user_id} not connected")
            return False
        
        try:
            websocket = self.active_connections[user_id]
            
            # Ensure message is properly formatted
            if isinstance(message, dict):
                message["timestamp"] = datetime.utcnow().isoformat()
                message_text = json.dumps(message)
            elif isinstance(message, str):
                message_text = message
            else:
                message_text = json.dumps({"message": str(message), "timestamp": datetime.utcnow().isoformat()})
            
            await websocket.send_text(message_text)
            
            # Update last activity
            if user_id in self.user_metadata:
                self.user_metadata[user_id]["last_activity"] = datetime.utcnow().isoformat()
            
            return True
            
        except Exception as e:
            print(f"❌ Error sending message to {user_id}: {e}")
            # Remove broken connection
            self.disconnect(user_id)
            return False
    
    async def broadcast_to_all(self, message: Any):
        """
        Broadcast message to all connected users.
        
        Args:
            message: Message content to broadcast
        """
        if not self.active_connections:
            return
        
        # Prepare message
        if isinstance(message, dict):
            message["timestamp"] = datetime.utcnow().isoformat()
            message["type"] = message.get("type", "broadcast")
            message_text = json.dumps(message)
        else:
            message_text = json.dumps({
                "message": str(message),
                "type": "broadcast",
                "timestamp": datetime.utcnow().isoformat()
            })
        
        # Send to all users
        disconnected_users = []
        for user_id, websocket in self.active_connections.items():
            try:
                await websocket.send_text(message_text)
            except Exception as e:
                print(f"❌ Error broadcasting to {user_id}: {e}")
                disconnected_users.append(user_id)
        
        # Clean up disconnected users
        for user_id in disconnected_users:
            self.disconnect(user_id)
    
    async def join_room(self, user_id: str, room_id: str):
        """
        Subscribe user to a room for group messaging.
        
        Args:
            user_id: User identifier
            room_id: Room identifier
        """
        if room_id not in self.room_subscriptions:
            self.room_subscriptions[room_id] = []
        
        if user_id not in self.room_subscriptions[room_id]:
            self.room_subscriptions[room_id].append(user_id)
        
        await self.send_personal_message({
            "type": "room_joined",
            "room_id": room_id,
            "message": f"Joined room: {room_id}"
        }, user_id)
    
    async def leave_room(self, user_id: str, room_id: str):
        """
        Unsubscribe user from a room.
        
        Args:
            user_id: User identifier
            room_id: Room identifier
        """
        if room_id in self.room_subscriptions and user_id in self.room_subscriptions[room_id]:
            self.room_subscriptions[room_id].remove(user_id)
        
        await self.send_personal_message({
            "type": "room_left",
            "room_id": room_id,
            "message": f"Left room: {room_id}"
        }, user_id)
    
    async def broadcast_to_room(self, message: Any, room_id: str):
        """
        Broadcast message to all users in a specific room.
        
        Args:
            message: Message content
            room_id: Target room identifier
        """
        if room_id not in self.room_subscriptions:
            return
        
        # Prepare message
        if isinstance(message, dict):
            message["timestamp"] = datetime.utcnow().isoformat()
            message["type"] = message.get("type", "room_broadcast")
            message["room_id"] = room_id
        
        # Send to all room members
        for user_id in self.room_subscriptions[room_id]:
            await self.send_personal_message(message, user_id)
    
    def get_connected_users(self) -> List[str]:
        """Get list of currently connected user IDs."""
        return list(self.active_connections.keys())
    
    def get_user_count(self) -> int:
        """Get total number of connected users."""
        return len(self.active_connections)
    
    def get_room_users(self, room_id: str) -> List[str]:
        """Get list of users in a specific room."""
        return self.room_subscriptions.get(room_id, [])
    
    def is_user_connected(self, user_id: str) -> bool:
        """Check if a specific user is connected."""
        return user_id in self.active_connections
    
    def get_connection_stats(self) -> Dict[str, Any]:
        """Get connection statistics."""
        return {
            "total_connections": len(self.active_connections),
            "total_rooms": len(self.room_subscriptions),
            "rooms_with_users": sum(1 for users in self.room_subscriptions.values() if users),
            "average_users_per_room": (
                sum(len(users) for users in self.room_subscriptions.values()) / 
                max(len(self.room_subscriptions), 1)
            )
        }


class WebSocketManager:
    """High-level WebSocket manager with application-specific features."""
    
    def __init__(self):
        self.manager = ConnectionManager()
    
    async def connect(self, websocket: WebSocket, user_id: str):
        """Connect user with basic setup."""
        await self.manager.connect(websocket, user_id)
        
        # Subscribe user to their personal job updates room
        await self.manager.join_room(user_id, f"user:{user_id}")
    
    def disconnect(self, user_id: str):
        """Disconnect user."""
        self.manager.disconnect(user_id)
    
    async def send_job_progress_update(self, user_id: str, job_id: str, progress: float, current_step: str = None):
        """
        Send job progress update to user.
        
        Args:
            user_id: Target user ID
            job_id: Job identifier
            progress: Progress percentage (0-100)
            current_step: Optional description of current step
        """
        message = {
            "type": "job_progress",
            "job_id": job_id,
            "progress": progress,
            "current_step": current_step,
            "message": f"Job progress: {progress}%"
        }
        
        await self.manager.send_personal_message(message, user_id)
    
    async def send_job_completed(self, user_id: str, job_id: str, result: Dict[str, Any] = None):
        """
        Notify user that job is completed.
        
        Args:
            user_id: Target user ID
            job_id: Job identifier
            result: Optional job result data
        """
        message = {
            "type": "job_completed",
            "job_id": job_id,
            "message": "Job completed successfully!",
            "result": result or {}
        }
        
        await self.manager.send_personal_message(message, user_id)
    
    async def send_job_failed(self, user_id: str, job_id: str, error: str):
        """
        Notify user that job failed.
        
        Args:
            user_id: Target user ID
            job_id: Job identifier
            error: Error message
        """
        message = {
            "type": "job_failed",
            "job_id": job_id,
            "message": "Job failed",
            "error": error
        }
        
        await self.manager.send_personal_message(message, user_id)
    
    async def send_notification(self, user_id: str, notification: Dict[str, Any]):
        """
        Send general notification to user.
        
        Args:
            user_id: Target user ID
            notification: Notification data
        """
        message = {
            "type": "notification",
            "notification": notification
        }
        
        await self.manager.send_personal_message(message, user_id)
    
    async def broadcast_system_message(self, message: str, level: str = "info"):
        """
        Broadcast system message to all users.
        
        Args:
            message: System message
            level: Message level (info, warning, error)
        """
        broadcast_message = {
            "type": "system_message",
            "level": level,
            "message": message
        }
        
        await self.manager.broadcast_to_all(broadcast_message)
    
    async def send_bulk_processing_update(self, user_id: str, bulk_job_id: str, completed: int, total: int, current_file: str = None):
        """
        Send bulk processing progress update.
        
        Args:
            user_id: Target user ID
            bulk_job_id: Bulk job identifier
            completed: Number of completed items
            total: Total number of items
            current_file: Currently processing file name
        """
        progress = (completed / total) * 100 if total > 0 else 0
        
        message = {
            "type": "bulk_progress",
            "bulk_job_id": bulk_job_id,
            "completed": completed,
            "total": total,
            "progress": progress,
            "current_file": current_file,
            "message": f"Bulk processing: {completed}/{total} completed"
        }
        
        await self.manager.send_personal_message(message, user_id)
    
    async def handle_message(self, websocket: WebSocket, user_id: str, data: str):
        """
        Handle incoming WebSocket message from client.
        
        Args:
            websocket: WebSocket connection
            user_id: User identifier
            data: Message data
        """
        try:
            message = json.loads(data)
            message_type = message.get("type", "unknown")
            
            if message_type == "ping":
                # Respond to ping with pong
                await self.manager.send_personal_message({"type": "pong"}, user_id)
            
            elif message_type == "subscribe_to_job":
                # Subscribe to job updates
                job_id = message.get("job_id")
                if job_id:
                    await self.manager.join_room(user_id, f"job:{job_id}")
            
            elif message_type == "unsubscribe_from_job":
                # Unsubscribe from job updates
                job_id = message.get("job_id")
                if job_id:
                    await self.manager.leave_room(user_id, f"job:{job_id}")
            
            else:
                # Echo unknown messages
                await self.manager.send_personal_message({
                    "type": "echo",
                    "original_message": message
                }, user_id)
                
        except json.JSONDecodeError:
            await self.manager.send_personal_message({
                "type": "error",
                "message": "Invalid JSON format"
            }, user_id)
        except Exception as e:
            await self.manager.send_personal_message({
                "type": "error",
                "message": f"Error processing message: {str(e)}"
            }, user_id)
    
    def get_stats(self) -> Dict[str, Any]:
        """Get WebSocket connection statistics."""
        return self.manager.get_connection_stats()
    
    def is_user_connected(self, user_id: str) -> bool:
        """Check if user is connected."""
        return self.manager.is_user_connected(user_id)


# Global WebSocket manager instance
websocket_manager = WebSocketManager()


def get_websocket_manager() -> WebSocketManager:
    """Get the global WebSocket manager instance."""
    return websocket_manager
