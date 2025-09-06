'use client';

import React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './button';

export interface ToastProps {
  id: string;
  title?: string;
  description?: string;
  action?: React.ReactNode;
  variant?: 'default' | 'destructive' | 'success' | 'warning';
  className?: string;
  children?: React.ReactNode;
  onClose?: () => void;
}

export function Toast({
  id,
  title,
  description,
  action,
  variant = 'default',
  className,
  children,
  onClose,
  ...props
}: ToastProps) {
  const variantStyles = {
    default: 'bg-background text-foreground border',
    destructive: 'destructive bg-destructive text-destructive-foreground border-destructive',
    success: 'bg-green-50 text-green-900 border-green-200',
    warning: 'bg-yellow-50 text-yellow-900 border-yellow-200',
  };

  return (
    <div
      className={cn(
        'toast',
        variantStyles[variant],
        className
      )}
      {...props}
    >
      {children}
      
      {onClose && (
        <Button
          variant="ghost"
          size="sm"
          className="absolute right-2 top-2 h-6 w-6 p-0"
          onClick={onClose}
        >
          <X className="h-3 w-3" />
        </Button>
      )}
    </div>
  );
}
