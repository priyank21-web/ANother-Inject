/**
 * Authentication context for managing user state and auth operations
 */
'use client';

import React, { createContext, useContext, useReducer, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';

// Types
export interface User {
  id: string;
  username: string;
  email: string;
  firstName?: string;
  lastName?: string;
  displayName: string;
  role: string;
  status: string;
  emailVerified: boolean;
  createdAt: string;
}

export interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  accessToken: string | null;
  refreshToken: string | null;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterData {
  username: string;
  email: string;
  password: string;
  firstName?: string;
  lastName?: string;
}

// Action types
type AuthAction =
  | { type: 'AUTH_START' }
  | { type: 'AUTH_SUCCESS'; payload: { user: User; accessToken: string; refreshToken: string } }
  | { type: 'AUTH_ERROR'; payload: string }
  | { type: 'LOGOUT' }
  | { type: 'UPDATE_USER'; payload: User }
  | { type: 'CLEAR_ERROR' };

// Initial state
const initialState: AuthState = {
  user: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,
  accessToken: null,
  refreshToken: null,
};

// Reducer
function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'AUTH_START':
      return {
        ...state,
        isLoading: true,
        error: null,
      };
    
    case 'AUTH_SUCCESS':
      return {
        ...state,
        isLoading: false,
        isAuthenticated: true,
        user: action.payload.user,
        accessToken: action.payload.accessToken,
        refreshToken: action.payload.refreshToken,
        error: null,
      };
    
    case 'AUTH_ERROR':
      return {
        ...state,
        isLoading: false,
        isAuthenticated: false,
        user: null,
        accessToken: null,
        refreshToken: null,
        error: action.payload,
      };
    
    case 'LOGOUT':
      return {
        ...initialState,
      };
    
    case 'UPDATE_USER':
      return {
        ...state,
        user: action.payload,
      };
    
    case 'CLEAR_ERROR':
      return {
        ...state,
        error: null,
      };
    
    default:
      return state;
  }
}

// Context
interface AuthContextType extends AuthState {
  login: (credentials: LoginCredentials) => Promise<void>;
  register: (userData: RegisterData) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (data: Partial<User>) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  refreshAccessToken: () => Promise<boolean>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

// API configuration
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

// Token storage utilities
const TOKEN_STORAGE_KEY = 'resumeCustomizer_tokens';
const USER_STORAGE_KEY = 'resumeCustomizer_user';

function saveTokensToStorage(accessToken: string, refreshToken: string) {
  localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify({ accessToken, refreshToken }));
}

function getTokensFromStorage(): { accessToken: string; refreshToken: string } | null {
  try {
    const stored = localStorage.getItem(TOKEN_STORAGE_KEY);
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
}

function saveUserToStorage(user: User) {
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
}

function getUserFromStorage(): User | null {
  try {
    const stored = localStorage.getItem(USER_STORAGE_KEY);
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
}

function clearStorage() {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(USER_STORAGE_KEY);
}

// API call utility
async function makeAuthRequest(
  endpoint: string,
  options: RequestInit = {}
): Promise<any> {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.detail || `HTTP ${response.status}: ${response.statusText}`);
  }

  return data;
}

async function makeAuthenticatedRequest(
  endpoint: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<any> {
  return makeAuthRequest(endpoint, {
    ...options,
    headers: {
      ...options.headers,
      'Authorization': `Bearer ${accessToken}`,
    },
  });
}

// Provider component
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(authReducer, initialState);
  const router = useRouter();

  // Initialize auth state from localStorage
  useEffect(() => {
    const tokens = getTokensFromStorage();
    const user = getUserFromStorage();

    if (tokens && user) {
      dispatch({
        type: 'AUTH_SUCCESS',
        payload: {
          user,
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        },
      });
    }
  }, []);

  // Auto-refresh token before expiry
  useEffect(() => {
    if (state.accessToken && state.refreshToken) {
      const refreshInterval = setInterval(async () => {
        try {
          await refreshAccessToken();
        } catch (error) {
          console.error('Auto token refresh failed:', error);
          // If refresh fails, logout user
          dispatch({ type: 'LOGOUT' });
          clearStorage();
          router.push('/login');
        }
      }, 14 * 60 * 1000); // Refresh every 14 minutes (tokens expire in 15 minutes)

      return () => clearInterval(refreshInterval);
    }
  }, [state.accessToken, state.refreshToken, router]);

  const login = async (credentials: LoginCredentials): Promise<void> => {
    dispatch({ type: 'AUTH_START' });

    try {
      const data = await makeAuthRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(credentials),
      });

      const { access_token, refresh_token, user } = data;

      // Save to storage
      saveTokensToStorage(access_token, refresh_token);
      saveUserToStorage(user);

      dispatch({
        type: 'AUTH_SUCCESS',
        payload: {
          user,
          accessToken: access_token,
          refreshToken: refresh_token,
        },
      });
    } catch (error) {
      dispatch({
        type: 'AUTH_ERROR',
        payload: error instanceof Error ? error.message : 'Login failed',
      });
    }
  };

  const register = async (userData: RegisterData): Promise<void> => {
    dispatch({ type: 'AUTH_START' });

    try {
      const data = await makeAuthRequest('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(userData),
      });

      const { access_token, refresh_token, user } = data;

      // Save to storage
      saveTokensToStorage(access_token, refresh_token);
      saveUserToStorage(user);

      dispatch({
        type: 'AUTH_SUCCESS',
        payload: {
          user,
          accessToken: access_token,
          refreshToken: refresh_token,
        },
      });
    } catch (error) {
      dispatch({
        type: 'AUTH_ERROR',
        payload: error instanceof Error ? error.message : 'Registration failed',
      });
    }
  };

  const logout = async (): Promise<void> => {
    try {
      if (state.accessToken) {
        // Call logout endpoint to invalidate session
        await makeAuthenticatedRequest('/api/auth/logout', state.accessToken, {
          method: 'POST',
        });
      }
    } catch (error) {
      console.error('Logout API call failed:', error);
      // Continue with local logout even if API call fails
    } finally {
      dispatch({ type: 'LOGOUT' });
      clearStorage();
      router.push('/login');
    }
  };

  const updateProfile = async (data: Partial<User>): Promise<void> => {
    if (!state.accessToken) {
      throw new Error('Not authenticated');
    }

    try {
      const formData = new FormData();
      Object.entries(data).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          formData.append(key, value.toString());
        }
      });

      const response = await makeAuthenticatedRequest('/api/auth/me', state.accessToken, {
        method: 'PUT',
        headers: {}, // Don't set Content-Type, let FormData set it
        body: formData,
      });

      const updatedUser = response.user;
      dispatch({ type: 'UPDATE_USER', payload: updatedUser });
      saveUserToStorage(updatedUser);
    } catch (error) {
      throw new Error(error instanceof Error ? error.message : 'Profile update failed');
    }
  };

  const changePassword = async (currentPassword: string, newPassword: string): Promise<void> => {
    if (!state.accessToken) {
      throw new Error('Not authenticated');
    }

    try {
      const formData = new FormData();
      formData.append('current_password', currentPassword);
      formData.append('new_password', newPassword);

      await makeAuthenticatedRequest('/api/auth/change-password', state.accessToken, {
        method: 'POST',
        headers: {}, // Don't set Content-Type, let FormData set it
        body: formData,
      });
    } catch (error) {
      throw new Error(error instanceof Error ? error.message : 'Password change failed');
    }
  };

  const refreshAccessToken = async (): Promise<boolean> => {
    if (!state.refreshToken) {
      return false;
    }

    try {
      const formData = new FormData();
      formData.append('refresh_token', state.refreshToken);

      const data = await makeAuthRequest('/api/auth/refresh', {
        method: 'POST',
        headers: {}, // Don't set Content-Type, let FormData set it
        body: formData,
      });

      const { access_token, refresh_token, user } = data;

      // Update storage
      saveTokensToStorage(access_token, refresh_token);
      saveUserToStorage(user);

      dispatch({
        type: 'AUTH_SUCCESS',
        payload: {
          user,
          accessToken: access_token,
          refreshToken: refresh_token,
        },
      });

      return true;
    } catch (error) {
      console.error('Token refresh failed:', error);
      return false;
    }
  };

  const clearError = (): void => {
    dispatch({ type: 'CLEAR_ERROR' });
  };

  const value: AuthContextType = {
    ...state,
    login,
    register,
    logout,
    updateProfile,
    changePassword,
    refreshAccessToken,
    clearError,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

// Hook to use auth context
export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

// Hook for protected routes
export function useRequireAuth() {
  const auth = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!auth.isLoading && !auth.isAuthenticated) {
      router.push('/login');
    }
  }, [auth.isAuthenticated, auth.isLoading, router]);

  return auth;
}

// Hook to redirect authenticated users away from auth pages
export function useRedirectIfAuthenticated() {
  const auth = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (auth.isAuthenticated) {
      router.push('/dashboard');
    }
  }, [auth.isAuthenticated, router]);

  return auth;
}
