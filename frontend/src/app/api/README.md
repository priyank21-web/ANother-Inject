# API Routes for Resume Customizer

This directory contains the API routes for the Next.js frontend to communicate with the Python FastAPI backend.

## Backend Integration

The Next.js frontend communicates with the Python backend running on port 8000. The backend provides the following main services:

### Core Services (Python Backend - Port 8000)

#### Resume Processing
- `POST /api/resume/upload` - Upload resume files
- `POST /api/resume/process` - Process resume with tech stacks
- `POST /api/resume/preview` - Generate preview of changes
- `GET /api/resume/{id}` - Get resume details
- `DELETE /api/resume/{id}` - Delete resume

#### Bulk Processing
- `POST /api/process/bulk` - Start bulk processing job
- `GET /api/process/bulk/{job_id}` - Get bulk processing status
- `POST /api/process/bulk/{job_id}/pause` - Pause bulk processing
- `POST /api/process/bulk/{job_id}/resume` - Resume bulk processing
- `POST /api/process/bulk/{job_id}/cancel` - Cancel bulk processing

#### Email Management
- `POST /api/email/send` - Send single email
- `POST /api/email/send/bulk` - Send bulk emails
- `GET /api/email/templates` - Get email templates
- `POST /api/email/templates` - Create email template
- `PUT /api/email/templates/{id}` - Update email template
- `DELETE /api/email/templates/{id}` - Delete email template

#### Requirements Management
- `GET /api/requirements` - Get all requirements
- `POST /api/requirements` - Create requirement
- `GET /api/requirements/{id}` - Get requirement by ID
- `PUT /api/requirements/{id}` - Update requirement
- `DELETE /api/requirements/{id}` - Delete requirement
- `GET /api/requirements/stats` - Get requirements statistics

#### System & Analytics
- `GET /api/system/health` - System health check
- `GET /api/system/metrics` - System performance metrics
- `GET /api/system/services` - Service status
- `POST /api/system/clear-cache` - Clear system cache
- `GET /api/analytics` - Get analytics data
- `GET /api/user/stats` - Get user statistics
- `GET /api/jobs/recent` - Get recent processing jobs

#### Settings & Configuration
- `GET /api/settings` - Get application settings
- `POST /api/settings` - Update application settings
- `GET /api/config` - Get configuration
- `POST /api/config/validate` - Validate configuration

### Authentication & User Management
- `POST /api/auth/login` - User login
- `POST /api/auth/register` - User registration
- `POST /api/auth/refresh` - Refresh access token
- `POST /api/auth/logout` - User logout
- `GET /api/auth/me` - Get current user info

### WebSocket Connections
- `ws://localhost:8000/ws` - WebSocket connection for real-time updates
  - Resume processing progress
  - Bulk processing status
  - System health updates
  - Log streaming

## Frontend API Routes (Next.js - Port 3000)

### Proxy Routes
The Next.js frontend acts as a proxy for some backend routes to handle authentication and add middleware:

#### `/api/proxy/[...path]`
- Proxies requests to the Python backend
- Adds authentication headers
- Handles CORS
- Rate limiting
- Request/response transformation

### Frontend-Only Routes

#### `/api/auth/callback`
- Handles OAuth callbacks
- Session management
- Token storage

#### `/api/health`
- Frontend health check
- Returns Next.js application status

## Environment Variables

```env
# Backend API URL
NEXT_PUBLIC_API_URL=http://localhost:8000

# Authentication
NEXTAUTH_SECRET=your-nextauth-secret
NEXTAUTH_URL=http://localhost:3000

# Database (if using frontend database)
DATABASE_URL=postgresql://user:password@localhost:5432/resume_customizer

# Email (for frontend notifications)
EMAIL_SERVER=smtp://username:password@smtp.example.com:587
EMAIL_FROM=noreply@resumecustomizer.com

# Redis (for caching and sessions)
REDIS_URL=redis://localhost:6379

# WebSocket URL
NEXT_PUBLIC_WS_URL=ws://localhost:8000/ws
```

## Usage Examples

### Making API Calls from Components

```typescript
import { useApi } from '@/hooks/useApi';

function MyComponent() {
  const { makeRequest, loading, error } = useApi();
  
  const handleUpload = async (file: File) => {
    try {
      const result = await makeRequest('/api/resume/upload', {
        method: 'POST',
        body: formData
      });
      console.log('Upload successful:', result);
    } catch (error) {
      console.error('Upload failed:', error);
    }
  };
}
```

### WebSocket Connection

```typescript
import { useWebSocket } from '@/hooks/useWebSocket';

function MyComponent() {
  const { isConnected, sendMessage, messages } = useWebSocket();
  
  useEffect(() => {
    if (isConnected) {
      sendMessage({ type: 'subscribe', channel: 'resume_progress' });
    }
  }, [isConnected]);
}
```

## Error Handling

All API routes include comprehensive error handling:

- **400 Bad Request**: Invalid request data
- **401 Unauthorized**: Authentication required
- **403 Forbidden**: Insufficient permissions
- **404 Not Found**: Resource not found
- **429 Too Many Requests**: Rate limit exceeded
- **500 Internal Server Error**: Server error

Error responses follow the format:
```json
{
  "detail": "Error message",
  "code": "ERROR_CODE",
  "timestamp": "2024-01-01T00:00:00Z"
}
```

## Rate Limiting

API routes are rate limited to prevent abuse:

- **Authentication**: 10 requests per minute
- **File Upload**: 50 requests per hour
- **Processing**: 100 requests per hour
- **General API**: 1000 requests per hour per user

## Caching

Responses are cached using Redis:

- **System metrics**: 30 seconds
- **User data**: 5 minutes
- **Analytics**: 1 hour
- **Settings**: Until updated

## Monitoring

All API routes include:

- Request/response logging
- Performance metrics
- Error tracking
- Usage analytics
- Health checks

## Development

To run the full stack locally:

1. Start the Python backend:
   ```bash
   cd backend
   uvicorn main:app --reload --port 8000
   ```

2. Start the Next.js frontend:
   ```bash
   cd frontend
   npm run dev
   ```

3. The frontend will proxy API requests to the backend automatically.

## Production Deployment

For production deployment:

1. Build the Next.js frontend
2. Deploy both frontend and backend
3. Configure reverse proxy (nginx/Cloudflare)
4. Set up SSL certificates
5. Configure environment variables
6. Set up monitoring and logging
