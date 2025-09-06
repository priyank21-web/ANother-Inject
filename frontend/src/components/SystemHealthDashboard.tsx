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
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  AlertTriangle,
  CheckCircle,
  XCircle,
  Activity,
  Server,
  Database,
  Wifi,
  HardDrive,
  Cpu,
  MemoryStick,
  RefreshCw,
  AlertCircle,
  TrendingUp,
  TrendingDown,
  Clock,
  Shield,
  Trash2,
  Settings,
  Download,
  Play,
  Pause,
  RotateCcw,
  Wrench,
} from 'lucide-react';
import { useApi } from '@/hooks/useApi';
import { useToast } from '@/hooks/use-toast';

interface SystemHealth {
  overall: 'healthy' | 'warning' | 'critical';
  score: number;
  lastCheck: string;
  uptime: number;
}

interface ServiceStatus {
  name: string;
  status: 'running' | 'stopped' | 'error' | 'maintenance';
  health: 'healthy' | 'warning' | 'critical';
  uptime: number;
  lastRestart: string;
  memoryUsage: number;
  cpuUsage: number;
  responseTime: number;
  errorRate: number;
  port?: number;
  pid?: number;
}

interface ResourceMetrics {
  cpu: {
    usage: number;
    cores: number;
    load: number[];
    temperature?: number;
  };
  memory: {
    used: number;
    total: number;
    available: number;
    cached: number;
    swap: {
      used: number;
      total: number;
    };
  };
  disk: {
    used: number;
    total: number;
    available: number;
    io: {
      read: number;
      write: number;
    };
  };
  network: {
    inbound: number;
    outbound: number;
    connections: number;
    errors: number;
  };
}

interface HealthAlert {
  id: string;
  level: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  timestamp: string;
  source: string;
  acknowledged: boolean;
  actions?: {
    label: string;
    action: string;
  }[];
}

interface CleanupSuggestion {
  id: string;
  type: 'disk' | 'memory' | 'database' | 'logs' | 'temp';
  title: string;
  description: string;
  impact: string;
  estimatedSpace: number;
  riskLevel: 'low' | 'medium' | 'high';
  autoExecutable: boolean;
}

interface SystemHealthDashboardProps {
  className?: string;
}

export const SystemHealthDashboard: React.FC<SystemHealthDashboardProps> = ({
  className = '',
}) => {
  const [healthData, setHealthData] = useState<{
    system: SystemHealth;
    services: ServiceStatus[];
    resources: ResourceMetrics;
    alerts: HealthAlert[];
    cleanup: CleanupSuggestion[];
  } | null>(null);
  
  const [isLoading, setIsLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [selectedTab, setSelectedTab] = useState('overview');
  
  const { apiCall } = useApi();
  const { toast } = useToast();

  const fetchHealthData = async () => {
    setIsLoading(true);
    try {
      const response = await apiCall('/system/health', {
        method: 'GET',
      });

      if (response.success) {
        setHealthData(response.data);
      } else {
        throw new Error(response.error || 'Failed to fetch system health data');
      }
    } catch (error) {
      console.error('Error fetching health data:', error);
      toast({
        title: 'Error',
        description: 'Failed to load system health data',
        variant: 'destructive',
      });
      
      // Fallback mock data for development
      setHealthData({
        system: {
          overall: 'warning',
          score: 87,
          lastCheck: new Date().toISOString(),
          uptime: 345600,
        },
        services: [
          {
            name: 'FastAPI Backend',
            status: 'running',
            health: 'healthy',
            uptime: 345600,
            lastRestart: '2024-01-15T10:30:00Z',
            memoryUsage: 256,
            cpuUsage: 15.2,
            responseTime: 45,
            errorRate: 0.02,
            port: 8000,
            pid: 12345,
          },
          {
            name: 'Redis Cache',
            status: 'running',
            health: 'healthy',
            uptime: 345600,
            lastRestart: '2024-01-15T10:30:00Z',
            memoryUsage: 128,
            cpuUsage: 5.1,
            responseTime: 2,
            errorRate: 0.001,
            port: 6379,
            pid: 12346,
          },
          {
            name: 'Celery Workers',
            status: 'running',
            health: 'warning',
            uptime: 325600,
            lastRestart: '2024-01-15T16:00:00Z',
            memoryUsage: 512,
            cpuUsage: 45.8,
            responseTime: 120,
            errorRate: 0.15,
            pid: 12347,
          },
          {
            name: 'PostgreSQL',
            status: 'running',
            health: 'healthy',
            uptime: 345600,
            lastRestart: '2024-01-15T10:30:00Z',
            memoryUsage: 1024,
            cpuUsage: 8.3,
            responseTime: 15,
            errorRate: 0.005,
            port: 5432,
            pid: 12348,
          },
        ],
        resources: {
          cpu: {
            usage: 34.5,
            cores: 8,
            load: [0.45, 0.52, 0.38],
            temperature: 62,
          },
          memory: {
            used: 6400,
            total: 16384,
            available: 9984,
            cached: 2048,
            swap: {
              used: 512,
              total: 4096,
            },
          },
          disk: {
            used: 128000,
            total: 512000,
            available: 384000,
            io: {
              read: 45.2,
              write: 23.8,
            },
          },
          network: {
            inbound: 12.4,
            outbound: 8.7,
            connections: 156,
            errors: 3,
          },
        },
        alerts: [
          {
            id: '1',
            level: 'warning',
            title: 'High Memory Usage',
            message: 'Celery workers are using more memory than expected',
            timestamp: '2024-01-19T14:30:00Z',
            source: 'Celery Workers',
            acknowledged: false,
            actions: [
              { label: 'Restart Workers', action: 'restart_celery' },
              { label: 'Scale Down', action: 'scale_celery_down' },
            ],
          },
          {
            id: '2',
            level: 'info',
            title: 'Database Maintenance',
            message: 'Scheduled vacuum operation completed successfully',
            timestamp: '2024-01-19T12:00:00Z',
            source: 'PostgreSQL',
            acknowledged: true,
          },
          {
            id: '3',
            level: 'warning',
            title: 'Disk Space',
            message: 'Disk usage is above 75% threshold',
            timestamp: '2024-01-19T11:45:00Z',
            source: 'System',
            acknowledged: false,
            actions: [
              { label: 'Clean Temp Files', action: 'clean_temp' },
              { label: 'Archive Logs', action: 'archive_logs' },
            ],
          },
        ],
        cleanup: [
          {
            id: '1',
            type: 'logs',
            title: 'Archive Old Log Files',
            description: 'Log files older than 30 days can be compressed and archived',
            impact: 'Frees up disk space without data loss',
            estimatedSpace: 2048,
            riskLevel: 'low',
            autoExecutable: true,
          },
          {
            id: '2',
            type: 'temp',
            title: 'Clear Temporary Files',
            description: 'Remove temporary processing files and cached data',
            impact: 'Immediate disk space recovery, may slow first operations',
            estimatedSpace: 512,
            riskLevel: 'low',
            autoExecutable: true,
          },
          {
            id: '3',
            type: 'database',
            title: 'Vacuum Database',
            description: 'Reclaim space from deleted records and update statistics',
            impact: 'Improves query performance, temporary write lock required',
            estimatedSpace: 1024,
            riskLevel: 'medium',
            autoExecutable: false,
          },
          {
            id: '4',
            type: 'memory',
            title: 'Restart Memory-Heavy Services',
            description: 'Restart services that have been running for extended periods',
            impact: 'Reduces memory fragmentation, brief service interruption',
            estimatedSpace: 0,
            riskLevel: 'medium',
            autoExecutable: false,
          },
        ],
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchHealthData();
  }, []);

  useEffect(() => {
    if (autoRefresh) {
      const interval = setInterval(fetchHealthData, 30000);
      return () => clearInterval(interval);
    }
  }, [autoRefresh]);

  const acknowledgeAlert = async (alertId: string) => {
    try {
      await apiCall(`/system/alerts/${alertId}/acknowledge`, {
        method: 'POST',
      });
      
      setHealthData(prev => prev ? {
        ...prev,
        alerts: prev.alerts.map(alert => 
          alert.id === alertId ? { ...alert, acknowledged: true } : alert
        ),
      } : prev);
      
      toast({
        title: 'Success',
        description: 'Alert acknowledged',
      });
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to acknowledge alert',
        variant: 'destructive',
      });
    }
  };

  const executeAction = async (action: string, source?: string) => {
    try {
      await apiCall('/system/actions', {
        method: 'POST',
        body: JSON.stringify({ action, source }),
      });
      
      toast({
        title: 'Success',
        description: `Action "${action}" executed successfully`,
      });
      
      setTimeout(fetchHealthData, 2000); // Refresh after 2 seconds
    } catch (error) {
      toast({
        title: 'Error',
        description: `Failed to execute action: ${action}`,
        variant: 'destructive',
      });
    }
  };

  const executeCleanup = async (cleanupId: string) => {
    try {
      await apiCall(`/system/cleanup/${cleanupId}`, {
        method: 'POST',
      });
      
      toast({
        title: 'Success',
        description: 'Cleanup task executed successfully',
      });
      
      setTimeout(fetchHealthData, 2000);
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to execute cleanup task',
        variant: 'destructive',
      });
    }
  };

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const formatUptime = (seconds: number): string => {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${days}d ${hours}h ${minutes}m`;
  };

  const getHealthIcon = (health: string) => {
    switch (health) {
      case 'healthy': return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'warning': return <AlertTriangle className="h-4 w-4 text-yellow-500" />;
      case 'critical': return <XCircle className="h-4 w-4 text-red-500" />;
      default: return <AlertCircle className="h-4 w-4 text-gray-500" />;
    }
  };

  const getStatusBadge = (status: string) => {
    const variants = {
      running: 'default',
      stopped: 'secondary',
      error: 'destructive',
      maintenance: 'outline',
    } as const;
    
    return <Badge variant={variants[status as keyof typeof variants]}>{status}</Badge>;
  };

  if (!healthData) {
    return (
      <div className={`flex items-center justify-center h-96 ${className}`}>
        <div className="text-center">
          <RefreshCw className="h-8 w-8 animate-spin mx-auto mb-4" />
          <p className="text-muted-foreground">Loading system health data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Header */}
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-4">
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <Activity className="h-6 w-6" />
            System Health Dashboard
          </h2>
          <div className="flex items-center gap-2">
            {getHealthIcon(healthData.system.overall)}
            <Badge 
              variant={
                healthData.system.overall === 'healthy' ? 'default' : 
                healthData.system.overall === 'warning' ? 'secondary' : 'destructive'
              }
            >
              {healthData.system.overall} - {healthData.system.score}/100
            </Badge>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAutoRefresh(!autoRefresh)}
          >
            <Activity className={`h-4 w-4 mr-2 ${autoRefresh ? 'animate-pulse' : ''}`} />
            Auto Refresh
          </Button>
          
          <Button variant="outline" size="sm" onClick={fetchHealthData} disabled={isLoading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      <Tabs value={selectedTab} onValueChange={setSelectedTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="services">Services</TabsTrigger>
          <TabsTrigger value="resources">Resources</TabsTrigger>
          <TabsTrigger value="alerts">Alerts</TabsTrigger>
          <TabsTrigger value="cleanup">Cleanup</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">System Uptime</CardTitle>
                <Clock className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{formatUptime(healthData.system.uptime)}</div>
                <p className="text-xs text-muted-foreground">
                  Since {new Date(Date.now() - healthData.system.uptime * 1000).toLocaleDateString()}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">CPU Usage</CardTitle>
                <Cpu className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{healthData.resources.cpu.usage.toFixed(1)}%</div>
                <Progress value={healthData.resources.cpu.usage} className="mt-2" />
                <p className="text-xs text-muted-foreground mt-1">
                  {healthData.resources.cpu.cores} cores, {healthData.resources.cpu.temperature}°C
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Memory Usage</CardTitle>
                <MemoryStick className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {((healthData.resources.memory.used / healthData.resources.memory.total) * 100).toFixed(1)}%
                </div>
                <Progress 
                  value={(healthData.resources.memory.used / healthData.resources.memory.total) * 100} 
                  className="mt-2" 
                />
                <p className="text-xs text-muted-foreground mt-1">
                  {formatBytes(healthData.resources.memory.used * 1024 * 1024)} / {formatBytes(healthData.resources.memory.total * 1024 * 1024)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Disk Usage</CardTitle>
                <HardDrive className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {((healthData.resources.disk.used / healthData.resources.disk.total) * 100).toFixed(1)}%
                </div>
                <Progress 
                  value={(healthData.resources.disk.used / healthData.resources.disk.total) * 100} 
                  className="mt-2" 
                />
                <p className="text-xs text-muted-foreground mt-1">
                  {formatBytes(healthData.resources.disk.used * 1024 * 1024)} / {formatBytes(healthData.resources.disk.total * 1024 * 1024)}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Quick Actions */}
          <Card>
            <CardHeader>
              <CardTitle>Quick Actions</CardTitle>
              <CardDescription>Common system maintenance tasks</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => executeAction('restart_services')}>
                  <RotateCcw className="h-4 w-4 mr-2" />
                  Restart Services
                </Button>
                <Button size="sm" onClick={() => executeAction('clear_cache')}>
                  <Trash2 className="h-4 w-4 mr-2" />
                  Clear Cache
                </Button>
                <Button size="sm" onClick={() => executeAction('optimize_db')}>
                  <Database className="h-4 w-4 mr-2" />
                  Optimize Database
                </Button>
                <Button size="sm" onClick={() => executeAction('health_check')}>
                  <Shield className="h-4 w-4 mr-2" />
                  Run Health Check
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Services Tab */}
        <TabsContent value="services" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {healthData.services.map((service, index) => (
              <Card key={index}>
                <CardHeader>
                  <div className="flex justify-between items-center">
                    <CardTitle className="flex items-center gap-2">
                      <Server className="h-5 w-5" />
                      {service.name}
                    </CardTitle>
                    <div className="flex items-center gap-2">
                      {getHealthIcon(service.health)}
                      {getStatusBadge(service.status)}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <div className="font-medium">Uptime</div>
                      <div className="text-muted-foreground">{formatUptime(service.uptime)}</div>
                    </div>
                    <div>
                      <div className="font-medium">Response Time</div>
                      <div className="text-muted-foreground">{service.responseTime}ms</div>
                    </div>
                    <div>
                      <div className="font-medium">Memory</div>
                      <div className="text-muted-foreground">{formatBytes(service.memoryUsage * 1024 * 1024)}</div>
                    </div>
                    <div>
                      <div className="font-medium">CPU</div>
                      <div className="text-muted-foreground">{service.cpuUsage.toFixed(1)}%</div>
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span>Error Rate</span>
                      <span>{(service.errorRate * 100).toFixed(2)}%</span>
                    </div>
                    <Progress value={service.errorRate * 100} />
                  </div>

                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => executeAction('restart', service.name)}>
                      <RotateCcw className="h-4 w-4 mr-2" />
                      Restart
                    </Button>
                    {service.status === 'running' ? (
                      <Button size="sm" variant="outline" onClick={() => executeAction('stop', service.name)}>
                        <Pause className="h-4 w-4 mr-2" />
                        Stop
                      </Button>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => executeAction('start', service.name)}>
                        <Play className="h-4 w-4 mr-2" />
                        Start
                      </Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => executeAction('logs', service.name)}>
                      <Download className="h-4 w-4 mr-2" />
                      Logs
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Resources Tab */}
        <TabsContent value="resources" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Cpu className="h-5 w-5" />
                  CPU Metrics
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Usage</span>
                    <span>{healthData.resources.cpu.usage.toFixed(1)}%</span>
                  </div>
                  <Progress value={healthData.resources.cpu.usage} />
                </div>
                
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <div className="font-medium">Cores</div>
                    <div className="text-muted-foreground">{healthData.resources.cpu.cores}</div>
                  </div>
                  <div>
                    <div className="font-medium">Temperature</div>
                    <div className="text-muted-foreground">{healthData.resources.cpu.temperature}°C</div>
                  </div>
                </div>

                <div>
                  <div className="font-medium text-sm mb-2">Load Average</div>
                  <div className="flex gap-4 text-sm text-muted-foreground">
                    <span>1m: {healthData.resources.cpu.load[0].toFixed(2)}</span>
                    <span>5m: {healthData.resources.cpu.load[1].toFixed(2)}</span>
                    <span>15m: {healthData.resources.cpu.load[2].toFixed(2)}</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MemoryStick className="h-5 w-5" />
                  Memory Metrics
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Usage</span>
                    <span>{((healthData.resources.memory.used / healthData.resources.memory.total) * 100).toFixed(1)}%</span>
                  </div>
                  <Progress value={(healthData.resources.memory.used / healthData.resources.memory.total) * 100} />
                </div>

                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <div className="font-medium">Used</div>
                    <div className="text-muted-foreground">{formatBytes(healthData.resources.memory.used * 1024 * 1024)}</div>
                  </div>
                  <div>
                    <div className="font-medium">Available</div>
                    <div className="text-muted-foreground">{formatBytes(healthData.resources.memory.available * 1024 * 1024)}</div>
                  </div>
                  <div>
                    <div className="font-medium">Cached</div>
                    <div className="text-muted-foreground">{formatBytes(healthData.resources.memory.cached * 1024 * 1024)}</div>
                  </div>
                  <div>
                    <div className="font-medium">Swap Used</div>
                    <div className="text-muted-foreground">{formatBytes(healthData.resources.memory.swap.used * 1024 * 1024)}</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <HardDrive className="h-5 w-5" />
                  Disk Metrics
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Usage</span>
                    <span>{((healthData.resources.disk.used / healthData.resources.disk.total) * 100).toFixed(1)}%</span>
                  </div>
                  <Progress value={(healthData.resources.disk.used / healthData.resources.disk.total) * 100} />
                </div>

                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <div className="font-medium">Used</div>
                    <div className="text-muted-foreground">{formatBytes(healthData.resources.disk.used * 1024 * 1024)}</div>
                  </div>
                  <div>
                    <div className="font-medium">Available</div>
                    <div className="text-muted-foreground">{formatBytes(healthData.resources.disk.available * 1024 * 1024)}</div>
                  </div>
                  <div>
                    <div className="font-medium">Read I/O</div>
                    <div className="text-muted-foreground">{healthData.resources.disk.io.read.toFixed(1)} MB/s</div>
                  </div>
                  <div>
                    <div className="font-medium">Write I/O</div>
                    <div className="text-muted-foreground">{healthData.resources.disk.io.write.toFixed(1)} MB/s</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Wifi className="h-5 w-5" />
                  Network Metrics
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <div className="font-medium">Inbound</div>
                    <div className="text-muted-foreground">{healthData.resources.network.inbound.toFixed(1)} MB/s</div>
                  </div>
                  <div>
                    <div className="font-medium">Outbound</div>
                    <div className="text-muted-foreground">{healthData.resources.network.outbound.toFixed(1)} MB/s</div>
                  </div>
                  <div>
                    <div className="font-medium">Connections</div>
                    <div className="text-muted-foreground">{healthData.resources.network.connections}</div>
                  </div>
                  <div>
                    <div className="font-medium">Errors</div>
                    <div className="text-muted-foreground">{healthData.resources.network.errors}</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Alerts Tab */}
        <TabsContent value="alerts" className="space-y-4">
          <div className="space-y-4">
            {healthData.alerts.length === 0 ? (
              <Card>
                <CardContent className="flex items-center justify-center h-32">
                  <div className="text-center">
                    <CheckCircle className="h-8 w-8 text-green-500 mx-auto mb-2" />
                    <p className="text-muted-foreground">No active alerts</p>
                  </div>
                </CardContent>
              </Card>
            ) : (
              healthData.alerts.map((alert) => (
                <Card key={alert.id} className={`${alert.acknowledged ? 'opacity-50' : ''}`}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between">
                      <div className="flex items-start gap-3">
                        {alert.level === 'critical' && <XCircle className="h-5 w-5 text-red-500 mt-0.5" />}
                        {alert.level === 'warning' && <AlertTriangle className="h-5 w-5 text-yellow-500 mt-0.5" />}
                        {alert.level === 'info' && <AlertCircle className="h-5 w-5 text-blue-500 mt-0.5" />}
                        
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <h3 className="font-semibold">{alert.title}</h3>
                            <Badge variant="outline" className="text-xs">
                              {alert.source}
                            </Badge>
                          </div>
                          <p className="text-sm text-muted-foreground mb-2">{alert.message}</p>
                          <p className="text-xs text-muted-foreground">
                            {new Date(alert.timestamp).toLocaleString()}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {alert.actions && alert.actions.map((action, index) => (
                          <Button
                            key={index}
                            size="sm"
                            variant="outline"
                            onClick={() => executeAction(action.action, alert.source)}
                            disabled={alert.acknowledged}
                          >
                            {action.label}
                          </Button>
                        ))}
                        
                        {!alert.acknowledged && (
                          <Button
                            size="sm"
                            onClick={() => acknowledgeAlert(alert.id)}
                          >
                            Acknowledge
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </TabsContent>

        {/* Cleanup Tab */}
        <TabsContent value="cleanup" className="space-y-4">
          <div className="space-y-4">
            {healthData.cleanup.map((suggestion) => (
              <Card key={suggestion.id}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between">
                    <div className="flex items-start gap-3">
                      <Trash2 className="h-5 w-5 text-muted-foreground mt-0.5" />
                      
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="font-semibold">{suggestion.title}</h3>
                          <Badge variant="outline" className="text-xs">
                            {suggestion.type}
                          </Badge>
                          <Badge 
                            variant={
                              suggestion.riskLevel === 'low' ? 'default' :
                              suggestion.riskLevel === 'medium' ? 'secondary' : 'destructive'
                            }
                            className="text-xs"
                          >
                            {suggestion.riskLevel} risk
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground mb-2">{suggestion.description}</p>
                        <p className="text-sm mb-2">{suggestion.impact}</p>
                        {suggestion.estimatedSpace > 0 && (
                          <p className="text-sm font-medium text-green-600">
                            Estimated space recovery: {formatBytes(suggestion.estimatedSpace * 1024 * 1024)}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        onClick={() => executeCleanup(suggestion.id)}
                        disabled={!suggestion.autoExecutable && suggestion.riskLevel === 'high'}
                      >
                        <Wrench className="h-4 w-4 mr-2" />
                        {suggestion.autoExecutable ? 'Execute' : 'Manual'}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default SystemHealthDashboard;
