/**
 * Custom hook for making API requests with authentication
 */
import { useState, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';

interface ApiOptions extends RequestInit {
  requireAuth?: boolean;
}

interface ApiResponse<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

interface UseApiReturn {
  makeRequest: <T>(endpoint: string, options?: ApiOptions) => Promise<T>;
  loading: boolean;
  error: string | null;
}

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export function useApi(): UseApiReturn {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { accessToken, refreshAccessToken } = useAuth();

  const makeRequest = useCallback(async <T>(
    endpoint: string,
    options: ApiOptions = {}
  ): Promise<T> => {
    const { requireAuth = true, ...fetchOptions } = options;
    
    setLoading(true);
    setError(null);

    try {
      // Prepare headers
      const headers: HeadersInit = {
        ...fetchOptions.headers,
      };

      // Add Content-Type for JSON requests
      if (fetchOptions.body && typeof fetchOptions.body === 'string') {
        headers['Content-Type'] = 'application/json';
      }

      // Add authentication header if required
      if (requireAuth && accessToken) {
        headers['Authorization'] = `Bearer ${accessToken}`;
      }

      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        ...fetchOptions,
        headers,
      });

      // Handle 401 - try to refresh token
      if (response.status === 401 && requireAuth && accessToken) {
        const refreshed = await refreshAccessToken();
        if (refreshed) {
          // Retry the request with new token
          const retryResponse = await fetch(`${API_BASE_URL}${endpoint}`, {
            ...fetchOptions,
            headers: {
              ...headers,
              'Authorization': `Bearer ${accessToken}`,
            },
          });
          
          if (!retryResponse.ok) {
            throw new Error(`HTTP ${retryResponse.status}: ${retryResponse.statusText}`);
          }
          
          const data = await retryResponse.json();
          return data as T;
        }
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.detail || `HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      return data as T;
      
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred';
      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setLoading(false);
    }
  }, [accessToken, refreshAccessToken]);

  return {
    makeRequest,
    loading,
    error,
  };
}

// Specialized hooks for common API operations
export function useApiCall<T>(endpoint: string, options?: ApiOptions) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { makeRequest } = useApi();

  const execute = useCallback(async (overrideOptions?: ApiOptions) => {
    setLoading(true);
    setError(null);
    
    try {
      const result = await makeRequest<T>(endpoint, { ...options, ...overrideOptions });
      setData(result);
      return result;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Request failed';
      setError(errorMessage);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [endpoint, options, makeRequest]);

  return {
    data,
    loading,
    error,
    execute,
    refetch: execute,
  };
}

// File upload hook
export function useFileUpload() {
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const { accessToken } = useAuth();

  const uploadFile = useCallback(async (
    file: File,
    endpoint: string = '/api/upload/resume',
    onProgress?: (progress: number) => void
  ) => {
    setUploading(true);
    setUploadProgress(0);
    setError(null);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const xhr = new XMLHttpRequest();

      return new Promise((resolve, reject) => {
        xhr.upload.addEventListener('progress', (event) => {
          if (event.lengthComputable) {
            const progress = Math.round((event.loaded * 100) / event.total);
            setUploadProgress(progress);
            onProgress?.(progress);
          }
        });

        xhr.addEventListener('load', () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            const response = JSON.parse(xhr.responseText);
            resolve(response);
          } else {
            const errorData = JSON.parse(xhr.responseText || '{}');
            reject(new Error(errorData.detail || `Upload failed: ${xhr.statusText}`));
          }
        });

        xhr.addEventListener('error', () => {
          reject(new Error('Upload failed: Network error'));
        });

        xhr.open('POST', `${API_BASE_URL}${endpoint}`);
        
        if (accessToken) {
          xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
        }

        xhr.send(formData);
      });
      
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Upload failed';
      setError(errorMessage);
      throw err;
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  }, [accessToken]);

  return {
    uploadFile,
    uploading,
    uploadProgress,
    error,
  };
}

// Download file hook
export function useFileDownload() {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { accessToken } = useAuth();

  const downloadFile = useCallback(async (
    endpoint: string,
    filename?: string
  ) => {
    setDownloading(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
        },
      });

      if (!response.ok) {
        throw new Error(`Download failed: ${response.statusText}`);
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      
      // Get filename from response headers or use provided filename
      const contentDisposition = response.headers.get('Content-Disposition');
      const responseFilename = contentDisposition?.split('filename=')[1]?.replace(/['"]/g, '');
      const finalFilename = filename || responseFilename || 'download';

      // Create download link and trigger download
      const link = document.createElement('a');
      link.href = url;
      link.download = finalFilename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      // Clean up
      window.URL.revokeObjectURL(url);
      
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Download failed';
      setError(errorMessage);
      throw err;
    } finally {
      setDownloading(false);
    }
  }, [accessToken]);

  return {
    downloadFile,
    downloading,
    error,
  };
}
