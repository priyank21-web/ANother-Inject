/**
 * Enhanced Error Handler Component
 * Comprehensive error handling with retry mechanisms and error recovery system
 */
'use client';

import React, { useState, useCallback, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { 
  AlertTriangle, 
  XCircle, 
  RefreshCw, 
  CheckCircle2, 
  Clock,
  AlertCircle,
  Bug,
  Zap,
  Shield,
  ExternalLink,
  Copy,
  Download
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

export interface ErrorInfo {
  id: string;
  timestamp: Date;
  type: 'network' | 'validation' | 'processing' | 'system' | 'user';
  severity: 'low' | 'medium' | 'high' | 'critical';
  message: string;
  details?: string;
  stackTrace?: string;
  context?: Record<string, any>;
  recoverable: boolean;
  retryCount: number;
  maxRetries: number;
  nextRetryAt?: Date;
  userActions?: string[];
  systemActions?: string[];
}

interface ErrorHandlerProps {
  error?: Error | null;
  onRetry?: () => void;
  onRecover?: () => void;
  showDetails?: boolean;
  autoRetry?: boolean;
  maxRetries?: number;
  children?: React.ReactNode;
}

interface RetryConfig {
  maxRetries: number;
  baseDelay: number;
  maxDelay: number;
  backoffMultiplier: number;
  jitter: boolean;
}

export function ErrorHandler({
  error,
  onRetry,
  onRecover,
  showDetails = false,
  autoRetry = true,
  maxRetries = 3,
  children
}: ErrorHandlerProps) {
  const [errorInfo, setErrorInfo] = useState<ErrorInfo | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const [retryProgress, setRetryProgress] = useState(0);
  const [nextRetryIn, setNextRetryIn] = useState<number | null>(null);
  const [recoverySteps, setRecoverySteps] = useState<string[]>([]);
  
  const { toast } = useToast();

  const defaultRetryConfig: RetryConfig = {
    maxRetries: maxRetries,
    baseDelay: 1000,
    maxDelay: 30000,
    backoffMultiplier: 2,
    jitter: true
  };

  const calculateRetryDelay = useCallback((retryCount: number, config: RetryConfig): number => {
    let delay = Math.min(config.baseDelay * Math.pow(config.backoffMultiplier, retryCount), config.maxDelay);
    
    if (config.jitter) {
      // Add jitter to prevent thundering herd
      delay += Math.random() * 1000;
    }
    
    return delay;
  }, []);

  const classifyError = useCallback((error: Error): Partial<ErrorInfo> => {
    const message = error.message.toLowerCase();
    
    // Network errors
    if (message.includes('network') || message.includes('fetch') || message.includes('connection')) {
      return {
        type: 'network',
        severity: 'medium',
        recoverable: true,
        userActions: ['Check internet connection', 'Try refreshing the page'],
        systemActions: ['Retry request', 'Switch to backup endpoint']
      };
    }
    
    // Validation errors
    if (message.includes('validation') || message.includes('invalid') || message.includes('required')) {
      return {
        type: 'validation',
        severity: 'low',
        recoverable: true,
        userActions: ['Review input data', 'Check file format', 'Verify required fields'],
        systemActions: ['Validate inputs', 'Show detailed validation errors']
      };
    }
    
    // Processing errors
    if (message.includes('processing') || message.includes('parse') || message.includes('document')) {
      return {
        type: 'processing',
        severity: 'high',
        recoverable: true,
        userActions: ['Try with a different file', 'Check document format', 'Reduce file complexity'],
        systemActions: ['Retry processing', 'Use alternative parser', 'Apply error correction']
      };
    }
    
    // System errors
    if (message.includes('server') || message.includes('internal') || message.includes('database')) {
      return {
        type: 'system',
        severity: 'critical',
        recoverable: false,
        userActions: ['Contact support', 'Try again later'],
        systemActions: ['Restart services', 'Check system health', 'Escalate to admin']
      };
    }
    
    // Default: User errors
    return {
      type: 'user',
      severity: 'medium',
      recoverable: true,
      userActions: ['Review your action', 'Check input data'],
      systemActions: ['Provide help', 'Show suggestions']
    };
  }, []);

  const createErrorInfo = useCallback((error: Error): ErrorInfo => {
    const classification = classifyError(error);
    
    return {
      id: `error-${Date.now()}-${Math.random()}`,
      timestamp: new Date(),
      message: error.message,
      details: error.cause as string,
      stackTrace: error.stack,
      retryCount: 0,
      maxRetries: classification.recoverable ? maxRetries : 0,
      context: {
        userAgent: navigator.userAgent,
        url: window.location.href,
        timestamp: new Date().toISOString()
      },
      ...classification
    } as ErrorInfo;
  }, [classifyError, maxRetries]);

  const executeRetry = useCallback(async (errorInfo: ErrorInfo): Promise<boolean> => {
    if (errorInfo.retryCount >= errorInfo.maxRetries) {
      return false;
    }

    setIsRetrying(true);
    setRetryProgress(0);

    try {
      const delay = calculateRetryDelay(errorInfo.retryCount, defaultRetryConfig);
      
      // Show countdown
      setNextRetryIn(Math.ceil(delay / 1000));
      const countdownInterval = setInterval(() => {
        setNextRetryIn(prev => prev ? prev - 1 : null);
      }, 1000);

      // Progress animation during delay
      const progressInterval = setInterval(() => {
        setRetryProgress(prev => Math.min(prev + 100 / (delay / 100), 100));
      }, 100);

      await new Promise(resolve => setTimeout(resolve, delay));
      
      clearInterval(countdownInterval);
      clearInterval(progressInterval);
      
      setNextRetryIn(null);
      setRetryProgress(0);

      if (onRetry) {
        await onRetry();
        
        // Update retry count
        setErrorInfo(prev => prev ? {
          ...prev,
          retryCount: prev.retryCount + 1,
          nextRetryAt: new Date(Date.now() + calculateRetryDelay(prev.retryCount + 1, defaultRetryConfig))
        } : null);
        
        toast({
          title: 'Retry successful',
          description: 'Operation completed successfully after retry',
          variant: 'success'
        });
        
        return true;
      }
      
      return false;
    } catch (retryError) {
      toast({
        title: 'Retry failed',
        description: `Retry attempt failed: ${retryError instanceof Error ? retryError.message : 'Unknown error'}`,
        variant: 'destructive'
      });
      return false;
    } finally {
      setIsRetrying(false);
    }
  }, [calculateRetryDelay, defaultRetryConfig, onRetry, toast]);

  const handleManualRetry = useCallback(() => {
    if (errorInfo && errorInfo.recoverable) {
      executeRetry(errorInfo);
    }
  }, [errorInfo, executeRetry]);

  const handleRecovery = useCallback(() => {
    if (onRecover) {
      onRecover();
    }
    
    setErrorInfo(null);
    toast({
      title: 'Recovery initiated',
      description: 'Attempting to recover from error state',
      variant: 'success'
    });
  }, [onRecover, toast]);

  const copyErrorDetails = useCallback(() => {
    if (errorInfo) {
      const errorText = `
Error: ${errorInfo.message}
Type: ${errorInfo.type}
Severity: ${errorInfo.severity}
Timestamp: ${errorInfo.timestamp.toISOString()}
Details: ${errorInfo.details || 'None'}
Stack Trace: ${errorInfo.stackTrace || 'Not available'}
Context: ${JSON.stringify(errorInfo.context, null, 2)}
      `.trim();
      
      navigator.clipboard.writeText(errorText);
      toast({
        title: 'Error details copied',
        description: 'Error information has been copied to clipboard'
      });
    }
  }, [errorInfo, toast]);

  const exportErrorReport = useCallback(() => {
    if (errorInfo) {
      const reportData = {
        ...errorInfo,
        timestamp: errorInfo.timestamp.toISOString(),
        nextRetryAt: errorInfo.nextRetryAt?.toISOString(),
        recoverySteps,
        reportGeneratedAt: new Date().toISOString()
      };

      const blob = new Blob([JSON.stringify(reportData, null, 2)], {
        type: 'application/json'
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `error-report-${errorInfo.id}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast({
        title: 'Error report exported',
        description: 'Detailed error report has been downloaded'
      });
    }
  }, [errorInfo, recoverySteps, toast]);

  const generateRecoverySteps = useCallback((errorInfo: ErrorInfo): string[] => {
    const steps: string[] = [];
    
    if (errorInfo.type === 'network') {
      steps.push('Check your internet connection');
      steps.push('Refresh the page to retry');
      steps.push('Try switching networks if available');
      steps.push('Contact support if problem persists');
    } else if (errorInfo.type === 'validation') {
      steps.push('Review the input data for errors');
      steps.push('Check that all required fields are filled');
      steps.push('Verify file formats match requirements');
      steps.push('Try with a different file or data set');
    } else if (errorInfo.type === 'processing') {
      steps.push('Retry the operation');
      steps.push('Try with a smaller or simpler file');
      steps.push('Check if the document format is supported');
      steps.push('Contact support with the error details');
    } else if (errorInfo.type === 'system') {
      steps.push('Wait a moment and try again');
      steps.push('Check system status page');
      steps.push('Contact system administrator');
      steps.push('Try again during off-peak hours');
    } else {
      steps.push('Review your recent actions');
      steps.push('Try the operation again');
      steps.push('Check the help documentation');
      steps.push('Contact support if needed');
    }
    
    return steps;
  }, []);

  useEffect(() => {
    if (error && !errorInfo) {
      const newErrorInfo = createErrorInfo(error);
      setErrorInfo(newErrorInfo);
      setRecoverySteps(generateRecoverySteps(newErrorInfo));
      
      // Auto-retry for recoverable errors
      if (autoRetry && newErrorInfo.recoverable && newErrorInfo.retryCount < newErrorInfo.maxRetries) {
        executeRetry(newErrorInfo);
      }
    }
  }, [error, errorInfo, createErrorInfo, generateRecoverySteps, autoRetry, executeRetry]);

  const getSeverityColor = (severity: ErrorInfo['severity']) => {
    switch (severity) {
      case 'low': return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      case 'medium': return 'text-orange-600 bg-orange-50 border-orange-200';
      case 'high': return 'text-red-600 bg-red-50 border-red-200';
      case 'critical': return 'text-red-800 bg-red-100 border-red-300';
      default: return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const getTypeIcon = (type: ErrorInfo['type']) => {
    switch (type) {
      case 'network': return <Zap className="h-4 w-4" />;
      case 'validation': return <AlertCircle className="h-4 w-4" />;
      case 'processing': return <Bug className="h-4 w-4" />;
      case 'system': return <Shield className="h-4 w-4" />;
      default: return <AlertTriangle className="h-4 w-4" />;
    }
  };

  if (!errorInfo) {
    return children ? <>{children}</> : null;
  }

  return (
    <Card className={`border-l-4 ${getSeverityColor(errorInfo.severity)}`}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {getTypeIcon(errorInfo.type)}
            <CardTitle className="text-lg">
              {errorInfo.type.charAt(0).toUpperCase() + errorInfo.type.slice(1)} Error
            </CardTitle>
            <Badge variant={errorInfo.severity === 'critical' ? 'destructive' : 'secondary'}>
              {errorInfo.severity}
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-xs">
              {errorInfo.recoverable ? 'Recoverable' : 'Critical'}
            </Badge>
            {errorInfo.recoverable && (
              <Badge variant="secondary" className="text-xs">
                {errorInfo.retryCount}/{errorInfo.maxRetries} retries
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>
      
      <CardContent className="space-y-4">
        {/* Error Message */}
        <div>
          <h4 className="font-medium mb-2">Error Message</h4>
          <p className="text-sm bg-gray-50 p-3 rounded border-l-2 border-gray-300">
            {errorInfo.message}
          </p>
        </div>

        {/* Retry Progress */}
        {isRetrying && (
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-sm font-medium">Retrying...</span>
              {nextRetryIn && (
                <span className="text-xs text-gray-500">
                  Next retry in {nextRetryIn}s
                </span>
              )}
            </div>
            <Progress value={retryProgress} className="h-2" />
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          {errorInfo.recoverable && (
            <Button
              onClick={handleManualRetry}
              disabled={isRetrying || errorInfo.retryCount >= errorInfo.maxRetries}
              size="sm"
              className="flex items-center gap-2"
            >
              <RefreshCw className={`h-4 w-4 ${isRetrying ? 'animate-spin' : ''}`} />
              {isRetrying ? 'Retrying...' : 'Retry'}
            </Button>
          )}
          
          <Button
            onClick={handleRecovery}
            variant="outline"
            size="sm"
            className="flex items-center gap-2"
          >
            <CheckCircle2 className="h-4 w-4" />
            Recover
          </Button>
          
          <Button
            onClick={copyErrorDetails}
            variant="ghost"
            size="sm"
            className="flex items-center gap-2"
          >
            <Copy className="h-4 w-4" />
            Copy Details
          </Button>
          
          <Button
            onClick={exportErrorReport}
            variant="ghost"
            size="sm"
            className="flex items-center gap-2"
          >
            <Download className="h-4 w-4" />
            Export Report
          </Button>
        </div>

        {/* Recovery Steps */}
        {recoverySteps.length > 0 && (
          <div>
            <h4 className="font-medium mb-2">Recovery Steps</h4>
            <ol className="text-sm space-y-1">
              {recoverySteps.map((step, index) => (
                <li key={index} className="flex items-start gap-2">
                  <span className="flex-shrink-0 w-5 h-5 bg-blue-100 text-blue-600 rounded-full text-xs flex items-center justify-center mt-0.5">
                    {index + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        )}

        {/* Detailed Information */}
        {showDetails && (
          <div className="space-y-3 pt-3 border-t">
            <div>
              <h4 className="font-medium mb-2">Error Details</h4>
              <div className="text-xs space-y-2">
                <div>
                  <strong>Timestamp:</strong> {errorInfo.timestamp.toLocaleString()}
                </div>
                <div>
                  <strong>Error ID:</strong> <code className="bg-gray-100 px-1 rounded">{errorInfo.id}</code>
                </div>
                {errorInfo.details && (
                  <div>
                    <strong>Details:</strong>
                    <pre className="bg-gray-50 p-2 rounded mt-1 overflow-x-auto">
                      {errorInfo.details}
                    </pre>
                  </div>
                )}
                {errorInfo.context && (
                  <div>
                    <strong>Context:</strong>
                    <pre className="bg-gray-50 p-2 rounded mt-1 overflow-x-auto text-xs">
                      {JSON.stringify(errorInfo.context, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            </div>

            {/* User Actions */}
            {errorInfo.userActions && errorInfo.userActions.length > 0 && (
              <div>
                <h4 className="font-medium mb-2">Recommended Actions</h4>
                <ul className="text-sm space-y-1">
                  {errorInfo.userActions.map((action, index) => (
                    <li key={index} className="flex items-center gap-2">
                      <CheckCircle2 className="h-3 w-3 text-green-500 flex-shrink-0" />
                      {action}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Stack Trace */}
            {errorInfo.stackTrace && (
              <div>
                <h4 className="font-medium mb-2">Stack Trace</h4>
                <pre className="bg-red-50 p-3 rounded border text-xs overflow-x-auto">
                  {errorInfo.stackTrace}
                </pre>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// Error Boundary Component
export class ErrorBoundary extends React.Component<
  { children: React.ReactNode; fallback?: React.ComponentType<{ error: Error }> },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: React.ReactNode; fallback?: React.ComponentType<{ error: Error }> }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Error caught by boundary:', error, errorInfo);
  }

  render() {
    if (this.state.hasError && this.state.error) {
      if (this.props.fallback) {
        return <this.props.fallback error={this.state.error} />;
      }
      
      return (
        <ErrorHandler 
          error={this.state.error} 
          showDetails={true}
          onRecover={() => this.setState({ hasError: false, error: null })}
        />
      );
    }

    return this.props.children;
  }
}
