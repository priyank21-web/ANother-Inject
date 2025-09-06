/**
 * Resume processor component - handles file upload, tech stack selection, and processing
 */
"use client";

import React, { useState, useCallback } from "react";
import { useFileUpload, useApi, useFileDownload } from "@/hooks/useApi";
import { useJobProgress } from "@/hooks/useWebSocket";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription } from "@/components/ui/alert";
import AlertDescr
import { Badge } from "@/components/ui/badge";
import {
  Upload,
  File,
  Settings,
  Download,
  CheckCircle,
  XCircle,
  Clock,
  AlertCircle,
  Trash2,
  Plus,
  X,
} from "lucide-react";

interface TechStack {
  name: string;
  skills: string[];
}

interface ProcessingJob {
  job_id: string;
  status: "queued" | "processing" | "completed" | "failed";
  progress?: number;
  step?: string;
  message?: string;
  error?: string;
  download_url?: string;
}

const PREDEFINED_TECH_STACKS: TechStack[] = [
  {
    name: "Frontend Development",
    skills: [
      "React",
      "Vue.js",
      "Angular",
      "TypeScript",
      "JavaScript",
      "HTML",
      "CSS",
      "Webpack",
      "Vite",
    ],
  },
  {
    name: "Backend Development",
    skills: [
      "Node.js",
      "Python",
      "Java",
      "C#",
      "Go",
      "PHP",
      "Ruby",
      "Express.js",
      "FastAPI",
      "Spring Boot",
    ],
  },
  {
    name: "Full Stack",
    skills: [
      "React",
      "Node.js",
      "TypeScript",
      "PostgreSQL",
      "MongoDB",
      "Redis",
      "Docker",
      "AWS",
      "GraphQL",
    ],
  },
  {
    name: "Data Science",
    skills: [
      "Python",
      "R",
      "SQL",
      "Pandas",
      "NumPy",
      "Scikit-learn",
      "TensorFlow",
      "PyTorch",
      "Jupyter",
    ],
  },
  {
    name: "DevOps",
    skills: [
      "Docker",
      "Kubernetes",
      "AWS",
      "Azure",
      "CI/CD",
      "Jenkins",
      "Terraform",
      "Ansible",
      "Linux",
    ],
  },
  {
    name: "Mobile Development",
    skills: [
      "React Native",
      "Flutter",
      "Swift",
      "Kotlin",
      "Java",
      "Dart",
      "iOS",
      "Android",
      "Xamarin",
    ],
  },
];

export function ResumeProcessor() {
  const [uploadedResume, setUploadedResume] = useState<any>(null);
  const [selectedTechStacks, setSelectedTechStacks] = useState<
    Map<string, string[]>
  >(new Map());
  const [customTechStack, setCustomTechStack] = useState({
    name: "",
    skills: [] as string[],
  });
  const [currentJob, setCurrentJob] = useState<ProcessingJob | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const {
    uploadFile,
    uploading,
    uploadProgress,
    error: uploadError,
  } = useFileUpload();
  const { makeRequest, loading: apiLoading } = useApi();
  const { downloadFile, downloading } = useFileDownload();
  const { jobUpdates, getJobUpdate, clearJobUpdate } = useJobProgress();

  // Handle file upload
  const handleFileUpload = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;

      try {
        const result = await uploadFile(file);
        setUploadedResume(result);
      } catch (error) {
        console.error("Upload failed:", error);
      }
    },
    [uploadFile]
  );

  // Add tech stack
  const addTechStack = useCallback((techStack: TechStack) => {
    setSelectedTechStacks((prev) => {
      const newMap = new Map(prev);
      newMap.set(techStack.name, techStack.skills);
      return newMap;
    });
  }, []);

  // Remove tech stack
  const removeTechStack = useCallback((name: string) => {
    setSelectedTechStacks((prev) => {
      const newMap = new Map(prev);
      newMap.delete(name);
      return newMap;
    });
  }, []);

  // Add custom tech stack
  const addCustomTechStack = useCallback(() => {
    if (customTechStack.name && customTechStack.skills.length > 0) {
      addTechStack(customTechStack);
      setCustomTechStack({ name: "", skills: [] });
    }
  }, [customTechStack, addTechStack]);

  // Add custom skill
  const addCustomSkill = useCallback(
    (skill: string) => {
      if (skill && !customTechStack.skills.includes(skill)) {
        setCustomTechStack((prev) => ({
          ...prev,
          skills: [...prev.skills, skill],
        }));
      }
    },
    [customTechStack.skills]
  );

  // Remove custom skill
  const removeCustomSkill = useCallback((skill: string) => {
    setCustomTechStack((prev) => ({
      ...prev,
      skills: prev.skills.filter((s) => s !== skill),
    }));
  }, []);

  // Process resume
  const processResume = useCallback(async () => {
    if (!uploadedResume || selectedTechStacks.size === 0) return;

    setIsProcessing(true);

    try {
      const techStacksObject = Object.fromEntries(selectedTechStacks);
      const result = await makeRequest(
        `/api/process/resume/${uploadedResume.resume_id}`,
        {
          method: "POST",
          body: JSON.stringify({ tech_stacks: techStacksObject }),
        }
      );

      setCurrentJob({
        job_id: result.job_id,
        status: "queued",
        message: result.message,
      });
    } catch (error) {
      console.error("Processing failed:", error);
      setIsProcessing(false);
    }
  }, [uploadedResume, selectedTechStacks, makeRequest]);

  // Download processed resume
  const handleDownload = useCallback(
    async (jobId: string) => {
      try {
        await downloadFile(
          `/api/download/${jobId}`,
          `processed_resume_${jobId}.docx`
        );
      } catch (error) {
        console.error("Download failed:", error);
      }
    },
    [downloadFile]
  );

  // Get current job progress
  const currentJobProgress = currentJob
    ? getJobUpdate(currentJob.job_id)
    : null;

  // Update processing state based on job progress
  React.useEffect(() => {
    if (currentJobProgress) {
      if (
        currentJobProgress.status === "completed" ||
        currentJobProgress.status === "failed"
      ) {
        setIsProcessing(false);
      }
    }
  }, [currentJobProgress]);

  return (
    <div className="space-y-6">
      {/* File Upload Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5" />
            Upload Resume
          </CardTitle>
          <CardDescription>
            Upload your resume in DOCX format to get started
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!uploadedResume ? (
            <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center">
              <input
                type="file"
                accept=".docx"
                onChange={handleFileUpload}
                className="hidden"
                id="resume-upload"
              />
              <label htmlFor="resume-upload" className="cursor-pointer">
                <div className="space-y-2">
                  <Upload className="mx-auto h-12 w-12 text-gray-400" />
                  <div className="text-lg font-medium">
                    Click to upload resume
                  </div>
                  <div className="text-sm text-gray-500">
                    DOCX files only, max 10MB
                  </div>
                </div>
              </label>

              {uploading && (
                <div className="mt-4">
                  <Progress value={uploadProgress} />
                  <p className="text-sm text-gray-600 mt-2">
                    Uploading... {uploadProgress}%
                  </p>
                </div>
              )}

              {uploadError && (
                <Alert variant="destructive" className="mt-4">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{uploadError}</AlertDescription>
                </Alert>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-4 p-4 border rounded-lg bg-green-50">
              <File className="h-8 w-8 text-green-600" />
              <div className="flex-1">
                <div className="font-medium">{uploadedResume.filename}</div>
                <div className="text-sm text-gray-500">
                  {Math.round(uploadedResume.size / 1024)} KB • Uploaded
                  successfully
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setUploadedResume(null)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Tech Stack Selection */}
      {uploadedResume && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings className="h-5 w-5" />
              Select Tech Stacks
            </CardTitle>
            <CardDescription>
              Choose the technology stacks to optimize your resume for
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Predefined Tech Stacks */}
            <div>
              <h3 className="font-medium mb-3">Predefined Tech Stacks</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {PREDEFINED_TECH_STACKS.map((techStack) => (
                  <div
                    key={techStack.name}
                    className={`p-3 border rounded-lg cursor-pointer transition-colors ${
                      selectedTechStacks.has(techStack.name)
                        ? "border-blue-500 bg-blue-50"
                        : "border-gray-200 hover:border-gray-300"
                    }`}
                    onClick={() => {
                      if (selectedTechStacks.has(techStack.name)) {
                        removeTechStack(techStack.name);
                      } else {
                        addTechStack(techStack);
                      }
                    }}
                  >
                    <div className="font-medium text-sm">{techStack.name}</div>
                    <div className="text-xs text-gray-500 mt-1">
                      {techStack.skills.slice(0, 3).join(", ")}
                      {techStack.skills.length > 3 &&
                        ` +${techStack.skills.length - 3} more`}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Custom Tech Stack */}
            <div>
              <h3 className="font-medium mb-3">Custom Tech Stack</h3>
              <div className="space-y-3 p-4 border rounded-lg">
                <input
                  type="text"
                  placeholder="Tech stack name (e.g., Custom Backend)"
                  value={customTechStack.name}
                  onChange={(e) =>
                    setCustomTechStack((prev) => ({
                      ...prev,
                      name: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 border rounded-md"
                />

                <div>
                  <div className="flex gap-2 mb-2">
                    <input
                      type="text"
                      placeholder="Add skill (press Enter)"
                      className="flex-1 px-3 py-2 border rounded-md"
                      onKeyPress={(e) => {
                        if (e.key === "Enter") {
                          addCustomSkill(e.currentTarget.value);
                          e.currentTarget.value = "";
                        }
                      }}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const input = document.querySelector(
                          'input[placeholder="Add skill (press Enter)"]'
                        ) as HTMLInputElement;
                        if (input?.value) {
                          addCustomSkill(input.value);
                          input.value = "";
                        }
                      }}
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>

                  {customTechStack.skills.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {customTechStack.skills.map((skill, index) => (
                        <Badge
                          key={index}
                          variant="secondary"
                          className="text-xs"
                        >
                          {skill}
                          <button
                            onClick={() => removeCustomSkill(skill)}
                            className="ml-1 hover:text-red-500"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={addCustomTechStack}
                  disabled={
                    !customTechStack.name || customTechStack.skills.length === 0
                  }
                >
                  Add Custom Tech Stack
                </Button>
              </div>
            </div>

            {/* Selected Tech Stacks */}
            {selectedTechStacks.size > 0 && (
              <div>
                <h3 className="font-medium mb-3">
                  Selected Tech Stacks ({selectedTechStacks.size})
                </h3>
                <div className="space-y-2">
                  {Array.from(selectedTechStacks.entries()).map(
                    ([name, skills]) => (
                      <div
                        key={name}
                        className="flex items-center justify-between p-3 border rounded-lg bg-blue-50"
                      >
                        <div>
                          <div className="font-medium text-sm">{name}</div>
                          <div className="text-xs text-gray-600">
                            {skills.join(", ")}
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeTechStack(name)}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    )
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Processing Section */}
      {uploadedResume && selectedTechStacks.size > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Process Resume</CardTitle>
            <CardDescription>
              Generate a customized resume optimized for your selected tech
              stacks
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!currentJob ? (
              <Button
                onClick={processResume}
                disabled={isProcessing || apiLoading}
                className="w-full"
              >
                {isProcessing || apiLoading ? (
                  <>
                    <Clock className="mr-2 h-4 w-4 animate-spin" />
                    Starting Processing...
                  </>
                ) : (
                  <>
                    <Settings className="mr-2 h-4 w-4" />
                    Process Resume
                  </>
                )}
              </Button>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <div
                    className={`w-3 h-3 rounded-full ${
                      currentJobProgress?.status === "completed"
                        ? "bg-green-500"
                        : currentJobProgress?.status === "failed"
                          ? "bg-red-500"
                          : currentJobProgress?.status === "processing"
                            ? "bg-blue-500"
                            : "bg-yellow-500"
                    }`}
                  />
                  <span className="font-medium">
                    Job {currentJob.job_id.slice(0, 8)}...
                  </span>
                  <Badge
                    variant={
                      currentJobProgress?.status === "completed"
                        ? "default"
                        : currentJobProgress?.status === "failed"
                          ? "destructive"
                          : "secondary"
                    }
                  >
                    {currentJobProgress?.status || currentJob.status}
                  </Badge>
                </div>

                {currentJobProgress?.progress !== undefined && (
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span>{currentJobProgress.step || "Processing..."}</span>
                      <span>{currentJobProgress.progress}%</span>
                    </div>
                    <Progress value={currentJobProgress.progress} />
                  </div>
                )}

                {currentJobProgress?.message && (
                  <p className="text-sm text-gray-600">
                    {currentJobProgress.message}
                  </p>
                )}

                {currentJobProgress?.error && (
                  <Alert variant="destructive">
                    <XCircle className="h-4 w-4" />
                    <AlertDescription>
                      {currentJobProgress.error}
                    </AlertDescription>
                  </Alert>
                )}

                {currentJobProgress?.status === "completed" &&
                  currentJobProgress.download_url && (
                    <div className="flex gap-2">
                      <Button
                        onClick={() => handleDownload(currentJob.job_id)}
                        disabled={downloading}
                        className="flex-1"
                      >
                        {downloading ? (
                          <>
                            <Clock className="mr-2 h-4 w-4 animate-spin" />
                            Downloading...
                          </>
                        ) : (
                          <>
                            <Download className="mr-2 h-4 w-4" />
                            Download Resume
                          </>
                        )}
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setCurrentJob(null);
                          clearJobUpdate(currentJob.job_id);
                        }}
                      >
                        Process Another
                      </Button>
                    </div>
                  )}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
