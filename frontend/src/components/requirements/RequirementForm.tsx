/**
 * Requirement Form Component
 * For creating and editing job requirements
 */
'use client';

import React, { useState, useEffect } from 'react';
import { 
  RequirementCreate, 
  RequirementUpdate, 
  Requirement, 
  RequirementStatus,
  VendorInfo
} from '@/hooks/useRequirementsApi';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { Textarea } from '@/components/ui/Textarea';
import { X, Plus, Save } from 'lucide-react';

interface RequirementFormProps {
  requirement?: Requirement;
  onSubmit: (data: RequirementCreate | RequirementUpdate) => void;
  onCancel: () => void;
  isLoading?: boolean;
}

export function RequirementForm({ 
  requirement, 
  onSubmit, 
  onCancel,
  isLoading = false 
}: RequirementFormProps) {
  const isEditing = !!requirement;
  
  const [formData, setFormData] = useState<RequirementCreate | RequirementUpdate>({
    job_title: '',
    client: '',
    prime_vendor: '',
    status: 'APPLIED' as RequirementStatus,
    next_steps: '',
    vendor_info: {
      name: '',
      company: '',
      phone: '',
      email: ''
    },
    consultants: [],
    notes: '',
    metadata: {}
  });

  const [newConsultant, setNewConsultant] = useState('');

  // Initialize form with requirement data if editing
  useEffect(() => {
    if (requirement) {
      setFormData({
        job_title: requirement.job_title,
        client: requirement.client,
        prime_vendor: requirement.prime_vendor || '',
        status: requirement.status,
        next_steps: requirement.next_steps || '',
        interview_id: requirement.interview_id,
        vendor_info: requirement.vendor_info || {
          name: '',
          company: '',
          phone: '',
          email: ''
        },
        consultants: requirement.consultants || [],
        notes: requirement.notes || '',
        metadata: requirement.metadata || {}
      });
    }
  }, [requirement]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleVendorInfoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      vendor_info: {
        ...prev.vendor_info as VendorInfo,
        [name]: value
      }
    }));
  };

  const addConsultant = () => {
    if (newConsultant.trim() && formData.consultants) {
      setFormData(prev => ({
        ...prev,
        consultants: [...(prev.consultants || []), newConsultant.trim()]
      }));
      setNewConsultant('');
    }
  };

  const removeConsultant = (index: number) => {
    setFormData(prev => ({
      ...prev,
      consultants: prev.consultants?.filter((_, i) => i !== index)
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-4">
        <h2 className="text-2xl font-bold">
          {isEditing ? 'Edit Requirement' : 'Add New Requirement'}
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="job_title">Job Title *</Label>
            <Input
              id="job_title"
              name="job_title"
              value={formData.job_title}
              onChange={handleChange}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="client">Client *</Label>
            <Input
              id="client"
              name="client"
              value={formData.client}
              onChange={handleChange}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="prime_vendor">Prime Vendor</Label>
            <Input
              id="prime_vendor"
              name="prime_vendor"
              value={formData.prime_vendor}
              onChange={handleChange}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="status">Status</Label>
            <select
              id="status"
              name="status"
              className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-800"
              value={formData.status}
              onChange={handleChange}
            >
              <option value="APPLIED">Applied</option>
              <option value="SCREENING">Screening</option>
              <option value="INTERVIEWING">Interviewing</option>
              <option value="OFFERED">Offered</option>
              <option value="ACCEPTED">Accepted</option>
              <option value="REJECTED">Rejected</option>
              <option value="ON_HOLD">On Hold</option>
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="next_steps">Next Steps</Label>
          <Input
            id="next_steps"
            name="next_steps"
            value={formData.next_steps || ''}
            onChange={handleChange}
          />
        </div>

        <div className="space-y-2">
          <h3 className="text-lg font-medium">Vendor Information</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="vendor_name">Vendor Name</Label>
              <Input
                id="vendor_name"
                name="name"
                value={formData.vendor_info?.name || ''}
                onChange={handleVendorInfoChange}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="vendor_company">Vendor Company</Label>
              <Input
                id="vendor_company"
                name="company"
                value={formData.vendor_info?.company || ''}
                onChange={handleVendorInfoChange}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="vendor_phone">Vendor Phone</Label>
              <Input
                id="vendor_phone"
                name="phone"
                value={formData.vendor_info?.phone || ''}
                onChange={handleVendorInfoChange}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="vendor_email">Vendor Email</Label>
              <Input
                id="vendor_email"
                name="email"
                type="email"
                value={formData.vendor_info?.email || ''}
                onChange={handleVendorInfoChange}
              />
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <Label>Consultants</Label>
          <div className="flex flex-wrap gap-2 mb-2">
            {formData.consultants?.map((consultant, index) => (
              <div 
                key={index} 
                className="flex items-center bg-gray-100 rounded-full px-3 py-1 text-sm dark:bg-gray-800"
              >
                <span>{consultant}</span>
                <button 
                  type="button" 
                  onClick={() => removeConsultant(index)}
                  className="ml-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              placeholder="Add consultant"
              value={newConsultant}
              onChange={(e) => setNewConsultant(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addConsultant())}
            />
            <Button type="button" onClick={addConsultant} variant="outline">
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="notes">Notes</Label>
          <Textarea
            id="notes"
            name="notes"
            rows={4}
            value={formData.notes || ''}
            onChange={handleChange}
          />
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={isLoading}>
          {isLoading ? (
            <div className="flex items-center gap-2">
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
              <span>Saving...</span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Save className="h-4 w-4" />
              <span>{isEditing ? 'Update' : 'Create'}</span>
            </div>
          )}
        </Button>
      </div>
    </form>
  );
}