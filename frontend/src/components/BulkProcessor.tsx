/**
 * Bulk Processor Component
 * Handles bulk resume processing with advanced configuration options
 */
'use client';

import React, { useState, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  Zap, 
  Settings, 
  Play, 
  Pause, 
  StopCircle, 
  CheckCircle2, 
  XCircle, 
  Clock,
  Users,
  FileText,
  BarChart3,
  AlertTriangle
} from 'lucide-react';
import { useApi } from '@/hooks/useApi';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useToast } from '@/hooks/use-toast';

interface UploadedFile {
  id: string;
  name: string;
  size: number;
  status: 'uploaded' | 'processing' | 'completed' | 'error';
  progress: number;
  techStacks?: Record<string, string[]>;
  emailConfig?: {
    recipient: string;
    sender: string;
    subject: string;
    body: string;
  };
}

interface BulkProcessorProps {
  files: UploadedFile[];
  onFileUpdate: (id: string, updates: Partial<UploadedFile>) => void;
}

interface BulkSettings {
  maxWorkers: number;
  showProgress: boolean;
  performanceStats: boolean;
  bulkEmailMode: 'none' | 'after_processing' | 'parallel';
  processingPriority: 'speed' | 'memory' | 'balanced';
  retryFailedFiles: boolean;
  batchSize: number;
}

interface ProcessingStats {
  totalFiles: number;
  processedFiles: number;
  failedFiles: number;
  processingTime: number;
  averageTimePerFile: number;
  memoryUsage: number;
  cpuUsage: number;
}

export function BulkProcessor({ files, onFileUpdate }: BulkProcessorProps) {
  const [bulkSettings, setBulkSettings] = useState<BulkSettings>({
    maxWorkers: Math.min(navigator.hardwareConcurrency || 4, 8),
    showProgress: true,
    performanceStats: true,
    bulkEmailMode: 'after_processing',
    processingPriority: 'balanced',
    retryFailedFiles: true,
    batchSize: 5
  });

  const [isProcessing, setIsProcessing] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [processingStats, setProcessingStats] = useState<ProcessingStats>({
    totalFiles: 0,
    processedFiles: 0,
    failedFiles: 0,
    processingTime: 0,
    averageTimePerFile: 0,
    memoryUsage: 0,
    cpuUsage: 0
  });

  const { makeRequest, loading } = useApi();
  const { isConnected } = useWebSocket();
  const { toast } = useToast();

  // Categorize files by readiness
  const readyFiles = files.filter(file => 
    file.status === 'uploaded' && 
    file.techStacks && 
    Object.keys(file.techStacks).length > 0
  );
  
  const missingDataFiles = files.filter(file => 
    file.status === 'uploaded' && 
    (!file.techStacks || Object.keys(file.techStacks).length === 0)
  );

  const completedFiles = files.filter(file => file.status === 'completed');
  const failedFiles = files.filter(file => file.status === 'error');

  const handleBulkProcess = useCallback(async () => {
    if (readyFiles.length === 0) {
      toast({
        title: 'No files ready',
        description: 'Please configure tech stacks for your resumes first.',
        variant: 'destructive'
      });
      return;
    }

    setIsProcessing(true);
    const startTime = Date.now();
    
    try {
      // Prepare bulk processing request
      const resumeConfigs = readyFiles.map(file => ({
        resume_id: file.id,
        tech_stacks: file.techStacks || {},
        settings: {
          priority: bulkSettings.processingPriority,
          retry_on_failure: bulkSettings.retryFailedFiles
        }
      }));

      // Start bulk processing
      const response = await makeRequest('/api/process/bulk', {
        method: 'POST',
        body: JSON.stringify({
          resume_configs: resumeConfigs,
          bulk_settings: {
            max_workers: bulkSettings.maxWorkers,
            batch_size: bulkSettings.batchSize,
            show_progress: bulkSettings.showProgress,
            performance_monitoring: bulkSettings.performanceStats
          }
        })
      });

      // Update processing stats
      setProcessingStats(prev => ({
        ...prev,
        totalFiles: readyFiles.length,
        processingTime: Date.now() - startTime
      }));

      // Update file statuses
      readyFiles.forEach(file => {
        onFileUpdate(file.id, { status: 'processing', progress: 0 });
      });

      toast({
        title: 'Bulk processing started',
        description: `Processing ${readyFiles.length} resumes with ${bulkSettings.maxWorkers} workers`,
        variant: 'success'
      });

    } catch (error) {
      console.error('Bulk processing failed:', error);
      setIsProcessing(false);
      toast({
        title: 'Processing failed',
        description: 'Failed to start bulk processing. Please try again.',
        variant: 'destructive'
      });
    }
  }, [readyFiles, bulkSettings, makeRequest, onFileUpdate, toast]);

  const handlePauseResume = useCallback(() => {
    setIsPaused(!isPaused);
    // TODO: Implement actual pause/resume logic via API
    toast({
      title: isPaused ? 'Processing resumed' : 'Processing paused',
      description: isPaused ? 'Bulk processing has resumed' : 'Bulk processing has been paused'
    });
  }, [isPaused, toast]);

  const handleStop = useCallback(() => {
    setIsProcessing(false);
    setIsPaused(false);
    // TODO: Implement stop logic via API
    toast({
      title: 'Processing stopped',
      description: 'Bulk processing has been stopped'
    });
  }, [toast]);

  const renderFileReadinessStatus = () => (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
      <div className="flex items-center gap-3 p-4 border rounded-lg">
        <CheckCircle2 className="h-6 w-6 text-green-500" />
        <div>
          <p className="text-2xl font-bold text-green-600">{readyFiles.length}</p>
          <p className="text-sm text-muted-foreground">Ready to Process</p>
        </div>
      </div>
      
      <div className="flex items-center gap-3 p-4 border rounded-lg">
        <AlertTriangle className="h-6 w-6 text-yellow-500" />
        <div>
          <p className="text-2xl font-bold text-yellow-600">{missingDataFiles.length}</p>
          <p className="text-sm text-muted-foreground">Missing Tech Stack</p>
        </div>
      </div>
      
      <div className="flex items-center gap-3 p-4 border rounded-lg">
        <XCircle className="h-6 w-6 text-red-500" />
        <div>
          <p className="text-2xl font-bold text-red-600">{failedFiles.length}</p>
          <p className="text-sm text-muted-foreground">Failed</p>
        </div>
      </div>
      
      <div className="flex items-center gap-3 p-4 border rounded-lg">
        <FileText className="h-6 w-6 text-blue-500" />
        <div>
          <p className="text-2xl font-bold text-blue-600">{completedFiles.length}</p>
          <p className="text-sm text-muted-foreground">Completed</p>
        </div>
      </div>
    </div>
  );

  const renderBulkSettings = () => (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Worker Configuration */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Processing Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-2">
                Max Workers: {bulkSettings.maxWorkers}
              </label>
              <input
                type="range"
                min="1"
                max="16"
                value={bulkSettings.maxWorkers}
                onChange={(e) => setBulkSettings(prev => ({
                  ...prev,
                  maxWorkers: parseInt(e.target.value)
                }))}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Higher values process faster but use more resources
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">
                Batch Size: {bulkSettings.batchSize}
              </label>
              <input
                type="range"
                min="1"
                max="20"
                value={bulkSettings.batchSize}
                onChange={(e) => setBulkSettings(prev => ({
                  ...prev,
                  batchSize: parseInt(e.target.value)
                }))}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">Processing Priority</label>
              <select
                value={bulkSettings.processingPriority}
                onChange={(e) => setBulkSettings(prev => ({
                  ...prev,
                  processingPriority: e.target.value as 'speed' | 'memory' | 'balanced'
                }))}
                className="w-full p-2 border rounded-md"
              >
                <option value="speed">Speed (High CPU)</option>
                <option value="memory">Memory Optimized</option>
                <option value="balanced">Balanced</option>
              </select>
            </div>
          </CardContent>
        </Card>

        {/* Display Options */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Display & Email Options</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium">Show Real-time Progress</label>
              <input
                type="checkbox"
                checked={bulkSettings.showProgress}
                onChange={(e) => setBulkSettings(prev => ({
                  ...prev,
                  showProgress: e.target.checked
                }))}
                className="rounded"
              />
            </div>

            <div className="flex items-center justify-between">
              <label className="text-sm font-medium">Performance Statistics</label>
              <input
                type="checkbox"
                checked={bulkSettings.performanceStats}
                onChange={(e) => setBulkSettings(prev => ({
                  ...prev,
                  performanceStats: e.target.checked
                }))}
                className="rounded"
              />
            </div>

            <div className="flex items-center justify-between">
              <label className="text-sm font-medium">Retry Failed Files</label>
              <input
                type="checkbox"
                checked={bulkSettings.retryFailedFiles}
                onChange={(e) => setBulkSettings(prev => ({
                  ...prev,
                  retryFailedFiles: e.target.checked
                }))}
                className="rounded"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">Email Mode</label>
              <select
                value={bulkSettings.bulkEmailMode}
                onChange={(e) => setBulkSettings(prev => ({
                  ...prev,
                  bulkEmailMode: e.target.value as 'none' | 'after_processing' | 'parallel'
                }))}
                className="w-full p-2 border rounded-md"
              >
                <option value="none">No Bulk Email</option>
                <option value="after_processing">Email After Processing</option>
                <option value="parallel">Email During Processing</option>
              </select>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );

  const renderProcessingControls = () => (
    <div className="flex items-center gap-4">
      <Button 
        onClick={handleBulkProcess}
        disabled={isProcessing || readyFiles.length === 0}
        className="flex items-center gap-2"
      >
        <Zap className="h-4 w-4" />
        Process {readyFiles.length} Files
      </Button>

      {isProcessing && (
        <>
          <Button 
            variant="outline"
            onClick={handlePauseResume}
            className="flex items-center gap-2"
          >
            {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            {isPaused ? 'Resume' : 'Pause'}
          </Button>

          <Button 
            variant="destructive"
            onClick={handleStop}
            className="flex items-center gap-2"
          >
            <StopCircle className="h-4 w-4" />
            Stop
          </Button>
        </>
      )}

      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`} />
        {isConnected ? 'Connected' : 'Disconnected'}
      </div>
    </div>
  );

  const renderPerformanceStats = () => (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5" />
          Performance Statistics
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="text-center">
            <p className="text-2xl font-bold text-blue-600">{processingStats.processedFiles}</p>
            <p className="text-xs text-muted-foreground">Processed</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-green-600">
              {processingStats.averageTimePerFile.toFixed(1)}s
            </p>
            <p className="text-xs text-muted-foreground">Avg Time/File</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-yellow-600">{processingStats.memoryUsage}%</p>
            <p className="text-xs text-muted-foreground">Memory Usage</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-purple-600">{processingStats.cpuUsage}%</p>
            <p className="text-xs text-muted-foreground">CPU Usage</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Zap className="h-5 w-5" />
            Bulk Resume Processor
          </CardTitle>
          <CardDescription>
            Process multiple resumes simultaneously with advanced configuration options
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="overview" className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="settings">Settings</TabsTrigger>
              <TabsTrigger value="progress">Progress</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="space-y-6">
              {renderFileReadinessStatus()}
              
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <h3 className="text-lg font-medium">Ready for Processing</h3>
                  <p className="text-sm text-muted-foreground">
                    {readyFiles.length} files ready • {missingDataFiles.length} need tech stack configuration
                  </p>
                </div>
                {renderProcessingControls()}
              </div>

              {missingDataFiles.length > 0 && (
                <Card className="border-yellow-200 bg-yellow-50 dark:border-yellow-800 dark:bg-yellow-950/20">
                  <CardContent className="pt-6">
                    <div className="flex items-center gap-2 mb-3">
                      <AlertTriangle className="h-5 w-5 text-yellow-600" />
                      <h4 className="font-medium text-yellow-800 dark:text-yellow-200">
                        Files Missing Configuration
                      </h4>
                    </div>
                    <div className="space-y-2">
                      {missingDataFiles.map(file => (
                        <div key={file.id} className="flex items-center justify-between p-2 bg-white dark:bg-gray-800 rounded border">
                          <span className="text-sm font-medium">{file.name}</span>
                          <Badge variant="outline">Missing Tech Stack</Badge>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            <TabsContent value="settings" className="space-y-6">
              {renderBulkSettings()}
            </TabsContent>

            <TabsContent value="progress" className="space-y-6">
              {isProcessing && (
                <Card>
                  <CardHeader>
                    <CardTitle>Processing Progress</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      <Progress value={(processingStats.processedFiles / processingStats.totalFiles) * 100} />
                      <div className="flex justify-between text-sm">
                        <span>Progress: {processingStats.processedFiles}/{processingStats.totalFiles}</span>
                        <span>{((processingStats.processedFiles / processingStats.totalFiles) * 100).toFixed(1)}%</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {bulkSettings.performanceStats && renderPerformanceStats()}

              <Card>
                <CardHeader>
                  <CardTitle>File Processing Status</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {files.map(file => (
                      <div key={file.id} className="flex items-center justify-between p-3 border rounded-lg">
                        <div className="flex items-center gap-3">
                          <FileText className="h-4 w-4 text-muted-foreground" />
                          <span className="text-sm font-medium">{file.name}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={
                            file.status === 'completed' ? 'default' :
                            file.status === 'processing' ? 'secondary' :
                            file.status === 'error' ? 'destructive' : 'outline'
                          }>
                            {file.status}
                          </Badge>
                          {file.status === 'processing' && (
                            <Progress value={file.progress} className="w-20" />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
