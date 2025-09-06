'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Home,
  FileText,
  Upload,
  Settings,
  BarChart3,
  Mail,
  Users,
  Activity,
  HelpCircle,
  Zap,
  Eye,
  AlertTriangle,
  TrendingUp,
  Shield,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const navigationItems = [
  {
    title: 'Dashboard',
    href: '/dashboard',
    icon: Home,
    description: 'Overview and quick actions',
  },
  {
    title: 'File Upload',
    href: '/dashboard/upload',
    icon: Upload,
    description: 'Upload and process documents',
  },
  {
    title: 'Requirements',
    href: '/requirements',
    icon: FileText,
    description: 'Manage job requirements',
  },
  {
    title: 'Bulk Processing',
    href: '/dashboard/bulk',
    icon: Zap,
    description: 'Process multiple files',
  },
  {
    title: 'Email Manager',
    href: '/dashboard/email',
    icon: Mail,
    description: 'Configure email settings',
  },
  {
    title: 'Preview System',
    href: '/dashboard/preview',
    icon: Eye,
    description: 'Preview document changes',
  },
  {
    title: 'Analytics',
    href: '/dashboard/analytics',
    icon: BarChart3,
    description: 'Performance metrics',
  },
  {
    title: 'System Health',
    href: '/dashboard/health',
    icon: Activity,
    description: 'System monitoring',
  },
  {
    title: 'Performance',
    href: '/dashboard/performance',
    icon: TrendingUp,
    description: 'Performance statistics',
  },
  {
    title: 'Error Handling',
    href: '/dashboard/errors',
    icon: AlertTriangle,
    description: 'Error management',
  },
  {
    title: 'Settings',
    href: '/dashboard/settings',
    icon: Settings,
    description: 'Application settings',
  },
];

interface SidebarProps {
  className?: string;
}

export function Sidebar({ className }: SidebarProps) {
  const pathname = usePathname();

  return (
    <div className={cn('flex h-full flex-col bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700', className)}>
      {/* Logo */}
      <div className="flex h-16 items-center border-b border-gray-200 dark:border-gray-700 px-6">
        <div className="flex items-center space-x-2">
          <div className="flex h-8 w-8 items-center justify-center rounded bg-blue-600">
            <Shield className="h-5 w-5 text-white" />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-gray-900 dark:text-white">
              Resume Pro
            </span>
            <span className="text-xs text-gray-500 dark:text-gray-400">
              v2.0.0
            </span>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-2 p-4">
        <div className="space-y-1">
          {navigationItems.map((item) => {
            const isActive = pathname === item.href;
            const Icon = item.icon;
            
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center space-x-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-blue-100 text-blue-900 dark:bg-blue-900 dark:text-blue-100'
                    : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-white'
                )}
              >
                <Icon className="h-4 w-4" />
                <span>{item.title}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Status indicator */}
      <div className="border-t border-gray-200 dark:border-gray-700 p-4">
        <div className="flex items-center space-x-3 rounded-lg bg-green-50 dark:bg-green-900 px-3 py-2">
          <div className="flex h-2 w-2 rounded-full bg-green-400" />
          <span className="text-xs font-medium text-green-700 dark:text-green-300">
            System Online
          </span>
        </div>
        
        <div className="mt-3 text-center">
          <Link
            href="/help"
            className="inline-flex items-center space-x-1 text-xs text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300"
          >
            <HelpCircle className="h-3 w-3" />
            <span>Help & Support</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
