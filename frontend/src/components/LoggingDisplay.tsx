/**
 * Advanced Logging Display Component
 * Sidebar logging display similar to original Streamlit app with real-time logs
 */
'use client';

import React, { useState, useCallback, useEffect, useRef } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  Terminal, 
  Download, 
  Trash2, 
  Filter,
  Search,
  Pause,
  Play,
  Settings,
  AlertCircle,
  Info,
  CheckCircle2,
  XCircle,
  Clock
} from 'lucide-react';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useToast } from '@/hooks/use-toast';

type LogLevel = 'debug' | 'info' | 'warning' | 'error' | 'success';

interface LogEntry {
  id: string;
  timestamp: Date;
  level: LogLevel;
  message: string;
  source: string;
  details?: string;
  user_id?: string;
  session_id?: string;
  action?: string;
  metadata?: Record<string, any>;
}

interface LoggingDisplayProps {
  position?: 'sidebar' | 'modal' | 'inline';
  maxLogs?: number;
  showControls?: boolean;
  autoScroll?: boolean;
  filters?: LogLevel[];
}

export function LoggingDisplay({ 
  position = 'sidebar',
  maxLogs = 500,
  showControls = true,
  autoScroll = true,
  filters = ['info', 'warning', 'error', 'success']
}: LoggingDisplayProps) {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [isPaused, setIsPaused] = useState(false);
  const [activeFilters, setActiveFilters] = useState<Set<LogLevel>>(new Set(filters));
  const [searchQuery, setSearchQuery] = useState('');
  const [autoScrollEnabled, setAutoScrollEnabled] = useState(autoScroll);
  
  const logsContainerRef = useRef<HTMLDivElement>(null);
  const { subscribe } = useWebSocket();
  const { toast } = useToast();

  // Subscribe to WebSocket log messages
  useEffect(() => {
    const unsubscribers = [
      subscribe('log_entry', (message) => {
        if (!isPaused) {
          const logEntry: LogEntry = {
            id: `log-${Date.now()}-${Math.random()}`,
            timestamp: new Date(),
            level: message.level || 'info',
            message: message.message,
            source: message.source || 'system',
            details: message.details,
            user_id: message.user_id,
            session_id: message.session_id,
            action: message.action,
            metadata: message.metadata
          };
          
          setLogs(prev => {
            const newLogs = [...prev, logEntry];
            // Keep only the latest maxLogs entries
            return newLogs.slice(-maxLogs);
          });
        }
      }),

      subscribe('processing_log', (message) => {
        if (!isPaused) {
          const logEntry: LogEntry = {
            id: `proc-${Date.now()}-${Math.random()}`,
            timestamp: new Date(),
            level: message.status === 'error' ? 'error' : message.status === 'completed' ? 'success' : 'info',
            message: message.message || `Processing ${message.step || 'step'}`,
            source: 'processor',
            details: message.details,
            action: message.step,
            metadata: {
              job_id: message.job_id,
              progress: message.progress,
              file_name: message.file_name
            }
          };
          
          setLogs(prev => [...prev, logEntry].slice(-maxLogs));
        }
      }),

      subscribe('system_log', (message) => {
        if (!isPaused) {
          const logEntry: LogEntry = {
            id: `sys-${Date.now()}-${Math.random()}`,
            timestamp: new Date(),
            level: message.level || 'info',
            message: message.message,
            source: 'system',
            details: message.details,
            metadata: {
              component: message.component,
              memory_usage: message.memory_usage,
              cpu_usage: message.cpu_usage
            }
          };
          
          setLogs(prev => [...prev, logEntry].slice(-maxLogs));
        }
      })
    ];

    return () => {
      unsubscribers.forEach(unsub => unsub());
    };
  }, [subscribe, isPaused, maxLogs]);

  // Auto-scroll to bottom when new logs arrive
  useEffect(() => {
    if (autoScrollEnabled && logsContainerRef.current) {
      logsContainerRef.current.scrollTop = logsContainerRef.current.scrollHeight;
    }
  }, [logs, autoScrollEnabled]);

  // Add some initial mock logs for development
  useEffect(() => {
    const initialLogs: LogEntry[] = [
      {
        id: 'init-1',
        timestamp: new Date(Date.now() - 300000),
        level: 'info',
        message: 'Application started successfully',
        source: 'system',
        action: 'startup'
      },
      {
        id: 'init-2', 
        timestamp: new Date(Date.now() - 250000),
        level: 'success',
        message: 'Database connection established',
        source: 'database',
        action: 'connection'
      },
      {
        id: 'init-3',
        timestamp: new Date(Date.now() - 200000),
        level: 'info',
        message: 'WebSocket server listening on port 8000',
        source: 'websocket',
        action: 'startup'
      },
      {
        id: 'init-4',
        timestamp: new Date(Date.now() - 150000),
        level: 'warning',
        message: 'High memory usage detected: 78%',
        source: 'monitor',
        details: 'Consider optimizing memory usage or restarting services',
        metadata: { memory_percent: 78 }
      }
    ];
    
    setLogs(initialLogs);
  }, []);

  const filteredLogs = logs.filter(log => {
    const matchesFilter = activeFilters.has(log.level);
    const matchesSearch = searchQuery === '' ||
      log.message.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.source.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.action?.toLowerCase().includes(searchQuery.toLowerCase());
    
    return matchesFilter && matchesSearch;
  });

  const toggleFilter = useCallback((level: LogLevel) => {
    setActiveFilters(prev => {
      const newFilters = new Set(prev);
      if (newFilters.has(level)) {
        newFilters.delete(level);
      } else {
        newFilters.add(level);
      }
      return newFilters;
    });
  }, []);

  const clearLogs = useCallback(() => {
    setLogs([]);
    toast({
      title: 'Logs cleared',
      description: 'All log entries have been removed'
    });
  }, [toast]);

  const exportLogs = useCallback(() => {
    const logData = filteredLogs.map(log => ({
      timestamp: log.timestamp.toISOString(),
      level: log.level,
      message: log.message,
      source: log.source,
      action: log.action,
      details: log.details,
      metadata: log.metadata
    }));

    const blob = new Blob([JSON.stringify(logData, null, 2)], {
      type: 'application/json'
    });

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `logs-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    toast({
      title: 'Logs exported',
      description: `${filteredLogs.length} log entries exported successfully`
    });
  }, [filteredLogs, toast]);

  const getLogIcon = (level: LogLevel) => {
    switch (level) {
      case 'error': return <XCircle className="h-3 w-3 text-red-500" />;
      case 'warning': return <AlertCircle className="h-3 w-3 text-yellow-500" />;
      case 'success': return <CheckCircle2 className="h-3 w-3 text-green-500" />;
      case 'debug': return <Terminal className="h-3 w-3 text-gray-500" />;
      default: return <Info className="h-3 w-3 text-blue-500" />;
    }
  };

  const getLogColor = (level: LogLevel) => {
    switch (level) {
      case 'error': return 'text-red-600 bg-red-50 border-red-200';
      case 'warning': return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      case 'success': return 'text-green-600 bg-green-50 border-green-200';
      case 'debug': return 'text-gray-600 bg-gray-50 border-gray-200';
      default: return 'text-blue-600 bg-blue-50 border-blue-200';
    }
  };

  const formatTimestamp = (timestamp: Date) => {
    return timestamp.toLocaleTimeString('en-US', { 
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      fractionalSecondDigits: 3
    });
  };

  const renderLogEntry = (log: LogEntry) => (
    <div
      key={log.id}
      className={`p-2 mb-1 border-l-2 rounded-r text-xs ${getLogColor(log.level)}`}
    >
      <div className="flex items-start gap-2">
        {getLogIcon(log.level)}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="font-mono text-xs text-gray-500">
              {formatTimestamp(log.timestamp)}
            </span>
            <Badge variant="outline" className="text-xs py-0 px-1">
              {log.source}
            </Badge>
            {log.action && (
              <Badge variant="secondary" className="text-xs py-0 px-1">
                {log.action}
              </Badge>
            )}
          </div>
          <p className="text-sm font-medium break-words">
            {log.message}
          </p>
          {log.details && (
            <p className="text-xs text-gray-600 mt-1 break-words">
              {log.details}
            </p>
          )}
          {log.metadata && Object.keys(log.metadata).length > 0 && (
            <div className="text-xs text-gray-500 mt-1 font-mono">
              {Object.entries(log.metadata).map(([key, value]) => (
                <span key={key} className="mr-2">
                  {key}: {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const renderControls = () => (
    <div className="space-y-3">
      {/* Search */}
      <div className="relative">
        <Search className="absolute left-2 top-2 h-3 w-3 text-gray-400" />
        <input
          type="text"
          placeholder="Search logs..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-7 pr-3 py-1.5 w-full border rounded text-xs"
        />
      </div>

      {/* Level Filters */}
      <div className="flex flex-wrap gap-1">
        {(['debug', 'info', 'warning', 'error', 'success'] as LogLevel[]).map(level => (
          <button
            key={level}
            onClick={() => toggleFilter(level)}
            className={`text-xs px-2 py-1 rounded border ${
              activeFilters.has(level)
                ? 'bg-blue-100 border-blue-300 text-blue-700'
                : 'bg-gray-100 border-gray-300 text-gray-600'
            }`}
          >
            {level}
          </button>
        ))}
      </div>

      {/* Action Buttons */}
      <div className="flex gap-1">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setIsPaused(!isPaused)}
          className="text-xs p-1 h-6"
        >
          {isPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setAutoScrollEnabled(!autoScrollEnabled)}
          className="text-xs p-1 h-6"
        >
          <Settings className="h-3 w-3" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={exportLogs}
          className="text-xs p-1 h-6"
        >
          <Download className="h-3 w-3" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={clearLogs}
          className="text-xs p-1 h-6"
        >
          <Trash2 className="h-3 w-3" />
        </Button>
      </div>

      {/* Status */}
      <div className="text-xs text-gray-500 space-y-1">
        <div className="flex justify-between">
          <span>Status:</span>
          <span className={isPaused ? 'text-yellow-600' : 'text-green-600'}>
            {isPaused ? 'Paused' : 'Live'}
          </span>
        </div>
        <div className="flex justify-between">
          <span>Logs:</span>
          <span>{filteredLogs.length} / {logs.length}</span>
        </div>
        <div className="flex justify-between">
          <span>Auto-scroll:</span>
          <span className={autoScrollEnabled ? 'text-green-600' : 'text-gray-600'}>
            {autoScrollEnabled ? 'On' : 'Off'}
          </span>
        </div>
      </div>
    </div>
  );

  if (position === 'sidebar') {
    return (
      <div className="w-full h-full flex flex-col">
        <div className="p-3 border-b">
          <div className="flex items-center gap-2 mb-3">
            <Terminal className="h-4 w-4" />
            <h3 className="font-medium text-sm">System Logs</h3>
          </div>
          {showControls && renderControls()}
        </div>
        
        <div 
          ref={logsContainerRef}
          className="flex-1 overflow-y-auto p-3 space-y-1"
        >
          {filteredLogs.length === 0 ? (
            <div className="text-center text-gray-500 text-xs py-8">
              {logs.length === 0 ? 'No logs yet' : 'No logs match current filters'}
            </div>
          ) : (
            filteredLogs.map(renderLogEntry)
          )}
        </div>
      </div>
    );
  }

  return (
    <Card className={position === 'modal' ? 'w-full max-w-4xl' : 'w-full'}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Terminal className="h-4 w-4" />
            System Logs
          </CardTitle>
          <div className="flex items-center gap-2">
            <Badge variant={isPaused ? 'destructive' : 'default'} className="text-xs">
              {isPaused ? 'Paused' : 'Live'}
            </Badge>
            <Badge variant="outline" className="text-xs">
              {filteredLogs.length} logs
            </Badge>
          </div>
        </div>
        <CardDescription>
          Real-time application logs and system messages
        </CardDescription>
      </CardHeader>
      
      <CardContent className="space-y-4">
        {showControls && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>{renderControls()}</div>
            <div className="md:col-span-2">
              <div 
                ref={logsContainerRef}
                className="h-96 overflow-y-auto border rounded p-3 bg-gray-50"
              >
                {filteredLogs.length === 0 ? (
                  <div className="text-center text-gray-500 text-sm py-12">
                    {logs.length === 0 ? 'No logs available' : 'No logs match current filters'}
                  </div>
                ) : (
                  filteredLogs.map(renderLogEntry)
                )}
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
