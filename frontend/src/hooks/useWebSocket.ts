/**
 * Custom hook for WebSocket connections and real-time updates
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';

interface WebSocketMessage {
  type: string;
  data?: any;
  timestamp?: string;
  [key: string]: any;
}

interface WebSocketStatus {
  connected: boolean;
  connecting: boolean;
  error: string | null;
  lastMessage: WebSocketMessage | null;
}

interface UseWebSocketReturn extends WebSocketStatus {
  sendMessage: (message: any) => void;
  connect: () => void;
  disconnect: () => void;
  subscribe: (messageType: string, callback: (data: any) => void) => () => void;
}

const WS_BASE_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8000';

export function useWebSocket(autoConnect: boolean = true): UseWebSocketReturn {
  const { user, isAuthenticated } = useAuth();
  const [status, setStatus] = useState<WebSocketStatus>({
    connected: false,
    connecting: false,
    error: null,
    lastMessage: null,
  });

  // Add isConnected property alias for backwards compatibility
  const isConnected = status.connected;

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const subscribersRef = useRef<Map<string, Set<(data: any) => void>>>(new Map());
  const reconnectAttemptsRef = useRef(0);
  const maxReconnectAttempts = 5;

  const connect = useCallback(() => {
    if (!isAuthenticated || !user) {
      setStatus(prev => ({ ...prev, error: 'User not authenticated' }));
      return;
    }

    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return; // Already connected
    }

    setStatus(prev => ({ ...prev, connecting: true, error: null }));

    try {
      const wsUrl = `${WS_BASE_URL}/ws/${user.id}`;
      wsRef.current = new WebSocket(wsUrl);

      wsRef.current.onopen = () => {
        console.log('WebSocket connected');
        reconnectAttemptsRef.current = 0;
        setStatus({
          connected: true,
          connecting: false,
          error: null,
          lastMessage: null,
        });
      };

      wsRef.current.onmessage = (event) => {
        try {
          const message: WebSocketMessage = JSON.parse(event.data);
          console.log('WebSocket message received:', message);
          
          setStatus(prev => ({ ...prev, lastMessage: message }));

          // Notify subscribers
          const subscribers = subscribersRef.current.get(message.type);
          if (subscribers) {
            subscribers.forEach(callback => {
              try {
                callback(message);
              } catch (error) {
                console.error('Error in WebSocket subscriber callback:', error);
              }
            });
          }

          // Notify wildcard subscribers
          const wildcardSubscribers = subscribersRef.current.get('*');
          if (wildcardSubscribers) {
            wildcardSubscribers.forEach(callback => {
              try {
                callback(message);
              } catch (error) {
                console.error('Error in WebSocket wildcard subscriber callback:', error);
              }
            });
          }
        } catch (error) {
          console.error('Error parsing WebSocket message:', error);
        }
      };

      wsRef.current.onclose = (event) => {
        console.log('WebSocket closed:', event.code, event.reason);
        setStatus(prev => ({ 
          ...prev, 
          connected: false, 
          connecting: false,
          error: event.code !== 1000 ? `Connection closed: ${event.reason}` : null
        }));

        // Attempt reconnection if not a normal closure
        if (event.code !== 1000 && reconnectAttemptsRef.current < maxReconnectAttempts) {
          const delay = Math.pow(2, reconnectAttemptsRef.current) * 1000; // Exponential backoff
          console.log(`Attempting to reconnect in ${delay}ms (attempt ${reconnectAttemptsRef.current + 1})`);
          
          reconnectTimeoutRef.current = setTimeout(() => {
            reconnectAttemptsRef.current++;
            connect();
          }, delay);
        }
      };

      wsRef.current.onerror = (error) => {
        console.error('WebSocket error:', error);
        setStatus(prev => ({ 
          ...prev, 
          connected: false,
          connecting: false,
          error: 'WebSocket connection error' 
        }));
      };

    } catch (error) {
      console.error('Error creating WebSocket connection:', error);
      setStatus(prev => ({ 
        ...prev, 
        connecting: false,
        error: 'Failed to create WebSocket connection' 
      }));
    }
  }, [isAuthenticated, user]);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    if (wsRef.current) {
      wsRef.current.close(1000, 'Manual disconnect');
      wsRef.current = null;
    }

    reconnectAttemptsRef.current = 0;
    setStatus({
      connected: false,
      connecting: false,
      error: null,
      lastMessage: null,
    });
  }, []);

  const sendMessage = useCallback((message: any) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      try {
        const messageWithTimestamp = {
          ...message,
          timestamp: new Date().toISOString(),
        };
        wsRef.current.send(JSON.stringify(messageWithTimestamp));
      } catch (error) {
        console.error('Error sending WebSocket message:', error);
        setStatus(prev => ({ ...prev, error: 'Failed to send message' }));
      }
    } else {
      console.warn('WebSocket not connected, cannot send message');
      setStatus(prev => ({ ...prev, error: 'WebSocket not connected' }));
    }
  }, []);

  const subscribe = useCallback((messageType: string, callback: (data: any) => void) => {
    if (!subscribersRef.current.has(messageType)) {
      subscribersRef.current.set(messageType, new Set());
    }
    
    subscribersRef.current.get(messageType)!.add(callback);

    // Return unsubscribe function
    return () => {
      const subscribers = subscribersRef.current.get(messageType);
      if (subscribers) {
        subscribers.delete(callback);
        if (subscribers.size === 0) {
          subscribersRef.current.delete(messageType);
        }
      }
    };
  }, []);

  // Auto-connect and cleanup
  useEffect(() => {
    if (autoConnect && isAuthenticated) {
      connect();
    }

    return () => {
      disconnect();
    };
  }, [autoConnect, isAuthenticated, connect, disconnect]);

  return {
    ...status,
    connected: status.connected,
    isConnected,
    sendMessage,
    connect,
    disconnect,
    subscribe,
  };
}

// Specialized hooks for specific message types
export function useJobProgress() {
  const { subscribe } = useWebSocket();
  const [jobUpdates, setJobUpdates] = useState<Map<string, any>>(new Map());

  useEffect(() => {
    const unsubscribers = [
      subscribe('job_started', (message) => {
        setJobUpdates(prev => new Map(prev.set(message.job_id, {
          ...prev.get(message.job_id),
          status: 'started',
          message: message.message,
          timestamp: new Date().toISOString(),
        })));
      }),
      
      subscribe('job_progress', (message) => {
        setJobUpdates(prev => new Map(prev.set(message.job_id, {
          ...prev.get(message.job_id),
          status: 'processing',
          progress: message.progress,
          step: message.step,
          timestamp: new Date().toISOString(),
        })));
      }),
      
      subscribe('job_completed', (message) => {
        setJobUpdates(prev => new Map(prev.set(message.job_id, {
          ...prev.get(message.job_id),
          status: 'completed',
          message: message.message,
          download_url: message.download_url,
          timestamp: new Date().toISOString(),
        })));
      }),
      
      subscribe('job_failed', (message) => {
        setJobUpdates(prev => new Map(prev.set(message.job_id, {
          ...prev.get(message.job_id),
          status: 'failed',
          error: message.error,
          timestamp: new Date().toISOString(),
        })));
      }),
    ];

    return () => {
      unsubscribers.forEach(unsub => unsub());
    };
  }, [subscribe]);

  return {
    jobUpdates,
    getJobUpdate: (jobId: string) => jobUpdates.get(jobId),
    clearJobUpdate: (jobId: string) => {
      setJobUpdates(prev => {
        const newMap = new Map(prev);
        newMap.delete(jobId);
        return newMap;
      });
    },
  };
}

export function useBulkProgress() {
  const { subscribe } = useWebSocket();
  const [bulkUpdates, setBulkUpdates] = useState<Map<string, any>>(new Map());

  useEffect(() => {
    const unsubscribers = [
      subscribe('bulk_processing_started', (message) => {
        setBulkUpdates(prev => new Map(prev.set(message.bulk_job_id, {
          status: 'started',
          total_jobs: message.total_jobs,
          timestamp: new Date().toISOString(),
        })));
      }),
      
      subscribe('bulk_job_completed', (message) => {
        setBulkUpdates(prev => {
          const existing = prev.get(message.bulk_job_id) || {};
          return new Map(prev.set(message.bulk_job_id, {
            ...existing,
            completed: message.completed,
            total: message.total,
            status: 'processing',
            timestamp: new Date().toISOString(),
          }));
        });
      }),
      
      subscribe('bulk_processing_completed', (message) => {
        setBulkUpdates(prev => new Map(prev.set(message.bulk_job_id, {
          ...prev.get(message.bulk_job_id),
          status: 'completed',
          completed_jobs: message.completed_jobs,
          failed_jobs: message.failed_jobs,
          success_rate: message.success_rate,
          emails_sent: message.emails_sent,
          timestamp: new Date().toISOString(),
        })));
      }),
      
      subscribe('bulk_processing_failed', (message) => {
        setBulkUpdates(prev => new Map(prev.set(message.bulk_job_id, {
          ...prev.get(message.bulk_job_id),
          status: 'failed',
          error: message.error,
          timestamp: new Date().toISOString(),
        })));
      }),
    ];

    return () => {
      unsubscribers.forEach(unsub => unsub());
    };
  }, [subscribe]);

  return {
    bulkUpdates,
    getBulkUpdate: (bulkJobId: string) => bulkUpdates.get(bulkJobId),
    clearBulkUpdate: (bulkJobId: string) => {
      setBulkUpdates(prev => {
        const newMap = new Map(prev);
        newMap.delete(bulkJobId);
        return newMap;
      });
    },
  };
}

export function useEmailProgress() {
  const { subscribe } = useWebSocket();
  const [emailUpdates, setEmailUpdates] = useState<Map<string, any>>(new Map());

  useEffect(() => {
    const unsubscribers = [
      subscribe('email_started', (message) => {
        setEmailUpdates(prev => new Map(prev.set(message.job_id, {
          status: 'started',
          message: message.message,
          timestamp: new Date().toISOString(),
        })));
      }),
      
      subscribe('email_sent', (message) => {
        setEmailUpdates(prev => new Map(prev.set(message.job_id, {
          status: 'sent',
          message: message.message,
          email_id: message.email_id,
          timestamp: new Date().toISOString(),
        })));
      }),
      
      subscribe('email_failed', (message) => {
        setEmailUpdates(prev => new Map(prev.set(message.job_id, {
          status: 'failed',
          error: message.error,
          timestamp: new Date().toISOString(),
        })));
      }),
    ];

    return () => {
      unsubscribers.forEach(unsub => unsub());
    };
  }, [subscribe]);

  return {
    emailUpdates,
    getEmailUpdate: (jobId: string) => emailUpdates.get(jobId),
    clearEmailUpdate: (jobId: string) => {
      setEmailUpdates(prev => {
        const newMap = new Map(prev);
        newMap.delete(jobId);
        return newMap;
      });
    },
  };
}
