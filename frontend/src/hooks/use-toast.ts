/**
 * Toast notification utility hook
 * Provides toast notifications for the application
 */
'use client';

import React, { useState, useCallback, useEffect } from 'react';

export interface Toast {
  id: string;
  title?: string;
  description?: string;
  variant?: 'default' | 'destructive' | 'success';
  duration?: number;
}

interface ToastState {
  toasts: Toast[];
}

const toastState: ToastState = {
  toasts: []
};

let listeners: Array<(toasts: Toast[]) => void> = [];
let toastCount = 0;

const addToast = (toast: Omit<Toast, 'id'>) => {
  const id = (++toastCount).toString();
  const newToast: Toast = {
    id,
    duration: 5000,
    ...toast
  };

  toastState.toasts = [...toastState.toasts, newToast];
  listeners.forEach(listener => listener(toastState.toasts));

  // Auto remove after duration
  if (newToast.duration && newToast.duration > 0) {
    setTimeout(() => {
      removeToast(id);
    }, newToast.duration);
  }

  return id;
};

const removeToast = (id: string) => {
  toastState.toasts = toastState.toasts.filter(toast => toast.id !== id);
  listeners.forEach(listener => listener(toastState.toasts));
};

export const useToast = () => {
  const [toasts, setToasts] = useState<Toast[]>(toastState.toasts);

  const subscribe = useCallback((listener: (toasts: Toast[]) => void) => {
    listeners.push(listener);
    return () => {
      listeners = listeners.filter(l => l !== listener);
    };
  }, []);

  // Subscribe to toast changes
  useEffect(() => {
    const unsubscribe = subscribe(setToasts);
    return unsubscribe;
  }, [subscribe]);

  const toast = useCallback(
    (props: Omit<Toast, 'id'>) => {
      return addToast(props);
    },
    []
  );

  const dismiss = useCallback((id: string) => {
    removeToast(id);
  }, []);

  return {
    toast,
    dismiss,
    toasts
  };
};
