/**
 * RequirementDetail Component
 * Displays detailed information about a specific job requirement
 */
import React, { useEffect, useState } from 'react';
import { useRequirementsApi, Requirement } from '../../hooks/useRequirementsApi';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

interface RequirementDetailProps {
  requirementId: string;
  onClose: () => void;
  onEdit: (id: string) => void;
}

const RequirementDetail: React.FC<RequirementDetailProps> = ({
  requirementId,
  onClose,
  onEdit,
}) => {
  const [requirement, setRequirement] = useState<Requirement | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  
  const { getRequirementById } = useRequirementsApi();

  useEffect(() => {
    const fetchRequirement = async () => {
      try {
        setLoading(true);
        const data = await getRequirementById(requirementId);
        setRequirement(data);
        setError(null);
      } catch (err) {
        setError('Failed to load requirement details');
        console.error('Error fetching requirement:', err);
      } finally {
        setLoading(false);
      }
    };

    if (requirementId) {
      fetchRequirement();
    }
  }, [requirementId, getRequirementById]);

  const getStatusBadgeVariant = (status: string) => {
    switch (status.toLowerCase()) {
      case 'active':
        return 'success';
      case 'pending':
        return 'warning';
      case 'closed':
        return 'destructive';
      case 'on hold':
        return 'outline';
      default:
        return 'default';
    }
  };

  if (loading) {
    return (
      <div className="p-6 flex justify-center items-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  if (error || !requirement) {
    return (
      <div className="p-6">
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
          {error || 'Requirement not found'}
        </div>
        <div className="mt-4 flex justify-end">
          <Button onClick={onClose}>Close</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow-lg overflow-hidden">
      <div className="bg-gray-50 px-6 py-4 border-b border-gray-200">
        <div className="flex justify-between items-center">
          <h2 className="text-xl font-semibold text-gray-800">{requirement.job_title}</h2>
          <Badge variant={getStatusBadgeVariant(requirement.status)}>
            {requirement.status}
          </Badge>
        </div>
        <p className="text-sm text-gray-600 mt-1">
          Interview ID: {requirement.interview_id || 'Not assigned'}
        </p>
      </div>

      <div className="p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h3 className="text-sm font-medium text-gray-500 mb-2">Client Information</h3>
            <div className="bg-gray-50 p-4 rounded-md">
              <p className="font-medium">{requirement.client}</p>
              {requirement.prime_vendor && (
                <p className="text-sm text-gray-600 mt-1">Prime Vendor: {requirement.prime_vendor}</p>
              )}
            </div>
          </div>

          <div>
            <h3 className="text-sm font-medium text-gray-500 mb-2">Vendor Information</h3>
            <div className="bg-gray-50 p-4 rounded-md">
              {requirement.vendor_info ? (
                <>
                  <p className="font-medium">{requirement.vendor_info.name}</p>
                  <p className="text-sm text-gray-600 mt-1">{requirement.vendor_info.email}</p>
                  {requirement.vendor_info.phone && (
                    <p className="text-sm text-gray-600">{requirement.vendor_info.phone}</p>
                  )}
                </>
              ) : (
                <p className="text-sm text-gray-600">No vendor information available</p>
              )}
            </div>
          </div>
        </div>

        {requirement.next_steps && (
          <div className="mt-6">
            <h3 className="text-sm font-medium text-gray-500 mb-2">Next Steps</h3>
            <div className="bg-gray-50 p-4 rounded-md">
              <p className="text-sm whitespace-pre-wrap">{requirement.next_steps}</p>
            </div>
          </div>
        )}

        {requirement.consultants && requirement.consultants.length > 0 && (
          <div className="mt-6">
            <h3 className="text-sm font-medium text-gray-500 mb-2">Consultants</h3>
            <div className="bg-gray-50 p-4 rounded-md">
              <ul className="list-disc pl-5 space-y-1">
                {requirement.consultants.map((consultant, index) => (
                  <li key={index} className="text-sm">{consultant}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        <div className="mt-6">
          <h3 className="text-sm font-medium text-gray-500 mb-2">Timestamps</h3>
          <div className="bg-gray-50 p-4 rounded-md grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
            <p><span className="font-medium">Created:</span> {new Date(requirement.created_at).toLocaleString()}</p>
            <p><span className="font-medium">Updated:</span> {new Date(requirement.updated_at).toLocaleString()}</p>
          </div>
        </div>
      </div>

      <div className="bg-gray-50 px-6 py-4 border-t border-gray-200 flex justify-end space-x-2">
        <Button variant="outline" onClick={onClose}>Close</Button>
        <Button onClick={() => onEdit(requirement.id)}>Edit</Button>
      </div>
    </div>
  );
};

export default RequirementDetail;