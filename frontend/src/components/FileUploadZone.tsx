/**
 * File Upload Zone Component
 * Provides drag & drop file upload functionality with validation
 */
'use client';

import React, { useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { Upload, FileText, X, AlertCircle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';

interface FileUploadZoneProps {
  onDrop: (acceptedFiles: File[]) => void;
  accept?: Record<string, string[]>;
  maxSize?: number;
  multiple?: boolean;
  disabled?: boolean;
  uploading?: boolean;
  uploadProgress?: number;
  error?: string;
}

export function FileUploadZone({
  onDrop,
  accept = {
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx']
  },
  maxSize = 10 * 1024 * 1024, // 10MB
  multiple = true,
  disabled = false,
  uploading = false,
  uploadProgress = 0,
  error
}: FileUploadZoneProps) {
  const onDropCallback = useCallback(
    (acceptedFiles: File[]) => {
      if (!disabled && !uploading) {
        onDrop(acceptedFiles);
      }
    },
    [onDrop, disabled, uploading]
  );

  const {
    getRootProps,
    getInputProps,
    isDragActive,
    isDragReject,
    fileRejections
  } = useDropzone({
    onDrop: onDropCallback,
    accept,
    maxSize,
    multiple,
    disabled: disabled || uploading
  });

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="space-y-4">
      <Card className="border-2 border-dashed transition-colors">
        <CardContent 
          {...getRootProps()} 
          className={`p-6 text-center cursor-pointer transition-colors ${
            isDragActive 
              ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/20' 
              : isDragReject 
              ? 'border-red-500 bg-red-50 dark:bg-red-950/20'
              : 'border-gray-300 hover:border-gray-400 dark:border-gray-600 dark:hover:border-gray-500'
          } ${disabled || uploading ? 'cursor-not-allowed opacity-50' : ''}`}
        >
          <input {...getInputProps()} />
          
          <div className="space-y-4">
            <div className="mx-auto w-12 h-12 text-gray-400">
              {uploading ? (
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" />
              ) : (
                <Upload className="w-full h-full" />
              )}
            </div>

            <div className="space-y-2">
              {uploading ? (
                <div className="space-y-2">
                  <p className="text-lg font-medium">Uploading files...</p>
                  <Progress value={uploadProgress} className="w-full max-w-xs mx-auto" />
                  <p className="text-sm text-muted-foreground">{uploadProgress}% complete</p>
                </div>
              ) : isDragActive ? (
                isDragReject ? (
                  <div className="space-y-2">
                    <p className="text-lg font-medium text-red-600">Invalid file type!</p>
                    <p className="text-sm text-red-500">
                      Please drop DOCX files only
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-lg font-medium text-blue-600">Drop files here!</p>
                    <p className="text-sm text-blue-500">
                      Release to upload your resumes
                    </p>
                  </div>
                )
              ) : (
                <div className="space-y-2">
                  <p className="text-lg font-medium">
                    Drag & drop resumes here, or click to browse
                  </p>
                  <p className="text-sm text-muted-foreground">
                    DOCX files only, max {formatFileSize(maxSize)} each
                    {multiple && ' • Multiple files supported'}
                  </p>
                </div>
              )}
            </div>

            {!uploading && !isDragActive && (
              <Button variant="outline" size="sm" disabled={disabled}>
                <FileText className="mr-2 h-4 w-4" />
                Choose Files
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* File Rejection Errors */}
      {fileRejections.length > 0 && (
        <div className="space-y-2">
          {fileRejections.map(({ file, errors }) => (
            <div key={file.name} className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg dark:bg-red-950/20 dark:border-red-800">
              <AlertCircle className="h-4 w-4 text-red-500" />
              <div className="flex-1">
                <p className="text-sm font-medium text-red-800 dark:text-red-200">
                  {file.name}
                </p>
                <ul className="text-xs text-red-600 dark:text-red-300">
                  {errors.map(error => (
                    <li key={error.code}>
                      {error.code === 'file-too-large' 
                        ? `File is too large. Maximum size is ${formatFileSize(maxSize)}.`
                        : error.code === 'file-invalid-type'
                        ? 'File type not supported. Please use DOCX files only.'
                        : error.message
                      }
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* General Error */}
      {error && (
        <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg dark:bg-red-950/20 dark:border-red-800">
          <AlertCircle className="h-4 w-4 text-red-500" />
          <p className="text-sm text-red-800 dark:text-red-200">{error}</p>
        </div>
      )}
    </div>
  );
}
