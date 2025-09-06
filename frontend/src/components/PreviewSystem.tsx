/**
 * Preview System Component
 * Shows document changes before processing with before/after comparison
 */
'use client';

import React, { useState, useCallback, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  Eye, 
  FileText, 
  ArrowRight, 
  CheckCircle2, 
  AlertCircle,
  Download,
  RefreshCw,
  Maximize2,
  Search,
  Filter
} from 'lucide-react';
import { useApi } from '@/hooks/useApi';
import { useToast } from '@/hooks/use-toast';

interface ProjectMapping {
  projectTitle: string;
  projectIndex: number;
  originalBullets: string[];
  newBullets: string[];
  techStackPoints: {
    [techStack: string]: string[];
  };
}

interface DocumentPreview {
  originalContent: string[];
  enhancedContent: string[];
  projectMappings: ProjectMapping[];
  statistics: {
    totalProjects: number;
    totalPointsAdded: number;
    techStacksUsed: string[];
    estimatedProcessingTime: number;
  };
  changes: {
    type: 'added' | 'modified' | 'removed';
    section: string;
    content: string;
    lineNumber: number;
  }[];
}

interface PreviewSystemProps {
  fileId: string;
  fileName: string;
  techStacks: Record<string, string[]>;
  onApprove: () => void;
  onModify: (changes: any) => void;
}

export function PreviewSystem({ fileId, fileName, techStacks, onApprove, onModify }: PreviewSystemProps) {
  const [preview, setPreview] = useState<DocumentPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedProject, setSelectedProject] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<'split' | 'overlay' | 'changes'>('split');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'added' | 'modified'>('all');

  const { makeRequest } = useApi();
  const { toast } = useToast();

  const generatePreview = useCallback(async () => {
    try {
      setLoading(true);
      
      const response = await makeRequest<DocumentPreview>('/api/preview/generate', {
        method: 'POST',
        body: JSON.stringify({
          file_id: fileId,
          tech_stacks: techStacks
        })
      });

      setPreview(response);
      toast({
        title: 'Preview generated',
        description: 'Document preview is ready for review',
        variant: 'success'
      });

    } catch (error) {
      console.error('Preview generation failed:', error);
      
      // Generate mock preview for development
      const mockPreview: DocumentPreview = {
        originalContent: [
          "PROFESSIONAL EXPERIENCE",
          "",
          "Senior Software Developer | TechCorp Inc. | 2022 - Present",
          "Responsibilities:",
          "• Led development of web applications",
          "• Collaborated with cross-functional teams",
          "• Implemented best practices",
          "",
          "Full Stack Developer | StartupCo | 2020 - 2022", 
          "Responsibilities:",
          "• Built responsive web interfaces",
          "• Developed backend APIs",
          "• Managed database operations"
        ],
        enhancedContent: [
          "PROFESSIONAL EXPERIENCE",
          "",
          "Senior Software Developer | TechCorp Inc. | 2022 - Present",
          "Responsibilities:",
          "• Led development of web applications using React and TypeScript",
          "• Implemented Node.js backend services with Express framework", 
          "• Collaborated with cross-functional teams using Agile methodologies",
          "• Implemented best practices including unit testing and CI/CD",
          "• Worked with PostgreSQL databases for data persistence",
          "",
          "Full Stack Developer | StartupCo | 2020 - 2022",
          "Responsibilities:", 
          "• Built responsive web interfaces using React and modern CSS",
          "• Developed backend APIs with Node.js and Express",
          "• Managed database operations using MongoDB and Mongoose",
          "• Implemented TypeScript for type-safe development",
          "• Created unit tests using Jest testing framework"
        ],
        projectMappings: [
          {
            projectTitle: "Senior Software Developer | TechCorp Inc.",
            projectIndex: 0,
            originalBullets: [
              "Led development of web applications",
              "Collaborated with cross-functional teams", 
              "Implemented best practices"
            ],
            newBullets: [
              "Led development of web applications using React and TypeScript",
              "Implemented Node.js backend services with Express framework",
              "Collaborated with cross-functional teams using Agile methodologies", 
              "Implemented best practices including unit testing and CI/CD",
              "Worked with PostgreSQL databases for data persistence"
            ],
            techStackPoints: {
              "Full Stack": ["using React and TypeScript", "Node.js backend services", "PostgreSQL databases"],
              "Frontend Development": ["React and TypeScript", "modern CSS frameworks"]
            }
          },
          {
            projectTitle: "Full Stack Developer | StartupCo",
            projectIndex: 1,
            originalBullets: [
              "Built responsive web interfaces",
              "Developed backend APIs",
              "Managed database operations"
            ],
            newBullets: [
              "Built responsive web interfaces using React and modern CSS",
              "Developed backend APIs with Node.js and Express", 
              "Managed database operations using MongoDB and Mongoose",
              "Implemented TypeScript for type-safe development",
              "Created unit tests using Jest testing framework"
            ],
            techStackPoints: {
              "Full Stack": ["Node.js and Express", "MongoDB and Mongoose", "TypeScript"],
              "Frontend Development": ["React", "modern CSS"]
            }
          }
        ],
        statistics: {
          totalProjects: 2,
          totalPointsAdded: 8,
          techStacksUsed: ["Full Stack", "Frontend Development"],
          estimatedProcessingTime: 3.2
        },
        changes: [
          {
            type: 'added',
            section: 'Senior Software Developer',
            content: 'using React and TypeScript',
            lineNumber: 5
          },
          {
            type: 'added', 
            section: 'Senior Software Developer',
            content: 'Node.js backend services with Express framework',
            lineNumber: 6
          },
          {
            type: 'modified',
            section: 'Full Stack Developer',
            content: 'Built responsive web interfaces using React and modern CSS',
            lineNumber: 12
          }
        ]
      };
      
      setPreview(mockPreview);
    } finally {
      setLoading(false);
    }
  }, [fileId, techStacks, makeRequest, toast]);

  const handleApproveChanges = useCallback(() => {
    toast({
      title: 'Changes approved',
      description: 'Processing will begin with the previewed changes',
      variant: 'success'
    });
    onApprove();
  }, [onApprove, toast]);

  const handleModifyChanges = useCallback(() => {
    if (preview) {
      onModify({
        projectMappings: preview.projectMappings,
        suggestedChanges: preview.changes
      });
    }
  }, [preview, onModify]);

  useEffect(() => {
    if (fileId && techStacks && Object.keys(techStacks).length > 0) {
      generatePreview();
    }
  }, [fileId, techStacks, generatePreview]);

  const filteredChanges = preview?.changes.filter(change => {
    const matchesSearch = searchQuery === '' || 
      change.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
      change.section.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesFilter = filterType === 'all' || change.type === filterType;
    
    return matchesSearch && matchesFilter;
  }) || [];

  const renderSplitView = () => (
    <div className="grid grid-cols-2 gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Original Document</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="bg-gray-50 p-4 rounded-lg font-mono text-xs max-h-96 overflow-y-auto">
            {preview?.originalContent.map((line, index) => (
              <div key={index} className="mb-1 whitespace-pre-wrap">
                {line || '\u00A0'}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Enhanced Document</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="bg-green-50 p-4 rounded-lg font-mono text-xs max-h-96 overflow-y-auto">
            {preview?.enhancedContent.map((line, index) => (
              <div key={index} className="mb-1 whitespace-pre-wrap">
                {line || '\u00A0'}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );

  const renderProjectMappings = () => (
    <div className="space-y-4">
      {preview?.projectMappings.map((mapping, index) => (
        <Card key={index} className={selectedProject === index ? 'border-blue-500' : ''}>
          <CardHeader>
            <CardTitle 
              className="text-sm cursor-pointer flex items-center justify-between"
              onClick={() => setSelectedProject(selectedProject === index ? null : index)}
            >
              {mapping.projectTitle}
              <Badge variant="secondary">{mapping.newBullets.length - mapping.originalBullets.length} points added</Badge>
            </CardTitle>
          </CardHeader>
          {selectedProject === index && (
            <CardContent>
              <div className="space-y-4">
                <div>
                  <h4 className="font-medium mb-2">Original Bullets:</h4>
                  <ul className="text-sm space-y-1">
                    {mapping.originalBullets.map((bullet, i) => (
                      <li key={i} className="text-gray-600">• {bullet}</li>
                    ))}
                  </ul>
                </div>
                
                <ArrowRight className="h-4 w-4 text-blue-500 mx-auto" />
                
                <div>
                  <h4 className="font-medium mb-2">Enhanced Bullets:</h4>
                  <ul className="text-sm space-y-1">
                    {mapping.newBullets.map((bullet, i) => (
                      <li 
                        key={i} 
                        className={i >= mapping.originalBullets.length ? 'text-green-600 font-medium' : 'text-gray-900'}
                      >
                        • {bullet}
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="font-medium mb-2">Tech Stack Contributions:</h4>
                  {Object.entries(mapping.techStackPoints).map(([stack, points]) => (
                    <div key={stack} className="mb-2">
                      <Badge variant="outline" className="text-xs">{stack}</Badge>
                      <ul className="text-xs mt-1 ml-2 space-y-1">
                        {points.map((point, i) => (
                          <li key={i} className="text-blue-600">+ {point}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          )}
        </Card>
      ))}
    </div>
  );

  const renderChangesView = () => (
    <div className="space-y-4">
      <div className="flex items-center gap-4 mb-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search changes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10 pr-4 py-2 w-full border rounded-md text-sm"
          />
        </div>
        
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value as any)}
          className="px-3 py-2 border rounded-md text-sm"
        >
          <option value="all">All Changes</option>
          <option value="added">Added Only</option>
          <option value="modified">Modified Only</option>
        </select>
      </div>

      <div className="space-y-2">
        {filteredChanges.map((change, index) => (
          <Card key={index} className="p-3">
            <div className="flex items-start gap-3">
              <Badge 
                variant={change.type === 'added' ? 'default' : change.type === 'modified' ? 'secondary' : 'destructive'}
                className="text-xs"
              >
                {change.type}
              </Badge>
              <div className="flex-1">
                <p className="font-medium text-sm">{change.section}</p>
                <p className="text-sm text-gray-600 mt-1">{change.content}</p>
                <p className="text-xs text-gray-400 mt-1">Line {change.lineNumber}</p>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4" />
            <p className="text-sm text-gray-600">Generating document preview...</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!preview) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Eye className="h-5 w-5" />
            Document Preview
          </CardTitle>
          <CardDescription>
            Preview changes before processing your resume
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={generatePreview} className="flex items-center gap-2">
            <RefreshCw className="h-4 w-4" />
            Generate Preview
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Eye className="h-5 w-5" />
                Document Preview: {fileName}
              </CardTitle>
              <CardDescription>
                Review changes before processing • {preview.statistics.totalPointsAdded} points will be added
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={generatePreview} size="sm">
                <RefreshCw className="h-4 w-4 mr-2" />
                Refresh
              </Button>
              <Button variant="outline" onClick={handleModifyChanges} size="sm">
                Edit Changes
              </Button>
              <Button onClick={handleApproveChanges} className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" />
                Approve & Process
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Statistics Overview */}
      <Card>
        <CardContent className="pt-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center">
              <p className="text-2xl font-bold text-blue-600">{preview.statistics.totalProjects}</p>
              <p className="text-xs text-gray-600">Projects Enhanced</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold text-green-600">{preview.statistics.totalPointsAdded}</p>
              <p className="text-xs text-gray-600">Points Added</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold text-purple-600">{preview.statistics.techStacksUsed.length}</p>
              <p className="text-xs text-gray-600">Tech Stacks Used</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold text-orange-600">{preview.statistics.estimatedProcessingTime}s</p>
              <p className="text-xs text-gray-600">Est. Processing Time</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Preview Area */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Preview Content</CardTitle>
            <div className="flex items-center gap-2">
              <select
                value={viewMode}
                onChange={(e) => setViewMode(e.target.value as any)}
                className="px-3 py-1 border rounded text-sm"
              >
                <option value="split">Split View</option>
                <option value="overlay">Overlay View</option>
                <option value="changes">Changes Only</option>
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Tabs value={viewMode} onValueChange={(value) => setViewMode(value as any)}>
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="split">Split View</TabsTrigger>
              <TabsTrigger value="overlay">Project Mapping</TabsTrigger>
              <TabsTrigger value="changes">Changes List</TabsTrigger>
            </TabsList>

            <TabsContent value="split" className="mt-6">
              {renderSplitView()}
            </TabsContent>

            <TabsContent value="overlay" className="mt-6">
              {renderProjectMappings()}
            </TabsContent>

            <TabsContent value="changes" className="mt-6">
              {renderChangesView()}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
