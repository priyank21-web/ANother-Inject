/**
 * Dashboard page - main landing page after login
 */
'use client';

import React, { useEffect, useState } from 'react';
import { useRequireAuth } from '@/contexts/AuthContext';
import { useApi } from '@/hooks/useApi';
import { useWebSocket } from '@/hooks/useWebSocket';
import { ResumeProcessor } from '@/components/resume/ResumeProcessor';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  FileText,
  Settings,
  TrendingUp,
  Clock,
  CheckCircle,
  XCircle,
  Mail,
  Users,
  BarChart3,
  Activity,
  Wifi,
  WifiOff,
} from 'lucide-react';

interface UserStats {
  total_jobs: number;
  completed_jobs: number;
  failed_jobs: number;
  total_resumes_processed: number;
  average_processing_time: number;
}

interface RecentJob {
  id: string;
  resume_filename: string;
  status: string;
  tech_stacks_applied: string[];
  created_at: string;
  completed_at?: string;
}

export default function DashboardPage() {
  const auth = useRequireAuth();
  const { makeRequest, loading } = useApi();
  const { connected: wsConnected, error: wsError } = useWebSocket();
  
  const [stats, setStats] = useState<UserStats | null>(null);
  const [recentJobs, setRecentJobs] = useState<RecentJob[]>([]);
  const [activeTab, setActiveTab] = useState('overview');

  // Load user statistics
  useEffect(() => {
    const loadStats = async () => {
      try {
        const statsData = await makeRequest<UserStats>('/api/user/stats');
        setStats(statsData);
      } catch (error) {
        console.error('Failed to load stats:', error);
      }
    };

    if (auth.isAuthenticated) {
      loadStats();
    }
  }, [auth.isAuthenticated, makeRequest]);

  // Load recent jobs
  useEffect(() => {
    const loadRecentJobs = async () => {
      try {
        const jobsData = await makeRequest<{ jobs: RecentJob[] }>('/api/jobs/recent?limit=5');
        setRecentJobs(jobsData.jobs || []);
      } catch (error) {
        console.error('Failed to load recent jobs:', error);
      }
    };

    if (auth.isAuthenticated) {
      loadRecentJobs();
    }
  }, [auth.isAuthenticated, makeRequest]);

  const getStatusIcon = (status: string) => {
    switch (status.toLowerCase()) {
      case 'completed':
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'failed':
        return <XCircle className="h-4 w-4 text-red-500" />;
      case 'processing':
        return <Clock className="h-4 w-4 text-blue-500 animate-spin" />;
      default:
        return <Clock className="h-4 w-4 text-yellow-500" />;
    }
  };

  const getStatusBadgeVariant = (status: string) => {
    switch (status.toLowerCase()) {
      case 'completed':
        return 'default';
      case 'failed':
        return 'destructive';
      case 'processing':
        return 'secondary';
      default:
        return 'outline';
    }
  };

  if (auth.isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
      <div className="space-y-6">
        {/* Welcome Section */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">
              Welcome back, {auth.user?.displayName || auth.user?.username}!
            </h1>
            <p className="text-gray-600 dark:text-gray-400 mt-1">
              Customize your resumes for different job opportunities
            </p>
          </div>
          {/* Connection Status */}
          <div className="flex items-center gap-2">
            {wsConnected ? (
              <div className="flex items-center gap-2 text-green-600">
                <Wifi className="h-4 w-4" />
                <span className="text-sm">Connected</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-red-600">
                <WifiOff className="h-4 w-4" />
                <span className="text-sm">Disconnected</span>
              </div>
            )}
          </div>
        </div>

        {/* Stats Cards */}
        {stats && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* ...existing code for cards... */}
          </div>
        )}

        {/* Main Content Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="processor">Resume Processor</TabsTrigger>
            <TabsTrigger value="activity">Recent Activity</TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-4">
            {/* ...existing code for overview tab... */}
          </TabsContent>

          {/* Resume Processor Tab */}
          <TabsContent value="processor">
            <ResumeProcessor />
          </TabsContent>

          {/* Activity Tab */}
          <TabsContent value="activity" className="space-y-4">
            {/* ...existing code for activity tab... */}
          </TabsContent>
        </Tabs>
      </div>
    );
  }
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              {/* Add children content here, for example: */}
              <CardTitle>Card Title</CardTitle>
              <CardDescription>Card description goes here.</CardDescription>
            </CardHeader>
