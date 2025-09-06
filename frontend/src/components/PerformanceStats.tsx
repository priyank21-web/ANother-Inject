'use client';

import React, { useState, useEffect } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  BarChart3,
  Activity,
  Clock,
  TrendingUp,
  Download,
  RefreshCw,
  Zap,
  Database,
  Cpu,
  HardDrive,
  Network,
  Timer,
  FileText,
  Users,
  Calendar,
} from 'lucide-react';
import { useApi } from '@/hooks/useApi';
import { useToast } from '@/hooks/use-toast';

interface PerformanceMetrics {
  processing: {
    totalDocuments: number;
    documentsPerSecond: number;
    averageProcessingTime: number;
    totalProcessingTime: number;
    successRate: number;
    errorRate: number;
    queueLength: number;
  };
  system: {
    cpuUsage: number;
    memoryUsage: number;
    diskUsage: number;
    networkThroughput: number;
    activeConnections: number;
    uptime: number;
  };
  historical: {
    date: string;
    documentsProcessed: number;
    averageTime: number;
    errorCount: number;
    peakMemory: number;
  }[];
  breakdown: {
    stage: string;
    averageTime: number;
    percentage: number;
    count: number;
  }[];
}

interface PerformanceStatsProps {
  className?: string;
}

export const PerformanceStats: React.FC<PerformanceStatsProps> = ({
  className = '',
}) => {
  const [metrics, setMetrics] = useState<PerformanceMetrics | null>(null);
  const [timeRange, setTimeRange] = useState('24h');
  const [isLoading, setIsLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const { apiCall } = useApi();
  const { toast } = useToast();

  const fetchMetrics = async () => {
    setIsLoading(true);
    try {
      const response = await apiCall(`/analytics/performance?range=${timeRange}`, {
        method: 'GET',
      });

      if (response.success) {
        setMetrics(response.data);
      } else {
        throw new Error(response.error || 'Failed to fetch performance metrics');
      }
    } catch (error) {
      console.error('Error fetching performance metrics:', error);
      toast({
        title: 'Error',
        description: 'Failed to load performance statistics',
        variant: 'destructive',
      });
      
      // Fallback mock data for development
      setMetrics({
        processing: {
          totalDocuments: 1247,
          documentsPerSecond: 8.4,
          averageProcessingTime: 2.3,
          totalProcessingTime: 28740,
          successRate: 94.8,
          errorRate: 5.2,
          queueLength: 12,
        },
        system: {
          cpuUsage: 67.2,
          memoryUsage: 78.5,
          diskUsage: 45.3,
          networkThroughput: 12.4,
          activeConnections: 34,
          uptime: 172800,
        },
        historical: [
          { date: '2024-01-15', documentsProcessed: 234, averageTime: 2.1, errorCount: 12, peakMemory: 67.2 },
          { date: '2024-01-16', documentsProcessed: 189, averageTime: 2.4, errorCount: 8, peakMemory: 71.8 },
          { date: '2024-01-17', documentsProcessed: 267, averageTime: 2.0, errorCount: 15, peakMemory: 69.4 },
          { date: '2024-01-18', documentsProcessed: 298, averageTime: 2.3, errorCount: 11, peakMemory: 72.1 },
          { date: '2024-01-19', documentsProcessed: 259, averageTime: 2.2, errorCount: 9, peakMemory: 68.7 },
        ],
        breakdown: [
          { stage: 'File Upload', averageTime: 0.3, percentage: 13.0, count: 1247 },
          { stage: 'Format Detection', averageTime: 0.1, percentage: 4.3, count: 1247 },
          { stage: 'Content Parsing', averageTime: 0.8, percentage: 34.8, count: 1247 },
          { stage: 'Requirements Processing', averageTime: 1.0, percentage: 43.5, count: 1247 },
          { stage: 'Output Generation', averageTime: 0.1, percentage: 4.3, count: 1247 },
        ],
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchMetrics();
  }, [timeRange]);

  useEffect(() => {
    if (autoRefresh) {
      const interval = setInterval(fetchMetrics, 30000); // Refresh every 30 seconds
      return () => clearInterval(interval);
    }
  }, [autoRefresh, timeRange]);

  const exportMetrics = async () => {
    try {
      const response = await apiCall(`/analytics/performance/export?range=${timeRange}`, {
        method: 'GET',
      });

      if (response.success) {
        const blob = new Blob([JSON.stringify(response.data, null, 2)], {
          type: 'application/json',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `performance-stats-${new Date().toISOString().split('T')[0]}.json`;
        a.click();
        URL.revokeObjectURL(url);
        
        toast({
          title: 'Success',
          description: 'Performance statistics exported successfully',
        });
      }
    } catch (error) {
      console.error('Error exporting metrics:', error);
      toast({
        title: 'Error',
        description: 'Failed to export performance statistics',
        variant: 'destructive',
      });
    }
  };

  const formatTime = (seconds: number): string => {
    if (seconds < 60) return `${seconds.toFixed(1)}s`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${(seconds % 60).toFixed(0)}s`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
    return `${Math.floor(seconds / 86400)}d ${Math.floor((seconds % 86400) / 3600)}h`;
  };

  const formatUptime = (seconds: number): string => {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${days}d ${hours}h ${minutes}m`;
  };

  if (!metrics) {
    return (
      <div className={`flex items-center justify-center h-96 ${className}`}>
        <div className="text-center">
          <RefreshCw className="h-8 w-8 animate-spin mx-auto mb-4" />
          <p className="text-muted-foreground">Loading performance statistics...</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Header Controls */}
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-4">
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <BarChart3 className="h-6 w-6" />
            Performance Statistics
          </h2>
          <Badge variant={metrics.system.cpuUsage > 80 ? 'destructive' : 'secondary'}>
            {metrics.system.cpuUsage > 80 ? 'High Load' : 'Normal Load'}
          </Badge>
        </div>
        
        <div className="flex items-center gap-2">
          <Select value={timeRange} onValueChange={setTimeRange}>
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1h">Last Hour</SelectItem>
              <SelectItem value="24h">Last 24h</SelectItem>
              <SelectItem value="7d">Last 7 days</SelectItem>
              <SelectItem value="30d">Last 30 days</SelectItem>
            </SelectContent>
          </Select>
          
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAutoRefresh(!autoRefresh)}
          >
            <Activity className={`h-4 w-4 mr-2 ${autoRefresh ? 'animate-pulse' : ''}`} />
            Auto Refresh
          </Button>
          
          <Button variant="outline" size="sm" onClick={fetchMetrics} disabled={isLoading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          
          <Button variant="outline" size="sm" onClick={exportMetrics}>
            <Download className="h-4 w-4 mr-2" />
            Export
          </Button>
        </div>
      </div>

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="processing">Processing</TabsTrigger>
          <TabsTrigger value="system">System</TabsTrigger>
          <TabsTrigger value="historical">Historical</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Documents</CardTitle>
                <FileText className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{metrics.processing.totalDocuments.toLocaleString()}</div>
                <p className="text-xs text-muted-foreground">
                  {metrics.processing.documentsPerSecond.toFixed(1)} docs/sec
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Success Rate</CardTitle>
                <TrendingUp className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{metrics.processing.successRate.toFixed(1)}%</div>
                <Progress value={metrics.processing.successRate} className="mt-2" />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Avg Processing Time</CardTitle>
                <Timer className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{metrics.processing.averageProcessingTime.toFixed(1)}s</div>
                <p className="text-xs text-muted-foreground">
                  {formatTime(metrics.processing.totalProcessingTime)} total
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">System Uptime</CardTitle>
                <Zap className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{formatUptime(metrics.system.uptime)}</div>
                <p className="text-xs text-muted-foreground">
                  {metrics.system.activeConnections} active connections
                </p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Processing Tab */}
        <TabsContent value="processing" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Processing Breakdown</CardTitle>
                <CardDescription>Time spent in each processing stage</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {metrics.breakdown.map((stage, index) => (
                    <div key={index} className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span>{stage.stage}</span>
                        <span className="font-medium">{stage.averageTime.toFixed(1)}s</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Progress value={stage.percentage} className="flex-1" />
                        <span className="text-xs text-muted-foreground w-12">
                          {stage.percentage.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Queue Status</CardTitle>
                <CardDescription>Current processing queue information</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">Documents in Queue</span>
                  <Badge variant="outline">{metrics.processing.queueLength}</Badge>
                </div>
                
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">Processing Rate</span>
                  <span className="text-sm">{metrics.processing.documentsPerSecond.toFixed(1)} docs/sec</span>
                </div>
                
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">Error Rate</span>
                  <Badge variant={metrics.processing.errorRate > 10 ? 'destructive' : 'secondary'}>
                    {metrics.processing.errorRate.toFixed(1)}%
                  </Badge>
                </div>

                <div className="pt-4 border-t">
                  <div className="text-sm text-muted-foreground mb-2">Estimated Queue Time</div>
                  <div className="text-2xl font-bold">
                    {metrics.processing.queueLength > 0 
                      ? formatTime(metrics.processing.queueLength / metrics.processing.documentsPerSecond)
                      : '0s'
                    }
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* System Tab */}
        <TabsContent value="system" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Cpu className="h-5 w-5" />
                  CPU Usage
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Current Usage</span>
                    <span className="font-medium">{metrics.system.cpuUsage.toFixed(1)}%</span>
                  </div>
                  <Progress 
                    value={metrics.system.cpuUsage} 
                    className={metrics.system.cpuUsage > 80 ? 'bg-red-100' : ''}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Database className="h-5 w-5" />
                  Memory Usage
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Current Usage</span>
                    <span className="font-medium">{metrics.system.memoryUsage.toFixed(1)}%</span>
                  </div>
                  <Progress 
                    value={metrics.system.memoryUsage}
                    className={metrics.system.memoryUsage > 85 ? 'bg-red-100' : ''}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <HardDrive className="h-5 w-5" />
                  Disk Usage
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Current Usage</span>
                    <span className="font-medium">{metrics.system.diskUsage.toFixed(1)}%</span>
                  </div>
                  <Progress 
                    value={metrics.system.diskUsage}
                    className={metrics.system.diskUsage > 90 ? 'bg-red-100' : ''}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Network className="h-5 w-5" />
                  Network Throughput
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold mb-2">
                  {metrics.system.networkThroughput.toFixed(1)} MB/s
                </div>
                <p className="text-sm text-muted-foreground">
                  {metrics.system.activeConnections} active connections
                </p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Historical Tab */}
        <TabsContent value="historical" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Historical Performance</CardTitle>
              <CardDescription>Performance trends over the selected time period</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {metrics.historical.map((day, index) => (
                  <div key={index} className="flex items-center justify-between p-3 border rounded-lg">
                    <div className="flex items-center gap-3">
                      <Calendar className="h-4 w-4 text-muted-foreground" />
                      <span className="font-medium">{day.date}</span>
                    </div>
                    
                    <div className="flex items-center gap-6 text-sm">
                      <div className="text-center">
                        <div className="font-medium">{day.documentsProcessed}</div>
                        <div className="text-muted-foreground">Documents</div>
                      </div>
                      
                      <div className="text-center">
                        <div className="font-medium">{day.averageTime.toFixed(1)}s</div>
                        <div className="text-muted-foreground">Avg Time</div>
                      </div>
                      
                      <div className="text-center">
                        <div className="font-medium">{day.errorCount}</div>
                        <div className="text-muted-foreground">Errors</div>
                      </div>
                      
                      <div className="text-center">
                        <div className="font-medium">{day.peakMemory.toFixed(1)}%</div>
                        <div className="text-muted-foreground">Peak Memory</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default PerformanceStats;
