/**
 * Requirements Page Component
 * Main page for the requirements management system
 */
'use client';

import React, { useState } from 'react';
import { useRequirementsApi, Requirement, RequirementStatus } from '../../hooks/useRequirementsApi';
import RequirementsTable from '../../components/requirements/RequirementsTable';
import RequirementForm from '../../components/requirements/RequirementForm';
import RequirementDetail from '../../components/requirements/RequirementDetail';
import { Button } from '../../components/ui/Button';

const RequirementsPage: React.FC = () => {
  const [selectedRequirement, setSelectedRequirement] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState<boolean>(false);
  const [isDetailOpen, setIsDetailOpen] = useState<boolean>(false);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [statusFilter, setStatusFilter] = useState<RequirementStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  
  const { getRequirementsStats } = useRequirementsApi();
  const [stats, setStats] = useState<{ total: number; active: number; pending: number; closed: number; on_hold: number }>(
    { total: 0, active: 0, pending: 0, closed: 0, on_hold: 0 }
  );

  // Fetch stats when component mounts
  React.useEffect(() => {
    const fetchStats = async () => {
      try {
        const statsData = await getRequirementsStats();
        setStats(statsData);
      } catch (error) {
        console.error('Failed to fetch requirements stats:', error);
      }
    };
    
    fetchStats();
  }, [getRequirementsStats]);

  const handleAddNew = () => {
    setSelectedRequirement(null);
    setIsEditing(false);
    setIsFormOpen(true);
    setIsDetailOpen(false);
  };

  const handleEdit = (id: string) => {
    setSelectedRequirement(id);
    setIsEditing(true);
    setIsFormOpen(true);
    setIsDetailOpen(false);
  };

  const handleView = (id: string) => {
    setSelectedRequirement(id);
    setIsDetailOpen(true);
    setIsFormOpen(false);
  };

  const handleFormClose = () => {
    setIsFormOpen(false);
    setSelectedRequirement(null);
    setIsEditing(false);
  };

  const handleDetailClose = () => {
    setIsDetailOpen(false);
    setSelectedRequirement(null);
  };

  const handleFormSuccess = () => {
    setIsFormOpen(false);
    setSelectedRequirement(null);
    setIsEditing(false);
    // Refresh stats after form submission
    getRequirementsStats().then(setStats).catch(console.error);
  };

  const handleStatusFilterChange = (status: RequirementStatus | 'all') => {
    setStatusFilter(status);
  };

  const handleSearchChange = (query: string) => {
    setSearchQuery(query);
  };

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Requirements Management</h1>
        <Button onClick={handleAddNew}>Add New Requirement</Button>
      </div>

      <div className="bg-white rounded-lg shadow-md p-6 mb-6">
        <h2 className="text-lg font-semibold mb-4">Requirements Overview</h2>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="bg-gray-50 p-4 rounded-md text-center">
            <p className="text-sm text-gray-500">Total</p>
            <p className="text-2xl font-bold text-gray-800">{stats.total}</p>
          </div>
          <div className="bg-green-50 p-4 rounded-md text-center">
            <p className="text-sm text-gray-500">Active</p>
            <p className="text-2xl font-bold text-green-600">{stats.active}</p>
          </div>
          <div className="bg-yellow-50 p-4 rounded-md text-center">
            <p className="text-sm text-gray-500">Pending</p>
            <p className="text-2xl font-bold text-yellow-600">{stats.pending}</p>
          </div>
          <div className="bg-red-50 p-4 rounded-md text-center">
            <p className="text-sm text-gray-500">Closed</p>
            <p className="text-2xl font-bold text-red-600">{stats.closed}</p>
          </div>
          <div className="bg-blue-50 p-4 rounded-md text-center">
            <p className="text-sm text-gray-500">On Hold</p>
            <p className="text-2xl font-bold text-blue-600">{stats.on_hold}</p>
          </div>
        </div>
      </div>

      {isFormOpen ? (
        <div className="bg-white rounded-lg shadow-md p-6">
          <RequirementForm
            requirementId={isEditing ? selectedRequirement : undefined}
            onClose={handleFormClose}
            onSuccess={handleFormSuccess}
          />
        </div>
      ) : isDetailOpen && selectedRequirement ? (
        <div className="bg-white rounded-lg shadow-md p-6">
          <RequirementDetail
            requirementId={selectedRequirement}
            onClose={handleDetailClose}
            onEdit={handleEdit}
          />
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow-md">
          <RequirementsTable
            statusFilter={statusFilter}
            searchQuery={searchQuery}
            onStatusFilterChange={handleStatusFilterChange}
            onSearchChange={handleSearchChange}
            onView={handleView}
            onEdit={handleEdit}
          />
        </div>
      )}
    </div>
  );
};

export default RequirementsPage;