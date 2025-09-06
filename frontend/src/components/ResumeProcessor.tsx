'use client'

import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { FileText, Zap, Settings, Plus, X } from 'lucide-react'

interface UploadedFile {
  id: string
  name: string
  size: number
  status: 'uploaded' | 'processing' | 'completed' | 'error'
  progress: number
  techStacks?: Record<string, string[]>
  emailConfig?: {
    recipient: string
    sender: string
    subject: string
    body: string
  }
}

interface ResumeProcessorProps {
  files: UploadedFile[]
  onFileUpdate: (id: string, updates: Partial<UploadedFile>) => void
}

const TECH_CATEGORIES = {
  'Frontend': ['React', 'Vue.js', 'Angular', 'Svelte', 'TypeScript', 'JavaScript'],
  'Backend': ['Node.js', 'Python', 'Java', 'C#', 'Go', 'Rust'],
  'Database': ['PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'SQLite'],
  'DevOps': ['Docker', 'Kubernetes', 'AWS', 'Azure', 'GCP'],
  'Mobile': ['React Native', 'Flutter', 'Swift', 'Kotlin'],
  'Other': ['GraphQL', 'REST APIs', 'Microservices', 'Machine Learning']
}

export function ResumeProcessor({ files, onFileUpdate }: ResumeProcessorProps) {
  const [selectedFile, setSelectedFile] = useState<string | null>(null)
  const [techStacks, setTechStacks] = useState<Record<string, string[]>>({})
  const [customTech, setCustomTech] = useState('')

  const selectedFileData = files.find(f => f.id === selectedFile)

  const addTechStack = (category: string, tech: string) => {
    setTechStacks(prev => ({
      ...prev,
      [category]: [...(prev[category] || []), tech]
    }))
  }

  const removeTechStack = (category: string, tech: string) => {
    setTechStacks(prev => ({
      ...prev,
      [category]: (prev[category] || []).filter(t => t !== tech)
    }))
  }

  const addCustomTech = (category: string) => {
    if (customTech.trim()) {
      addTechStack(category, customTech.trim())
      setCustomTech('')
    }
  }

  const processResume = async (fileId: string) => {
    if (!techStacks || Object.keys(techStacks).length === 0) {
      alert('Please select at least one technology stack')
      return
    }

    // Update file status to processing
    onFileUpdate(fileId, { status: 'processing', progress: 0, techStacks })

    try {
      // Simulate processing with progress updates
      for (let i = 0; i <= 100; i += 10) {
        await new Promise(resolve => setTimeout(resolve, 200))
        onFileUpdate(fileId, { progress: i })
      }

      // Call backend API (mock for now)
      const response = await fetch(`http://localhost:8000/api/process/resume/${fileId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token') || 'dev-token'}`
        },
        body: JSON.stringify({ tech_stacks: techStacks })
      })

      if (response.ok) {
        const result = await response.json()
        onFileUpdate(fileId, { 
          status: 'completed', 
          progress: 100,
          techStacks 
        })
      } else {
        throw new Error('Processing failed')
      }
    } catch (error) {
      onFileUpdate(fileId, { 
        status: 'error', 
        progress: 0 
      })
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Zap className="h-5 w-5" />
          Resume Processor
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* File Selection */}
          <div className="space-y-4">
            <Label>Select Resume to Process</Label>
            <Select value={selectedFile || ''} onValueChange={setSelectedFile}>
              <SelectTrigger>
                <SelectValue placeholder="Choose a resume..." />
              </SelectTrigger>
              <SelectContent>
                {files.filter(f => f.status === 'uploaded').map((file) => (
                  <SelectItem key={file.id} value={file.id}>
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4" />
                      {file.name}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {selectedFileData && (
              <div className="p-4 border rounded-lg">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">{selectedFileData.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {(selectedFileData.size / 1024 / 1024).toFixed(1)} MB
                    </p>
                  </div>
                  <Badge variant={
                    selectedFileData.status === 'completed' ? 'default' :
                    selectedFileData.status === 'processing' ? 'secondary' :
                    selectedFileData.status === 'error' ? 'destructive' : 'outline'
                  }>
                    {selectedFileData.status}
                  </Badge>
                </div>
                {selectedFileData.status === 'processing' && (
                  <Progress value={selectedFileData.progress} className="mt-2" />
                )}
              </div>
            )}
          </div>

          {/* Tech Stack Configuration */}
          <div className="space-y-4">
            <Label>Technology Stacks</Label>
            <Tabs defaultValue="Frontend" className="w-full">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="Frontend">Frontend</TabsTrigger>
                <TabsTrigger value="Backend">Backend</TabsTrigger>
                <TabsTrigger value="Database">Database</TabsTrigger>
              </TabsList>
              
              {Object.entries(TECH_CATEGORIES).slice(0, 3).map(([category, techs]) => (
                <TabsContent key={category} value={category} className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {techs.map((tech) => {
                      const isSelected = (techStacks[category] || []).includes(tech)
                      return (
                        <Button
                          key={tech}
                          variant={isSelected ? 'default' : 'outline'}
                          size="sm"
                          onClick={() => 
                            isSelected 
                              ? removeTechStack(category, tech)
                              : addTechStack(category, tech)
                          }
                        >
                          {tech}
                          {isSelected && <X className="ml-1 h-3 w-3" />}
                        </Button>
                      )
                    })}
                  </div>
                  
                  <div className="flex gap-2">
                    <Input
                      placeholder="Add custom technology..."
                      value={customTech}
                      onChange={(e) => setCustomTech(e.target.value)}
                      onKeyPress={(e) => e.key === 'Enter' && addCustomTech(category)}
                    />
                    <Button 
                      size="sm" 
                      onClick={() => addCustomTech(category)}
                      disabled={!customTech.trim()}
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                </TabsContent>
              ))}
            </Tabs>
          </div>
        </div>

        {/* Selected Tech Stacks Summary */}
        {Object.keys(techStacks).length > 0 && (
          <div className="space-y-2">
            <Label>Selected Technologies</Label>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {Object.entries(techStacks).map(([category, techs]) => (
                <div key={category} className="space-y-2">
                  <h4 className="font-medium text-sm">{category}</h4>
                  <div className="flex flex-wrap gap-1">
                    {techs.map((tech) => (
                      <Badge key={tech} variant="secondary" className="text-xs">
                        {tech}
                        <button
                          onClick={() => removeTechStack(category, tech)}
                          className="ml-1 hover:text-destructive"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Process Button */}
        <div className="flex justify-end">
          <Button
            onClick={() => selectedFile && processResume(selectedFile)}
            disabled={!selectedFile || Object.keys(techStacks).length === 0}
            className="min-w-[200px]"
          >
            <Zap className="mr-2 h-4 w-4" />
            Process Resume
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
