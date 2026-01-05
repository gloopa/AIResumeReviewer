"use client";

import { useState, useCallback } from "react";
import { jsPDF } from "jspdf";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

interface Improvement {
  issue: string;
  current: string;
  suggestion: string;
  priority: string;
}

interface ReviewResult {
  score: number;
  summary: string;
  strengths: string[];
  improvements: Improvement[];
  sections: {
    experience: string;
    skills: string;
    education: string;
    format: string;
  };
  missing?: string[];
  keywords?: string[];
}

const ROLES = [
  { id: "swe", label: "Software Engineering" },
  { id: "pm", label: "Product Management" },
  { id: "finance", label: "Finance" },
  { id: "consulting", label: "Consulting" },
  { id: "design", label: "Design" },
  { id: "marketing", label: "Marketing" },
  { id: "general", label: "General" },
];

const PRESETS = [
  { id: "swe", label: "SWE", prompt: "Optimize for software engineering roles. Emphasize technical skills, system design, and quantifiable impact on engineering metrics." },
  { id: "pm", label: "PM", prompt: "Optimize for product management roles. Highlight product launches, user metrics, cross-functional leadership, and business impact." },
  { id: "finance", label: "Finance", prompt: "Optimize for finance roles. Emphasize quantitative skills, deal sizes, AUM, returns, and financial modeling expertise." },
  { id: "consulting", label: "Consulting", prompt: "Optimize for consulting roles. Highlight client engagements, frameworks used, cost savings, and strategic recommendations." },
  { id: "design", label: "Design", prompt: "Optimize for design roles. Emphasize user research, design systems, conversion improvements, and portfolio highlights." },
  { id: "marketing", label: "Marketing", prompt: "Optimize for marketing roles. Highlight campaign ROI, growth metrics, channel performance, and brand initiatives." },
];

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<ReviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resumeText, setResumeText] = useState("");
  const [selectedText, setSelectedText] = useState("");
  const [isRewriting, setIsRewriting] = useState(false);
  const [activeTab, setActiveTab] = useState("feedback");
  const [instruction, setInstruction] = useState("");
  const [activePreset, setActivePreset] = useState<string | null>(null);
  const [selectedRole, setSelectedRole] = useState("general");

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile?.type === "application/pdf") {
      setFile(droppedFile);
      setError(null);
    }
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
      setError(null);
    }
  };

  const analyzeResume = async () => {
    if (!file) return;

    setIsAnalyzing(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("role", selectedRole);

      const response = await fetch("/api/analyze", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error("Analysis failed");
      }

      const data = await response.json();
      setResult(data);

      const textResponse = await fetch("/api/extract", {
        method: "POST",
        body: formData,
      });
      if (textResponse.ok) {
        const textData = await textResponse.json();
        setResumeText(textData.text || "");
      }
    } catch {
      setError("Failed to analyze resume. Please try again.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleRewrite = async (customInstruction?: string) => {
    const textToRewrite = selectedText || resumeText;
    if (!textToRewrite.trim()) return;

    const finalInstruction = customInstruction || instruction;
    if (!finalInstruction.trim()) return;

    setIsRewriting(true);
    try {
      const response = await fetch("/api/rewrite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: textToRewrite, instruction: finalInstruction }),
      });

      if (response.ok) {
        const data = await response.json();
        if (selectedText) {
          setResumeText(resumeText.replace(selectedText, data.result));
          setSelectedText("");
        } else {
          setResumeText(data.result);
        }
        setInstruction("");
      }
    } catch {
      console.error("Rewrite failed");
    } finally {
      setIsRewriting(false);
    }
  };

  const handlePresetClick = (preset: typeof PRESETS[0]) => {
    if (activePreset === preset.id) {
      setActivePreset(null);
    } else {
      setActivePreset(preset.id);
      handleRewrite(preset.prompt);
    }
  };

  const handleTextSelect = () => {
    const selection = window.getSelection();
    if (selection && selection.toString().trim()) {
      setSelectedText(selection.toString());
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleRewrite();
    }
  };

  const reset = () => {
    setFile(null);
    setResult(null);
    setError(null);
    setResumeText("");
    setSelectedText("");
    setActiveTab("feedback");
    setInstruction("");
    setActivePreset(null);
    setSelectedRole("general");
  };

  const downloadPDF = () => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 20;
    const maxWidth = pageWidth - margin * 2;
    const lineHeight = 6;
    let yPosition = margin;

    doc.setFont("helvetica");
    doc.setFontSize(11);

    const lines = doc.splitTextToSize(resumeText, maxWidth);

    for (const line of lines) {
      if (yPosition + lineHeight > pageHeight - margin) {
        doc.addPage();
        yPosition = margin;
      }
      doc.text(line, margin, yPosition);
      yPosition += lineHeight;
    }

    doc.save("resume.pdf");
  };

  const getPriorityColor = (priority: string) => {
    switch (priority.toLowerCase()) {
      case "high":
        return "text-red-600";
      case "medium":
        return "text-amber-600";
      case "low":
        return "text-blue-600";
      default:
        return "text-muted-foreground";
    }
  };

  if (result) {
    return (
      <main className="min-h-screen p-8 max-w-4xl mx-auto">
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <button
              onClick={reset}
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              ← Upload another
            </button>
          </div>

          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid w-full grid-cols-2 max-w-xs">
              <TabsTrigger value="feedback">Feedback</TabsTrigger>
              <TabsTrigger value="editor">Editor</TabsTrigger>
            </TabsList>

            <TabsContent value="feedback" className="mt-6 space-y-8">
              <div className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <span className="text-6xl font-light">{result.score}</span>
                  <span className="text-muted-foreground">/100</span>
                </div>
                <Progress value={result.score} className="h-1" />
                <p className="text-muted-foreground pt-2">{result.summary}</p>
              </div>

              <div className="grid gap-8">
                <section>
                  <h2 className="text-xs uppercase tracking-wide text-muted-foreground mb-3">
                    Strengths
                  </h2>
                  <ul className="space-y-2">
                    {result.strengths.map((s, i) => (
                      <li key={i} className="text-sm pl-4 border-l-2 border-green-500">
                        {s}
                      </li>
                    ))}
                  </ul>
                </section>

                <section>
                  <h2 className="text-xs uppercase tracking-wide text-muted-foreground mb-4">
                    What to Improve
                  </h2>
                  <div className="space-y-4">
                    {result.improvements.map((item, i) => (
                      <div key={i} className="border rounded-lg p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-medium">{item.issue}</h3>
                          <span className={`text-xs font-medium uppercase ${getPriorityColor(item.priority)}`}>
                            {item.priority}
                          </span>
                        </div>
                        {item.current && (
                          <div className="text-sm">
                            <span className="text-muted-foreground">Current: </span>
                            <span className="italic text-muted-foreground">&quot;{item.current}&quot;</span>
                          </div>
                        )}
                        <div className="text-sm">
                          <span className="text-muted-foreground">Fix: </span>
                          <span>{item.suggestion}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section>
                  <h2 className="text-xs uppercase tracking-wide text-muted-foreground mb-3">
                    Section Feedback
                  </h2>
                  <div className="space-y-4">
                    {Object.entries(result.sections).map(([key, value]) => (
                      <div key={key} className="border-l-2 border-border pl-4">
                        <h3 className="text-sm font-medium capitalize mb-1">{key}</h3>
                        <p className="text-sm text-muted-foreground">{value}</p>
                      </div>
                    ))}
                  </div>
                </section>

                {result.missing && result.missing.length > 0 && (
                  <section>
                    <h2 className="text-xs uppercase tracking-wide text-muted-foreground mb-3">
                      Missing Elements
                    </h2>
                    <ul className="flex flex-wrap gap-2">
                      {result.missing.map((item, i) => (
                        <li key={i} className="text-xs px-2 py-1 bg-red-50 text-red-700 rounded">
                          {item}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {result.keywords && result.keywords.length > 0 && (
                  <section>
                    <h2 className="text-xs uppercase tracking-wide text-muted-foreground mb-3">
                      Keywords to Add
                    </h2>
                    <ul className="flex flex-wrap gap-2">
                      {result.keywords.map((item, i) => (
                        <li key={i} className="text-xs px-2 py-1 bg-blue-50 text-blue-700 rounded">
                          {item}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            </TabsContent>

            <TabsContent value="editor" className="mt-6 space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-muted-foreground">
                    {selectedText
                      ? `${selectedText.length} chars selected`
                      : "Select text or edit all"}
                  </p>
                  {selectedText && (
                    <button
                      onClick={() => setSelectedText("")}
                      className="text-xs text-muted-foreground hover:text-foreground"
                    >
                      Clear selection
                    </button>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={instruction}
                    onChange={(e) => setInstruction(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={selectedText ? "How should I improve this?" : "How should I improve your resume?"}
                    disabled={isRewriting}
                    className="flex-1 h-9 px-3 text-sm bg-background border border-input rounded-md focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50"
                  />
                  <Button
                    size="sm"
                    onClick={() => handleRewrite()}
                    disabled={isRewriting || !instruction.trim()}
                  >
                    {isRewriting ? "..." : "Go"}
                  </Button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      onClick={() => handlePresetClick(preset)}
                      disabled={isRewriting}
                      className={`px-2.5 py-1 text-xs rounded-full border transition-colors disabled:opacity-50 ${
                        activePreset === preset.id
                          ? "bg-foreground text-background border-foreground"
                          : "border-border hover:border-foreground"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <Textarea
                value={resumeText}
                onChange={(e) => setResumeText(e.target.value)}
                onMouseUp={handleTextSelect}
                onKeyUp={handleTextSelect}
                placeholder="Your resume text will appear here after analysis..."
                className="min-h-[450px] font-mono text-sm leading-relaxed resize-none"
              />

              <div className="flex justify-end gap-4">
                <button
                  onClick={() => navigator.clipboard.writeText(resumeText)}
                  className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                >
                  Copy
                </button>
                <button
                  onClick={downloadPDF}
                  className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                >
                  Download PDF
                </button>
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex flex-col">
      {/* Subtle grid background */}
      <div className="fixed inset-0 -z-10">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#8881_1px,transparent_1px),linear-gradient(to_bottom,#8881_1px,transparent_1px)] bg-[size:32px_32px]" />
        <div className="absolute inset-0 bg-gradient-to-b from-background via-background/95 to-background" />
      </div>

      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-lg space-y-10">
          {/* Header */}
          <div className="text-center space-y-4">
            
            <h1 className="text-4xl font-semibold tracking-tight">
              Free AI Resume Reviewer
            </h1>
            <p className="text-muted-foreground max-w-sm mx-auto">
              Get brutally honest, actionable feedback on your resume in seconds. Completely free.
            </p>
          </div>

          {/* Upload Area */}
          <Card
            className={`relative p-16 border-2 border-dashed transition-all cursor-pointer group ${
              isDragging 
                ? "border-foreground bg-muted/50 scale-[1.02]" 
                : file 
                  ? "border-foreground/50 bg-muted/30" 
                  : "hover:border-foreground/50 hover:bg-muted/20"
            }`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => document.getElementById("file-input")?.click()}
          >
            <input
              id="file-input"
              type="file"
              accept=".pdf"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="text-center space-y-3">
              {file ? (
                <>
                  <div className="w-12 h-12 mx-auto rounded-xl bg-foreground/5 flex items-center justify-center">
                    <svg className="w-6 h-6 text-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                  </div>
                  <div>
                    <p className="font-medium">{file.name}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {(file.size / 1024).toFixed(1)} KB • Click to change
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="w-12 h-12 mx-auto rounded-xl bg-foreground/5 flex items-center justify-center group-hover:bg-foreground/10 transition-colors">
                    <svg className="w-6 h-6 text-muted-foreground group-hover:text-foreground transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                    </svg>
                  </div>
                  <div>
                    <p className="font-medium">Drop your resume here</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      or click to browse • PDF only
                    </p>
                  </div>
                </>
              )}
            </div>
          </Card>

          {/* Role Selection */}
          <div className="space-y-3">
            <label className="text-xs uppercase tracking-widest text-muted-foreground font-medium">
              I&apos;m targeting
            </label>
            <div className="flex flex-wrap gap-2">
              {ROLES.map((role) => (
                <button
                  key={role.id}
                  onClick={() => setSelectedRole(role.id)}
                  className={`px-4 py-2 text-sm rounded-lg border transition-all ${
                    selectedRole === role.id
                      ? "bg-foreground text-background border-foreground shadow-sm"
                      : "border-border hover:border-foreground/50 hover:bg-muted/50"
                  }`}
                >
                  {role.label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p className="text-sm text-destructive text-center bg-destructive/10 py-2 px-4 rounded-lg">
              {error}
            </p>
          )}

          {/* CTA Button */}
          <Button
            onClick={analyzeResume}
            disabled={!file || isAnalyzing}
            className="w-full h-12 text-base font-medium"
          >
            {isAnalyzing ? (
              <span className="flex items-center gap-2">
                <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                Analyzing...
              </span>
            ) : (
              "Analyze Resume"
            )}
          </Button>

          {/* Footer hint */}
          <p className="text-center text-xs text-muted-foreground">
            Your resume is analyzed securely and never stored.
          </p>
        </div>
      </div>
    </main>
  );
}
