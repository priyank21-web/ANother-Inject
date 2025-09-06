/**
 * Custom hook for Requirements API operations
 */
import { useState } from 'react';
import { useApi } from './useApi';

export interface VendorInfo {
  name?: string;
  company?: string;
  phone?: string;
  email?: string;
}

export type RequirementStatus = 
  | 'APPLIED'
  | 'SCREENING'
  | 'INTERVIEWING'
  | 'OFFERED'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'ON_HOLD';

export interface Requirement {
  id: string;
  user_id: string;
  job_title: string;
  client: string;
  prime_vendor?: string;
  status: RequirementStatus;
  next_steps?: string;
  interview_id?: string;
  vendor_info: VendorInfo;
  consultants: string[];
  notes?: string;
  metadata: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface RequirementCreate {
  job_title: string;
  client: string;
  prime_vendor?: string;
  status?: RequirementStatus;
  next_steps?: string;
  interview_id?: string;
  vendor_info?: VendorInfo;
  consultants?: string[];
  notes?: string;
  metadata?: Record<string, any>;
}

export interface RequirementUpdate {
  job_title?: string;
  client?: string;
  prime_vendor?: string;
  status?: RequirementStatus;
  next_steps?: string;
  interview_id?: string;
  vendor_info?: VendorInfo;
  consultants?: string[];
  notes?: string;
  metadata?: Record<string, any>;
}

export interface RequirementsStats {
  total: number;
  by_status: Record<RequirementStatus, number>;
  by_client: Record<string, number>;
}

export function useRequirementsApi() {
  const { makeRequest, loading, error } = useApi();
  const [requirements, setRequirements] = useState<Requirement[]>([]);
  const [requirement, setRequirement] = useState<Requirement | null>(null);
  const [stats, setStats] = useState<RequirementsStats | null>(null);

  // Get all requirements
  const getRequirements = async () => {
    const result = await makeRequest<Requirement[]>('/api/v1/requirements', {
      method: 'GET',
    });
    if (result) {
      setRequirements(result);
    }
    return result;
  };

  // Get requirements by status
  const getRequirementsByStatus = async (status: RequirementStatus) => {
    const result = await makeRequest<Requirement[]>(`/api/v1/requirements/status/${status}`, {
      method: 'GET',
    });
    if (result) {
      setRequirements(result);
    }
    return result;
  };

  // Search requirements
  const searchRequirements = async (query: string) => {
    const result = await makeRequest<Requirement[]>(`/api/v1/requirements/search?q=${encodeURIComponent(query)}`, {
      method: 'GET',
    });
    if (result) {
      setRequirements(result);
    }
    return result;
  };

  // Get requirement by ID
  const getRequirementById = async (id: string) => {
    const result = await makeRequest<Requirement>(`/api/v1/requirements/${id}`, {
      method: 'GET',
    });
    if (result) {
      setRequirement(result);
    }
    return result;
  };

  // Create requirement
  const createRequirement = async (data: RequirementCreate) => {
    const result = await makeRequest<Requirement>('/api/v1/requirements', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    if (result) {
      setRequirement(result);
      // Refresh requirements list
      await getRequirements();
    }
    return result;
  };

  // Update requirement
  const updateRequirement = async (id: string, data: RequirementUpdate) => {
    const result = await makeRequest<Requirement>(`/api/v1/requirements/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    if (result) {
      setRequirement(result);
      // Refresh requirements list
      await getRequirements();
    }
    return result;
  };

  // Delete requirement
  const deleteRequirement = async (id: string) => {
    const result = await makeRequest<{ success: boolean }>(`/api/v1/requirements/${id}`, {
      method: 'DELETE',
    });
    if (result && result.success) {
      // Refresh requirements list
      await getRequirements();
    }
    return result;
  };

  // Get requirements statistics
  const getRequirementsStats = async () => {
    const result = await makeRequest<RequirementsStats>('/api/v1/requirements/stats', {
      method: 'GET',
    });
    if (result) {
      setStats(result);
    }
    return result;
  };

  // Generate interview ID
  const generateInterviewId = async (id: string) => {
    const result = await makeRequest<{ interview_id: string }>(`/api/v1/requirements/${id}/generate-interview-id`, {
      method: 'POST',
    });
    if (result && result.interview_id) {
      // Refresh requirement
      await getRequirementById(id);
    }
    return result;
  };

  return {
    requirements,
    requirement,
    stats,
    loading,
    error,
    getRequirements,
    getRequirementsByStatus,
    searchRequirements,
    getRequirementById,
    createRequirement,
    updateRequirement,
    deleteRequirement,
    getRequirementsStats,
    generateInterviewId,
  };
}