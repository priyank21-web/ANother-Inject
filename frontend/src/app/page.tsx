'use client'

import { useState, useCallback } from 'react'
import { useDropzone } from 'react-dropzone'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Upload, FileText, Zap, Mail, BarChart3, Settings } from 'lucide-react'
import { FileUploadZone } from '@/components/FileUploadZone'
import { ResumeProcessor } from '@/components/ResumeProcessor'
import { BulkProcessor } from '@/components/BulkProcessor'
import { EmailManager } from '@/components/EmailManager'
import { Analytics } from '@/components/Analytics'
import { SettingsPanel } from '@/components/SettingsPanel'
import { useToast } from '@/hooks/use-toast'
import { useWebSocket } from '@/hooks/use-websocket'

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

export default function HomePage() {
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([])
  const [activeTab, setActiveTab] = useState('customizer')
  const { toast } = useToast()
  const { isConnected, sendMessage } = useWebSocket()

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    const newFiles: UploadedFile[] = acceptedFiles.map(file => ({
      id: Math.random().toString(36).substr(2, 9),
      name: file.name,
      size: file.size,
      status: 'uploaded',
      progress: 0
    }))

    setUploadedFiles(prev => [...prev, ...newFiles])
    
    // Upload files to backend
    for (const file of acceptedFiles) {
      try {
        const formData = new FormData()
        formData.append('file', file)
        
        const response = await fetch('/api/upload/resume', {
          method: 'POST',
          body: formData,
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          }
        })
        
        if (response.ok) {
          const data = await response.json()
          toast({
            title: "File uploaded successfully",
            description: `${file.name} (${(file.size / 1024 / 1024).toFixed(1)}MB)`,
          })
        }
      } catch (error) {
        toast({
          title: "Upload failed",
          description: `Failed to upload ${file.name}`,
          variant: "destructive"
        })
      }
    }
  }, [toast])

  const updateFileStatus = (id: string, updates: Partial<UploadedFile>) => {
    setUploadedFiles(prev => 
      prev.map(file => 
        file.id === id ? { ...file, ...updates } : file
      )
    )
  }

  const removeFile = (id: string) => {
    setUploadedFiles(prev => prev.filter(file => file.id !== id))
  }

  const completedFiles = uploadedFiles.filter(f => f.status === 'completed').length
  const processingFiles = uploadedFiles.filter(f => f.status === 'processing').length
  const totalFiles = uploadedFiles.length

  return (
    <div className="space-y-6">
      {/* Header Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <FileText className="h-4 w-4 text-muted-foreground mr-2" />
              <div className="space-y-1">
                <p className="text-sm font-medium leading-none">Total Resumes</p>
                <p className="text-2xl font-bold">{totalFiles}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <Zap className="h-4 w-4 text-muted-foreground mr-2" />
              <div className="space-y-1">
                <p className="text-sm font-medium leading-none">Processing</p>
                <p className="text-2xl font-bold">{processingFiles}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <Mail className="h-4 w-4 text-muted-foreground mr-2" />
              <div className="space-y-1">
                <p className="text-sm font-medium leading-none">Completed</p>
                <p className="text-2xl font-bold">{completedFiles}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <div className={`h-2 w-2 rounded-full mr-2 ${isConnected ? 'bg-green-500' : 'bg-red-500'}`} />
              <div className="space-y-1">
                <p className="text-sm font-medium leading-none">Status</p>
                <p className="text-sm text-muted-foreground">
                  {isConnected ? 'Connected' : 'Disconnected'}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Application */}
      <Card className="col-span-full">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5" />
            Resume Customizer Pro
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
            <TabsList className="grid w-full grid-cols-5">
              <TabsTrigger value="customizer" className="flex items-center gap-2">
                <FileText className="h-4 w-4" />
                Resume Customizer
              </TabsTrigger>
              <TabsTrigger value="bulk" className="flex items-center gap-2">
                <Zap className="h-4 w-4" />
                Bulk Processor
              </TabsTrigger>
              <TabsTrigger value="email" className="flex items-center gap-2">
                <Mail className="h-4 w-4" />
                Email Manager
              </TabsTrigger>
              <TabsTrigger value="analytics" className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4" />
                Analytics
              </TabsTrigger>
              <TabsTrigger value="settings" className="flex items-center gap-2">
                <Settings className="h-4 w-4" />
                Settings
              </TabsTrigger>
            </TabsList>

            <TabsContent value="customizer" className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* File Upload Zone */}
                <Card>
                  <CardHeader>
                    <CardTitle>Upload Resumes</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <FileUploadZone
                      onDrop={onDrop}
                      accept={{
                        'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx']
                      }}
                      maxSize={10 * 1024 * 1024} // 10MB
                      multiple={true}
                    />
                  </CardContent>
                </Card>

                {/* File List */}
                <Card>
                  <CardHeader>
                    <CardTitle>Uploaded Files</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {uploadedFiles.length === 0 ? (
                      <p className="text-sm text-muted-foreground text-center py-8">
                        No files uploaded yet. Drag and drop DOCX files to get started.
                      </p>
                    ) : (
                      uploadedFiles.map((file) => (
                        <div key={file.id} className="flex items-center justify-between p-3 border rounded-lg">
                          <div className="flex items-center space-x-3">
                            <FileText className="h-5 w-5 text-blue-500" />
                            <div>
                              <p className="text-sm font-medium">{file.name}</p>
                              <p className="text-xs text-muted-foreground">
                                {(file.size / 1024 / 1024).toFixed(1)} MB
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center space-x-2">
                            <Badge 
                              variant={
                                file.status === 'completed' ? 'default' :
                                file.status === 'processing' ? 'secondary' :
                                file.status === 'error' ? 'destructive' : 'outline'
                              }
                            >
                              {file.status}
                            </Badge>
                            {file.status === 'processing' && (
                              <Progress value={file.progress} className="w-20" />
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => removeFile(file.id)}
                            >
                              ×
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Resume Processing */}
              {uploadedFiles.length > 0 && (
                <ResumeProcessor
                  files={uploadedFiles}
                  onFileUpdate={updateFileStatus}
                />
              )}
            </TabsContent>

            <TabsContent value="bulk" className="space-y-6">
              <BulkProcessor
                files={uploadedFiles.filter(f => f.status === 'uploaded')}
                onFileUpdate={updateFileStatus}
              />
            </TabsContent>

            <TabsContent value="email" className="space-y-6">
              <EmailManager
                files={uploadedFiles.filter(f => f.status === 'completed')}
                onFileUpdate={updateFileStatus}
              />
            </TabsContent>

            <TabsContent value="analytics" className="space-y-6">
              <Analytics />
            </TabsContent>

            <TabsContent value="settings" className="space-y-6">
              <SettingsPanel />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  )
}
