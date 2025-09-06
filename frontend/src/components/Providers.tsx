/**
 * Global providers wrapper
 */
'use client';

import React from 'react';
import { AuthProvider } from '@/contexts/AuthContext';
import { WebSocketProvider } from '@/contexts/WebSocketContext';
import { AppLayout } from '@/components/layout/AppLayout';

interface ProvidersProps {
  children: React.ReactNode;
}

export function Providers({ children }: ProvidersProps) {
  return (
    <AuthProvider>
      <WebSocketProvider>
        <AppLayout>{children}</AppLayout>
      </WebSocketProvider>
    </AuthProvider>
  );
}
