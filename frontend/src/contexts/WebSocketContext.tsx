/**
 * WebSocket context for global WebSocket connection management
 */
'use client';

import React, { createContext, useContext, ReactNode } from 'react';
import { useWebSocket } from '@/hooks/useWebSocket';

interface WebSocketContextType {
  connected: boolean;
  connecting: boolean;
  error: string | null;
  lastMessage: any;
  sendMessage: (message: any) => void;
  connect: () => void;
  disconnect: () => void;
  subscribe: (messageType: string, callback: (data: any) => void) => () => void;
}

const WebSocketContext = createContext<WebSocketContextType | null>(null);

interface WebSocketProviderProps {
  children: ReactNode;
}

export function WebSocketProvider({ children }: WebSocketProviderProps) {
  const websocketHook = useWebSocket({ url: 'ws://localhost:8000/ws/dev-user-123' });

  const value: WebSocketContextType = {
    connected: websocketHook.isConnected,
    connecting: false,
    error: websocketHook.error,
    lastMessage: websocketHook.lastMessage,
    sendMessage: websocketHook.sendMessage,
    connect: () => {}, // WebSocket auto-connects
    disconnect: () => {}, // WebSocket auto-disconnects
    subscribe: () => () => {}, // Simple subscription
  };

  return (
    <WebSocketContext.Provider value={value}>
      {children}
    </WebSocketContext.Provider>
  );
}

export function useWebSocketContext(): WebSocketContextType {
  const context = useContext(WebSocketContext);
  if (!context) {
    throw new Error('useWebSocketContext must be used within a WebSocketProvider');
  }
  return context;
}
