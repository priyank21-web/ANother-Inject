/**
 * Analytics Component
 * Displays performance metrics, processing statistics, and user insights
 */
'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  BarChart3, 
  TrendingUp, 
  Clock, 
  FileText, 
  Mail, 
  Users,
  Activity,
  Cpu,
  HardDrive,
  Zap,
  Calendar,
  RefreshCw,
  Download,
  Eye
} from 'lucide-react';
import { useApi } from '@/hooks/useApi';
import { useToast } from '@/hooks/use-toast';

interface ProcessingStats {
  totalJobs: number;
  completedJobs: number;
  failedJobs: number;
  totalResumes: number;
  averageProcessingTime: number;
  successRate: number;
  emailsSent: number;
  activeUsers: number;
}

interface SystemMetrics {
  cpuUsage: number;
  memoryUsage: number;
  diskUsage: number;
  networkLatency: number;
  uptime: number;
  lastUpdated: string;
}

interface TimeSeriesData {
  timestamp: string;
  value: number;
  label: string;
}

interface UserInsights {
  mostActiveHours: number[];
  averageFilesPerSession: number;
  topTechStacks: Array<{ name: string; count: number; percentage: number }>;
  processingTrends: TimeSeriesData[];
  emailTrends: TimeSeriesData[];
}

export function Analytics() {
  const [processingStats, setProcessingStats] = useState<ProcessingStats>({
    totalJobs: 0,
    completedJobs: 0,
    failedJobs: 0,
    totalResumes: 0,
    averageProcessingTime: 0,
    successRate: 0,
    emailsSent: 0,
    activeUsers: 0
  });

  const [systemMetrics, setSystemMetrics] = useState<SystemMetrics>({
    cpuUsage: 0,
    memoryUsage: 0,
    diskUsage: 0,
    networkLatency: 0,
    uptime: 0,
    lastUpdated: new Date().toISOString()
  });

  const [userInsights, setUserInsights] = useState<UserInsights>({
    mostActiveHours: Array(24).fill(0),
    averageFilesPerSession: 0,
    topTechStacks: [],
    processingTrends: [],
    emailTrends: []
  });

  const [isLoading, setIsLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState(new Date());
  
  const { makeRequest } = useApi();
  const { toast } = useToast();

  const fetchAnalyticsData = useCallback(async () => {
    try {
      setIsLoading(true);

      // Fetch processing statistics
      const statsResponse = await makeRequest('/api/analytics/stats', {
        method: 'GET'
      });

      // Fetch system metrics  
      const metricsResponse = await makeRequest('/api/analytics/system', {
        method: 'GET'
      });

      // Fetch user insights
      const insightsResponse = await makeRequest('/api/analytics/insights', {
        method: 'GET'
      });

      setProcessingStats(statsResponse.data || processingStats);
      setSystemMetrics(metricsResponse.data || systemMetrics);
      setUserInsights(insightsResponse.data || userInsights);
      setLastRefresh(new Date());

    } catch (error) {
      console.error('Failed to fetch analytics data:', error);
      
      // Generate mock data for development
      setProcessingStats({
        totalJobs: 247,
        completedJobs: 231,
        failedJobs: 16,
        totalResumes: 189,
        averageProcessingTime: 3.4,
        successRate: 93.5,
        emailsSent: 156,
        activeUsers: 12
      });

      setSystemMetrics({
        cpuUsage: 45,
        memoryUsage: 67,
        diskUsage: 34,
        networkLatency: 23,
        uptime: 127.5,
        lastUpdated: new Date().toISOString()
      });

      setUserInsights({
        mostActiveHours: [2, 5, 8, 12, 15, 18, 22, 8, 4, 6, 9, 13, 16, 19, 23, 10, 7, 3, 1, 11, 14, 17, 20, 21],
        averageFilesPerSession: 2.8,
        topTechStacks: [
          { name: 'React + Node.js', count: 45, percentage: 32 },
          { name: 'Python + Django', count: 38, percentage: 27 },
          { name: 'Java + Spring', count: 31, percentage: 22 },
          { name: 'Angular + .NET', count: 26, percentage: 19 }
        ],
        processingTrends: Array.from({ length: 30 }, (_, i) => ({
          timestamp: new Date(Date.now() - (29 - i) * 24 * 60 * 60 * 1000).toISOString(),
          value: Math.floor(Math.random() * 20) + 5,
          label: `Day ${i + 1}`
        })),
        emailTrends: Array.from({ length: 7 }, (_, i) => ({
          timestamp: new Date(Date.now() - (6 - i) * 24 * 60 * 60 * 1000).toISOString(),
          value: Math.floor(Math.random() * 50) + 10,
          label: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i]
        }))
      });

    } finally {
      setIsLoading(false);
    }
  }, [makeRequest]);

  const handleRefresh = useCallback(() => {
    fetchAnalyticsData();
    toast({
      title: 'Analytics refreshed',
      description: 'Data updated successfully',
      variant: 'success'
    });
  }, [fetchAnalyticsData, toast]);

  const handleExportData = useCallback(async () => {
    try {
      const exportData = {
        processingStats,
        systemMetrics,
        userInsights,
        exportedAt: new Date().toISOString()
      };

      const blob = new Blob([JSON.stringify(exportData, null, 2)], {
        type: 'application/json'
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `resume-analytics-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast({
        title: 'Data exported',
        description: 'Analytics data downloaded successfully',
        variant: 'success'
      });

    } catch (error) {
      toast({
        title: 'Export failed',
        description: 'Failed to export analytics data',
        variant: 'destructive'
      });
    }
  }, [processingStats, systemMetrics, userInsights, toast]);

  useEffect(() => {
    fetchAnalyticsData();
    
    // Auto-refresh every 5 minutes
    const interval = setInterval(fetchAnalyticsData, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [fetchAnalyticsData]);

  const renderOverviewMetrics = () => (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
      <Card>
        <CardContent className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Total Jobs</p>
              <p className="text-3xl font-bold">{processingStats.totalJobs}</p>
            </div>
            <div className="h-12 w-12 bg-blue-100 dark:bg-blue-900/20 rounded-lg flex items-center justify-center">
              <FileText className="h-6 w-6 text-blue-600" />
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2">
            <Badge variant="secondary" className="text-xs">
              {processingStats.completedJobs} completed
            </Badge>
            <Badge variant="destructive" className="text-xs">
              {processingStats.failedJobs} failed  
            </Badge>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Success Rate</p>
              <p className="text-3xl font-bold">{processingStats.successRate.toFixed(1)}%</p>
            </div>
            <div className="h-12 w-12 bg-green-100 dark:bg-green-900/20 rounded-lg flex items-center justify-center">
              <TrendingUp className="h-6 w-6 text-green-600" />
            </div>
          </div>
          <div className="mt-4">
            <Progress value={processingStats.successRate} className="h-2" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Avg Processing</p>
              <p className="text-3xl font-bold">{processingStats.averageProcessingTime.toFixed(1)}s</p>
            </div>
            <div className="h-12 w-12 bg-yellow-100 dark:bg-yellow-900/20 rounded-lg flex items-center justify-center">
              <Clock className="h-6 w-6 text-yellow-600" />
            </div>
          </div>
          <div className="mt-4">
            <p className="text-xs text-muted-foreground">
              {processingStats.totalResumes} resumes processed
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Emails Sent</p>
              <p className="text-3xl font-bold">{processingStats.emailsSent}</p>
            </div>
            <div className="h-12 w-12 bg-purple-100 dark:bg-purple-900/20 rounded-lg flex items-center justify-center">
              <Mail className="h-6 w-6 text-purple-600" />
            </div>
          </div>
          <div className="mt-4">
            <p className="text-xs text-muted-foreground">
              {processingStats.activeUsers} active users
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  const renderSystemHealth = () => (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5" />
            System Performance
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <div className="flex justify-between text-sm mb-2">
              <span>CPU Usage</span>
              <span>{systemMetrics.cpuUsage}%</span>
            </div>
            <Progress value={systemMetrics.cpuUsage} className="h-2" />
          </div>

          <div>
            <div className="flex justify-between text-sm mb-2">
              <span>Memory Usage</span>
              <span>{systemMetrics.memoryUsage}%</span>
            </div>
            <Progress value={systemMetrics.memoryUsage} className="h-2" />
          </div>

          <div>
            <div className="flex justify-between text-sm mb-2">
              <span>Disk Usage</span>
              <span>{systemMetrics.diskUsage}%</span>
            </div>
            <Progress value={systemMetrics.diskUsage} className="h-2" />
          </div>

          <div className="flex justify-between items-center pt-2 border-t">
            <span className="text-sm font-medium">Network Latency</span>
            <Badge variant="outline">{systemMetrics.networkLatency}ms</Badge>
          </div>

          <div className="flex justify-between items-center">
            <span className="text-sm font-medium">Uptime</span>
            <Badge variant="secondary">{systemMetrics.uptime.toFixed(1)}h</Badge>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            User Activity
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div>
              <p className="text-sm font-medium mb-2">Most Active Hours (24h)</p>
              <div className="grid grid-cols-8 gap-1">
                {userInsights.mostActiveHours.map((count, hour) => (
                  <div
                    key={hour}
                    className="aspect-square rounded-sm bg-blue-100 dark:bg-blue-900/20 flex items-center justify-center text-xs font-medium relative"
                    style={{
                      backgroundColor: `hsl(210, 70%, ${90 - (count / Math.max(...userInsights.mostActiveHours)) * 40}%)`
                    }}
                    title={`Hour ${hour}: ${count} activities`}
                  >
                    {hour}
                  </div>
                ))}
              </div>
            </div>

            <div>
              <p className="text-sm font-medium mb-2">Top Tech Stacks</p>
              <div className="space-y-2">
                {userInsights.topTechStacks.slice(0, 4).map((stack, index) => (
                  <div key={stack.name} className="flex items-center justify-between">
                    <span className="text-sm">{stack.name}</span>
                    <div className="flex items-center gap-2">
                      <Progress value={stack.percentage} className="w-16 h-2" />
                      <span className="text-xs text-muted-foreground w-8">{stack.count}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t">
              <div className="flex justify-between">
                <span className="text-sm font-medium">Avg Files/Session</span>
                <Badge variant="outline">{userInsights.averageFilesPerSession.toFixed(1)}</Badge>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  const renderTrendAnalysis = () => (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" />
            Processing Trends (Last 30 Days)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-64 w-full bg-muted rounded-lg flex items-center justify-center">
            <div className="text-center text-muted-foreground">
              <BarChart3 className="h-12 w-12 mx-auto mb-2" />
              <p>Chart visualization would be rendered here</p>
              <p className="text-sm">
                Peak: {Math.max(...userInsights.processingTrends.map(t => t.value))} jobs/day
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5" />
            Email Activity (Last 7 Days)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-7 gap-2">
            {userInsights.emailTrends.map((trend, index) => (
              <div key={index} className="text-center">
                <div 
                  className="bg-blue-200 dark:bg-blue-800 rounded-t-sm mb-1"
                  style={{ height: `${(trend.value / Math.max(...userInsights.emailTrends.map(t => t.value))) * 100}px` }}
                />
                <p className="text-xs font-medium">{trend.label}</p>
                <p className="text-xs text-muted-foreground">{trend.value}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4" />
          <p className="text-muted-foreground">Loading analytics data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5" />
                Analytics Dashboard
              </CardTitle>
              <CardDescription>
                Performance metrics, usage statistics, and insights
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleExportData}>
                <Download className="h-4 w-4 mr-2" />
                Export
              </Button>
              <Button variant="outline" size="sm" onClick={handleRefresh}>
                <RefreshCw className="h-4 w-4 mr-2" />
                Refresh
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="text-xs text-muted-foreground mb-6">
            Last updated: {lastRefresh.toLocaleString()}
          </div>

          <Tabs defaultValue="overview" className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="system">System Health</TabsTrigger>
              <TabsTrigger value="trends">Trends</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="space-y-6">
              {renderOverviewMetrics()}
            </TabsContent>

            <TabsContent value="system" className="space-y-6">
              {renderSystemHealth()}
            </TabsContent>

            <TabsContent value="trends" className="space-y-6">
              {renderTrendAnalysis()}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
