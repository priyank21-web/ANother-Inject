/**
 * Email Manager Component
 * Handles email configuration, template management, and bulk email sending
 */
'use client';

import React, { useState, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  Mail, 
  Send, 
  Settings, 
  FileText, 
  Users, 
  CheckCircle2, 
  XCircle, 
  Clock,
  Server,
  Shield,
  History
} from 'lucide-react';
import { useApi } from '@/hooks/useApi';
import { useToast } from '@/hooks/use-toast';

interface UploadedFile {
  id: string;
  name: string;
  size: number;
  status: 'uploaded' | 'processing' | 'completed' | 'error';
  progress: number;
  emailConfig?: {
    recipient: string;
    sender: string;
    subject: string;
    body: string;
  };
}

interface EmailManagerProps {
  files: UploadedFile[];
  onFileUpdate: (id: string, updates: Partial<UploadedFile>) => void;
}

interface EmailTemplate {
  id: string;
  name: string;
  subject: string;
  body: string;
  isDefault: boolean;
}

interface SMTPConfig {
  server: string;
  port: number;
  username: string;
  password: string;
  useTLS: boolean;
  useSSL: boolean;
}

interface EmailJob {
  id: string;
  fileName: string;
  recipient: string;
  status: 'pending' | 'sending' | 'sent' | 'failed';
  sentAt?: Date;
  error?: string;
}

const DEFAULT_EMAIL_TEMPLATES: EmailTemplate[] = [
  {
    id: 'default',
    name: 'Default Resume Submission',
    subject: 'Resume for {{jobTitle}} Position',
    body: `Dear Hiring Manager,

I hope this email finds you well. I am writing to express my interest in the {{jobTitle}} position at your company.

Please find my attached resume for your consideration. I have tailored my experience to highlight the skills most relevant to this role.

Key qualifications:
{{techStackList}}

I would welcome the opportunity to discuss how my background and enthusiasm can contribute to your team's success.

Thank you for your time and consideration.

Best regards,
{{senderName}}`,
    isDefault: true
  },
  {
    id: 'follow-up',
    name: 'Follow-up Template',
    subject: 'Following up on {{jobTitle}} Application',
    body: `Dear Hiring Manager,

I wanted to follow up on my application for the {{jobTitle}} position that I submitted on {{submissionDate}}.

I remain very interested in this opportunity and would be happy to provide any additional information you may need.

Please find my updated resume attached.

Thank you for your consideration.

Best regards,
{{senderName}}`,
    isDefault: false
  }
];

const DEFAULT_SMTP_CONFIGS = [
  { name: 'Gmail', server: 'smtp.gmail.com', port: 587, useTLS: true, useSSL: false },
  { name: 'Outlook', server: 'smtp-mail.outlook.com', port: 587, useTLS: true, useSSL: false },
  { name: 'Yahoo', server: 'smtp.mail.yahoo.com', port: 587, useTLS: true, useSSL: false },
  { name: 'Custom', server: '', port: 587, useTLS: true, useSSL: false }
];

export function EmailManager({ files, onFileUpdate }: EmailManagerProps) {
  const [emailTemplates, setEmailTemplates] = useState<EmailTemplate[]>(DEFAULT_EMAIL_TEMPLATES);
  const [selectedTemplate, setSelectedTemplate] = useState<EmailTemplate>(DEFAULT_EMAIL_TEMPLATES[0]);
  
  const [smtpConfig, setSMTPConfig] = useState<SMTPConfig>({
    server: 'smtp.gmail.com',
    port: 587,
    username: '',
    password: '',
    useTLS: true,
    useSSL: false
  });

  const [emailJobs, setEmailJobs] = useState<EmailJob[]>([]);
  const [isSendingBulk, setIsSendingBulk] = useState(false);
  const [bulkProgress, setBulkProgress] = useState(0);

  const { makeRequest, loading } = useApi();
  const { toast } = useToast();

  const handleSingleEmail = useCallback(async (file: UploadedFile) => {
    if (!file.emailConfig) {
      toast({
        title: 'Email configuration missing',
        description: 'Please configure email settings for this file first.',
        variant: 'destructive'
      });
      return;
    }

    try {
      const response = await makeRequest(`/api/email/send/${file.id}`, {
        method: 'POST',
        body: JSON.stringify({
          recipient: file.emailConfig.recipient,
          sender: file.emailConfig.sender,
          subject: file.emailConfig.subject,
          body: file.emailConfig.body,
          smtp_config: smtpConfig
        })
      });

      toast({
        title: 'Email sent successfully',
        description: `Resume sent to ${file.emailConfig.recipient}`,
        variant: 'success'
      });

      // Update email job status
      setEmailJobs(prev => [...prev, {
        id: `${file.id}-${Date.now()}`,
        fileName: file.name,
        recipient: file.emailConfig.recipient,
        status: 'sent',
        sentAt: new Date()
      }]);

    } catch (error) {
      console.error('Email sending failed:', error);
      toast({
        title: 'Email sending failed',
        description: 'Failed to send email. Please check your configuration.',
        variant: 'destructive'
      });

      setEmailJobs(prev => [...prev, {
        id: `${file.id}-${Date.now()}`,
        fileName: file.name,
        recipient: file.emailConfig?.recipient || 'Unknown',
        status: 'failed',
        error: error instanceof Error ? error.message : 'Unknown error'
      }]);
    }
  }, [makeRequest, smtpConfig, toast]);

  const handleBulkEmail = useCallback(async () => {
    const emailFiles = files.filter(file => file.status === 'completed' && file.emailConfig);
    
    if (emailFiles.length === 0) {
      toast({
        title: 'No files ready for email',
        description: 'Please ensure files are processed and have email configurations.',
        variant: 'destructive'
      });
      return;
    }

    setIsSendingBulk(true);
    setBulkProgress(0);

    const totalFiles = emailFiles.length;
    let processedFiles = 0;

    try {
      // Send emails sequentially to avoid rate limiting
      for (const file of emailFiles) {
        await handleSingleEmail(file);
        processedFiles++;
        setBulkProgress((processedFiles / totalFiles) * 100);
        
        // Add delay to prevent rate limiting
        if (processedFiles < totalFiles) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }

      toast({
        title: 'Bulk email completed',
        description: `Successfully sent ${processedFiles} emails`,
        variant: 'success'
      });

    } catch (error) {
      console.error('Bulk email failed:', error);
      toast({
        title: 'Bulk email failed',
        description: 'Some emails may not have been sent. Check the history for details.',
        variant: 'destructive'
      });
    } finally {
      setIsSendingBulk(false);
      setBulkProgress(0);
    }
  }, [files, handleSingleEmail, toast]);

  const applyTemplateToFile = useCallback((fileId: string, template: EmailTemplate) => {
    const file = files.find(f => f.id === fileId);
    if (!file) return;

    // Replace template variables with actual values
    let subject = template.subject;
    let body = template.body;

    // Basic template variable replacement
    subject = subject.replace('{{jobTitle}}', 'Software Developer'); // TODO: Get from requirements
    body = body.replace('{{jobTitle}}', 'Software Developer');
    body = body.replace('{{senderName}}', smtpConfig.username.split('@')[0]);
    body = body.replace('{{submissionDate}}', new Date().toLocaleDateString());
    
    // Tech stack replacement
    if (file.techStacks) {
      const techList = Object.entries(file.techStacks)
        .map(([stack, skills]) => `• ${stack}: ${skills.join(', ')}`)
        .join('\n');
      body = body.replace('{{techStackList}}', techList);
    }

    onFileUpdate(fileId, {
      emailConfig: {
        recipient: file.emailConfig?.recipient || '',
        sender: smtpConfig.username,
        subject,
        body
      }
    });

    toast({
      title: 'Template applied',
      description: `Applied "${template.name}" template to ${file.name}`,
      variant: 'success'
    });
  }, [files, smtpConfig.username, onFileUpdate, toast]);

  const renderSMTPConfiguration = () => (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Server className="h-5 w-5" />
          SMTP Configuration
        </CardTitle>
        <CardDescription>
          Configure your email server settings for sending resumes
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label htmlFor="smtp-server">SMTP Server</Label>
            <select
              className="w-full p-2 border rounded-md mt-1"
              onChange={(e) => {
                const config = DEFAULT_SMTP_CONFIGS.find(c => c.name === e.target.value);
                if (config) {
                  setSMTPConfig(prev => ({
                    ...prev,
                    server: config.server,
                    port: config.port,
                    useTLS: config.useTLS,
                    useSSL: config.useSSL
                  }));
                }
              }}
            >
              {DEFAULT_SMTP_CONFIGS.map(config => (
                <option key={config.name} value={config.name}>
                  {config.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label htmlFor="smtp-port">Port</Label>
            <Input
              id="smtp-port"
              type="number"
              value={smtpConfig.port}
              onChange={(e) => setSMTPConfig(prev => ({
                ...prev,
                port: parseInt(e.target.value) || 587
              }))}
            />
          </div>
        </div>

        <div>
          <Label htmlFor="smtp-username">Email Address</Label>
          <Input
            id="smtp-username"
            type="email"
            value={smtpConfig.username}
            onChange={(e) => setSMTPConfig(prev => ({
              ...prev,
              username: e.target.value
            }))}
            placeholder="your.email@gmail.com"
          />
        </div>

        <div>
          <Label htmlFor="smtp-password">App Password</Label>
          <Input
            id="smtp-password"
            type="password"
            value={smtpConfig.password}
            onChange={(e) => setSMTPConfig(prev => ({
              ...prev,
              password: e.target.value
            }))}
            placeholder="Your app-specific password"
          />
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="use-tls"
              checked={smtpConfig.useTLS}
              onChange={(e) => setSMTPConfig(prev => ({
                ...prev,
                useTLS: e.target.checked
              }))}
            />
            <Label htmlFor="use-tls">Use TLS</Label>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="use-ssl"
              checked={smtpConfig.useSSL}
              onChange={(e) => setSMTPConfig(prev => ({
                ...prev,
                useSSL: e.target.checked
              }))}
            />
            <Label htmlFor="use-ssl">Use SSL</Label>
          </div>
        </div>
      </CardContent>
    </Card>
  );

  const renderEmailTemplates = () => (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileText className="h-5 w-5" />
          Email Templates
        </CardTitle>
        <CardDescription>
          Choose or customize email templates for your resume submissions
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <Label>Select Template</Label>
          <select
            value={selectedTemplate.id}
            onChange={(e) => {
              const template = emailTemplates.find(t => t.id === e.target.value);
              if (template) setSelectedTemplate(template);
            }}
            className="w-full p-2 border rounded-md mt-1"
          >
            {emailTemplates.map(template => (
              <option key={template.id} value={template.id}>
                {template.name} {template.isDefault ? '(Default)' : ''}
              </option>
            ))}
          </select>
        </div>

        <div>
          <Label>Subject Template</Label>
          <Input
            value={selectedTemplate.subject}
            onChange={(e) => setSelectedTemplate(prev => ({
              ...prev,
              subject: e.target.value
            }))}
            placeholder="Subject line with {{variables}}"
            className="mt-1"
          />
        </div>

        <div>
          <Label>Body Template</Label>
          <Textarea
            value={selectedTemplate.body}
            onChange={(e) => setSelectedTemplate(prev => ({
              ...prev,
              body: e.target.value
            }))}
            rows={8}
            placeholder="Email body with {{variables}}"
            className="mt-1"
          />
        </div>

        <div className="text-xs text-muted-foreground">
          <p className="font-medium mb-1">Available variables:</p>
          <p>{{jobTitle}}, {{senderName}}, {{submissionDate}}, {{techStackList}}</p>
        </div>
      </CardContent>
    </Card>
  );

  const renderFileEmailConfiguration = () => (
    <div className="space-y-4">
      {files.filter(f => f.status === 'completed').map(file => (
        <Card key={file.id}>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">{file.name}</CardTitle>
              <div className="flex items-center gap-2">
                <Badge variant="outline">
                  {file.emailConfig ? 'Configured' : 'Not Configured'}
                </Badge>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => applyTemplateToFile(file.id, selectedTemplate)}
                >
                  Apply Template
                </Button>
                <Button
                  size="sm"
                  onClick={() => handleSingleEmail(file)}
                  disabled={!file.emailConfig || loading}
                  className="flex items-center gap-2"
                >
                  <Send className="h-4 w-4" />
                  Send
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Recipient Email</Label>
                <Input
                  value={file.emailConfig?.recipient || ''}
                  onChange={(e) => onFileUpdate(file.id, {
                    emailConfig: {
                      ...file.emailConfig,
                      recipient: e.target.value,
                      sender: smtpConfig.username,
                      subject: file.emailConfig?.subject || '',
                      body: file.emailConfig?.body || ''
                    }
                  })}
                  placeholder="recruiter@company.com"
                  className="mt-1"
                />
              </div>
              
              <div>
                <Label>Subject</Label>
                <Input
                  value={file.emailConfig?.subject || ''}
                  onChange={(e) => onFileUpdate(file.id, {
                    emailConfig: {
                      ...file.emailConfig,
                      recipient: file.emailConfig?.recipient || '',
                      sender: smtpConfig.username,
                      subject: e.target.value,
                      body: file.emailConfig?.body || ''
                    }
                  })}
                  placeholder="Email subject"
                  className="mt-1"
                />
              </div>
            </div>

            <div>
              <Label>Email Body</Label>
              <Textarea
                value={file.emailConfig?.body || ''}
                onChange={(e) => onFileUpdate(file.id, {
                  emailConfig: {
                    ...file.emailConfig,
                    recipient: file.emailConfig?.recipient || '',
                    sender: smtpConfig.username,
                    subject: file.emailConfig?.subject || '',
                    body: e.target.value
                  }
                })}
                rows={4}
                placeholder="Email message"
                className="mt-1"
              />
            </div>
          </CardContent>
        </Card>
      ))}

      {files.filter(f => f.status === 'completed').length === 0 && (
        <Card>
          <CardContent className="pt-6 text-center">
            <FileText className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-medium mb-2">No completed files</h3>
            <p className="text-muted-foreground">
              Process some resumes first to configure email settings
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );

  const renderEmailHistory = () => (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <History className="h-5 w-5" />
          Email History
        </CardTitle>
      </CardHeader>
      <CardContent>
        {emailJobs.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Mail className="h-12 w-12 mx-auto mb-4" />
            <p>No emails sent yet</p>
          </div>
        ) : (
          <div className="space-y-2">
            {emailJobs.map(job => (
              <div key={job.id} className="flex items-center justify-between p-3 border rounded-lg">
                <div>
                  <p className="font-medium">{job.fileName}</p>
                  <p className="text-sm text-muted-foreground">
                    To: {job.recipient}
                    {job.sentAt && ` • ${job.sentAt.toLocaleString()}`}
                  </p>
                  {job.error && (
                    <p className="text-sm text-red-600">{job.error}</p>
                  )}
                </div>
                <Badge variant={
                  job.status === 'sent' ? 'default' :
                  job.status === 'sending' ? 'secondary' :
                  job.status === 'failed' ? 'destructive' : 'outline'
                }>
                  {job.status === 'sent' && <CheckCircle2 className="h-3 w-3 mr-1" />}
                  {job.status === 'sending' && <Clock className="h-3 w-3 mr-1" />}
                  {job.status === 'failed' && <XCircle className="h-3 w-3 mr-1" />}
                  {job.status}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );

  const completedFiles = files.filter(f => f.status === 'completed' && f.emailConfig);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5" />
            Email Manager
          </CardTitle>
          <CardDescription>
            Configure and send your processed resumes via email
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* Bulk Email Controls */}
          <div className="flex items-center justify-between mb-6 p-4 border rounded-lg">
            <div>
              <h3 className="font-medium">Bulk Email</h3>
              <p className="text-sm text-muted-foreground">
                {completedFiles.length} files ready for email • {files.length - completedFiles.length} need configuration
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                onClick={handleBulkEmail}
                disabled={isSendingBulk || completedFiles.length === 0}
                className="flex items-center gap-2"
              >
                <Users className="h-4 w-4" />
                Send All ({completedFiles.length})
              </Button>
            </div>
          </div>

          {isSendingBulk && (
            <div className="mb-6">
              <div className="flex justify-between text-sm mb-2">
                <span>Sending bulk emails...</span>
                <span>{bulkProgress.toFixed(0)}%</span>
              </div>
              <Progress value={bulkProgress} />
            </div>
          )}

          <Tabs defaultValue="configure" className="w-full">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="configure">Configure</TabsTrigger>
              <TabsTrigger value="templates">Templates</TabsTrigger>
              <TabsTrigger value="files">Files</TabsTrigger>
              <TabsTrigger value="history">History</TabsTrigger>
            </TabsList>

            <TabsContent value="configure" className="space-y-6">
              {renderSMTPConfiguration()}
            </TabsContent>

            <TabsContent value="templates" className="space-y-6">
              {renderEmailTemplates()}
            </TabsContent>

            <TabsContent value="files" className="space-y-6">
              {renderFileEmailConfiguration()}
            </TabsContent>

            <TabsContent value="history" className="space-y-6">
              {renderEmailHistory()}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
