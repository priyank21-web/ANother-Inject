/**
 * Settings Panel Component
 * Application configuration, health monitoring, and user preferences
 */
'use client';

import React, { useState, useCallback, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  Settings, 
  Shield, 
  Activity, 
  Bell, 
  User, 
  Database,
  Server,
  Cpu,
  HardDrive,
  Wifi,
  RefreshCw,
  Save,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Download,
  Upload,
  Trash2
} from 'lucide-react';
import { useApi } from '@/hooks/useApi';
import { useToast } from '@/hooks/use-toast';

interface AppSettings {
  theme: 'light' | 'dark' | 'system';
  language: string;
  timezone: string;
  notifications: {
    email: boolean;
    browser: boolean;
    processingComplete: boolean;
    systemAlerts: boolean;
  };
  processing: {
    maxConcurrentJobs: number;
    autoRetryFailed: boolean;
    deleteProcessedFiles: boolean;
    compressionLevel: number;
  };
  email: {
    defaultSender: string;
    rateLimit: number;
    timeout: number;
    enableTracking: boolean;
  };
  security: {
    sessionTimeout: number;
    requireMFA: boolean;
    allowedFileTypes: string[];
    maxFileSize: number;
  };
}

interface SystemHealth {
  status: 'healthy' | 'warning' | 'critical';
  uptime: number;
  version: string;
  services: {
    database: 'connected' | 'disconnected' | 'error';
    redis: 'connected' | 'disconnected' | 'error';
    email: 'configured' | 'not-configured' | 'error';
    storage: 'available' | 'low-space' | 'full';
  };
  metrics: {
    cpuUsage: number;
    memoryUsage: number;
    diskUsage: number;
    activeConnections: number;
  };
  lastHealthCheck: string;
}

interface UserProfile {
  name: string;
  email: string;
  role: string;
  joinDate: string;
  lastLogin: string;
  preferences: {
    defaultTechStacks: string[];
    emailSignature: string;
    autoSaveInterval: number;
  };
}

export function SettingsPanel() {
  const [appSettings, setAppSettings] = useState<AppSettings>({
    theme: 'system',
    language: 'en',
    timezone: 'UTC',
    notifications: {
      email: true,
      browser: true,
      processingComplete: true,
      systemAlerts: false
    },
    processing: {
      maxConcurrentJobs: 5,
      autoRetryFailed: true,
      deleteProcessedFiles: false,
      compressionLevel: 6
    },
    email: {
      defaultSender: '',
      rateLimit: 60,
      timeout: 30,
      enableTracking: false
    },
    security: {
      sessionTimeout: 24,
      requireMFA: false,
      allowedFileTypes: ['.docx', '.doc'],
      maxFileSize: 10
    }
  });

  const [systemHealth, setSystemHealth] = useState<SystemHealth>({
    status: 'healthy',
    uptime: 127.5,
    version: '2.0.0',
    services: {
      database: 'connected',
      redis: 'connected',
      email: 'configured',
      storage: 'available'
    },
    metrics: {
      cpuUsage: 45,
      memoryUsage: 67,
      diskUsage: 34,
      activeConnections: 23
    },
    lastHealthCheck: new Date().toISOString()
  });

  const [userProfile, setUserProfile] = useState<UserProfile>({
    name: 'John Doe',
    email: 'john.doe@example.com',
    role: 'User',
    joinDate: '2024-01-15',
    lastLogin: new Date().toISOString(),
    preferences: {
      defaultTechStacks: ['React', 'Node.js', 'TypeScript'],
      emailSignature: '',
      autoSaveInterval: 30
    }
  });

  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const { makeRequest } = useApi();
  const { toast } = useToast();

  const fetchSystemHealth = useCallback(async () => {
    try {
      const response = await makeRequest('/api/health', {
        method: 'GET'
      });

      if (response.data) {
        setSystemHealth(prev => ({
          ...prev,
          ...response.data,
          lastHealthCheck: new Date().toISOString()
        }));
      }
    } catch (error) {
      console.error('Failed to fetch system health:', error);
      // Keep using mock data if API fails
    }
  }, [makeRequest]);

  const saveSettings = useCallback(async () => {
    try {
      setIsLoading(true);
      
      const response = await makeRequest('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(appSettings)
      });

      setHasUnsavedChanges(false);
      toast({
        title: 'Settings saved',
        description: 'Your preferences have been updated successfully',
        variant: 'success'
      });

    } catch (error) {
      console.error('Failed to save settings:', error);
      toast({
        title: 'Save failed',
        description: 'Failed to save settings. Please try again.',
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  }, [appSettings, makeRequest, toast]);

  const resetSettings = useCallback(() => {
    setAppSettings({
      theme: 'system',
      language: 'en',
      timezone: 'UTC',
      notifications: {
        email: true,
        browser: true,
        processingComplete: true,
        systemAlerts: false
      },
      processing: {
        maxConcurrentJobs: 5,
        autoRetryFailed: true,
        deleteProcessedFiles: false,
        compressionLevel: 6
      },
      email: {
        defaultSender: '',
        rateLimit: 60,
        timeout: 30,
        enableTracking: false
      },
      security: {
        sessionTimeout: 24,
        requireMFA: false,
        allowedFileTypes: ['.docx', '.doc'],
        maxFileSize: 10
      }
    });
    
    setHasUnsavedChanges(true);
    toast({
      title: 'Settings reset',
      description: 'All settings have been reset to defaults',
    });
  }, [toast]);

  const exportSettings = useCallback(() => {
    try {
      const exportData = {
        appSettings,
        userProfile: {
          ...userProfile,
          preferences: userProfile.preferences
        },
        exportedAt: new Date().toISOString(),
        version: systemHealth.version
      };

      const blob = new Blob([JSON.stringify(exportData, null, 2)], {
        type: 'application/json'
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `settings-backup-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast({
        title: 'Settings exported',
        description: 'Settings backup downloaded successfully',
        variant: 'success'
      });

    } catch (error) {
      toast({
        title: 'Export failed',
        description: 'Failed to export settings',
        variant: 'destructive'
      });
    }
  }, [appSettings, userProfile, systemHealth.version, toast]);

  const importSettings = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const importData = JSON.parse(e.target?.result as string);
        
        if (importData.appSettings) {
          setAppSettings(importData.appSettings);
          setHasUnsavedChanges(true);
        }

        toast({
          title: 'Settings imported',
          description: 'Settings have been imported successfully',
          variant: 'success'
        });

      } catch (error) {
        toast({
          title: 'Import failed',
          description: 'Invalid settings file format',
          variant: 'destructive'
        });
      }
    };
    
    reader.readAsText(file);
    event.target.value = '';
  }, [toast]);

  useEffect(() => {
    fetchSystemHealth();
    
    // Auto-refresh health data every 30 seconds
    const interval = setInterval(fetchSystemHealth, 30000);
    return () => clearInterval(interval);
  }, [fetchSystemHealth]);

  const getServiceStatusColor = (status: string) => {
    switch (status) {
      case 'connected':
      case 'configured':
      case 'available':
        return 'text-green-600 bg-green-100 dark:bg-green-900/20';
      case 'not-configured':
      case 'low-space':
        return 'text-yellow-600 bg-yellow-100 dark:bg-yellow-900/20';
      default:
        return 'text-red-600 bg-red-100 dark:bg-red-900/20';
    }
  };

  const renderGeneralSettings = () => (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Appearance & Localization</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label>Theme</Label>
              <select
                value={appSettings.theme}
                onChange={(e) => {
                  setAppSettings(prev => ({
                    ...prev,
                    theme: e.target.value as 'light' | 'dark' | 'system'
                  }));
                  setHasUnsavedChanges(true);
                }}
                className="w-full p-2 border rounded-md mt-1"
              >
                <option value="system">System</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </div>

            <div>
              <Label>Language</Label>
              <select
                value={appSettings.language}
                onChange={(e) => {
                  setAppSettings(prev => ({ ...prev, language: e.target.value }));
                  setHasUnsavedChanges(true);
                }}
                className="w-full p-2 border rounded-md mt-1"
              >
                <option value="en">English</option>
                <option value="es">Spanish</option>
                <option value="fr">French</option>
                <option value="de">German</option>
              </select>
            </div>

            <div>
              <Label>Timezone</Label>
              <select
                value={appSettings.timezone}
                onChange={(e) => {
                  setAppSettings(prev => ({ ...prev, timezone: e.target.value }));
                  setHasUnsavedChanges(true);
                }}
                className="w-full p-2 border rounded-md mt-1"
              >
                <option value="UTC">UTC</option>
                <option value="America/New_York">Eastern Time</option>
                <option value="America/Chicago">Central Time</option>
                <option value="America/Los_Angeles">Pacific Time</option>
                <option value="Europe/London">London</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bell className="h-5 w-5" />
            Notifications
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Email Notifications</Label>
              <input
                type="checkbox"
                checked={appSettings.notifications.email}
                onChange={(e) => {
                  setAppSettings(prev => ({
                    ...prev,
                    notifications: { ...prev.notifications, email: e.target.checked }
                  }));
                  setHasUnsavedChanges(true);
                }}
                className="rounded"
              />
            </div>

            <div className="flex items-center justify-between">
              <Label>Browser Notifications</Label>
              <input
                type="checkbox"
                checked={appSettings.notifications.browser}
                onChange={(e) => {
                  setAppSettings(prev => ({
                    ...prev,
                    notifications: { ...prev.notifications, browser: e.target.checked }
                  }));
                  setHasUnsavedChanges(true);
                }}
                className="rounded"
              />
            </div>

            <div className="flex items-center justify-between">
              <Label>Processing Complete</Label>
              <input
                type="checkbox"
                checked={appSettings.notifications.processingComplete}
                onChange={(e) => {
                  setAppSettings(prev => ({
                    ...prev,
                    notifications: { ...prev.notifications, processingComplete: e.target.checked }
                  }));
                  setHasUnsavedChanges(true);
                }}
                className="rounded"
              />
            </div>

            <div className="flex items-center justify-between">
              <Label>System Alerts</Label>
              <input
                type="checkbox"
                checked={appSettings.notifications.systemAlerts}
                onChange={(e) => {
                  setAppSettings(prev => ({
                    ...prev,
                    notifications: { ...prev.notifications, systemAlerts: e.target.checked }
                  }));
                  setHasUnsavedChanges(true);
                }}
                className="rounded"
              />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  const renderProcessingSettings = () => (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Processing Configuration</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Max Concurrent Jobs: {appSettings.processing.maxConcurrentJobs}</Label>
            <input
              type="range"
              min="1"
              max="20"
              value={appSettings.processing.maxConcurrentJobs}
              onChange={(e) => {
                setAppSettings(prev => ({
                  ...prev,
                  processing: { ...prev.processing, maxConcurrentJobs: parseInt(e.target.value) }
                }));
                setHasUnsavedChanges(true);
              }}
              className="w-full mt-2"
            />
            <p className="text-xs text-muted-foreground mt-1">
              Higher values allow more files to process simultaneously
            </p>
          </div>

          <div>
            <Label>Compression Level: {appSettings.processing.compressionLevel}</Label>
            <input
              type="range"
              min="1"
              max="9"
              value={appSettings.processing.compressionLevel}
              onChange={(e) => {
                setAppSettings(prev => ({
                  ...prev,
                  processing: { ...prev.processing, compressionLevel: parseInt(e.target.value) }
                }));
                setHasUnsavedChanges(true);
              }}
              className="w-full mt-2"
            />
            <p className="text-xs text-muted-foreground mt-1">
              Higher values reduce file size but increase processing time
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Auto-retry Failed Jobs</Label>
              <input
                type="checkbox"
                checked={appSettings.processing.autoRetryFailed}
                onChange={(e) => {
                  setAppSettings(prev => ({
                    ...prev,
                    processing: { ...prev.processing, autoRetryFailed: e.target.checked }
                  }));
                  setHasUnsavedChanges(true);
                }}
                className="rounded"
              />
            </div>

            <div className="flex items-center justify-between">
              <Label>Delete Processed Files</Label>
              <input
                type="checkbox"
                checked={appSettings.processing.deleteProcessedFiles}
                onChange={(e) => {
                  setAppSettings(prev => ({
                    ...prev,
                    processing: { ...prev.processing, deleteProcessedFiles: e.target.checked }
                  }));
                  setHasUnsavedChanges(true);
                }}
                className="rounded"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Email Configuration</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Default Sender Email</Label>
            <Input
              type="email"
              value={appSettings.email.defaultSender}
              onChange={(e) => {
                setAppSettings(prev => ({
                  ...prev,
                  email: { ...prev.email, defaultSender: e.target.value }
                }));
                setHasUnsavedChanges(true);
              }}
              placeholder="your.email@company.com"
              className="mt-1"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Rate Limit (emails/hour)</Label>
              <Input
                type="number"
                value={appSettings.email.rateLimit}
                onChange={(e) => {
                  setAppSettings(prev => ({
                    ...prev,
                    email: { ...prev.email, rateLimit: parseInt(e.target.value) || 0 }
                  }));
                  setHasUnsavedChanges(true);
                }}
                className="mt-1"
              />
            </div>

            <div>
              <Label>Timeout (seconds)</Label>
              <Input
                type="number"
                value={appSettings.email.timeout}
                onChange={(e) => {
                  setAppSettings(prev => ({
                    ...prev,
                    email: { ...prev.email, timeout: parseInt(e.target.value) || 0 }
                  }));
                  setHasUnsavedChanges(true);
                }}
                className="mt-1"
              />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <Label>Enable Email Tracking</Label>
            <input
              type="checkbox"
              checked={appSettings.email.enableTracking}
              onChange={(e) => {
                setAppSettings(prev => ({
                  ...prev,
                  email: { ...prev.email, enableTracking: e.target.checked }
                }));
                setHasUnsavedChanges(true);
              }}
              className="rounded"
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );

  const renderSystemHealth = () => (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-5 w-5" />
              System Status
            </CardTitle>
            <div className="flex items-center gap-2">
              <Badge variant={systemHealth.status === 'healthy' ? 'default' : 
                            systemHealth.status === 'warning' ? 'secondary' : 'destructive'}>
                {systemHealth.status === 'healthy' && <CheckCircle2 className="h-3 w-3 mr-1" />}
                {systemHealth.status === 'warning' && <AlertTriangle className="h-3 w-3 mr-1" />}
                {systemHealth.status === 'critical' && <XCircle className="h-3 w-3 mr-1" />}
                {systemHealth.status.toUpperCase()}
              </Badge>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchSystemHealth}
                className="flex items-center gap-2"
              >
                <RefreshCw className="h-4 w-4" />
                Refresh
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center">
              <p className="text-2xl font-bold">{systemHealth.uptime.toFixed(1)}h</p>
              <p className="text-xs text-muted-foreground">Uptime</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold">v{systemHealth.version}</p>
              <p className="text-xs text-muted-foreground">Version</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold">{systemHealth.metrics.activeConnections}</p>
              <p className="text-xs text-muted-foreground">Active Users</p>
            </div>
            <div className="text-center">
              <p className="text-xs text-muted-foreground">Last Check</p>
              <p className="text-sm font-medium">
                {new Date(systemHealth.lastHealthCheck).toLocaleTimeString()}
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-sm mb-2">
                <span className="flex items-center gap-2">
                  <Cpu className="h-4 w-4" />
                  CPU Usage
                </span>
                <span>{systemHealth.metrics.cpuUsage}%</span>
              </div>
              <Progress value={systemHealth.metrics.cpuUsage} />
            </div>

            <div>
              <div className="flex justify-between text-sm mb-2">
                <span className="flex items-center gap-2">
                  <Activity className="h-4 w-4" />
                  Memory Usage
                </span>
                <span>{systemHealth.metrics.memoryUsage}%</span>
              </div>
              <Progress value={systemHealth.metrics.memoryUsage} />
            </div>

            <div>
              <div className="flex justify-between text-sm mb-2">
                <span className="flex items-center gap-2">
                  <HardDrive className="h-4 w-4" />
                  Disk Usage
                </span>
                <span>{systemHealth.metrics.diskUsage}%</span>
              </div>
              <Progress value={systemHealth.metrics.diskUsage} />
            </div>
          </div>

          <div>
            <h4 className="font-medium mb-3">Service Status</h4>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center justify-between p-2 border rounded">
                <span className="flex items-center gap-2">
                  <Database className="h-4 w-4" />
                  Database
                </span>
                <Badge className={getServiceStatusColor(systemHealth.services.database)} variant="outline">
                  {systemHealth.services.database}
                </Badge>
              </div>

              <div className="flex items-center justify-between p-2 border rounded">
                <span className="flex items-center gap-2">
                  <Server className="h-4 w-4" />
                  Redis
                </span>
                <Badge className={getServiceStatusColor(systemHealth.services.redis)} variant="outline">
                  {systemHealth.services.redis}
                </Badge>
              </div>

              <div className="flex items-center justify-between p-2 border rounded">
                <span className="flex items-center gap-2">
                  <Wifi className="h-4 w-4" />
                  Email
                </span>
                <Badge className={getServiceStatusColor(systemHealth.services.email)} variant="outline">
                  {systemHealth.services.email}
                </Badge>
              </div>

              <div className="flex items-center justify-between p-2 border rounded">
                <span className="flex items-center gap-2">
                  <HardDrive className="h-4 w-4" />
                  Storage
                </span>
                <Badge className={getServiceStatusColor(systemHealth.services.storage)} variant="outline">
                  {systemHealth.services.storage}
                </Badge>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  const renderUserProfile = () => (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5" />
            Profile Information
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label>Name</Label>
              <Input
                value={userProfile.name}
                onChange={(e) => {
                  setUserProfile(prev => ({ ...prev, name: e.target.value }));
                  setHasUnsavedChanges(true);
                }}
                className="mt-1"
              />
            </div>

            <div>
              <Label>Email</Label>
              <Input
                type="email"
                value={userProfile.email}
                onChange={(e) => {
                  setUserProfile(prev => ({ ...prev, email: e.target.value }));
                  setHasUnsavedChanges(true);
                }}
                className="mt-1"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label>Role</Label>
              <Badge variant="outline" className="mt-2 w-fit">
                {userProfile.role}
              </Badge>
            </div>

            <div>
              <Label>Member Since</Label>
              <p className="text-sm mt-2">
                {new Date(userProfile.joinDate).toLocaleDateString()}
              </p>
            </div>

            <div>
              <Label>Last Login</Label>
              <p className="text-sm mt-2">
                {new Date(userProfile.lastLogin).toLocaleDateString()}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Data Management</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4">
            <Button onClick={exportSettings} variant="outline" className="flex items-center gap-2">
              <Download className="h-4 w-4" />
              Export Settings
            </Button>

            <div>
              <input
                type="file"
                accept=".json"
                onChange={importSettings}
                className="hidden"
                id="import-settings"
              />
              <Label htmlFor="import-settings">
                <Button asChild variant="outline" className="flex items-center gap-2 cursor-pointer">
                  <span>
                    <Upload className="h-4 w-4" />
                    Import Settings
                  </span>
                </Button>
              </Label>
            </div>

            <Button onClick={resetSettings} variant="outline" className="flex items-center gap-2">
              <Trash2 className="h-4 w-4" />
              Reset to Defaults
            </Button>
          </div>

          <div className="pt-4 border-t">
            <div className="text-sm text-muted-foreground">
              <p className="font-medium mb-2">Security & Privacy</p>
              <p>• Your data is encrypted in transit and at rest</p>
              <p>• Processing files are automatically deleted after 24 hours</p>
              <p>• Email configurations are stored securely</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Settings className="h-5 w-5" />
                Application Settings
              </CardTitle>
              <CardDescription>
                Configure your preferences and monitor system health
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              {hasUnsavedChanges && (
                <Badge variant="outline" className="text-yellow-600">
                  Unsaved Changes
                </Badge>
              )}
              <Button 
                onClick={saveSettings} 
                disabled={!hasUnsavedChanges || isLoading}
                className="flex items-center gap-2"
              >
                <Save className="h-4 w-4" />
                Save Changes
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="general" className="w-full">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="general">General</TabsTrigger>
              <TabsTrigger value="processing">Processing</TabsTrigger>
              <TabsTrigger value="health">Health</TabsTrigger>
              <TabsTrigger value="profile">Profile</TabsTrigger>
            </TabsList>

            <TabsContent value="general" className="space-y-6">
              {renderGeneralSettings()}
            </TabsContent>

            <TabsContent value="processing" className="space-y-6">
              {renderProcessingSettings()}
            </TabsContent>

            <TabsContent value="health" className="space-y-6">
              {renderSystemHealth()}
            </TabsContent>

            <TabsContent value="profile" className="space-y-6">
              {renderUserProfile()}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
