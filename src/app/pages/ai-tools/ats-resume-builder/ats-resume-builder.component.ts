import { CommonModule } from "@angular/common";
import { Component, DoCheck, ElementRef, OnInit, ViewChild, computed, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";
import { PDFJS_WORKER_SRC } from "../../../core/pdf/pdfjs-worker";
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";

type ResumeTemplateId =
  | "ats-clean"
  | "modern-accent"
  | "executive-slate"
  | "minimal-mono"
  | "bold-sidebar"
  | "career-focus"
  | "soft-profile"
  | "impact-grid"
  | "classic-pro"
  | "studio-line";
type BuilderView = "builder" | "preview" | "analysis";
type JobStage =
  | "Student"
  | "Fresher"
  | "1–3 years"
  | "3–7 years"
  | "7–15 years"
  | "Leadership"
  | "Freelancer"
  | "Career returner";

interface ResumeTemplateOption {
  id: ResumeTemplateId;
  label: string;
  badge: string;
  desc: string;
  bestFor: string;
}

interface ExperienceEntry {
  role: string;
  company: string;
  location: string;
  start: string;
  end: string;
  bullets: string;
}

interface EducationEntry {
  degree: string;
  institution: string;
  year: string;
  notes: string;
}

interface ProjectEntry {
  name: string;
  subtitle: string;
  bullets: string;
}

interface ResumeBuilderModel {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  portfolio: string;
  jobStage: JobStage;
  targetRole: string;
  industry: string;
  summary: string;
  skills: string;
  achievements: string;
  certifications: string;
  projects: ProjectEntry[];
  experience: ExperienceEntry[];
  education: EducationEntry[];
}

interface ResumeAnalysis {
  fileName: string;
  extractedText: string;
  score: number;
  nicheTrack: string;
  recruiterAngle: string;
  keywordCoverage: number;
  matchedKeywords: string[];
  missingKeywords: string[];
  priorityFixes: string[];
  strengths: string[];
  issues: string[];
  suggestions: string[];
  missingSections: string[];
  keywordHighlights: string[];
}

interface ResumePreset {
  id: string;
  label: string;
  icon: string;
  stage: JobStage;
  targetRole: string;
  industry: string;
  headline: string;
  summaryHint: string;
  skillsHint: string;
}

interface NicheTrack {
  id: string;
  label: string;
  icon: string;
  badge: string;
  industry: string;
  summaryHint: string;
  keywords: string[];
}

type ExportScope = "main" | "modal";

@Component({
  selector: "app-ats-resume-builder",
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./ats-resume-builder.component.html",
  styleUrls: ["./ats-resume-builder.component.scss"],
})
export class AtsResumeBuilderComponent implements OnInit, DoCheck {
  @ViewChild("resumePreview") resumePreviewRef?: ElementRef<HTMLElement>;
  @ViewChild("modalResumePreview") modalResumePreviewRef?: ElementRef<HTMLElement>;
  @ViewChild("templateSlider") templateSliderRef?: ElementRef<HTMLDivElement>;

  private readonly resumeStorageKey = "smartutilitiesai_ats_resume_builder_v1";
  private lastPersistedSnapshot = "";

  readonly trustChips = [
    "Privacy-first",
    "No sign-up needed",
    "ATS-focused",
    "Mobile-friendly",
  ];

  readonly templates: ResumeTemplateOption[] = [
    {
      id: "ats-clean",
      label: "ATS Clean",
      badge: "Most ATS-safe",
      desc: "Clean, readable, recruiter-friendly structure with strong scanning flow.",
      bestFor: "General applications, ATS uploads, fast recruiter review",
    },
    {
      id: "modern-accent",
      label: "Modern Accent",
      badge: "Balanced",
      desc: "Polished modern layout with premium visual hierarchy and soft accents.",
      bestFor: "Product, marketing, tech, design, and growth roles",
    },
    {
      id: "executive-slate",
      label: "Executive Slate",
      badge: "Leadership",
      desc: "Premium top-summary layout focused on impact, scale, and leadership presence.",
      bestFor: "Managers, directors, heads, senior and leadership profiles",
    },
    {
      id: "minimal-mono",
      label: "Minimal Mono",
      badge: "Simple",
      desc: "Very compact and structured single-column style for strong content density.",
      bestFor: "Consulting, finance, operations, analyst, and admin roles",
    },
    {
      id: "bold-sidebar",
      label: "Bold Sidebar",
      badge: "Visual",
      desc: "Strong split layout with premium sidebar identity and easy skill scanning.",
      bestFor: "Design, product, marketing, customer-facing roles",
    },
    {
      id: "career-focus",
      label: "Career Focus",
      badge: "Transition",
      desc: "Built to highlight transferable value and cleaner narrative sections.",
      bestFor: "Career switchers and return-to-work profiles",
    },
    {
      id: "soft-profile",
      label: "Soft Profile",
      badge: "Modern",
      desc: "Balanced modern card look with elegant spacing and polished section rhythm.",
      bestFor: "General professionals, HR, admin, operations, analysts",
    },
    {
      id: "impact-grid",
      label: "Impact Grid",
      badge: "Results",
      desc: "Designed to surface achievements, metrics, and recruiter-visible impact quickly.",
      bestFor: "Sales, growth, operations, PM, analytics, business roles",
    },
    {
      id: "classic-pro",
      label: "Classic Pro",
      badge: "Safe",
      desc: "Timeless resume layout with ATS-safe structure and clean hierarchy.",
      bestFor: "Traditional corporate, finance, education, public sector",
    },
    {
      id: "studio-line",
      label: "Studio Line",
      badge: "Creator",
      desc: "Sharper top profile treatment for portfolio, freelance, and hybrid professional roles.",
      bestFor: "Freelancers, creators, developers, consultants, startups",
    },
  ];

  readonly jobStages: JobStage[] = [
    "Student",
    "Fresher",
    "1–3 years",
    "3–7 years",
    "7–15 years",
    "Leadership",
    "Freelancer",
    "Career returner",
  ];

  readonly presets: ResumePreset[] = [
    {
      id: "software-engineer",
      label: "Software Engineer",
      icon: "💻",
      stage: "1–3 years",
      targetRole: "Software Engineer",
      industry: "Technology / SaaS",
      headline: "Frontend Engineer building fast, scalable, user-focused web experiences",
      summaryHint:
        "Focus on shipped features, performance improvements, reusable components, collaboration, and measurable engineering outcomes.",
      skillsHint: "Angular, React, TypeScript, JavaScript, APIs, testing, Git, SQL, performance",
    },
    {
      id: "teacher",
      label: "Teacher",
      icon: "📚",
      stage: "3–7 years",
      targetRole: "Teacher",
      industry: "Education",
      headline: "Educator focused on student growth, engagement, and strong classroom outcomes",
      summaryHint:
        "Highlight curriculum delivery, classroom management, student engagement, exam performance, and mentoring impact.",
      skillsHint: "Lesson planning, classroom management, curriculum delivery, communication, student support",
    },
    {
      id: "nurse",
      label: "Nurse",
      icon: "🩺",
      stage: "3–7 years",
      targetRole: "Registered Nurse",
      industry: "Healthcare",
      headline: "Patient-focused nurse delivering safe, timely, high-quality care",
      summaryHint:
        "Emphasize patient care, safety, documentation, teamwork, triage, and clinical efficiency.",
      skillsHint: "Patient care, triage, clinical documentation, medication administration, teamwork",
    },
    {
      id: "sales",
      label: "Sales Executive",
      icon: "📈",
      stage: "1–3 years",
      targetRole: "Sales Executive",
      industry: "Sales / Business Development",
      headline: "Sales professional driving pipeline growth, client trust, and target achievement",
      summaryHint:
        "Use target achievement, pipeline growth, retention, revenue, negotiation, and closing language.",
      skillsHint: "Lead generation, CRM, negotiation, closing, relationship management, reporting",
    },
    {
      id: "student",
      label: "Student / Fresher",
      icon: "🎓",
      stage: "Student",
      targetRole: "Intern / Graduate Trainee",
      industry: "Early Career",
      headline: "Motivated early-career candidate with project work, learning agility, and practical skills",
      summaryHint:
        "Highlight projects, internships, coursework, volunteer work, tools used, and signs of readiness.",
      skillsHint: "Projects, presentations, teamwork, communication, research, Excel, MS Office",
    },
    {
      id: "project-manager",
      label: "Project Manager",
      icon: "🗂️",
      stage: "7–15 years",
      targetRole: "Project Manager",
      industry: "Operations / Delivery",
      headline: "Project manager delivering cross-functional execution, stakeholder alignment, and business outcomes",
      summaryHint:
        "Focus on timelines, stakeholder management, delivery quality, risk control, and budget-aware execution.",
      skillsHint: "Project planning, stakeholder management, budgeting, delivery, reporting, risk management",
    },
  ];

  readonly nicheTracks: NicheTrack[] = [
    {
      id: "technology",
      label: "Tech / Product",
      icon: "💻",
      badge: "Builders",
      industry: "Technology / SaaS / Product",
      summaryHint: "Emphasize shipped work, product impact, systems thinking, delivery speed, and collaboration.",
      keywords: ["product", "frontend", "backend", "angular", "react", "typescript", "api", "performance"],
    },
    {
      id: "healthcare",
      label: "Healthcare",
      icon: "🩺",
      badge: "Care",
      industry: "Healthcare / Clinical Services",
      summaryHint: "Highlight patient safety, documentation, compliance, empathy, and shift-based coordination.",
      keywords: ["patient", "care", "clinical", "safety", "triage", "documentation", "compliance", "ward"],
    },
    {
      id: "education",
      label: "Education",
      icon: "📚",
      badge: "Teaching",
      industry: "Education / Training",
      summaryHint: "Show learning outcomes, engagement, curriculum delivery, mentoring, and assessment improvements.",
      keywords: ["teaching", "curriculum", "lesson", "student", "classroom", "assessment", "learning", "mentor"],
    },
    {
      id: "sales",
      label: "Sales / Growth",
      icon: "📈",
      badge: "Revenue",
      industry: "Sales / Business Development / Growth",
      summaryHint: "Use quota, pipeline, client retention, conversion, revenue, and relationship language.",
      keywords: ["sales", "revenue", "target", "client", "pipeline", "crm", "closing", "retention"],
    },
    {
      id: "operations",
      label: "Operations / PM",
      icon: "🗂️",
      badge: "Execution",
      industry: "Operations / Delivery / Project Management",
      summaryHint: "Focus on stakeholder coordination, delivery, process improvement, reporting, and execution quality.",
      keywords: ["project", "delivery", "operations", "process", "stakeholder", "reporting", "timeline", "risk"],
    },
    {
      id: "admin-finance",
      label: "Admin / Finance",
      icon: "📊",
      badge: "Structure",
      industry: "Administration / Finance / Office Support",
      summaryHint: "Surface accuracy, documentation, office workflows, reporting, compliance, and process discipline.",
      keywords: ["excel", "reporting", "documentation", "finance", "invoice", "admin", "coordination", "records"],
    },
  ];

  selectedTemplate = signal<ResumeTemplateId>("ats-clean");
  selectedView = signal<BuilderView>("builder");
  selectedTrackId = signal<string | null>(null);
  templateModalOpen = signal(false);
  templateModalView = signal<BuilderView>("builder");
  previewTemplate = signal<ResumeTemplateId>("ats-clean");
  exportBusy = signal(false);
  copyState = signal<"none" | "copied">("none");
  uploadState = signal<"idle" | "reading" | "ready" | "error">("idle");
  uploadError = signal("");

  resume: ResumeBuilderModel = this.getDefaultResume();
  templateDraft: ResumeBuilderModel = this.getDefaultResume();
  analysis = signal<ResumeAnalysis | null>(null);
  templateAnalysis = signal<ResumeAnalysis | null>(null);

  ngOnInit(): void {
    this.restoreLocalDraft();
  }

  ngDoCheck(): void {
    this.persistLocalDraftIfNeeded();
  }

  get atsScore(): number {
    let score = 18;
    if (this.hasValue(this.resume.fullName)) score += 8;
    if (this.hasValue(this.resume.email)) score += 6;
    if (this.hasValue(this.resume.phone)) score += 4;
    if (this.hasValue(this.resume.headline)) score += 8;
    if (this.hasValue(this.resume.summary)) score += 14;
    if (this.hasValue(this.resume.skills)) score += 12;
    if (this.hasMeaningfulExperience()) score += 16;
    if (this.hasMeaningfulEducation()) score += 8;
    if (this.hasValue(this.resume.achievements)) score += 8;
    if (this.metricDensity() >= 2) score += 10;
    if (this.hasValue(this.resume.targetRole)) score += 6;
    return Math.min(score, 100);
  }

  get selectedTemplateLabel(): string {
    return this.templates.find((t) => t.id === this.selectedTemplate())?.label ?? "";
  }

  get previewTemplateLabel(): string {
    return this.templates.find((t) => t.id === this.previewTemplate())?.label ?? "";
  }

  get previewTemplateDescription(): string {
    return this.templates.find((t) => t.id === this.previewTemplate())?.desc ?? "";
  }

  get scoreLabel(): string {
    const score = this.atsScore;
    if (score >= 82) return "Strong ATS-ready resume";
    if (score >= 58) return "Good base with room to sharpen";
    return "Needs stronger resume signals";
  }

  get activeTrack(): NicheTrack {
    const explicit = this.selectedTrackId();
    if (explicit) {
      return this.nicheTracks.find((track) => track.id === explicit) ?? this.nicheTracks[0];
    }
    return this.inferTrackFromText(
      [
        this.resume.targetRole,
        this.resume.industry,
        this.resume.headline,
        this.resume.skills,
        this.resume.summary,
      ].join(" ")
    );
  }

  get keywordCoverageLabel(): string {
    const insights = this.analysis();
    if (!insights) return "Run analyzer";
    if (insights.keywordCoverage >= 78) return "Strong role keyword match";
    if (insights.keywordCoverage >= 52) return "Good keyword base";
    return "Needs sharper niche alignment";
  }

  get templateDraftTrackLabel(): string {
    return this.inferTrackFromText(
      [this.templateDraft.targetRole, this.templateDraft.industry, this.templateDraft.summary].join(" ")
    ).label;
  }

  readonly analysisInsights = computed(() => this.analysis());
  readonly templateAnalysisInsights = computed(() => this.templateAnalysis());

  openTemplatePreview(id: ResumeTemplateId): void {
    this.previewTemplate.set(id);
    this.templateDraft = this.buildTemplateResume(id);
    this.templateAnalysis.set(
      this.analyzeResumeText("Template draft", this.buildResumePlainText(this.templateDraft), this.templateDraft)
    );
    this.templateModalView.set("builder");
    this.templateModalOpen.set(true);
  }

  applyTemplate(id: ResumeTemplateId): void {
    this.selectedTemplate.set(id);
    this.previewTemplate.set(id);
    this.resume = this.cloneResume(this.templateDraft);
    this.selectedTrackId.set(this.inferTrackFromText(`${this.resume.targetRole} ${this.resume.industry} ${this.resume.summary}`).id);
    this.selectedView.set("preview");
    this.templateModalOpen.set(false);
    this.persistLocalDraftIfNeeded(true);
  }

  closeTemplateModal(): void {
    this.templateModalOpen.set(false);
  }

  scrollTemplateSlider(direction: -1 | 1): void {
    const element = this.templateSliderRef?.nativeElement;
    if (!element) return;
    const amount = Math.max(260, element.clientWidth * 0.82);
    element.scrollBy({ left: direction * amount, behavior: "smooth" });
  }

  applyPreset(preset: ResumePreset): void {
    this.resume = {
      ...this.resume,
      jobStage: preset.stage,
      targetRole: preset.targetRole,
      industry: preset.industry,
      headline: preset.headline,
      summary: this.resume.summary || preset.summaryHint,
      skills: this.resume.skills || preset.skillsHint,
    };
    this.selectedTrackId.set(this.inferTrackFromText(`${preset.targetRole} ${preset.industry}`).id);
  }

  applyTrack(track: NicheTrack): void {
    this.selectedTrackId.set(track.id);
    this.resume = {
      ...this.resume,
      industry: this.resume.industry || track.industry,
      summary: this.resume.summary || track.summaryHint,
      skills: this.resume.skills || track.keywords.slice(0, 6).join(", "),
    };
  }

  useExample(): void {
    this.resume = {
      fullName: "Alicia Tan",
      headline: "Product-minded Frontend Engineer improving speed, usability, and customer-facing workflows",
      email: "alicia.tan@email.com",
      phone: "+60 12-345 6789",
      location: "Kuala Lumpur, Malaysia",
      linkedin: "linkedin.com/in/aliciatan",
      portfolio: "aliciatan.dev",
      jobStage: "3–7 years",
      targetRole: "Frontend Engineer",
      industry: "Technology / SaaS",
      summary:
        "Frontend engineer with experience building Angular dashboards, admin portals, and customer workflows for SaaS products. Known for improving performance, simplifying user journeys, and partnering closely with product, design, and QA teams to ship reliable releases.",
      skills:
        "Angular, TypeScript, JavaScript, RxJS, REST APIs, design systems, performance optimization, testing, Git, SQL",
      achievements:
        "Improved dashboard load time by 38%; reduced support tickets by redesigning onboarding forms; shipped reusable component library used across multiple product modules",
      certifications: "Google UX Design Certificate",
      projects: [
        {
          name: "Customer Onboarding Redesign",
          subtitle: "Angular product workflow refresh",
          bullets:
            "Reworked complex onboarding screens into a faster guided flow, improving completion and reducing support dependency.",
        },
      ],
      experience: [
        {
          role: "Frontend Engineer",
          company: "Nimbus SaaS",
          location: "Kuala Lumpur",
          start: "2022",
          end: "Present",
          bullets:
            "Built Angular dashboards and internal tools for customer operations.\nImproved performance and API rendering workflows across key account pages.\nWorked with product, design, and QA to ship multi-release improvements with measurable user impact.",
        },
        {
          role: "UI Developer",
          company: "BrightStack Digital",
          location: "Remote",
          start: "2020",
          end: "2022",
          bullets:
            "Created responsive interfaces for client platforms.\nSupported reusable UI components and front-end delivery coordination.\nImproved clarity of forms, layouts, and customer-facing web modules.",
        },
      ],
      education: [
        {
          degree: "Bachelor of Computer Science",
          institution: "University of Malaya",
          year: "2020",
          notes: "Focused on software engineering and web development.",
        },
      ],
    };
    this.selectedTrackId.set("technology");
    this.selectedView.set("preview");
  }

  runBuilderAnalysis(): void {
    const analysis = this.analyzeResumeText(
      "Current builder draft",
      this.buildResumePlainText(),
      this.resume
    );
    this.analysis.set(analysis);
    this.selectedView.set("analysis");
    this.persistLocalDraftIfNeeded(true);
  }

  runTemplateAnalysis(): void {
    const analysis = this.analyzeResumeText(
      "Template draft",
      this.buildResumePlainText(this.templateDraft),
      this.templateDraft
    );
    this.templateAnalysis.set(analysis);
    this.templateModalView.set("analysis");
  }

  addExperience(): void {
    this.resume = {
      ...this.resume,
      experience: [
        ...this.resume.experience,
        { role: "", company: "", location: "", start: "", end: "", bullets: "" },
      ],
    };
  }

  removeExperience(index: number): void {
    this.resume = {
      ...this.resume,
      experience: this.resume.experience.filter((_, i) => i !== index),
    };
  }

  addEducation(): void {
    this.resume = {
      ...this.resume,
      education: [...this.resume.education, { degree: "", institution: "", year: "", notes: "" }],
    };
  }

  removeEducation(index: number): void {
    this.resume = {
      ...this.resume,
      education: this.resume.education.filter((_, i) => i !== index),
    };
  }

  addProject(): void {
    this.resume = {
      ...this.resume,
      projects: [...this.resume.projects, { name: "", subtitle: "", bullets: "" }],
    };
  }

  removeProject(index: number): void {
    this.resume = {
      ...this.resume,
      projects: this.resume.projects.filter((_, i) => i !== index),
    };
  }

  async copySummaryPrompt(source: ExportScope = "main"): Promise<void> {
    const prompt = this.buildImprovementPrompt(source);
    if (!prompt || typeof navigator === "undefined" || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(prompt);
      this.copyState.set("copied");
      window.setTimeout(() => this.copyState.set("none"), 1800);
    } catch {
      this.copyState.set("none");
    }
  }

  async exportPdf(scope: ExportScope = "main"): Promise<void> {
    this.exportBusy.set(true);
    try {
      const element = await this.ensurePreviewReady(scope);
      if (!element) return;
      const html2pdf = (await import("html2pdf.js")).default;
      await html2pdf()
        .set({
          margin: [10, 10, 10, 10],
          filename: this.buildFileName(scope === "modal" ? this.templateDraft : this.resume, "pdf"),
          image: { type: "jpeg", quality: 0.98 },
          html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff" },
          jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
        })
        .from(element)
        .save();
    } finally {
      this.exportBusy.set(false);
    }
  }

  async exportWord(scope: ExportScope = "main"): Promise<void> {
    this.exportBusy.set(true);
    try {
      await this.ensurePreviewReady(scope);
      const sourceResume = scope === "modal" ? this.templateDraft : this.resume;
      const doc = new Document({
        sections: [
          {
            properties: {},
            children: this.buildDocParagraphs(sourceResume),
          },
        ],
      });

      const blob = await Packer.toBlob(doc);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = this.buildFileName(sourceResume, "docx");
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      window.setTimeout(() => {
        link.remove();
        URL.revokeObjectURL(url);
      }, 1000);
    } finally {
      this.exportBusy.set(false);
    }
  }

  resetResume(): void {
    this.resume = this.getDefaultResume();
    this.analysis.set(null);
    this.uploadState.set("idle");
    this.uploadError.set("");
    this.selectedView.set("builder");
    this.selectedTemplate.set("ats-clean");
    this.previewTemplate.set("ats-clean");
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(this.resumeStorageKey);
    }
    this.lastPersistedSnapshot = "";
  }

  async onResumeUpload(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;

    this.uploadState.set("reading");
    this.uploadError.set("");

    try {
      const text = await this.extractResumeText(file);
      const analysis = this.analyzeResumeText(file.name, text, this.resume);
      this.analysis.set(analysis);
      this.resume = {
        ...this.resume,
        summary: this.resume.summary || this.extractSummaryHint(text),
        skills: this.resume.skills || this.extractSkillsHint(text),
      };
      this.uploadState.set("ready");
      this.selectedView.set("analysis");
    } catch (error) {
      this.uploadState.set("error");
      this.uploadError.set(
        error instanceof Error ? error.message : "Could not read this resume file."
      );
    } finally {
      if (input) input.value = "";
    }
  }

  private async extractResumeText(file: File): Promise<string> {
    const lowerName = file.name.toLowerCase();
    if (lowerName.endsWith(".txt")) {
      return file.text();
    }

    if (lowerName.endsWith(".docx")) {
      const mammoth: any = await import("mammoth");
      const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
      return String(result?.value || "");
    }

    if (lowerName.endsWith(".pdf")) {
      const pdfjs: any = await import("pdfjs-dist");
      if (pdfjs.GlobalWorkerOptions && !pdfjs.GlobalWorkerOptions.workerSrc) {
        pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;
      }
      const buffer = await file.arrayBuffer();
      const pdf = await pdfjs.getDocument({ data: buffer }).promise;
      const parts: string[] = [];
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const textContent = await page.getTextContent();
        const text = (textContent.items || [])
          .map((item: any) => String(item?.str || "").trim())
          .filter(Boolean)
          .join(" ");
        if (text) parts.push(text);
      }
      return parts.join("\n");
    }

    throw new Error("Please upload a PDF, DOCX, or TXT resume.");
  }

  private analyzeResumeText(fileName: string, text: string, resumeContext: ResumeBuilderModel): ResumeAnalysis {
    const normalized = text.replace(/\s+/g, " ").trim();
    const lower = normalized.toLowerCase();
    const nicheTrack = this.inferTrackFromText(
      [normalized, resumeContext.targetRole, resumeContext.industry, resumeContext.headline].join(" ")
    );
    const focusKeywords = this.collectFocusKeywords(nicheTrack, normalized, resumeContext);

    const strengths: string[] = [];
    const issues: string[] = [];
    const suggestions: string[] = [];
    const missingSections: string[] = [];

    const sectionChecks = [
      { label: "Summary", found: /summary|profile|about/.test(lower) },
      { label: "Skills", found: /skills|technologies|core competencies/.test(lower) },
      { label: "Experience", found: /experience|employment|work history/.test(lower) },
      { label: "Education", found: /education|qualification|degree/.test(lower) },
    ];

    for (const section of sectionChecks) {
      if (!section.found) missingSections.push(section.label);
    }

    const emailFound = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(normalized);
    const phoneFound = /(\+\d{1,3}[\s-]?)?(\d[\s-]?){8,}/.test(normalized);
    const metricMatches = normalized.match(/\b\d+(\.\d+)?%|\b\d+[kKmM]?(\+)?\b/g) || [];
    const bulletCount = (normalized.match(/[•●▪■-]\s/g) || []).length;
    const matchedKeywords = focusKeywords.filter((keyword) => lower.includes(keyword.toLowerCase()));
    const missingKeywords = focusKeywords.filter((keyword) => !lower.includes(keyword.toLowerCase())).slice(0, 8);
    const keywordCoverage = focusKeywords.length
      ? Math.round((matchedKeywords.length / focusKeywords.length) * 100)
      : 64;
    const priorityFixes: string[] = [];

    if (emailFound && phoneFound) strengths.push("Contact information appears to be present.");
    else issues.push("Contact details may be incomplete or harder for recruiters to spot.");

    if (metricMatches.length >= 3) strengths.push("Resume already includes measurable impact language.");
    else {
      suggestions.push("Add more metrics, scale, or outcome signals to strengthen ATS and recruiter impact.");
      priorityFixes.push("Add measurable outcomes to at least 3 bullet points.");
    }

    if (bulletCount >= 4) strengths.push("Bullet-based structure should be easier to scan.");
    else {
      suggestions.push("Use clearer bullet points for achievements and responsibilities.");
      priorityFixes.push("Convert long text into recruiter-friendly bullet points.");
    }

    if (missingSections.length) {
      issues.push(`Key sections missing or unclear: ${missingSections.join(", ")}.`);
      suggestions.push("Add clear section headers so ATS and recruiters can scan the document faster.");
      priorityFixes.push(`Add the missing resume sections: ${missingSections.join(", ")}.`);
    } else {
      strengths.push("Core resume sections appear to be present.");
    }

    if (!/led|improved|reduced|built|managed|delivered|launched|optimized|coordinated/i.test(lower)) {
      suggestions.push("Use stronger action verbs such as improved, led, built, optimized, delivered, or launched.");
      priorityFixes.push("Start experience bullets with strong action verbs.");
    }

    if (normalized.length < 500) {
      issues.push("Resume content looks short and may need stronger depth or role context.");
      suggestions.push("Expand summary, role scope, tools, and results for a fuller recruiter-ready story.");
      priorityFixes.push("Expand your summary and experience scope for more recruiter context.");
    }

    if (keywordCoverage < 55) {
      issues.push(`Role-specific keyword coverage is low for ${nicheTrack.label}.`);
      suggestions.push(`Bring in more ${nicheTrack.label.toLowerCase()} language that matches tools, duties, and outcomes recruiters expect.`);
      priorityFixes.push(`Add missing ${nicheTrack.label.toLowerCase()} keywords like ${missingKeywords.slice(0, 4).join(", ")}.`);
    } else {
      strengths.push(`Keyword coverage aligns reasonably well with ${nicheTrack.label} roles.`);
    }

    const keywordHighlights = Array.from(
      new Set(
        [
          ...this.extractTopKeywords(normalized, ["skills", "experience", "education", "summary"]),
          ...matchedKeywords,
          ...this.extractTopKeywords(resumeContext.targetRole, []),
          ...this.extractTopKeywords(resumeContext.industry, []),
        ].filter(Boolean)
      )
    ).slice(0, 8);

    const score = Math.max(
      26,
      Math.min(
        95,
        28 +
          (emailFound ? 8 : 0) +
          (phoneFound ? 6 : 0) +
          (sectionChecks.filter((item) => item.found).length * 8) +
          Math.min(metricMatches.length * 3, 18) +
          Math.min(bulletCount * 2, 12) +
          Math.min(matchedKeywords.length * 2, 12) -
          missingSections.length * 6
      )
    );

    const recruiterAngle = [
      `Position this resume as a ${nicheTrack.label} profile.`,
      resumeContext.targetRole ? `Anchor the story around ${resumeContext.targetRole}.` : "Clarify the exact target role at the top.",
      keywordCoverage < 60
        ? `Sharpen niche fit by weaving in role language recruiters expect: ${missingKeywords.slice(0, 4).join(", ")}.`
        : `Keep reinforcing matched keywords like ${matchedKeywords.slice(0, 4).join(", ")} across summary and experience.`,
    ]
      .filter(Boolean)
      .join(" ");

    return {
      fileName,
      extractedText: normalized,
      score,
      nicheTrack: nicheTrack.label,
      recruiterAngle,
      keywordCoverage,
      matchedKeywords: matchedKeywords.slice(0, 8),
      missingKeywords,
      priorityFixes: Array.from(new Set(priorityFixes)).slice(0, 5),
      strengths,
      issues,
      suggestions,
      missingSections,
      keywordHighlights,
    };
  }

  private extractSummaryHint(text: string): string {
    return text.split(/\n+/).slice(0, 2).join(" ").slice(0, 360).trim();
  }

  private extractSkillsHint(text: string): string {
    const keywords = this.extractTopKeywords(text, [
      "experience",
      "summary",
      "education",
      "responsible",
      "worked",
      "company",
    ]);
    return keywords.slice(0, 10).join(", ");
  }

  private extractTopKeywords(text: string, blocked: string[]): string[] {
    const blockedSet = new Set(blocked.map((item) => item.toLowerCase()));
    const words = text
      .toLowerCase()
      .replace(/[^a-z0-9+\-# ]/g, " ")
      .split(/\s+/)
      .filter((word) => word.length > 2 && !blockedSet.has(word));

    const counts = new Map<string, number>();
    for (const word of words) {
      counts.set(word, (counts.get(word) || 0) + 1);
    }

    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([word]) => word);
  }

  buildImprovementPrompt(source: ExportScope = "main"): string {
    const analysis = source === "modal" ? this.templateAnalysis() : this.analysis();
    const resumeContext = source === "modal" ? this.templateDraft : this.resume;
    const improvementContext = analysis
      ? [
          `Current ATS score estimate: ${analysis.score}/100.`,
          `Best-fit niche: ${analysis.nicheTrack}.`,
          `Keyword coverage: ${analysis.keywordCoverage}%.`,
          analysis.missingSections.length
            ? `Missing or weak sections: ${analysis.missingSections.join(", ")}.`
            : "Core sections appear to be present.",
          analysis.priorityFixes.length
            ? `Highest-priority fixes: ${analysis.priorityFixes.join(" ")}`
            : "",
          analysis.suggestions.length
            ? `Suggested improvements: ${analysis.suggestions.join(" ")}`
            : "",
        ]
          .filter(Boolean)
          .join(" ")
      : "No uploaded resume analysis is available yet.";

    return [
      "Act as an expert resume writer, recruiter, and ATS optimization specialist.",
      `Help improve a resume for a ${resumeContext.targetRole || resumeContext.headline || "target job role"} in ${resumeContext.industry || "the user's target industry"}.`,
      `Job stage: ${resumeContext.jobStage}.`,
      `Current resume context: ${resumeContext.summary || "summary not yet provided"}.`,
      `Skills: ${resumeContext.skills || "skills not yet provided"}.`,
      `Achievements: ${resumeContext.achievements || "achievements not yet provided"}.`,
      improvementContext,
      "Rewrite and strengthen the resume with ATS-friendly section structure, measurable impact language, stronger bullet points, recruiter-friendly clarity, and better keyword alignment.",
      "Do not invent false metrics or employers. If metrics are missing, suggest how to frame impact more effectively without making up facts.",
    ].join(" ");
  }

  private buildFileName(model: ResumeBuilderModel, ext: "pdf" | "docx"): string {
    const base = (model.fullName || "smartutilitiesai-resume")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    return `${base || "smartutilitiesai-resume"}.${ext}`;
  }

  private buildResumePlainText(model: ResumeBuilderModel = this.resume): string {
    return [
      model.fullName,
      model.headline,
      model.email,
      model.phone,
      model.location,
      model.linkedin,
      model.portfolio,
      model.targetRole,
      model.industry,
      "Summary",
      model.summary,
      "Skills",
      model.skills,
      "Achievements",
      model.achievements,
      "Certifications",
      model.certifications,
      "Experience",
      ...model.experience.flatMap((item) => [item.role, item.company, item.location, item.start, item.end, item.bullets]),
      "Projects",
      ...model.projects.flatMap((item) => [item.name, item.subtitle, item.bullets]),
      "Education",
      ...model.education.flatMap((item) => [item.degree, item.institution, item.year, item.notes]),
    ]
      .filter(Boolean)
      .join("\n");
  }

  private async ensurePreviewReady(scope: ExportScope): Promise<HTMLElement | null> {
    if (scope === "modal") {
      if (this.templateModalView() !== "preview") {
        this.templateModalView.set("preview");
      }
    } else if (this.selectedView() !== "preview") {
      this.selectedView.set("preview");
    }

    await this.waitForPreviewRender();
    return scope === "modal"
      ? this.modalResumePreviewRef?.nativeElement ?? null
      : this.resumePreviewRef?.nativeElement ?? null;
  }

  private async waitForPreviewRender(): Promise<void> {
    if (typeof window === "undefined") {
      return;
    }

    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));

    if (typeof window.requestAnimationFrame !== "function") {
      return;
    }

    await new Promise<void>((resolve) => {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => resolve());
      });
    });
  }

  private buildDocParagraphs(model: ResumeBuilderModel): Paragraph[] {
    const children: Paragraph[] = [];
    const heading = (text: string) =>
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 220, after: 100 },
        children: [new TextRun({ text, bold: true })],
      });

    children.push(
      new Paragraph({
        heading: HeadingLevel.TITLE,
        children: [new TextRun({ text: model.fullName || "Resume", bold: true })],
      })
    );

    const contactLine = [
      model.headline,
      model.email,
      model.phone,
      model.location,
      model.linkedin,
      model.portfolio,
    ]
      .filter(Boolean)
      .join(" • ");

    if (contactLine) {
      children.push(new Paragraph({ children: [new TextRun(contactLine)] }));
    }

    if (model.summary) {
      children.push(heading("Professional Summary"));
      children.push(new Paragraph(model.summary));
    }

    if (model.skills) {
      children.push(heading("Core Skills"));
      children.push(new Paragraph(model.skills));
    }

    if (model.experience.some((item) => this.hasValue(item.role) || this.hasValue(item.company))) {
      children.push(heading("Experience"));
      for (const item of model.experience) {
        const topLine = [item.role, item.company].filter(Boolean).join(" — ");
        const metaLine = [item.location, item.start, item.end].filter(Boolean).join(" • ");
        if (topLine) children.push(new Paragraph({ children: [new TextRun({ text: topLine, bold: true })] }));
        if (metaLine) children.push(new Paragraph(metaLine));
        for (const bullet of this.splitBullets(item.bullets)) {
          children.push(new Paragraph({ text: bullet, bullet: { level: 0 } }));
        }
      }
    }

    if (model.projects.some((item) => this.hasValue(item.name))) {
      children.push(heading("Projects"));
      for (const item of model.projects) {
        if (item.name) {
          children.push(
            new Paragraph({
              children: [new TextRun({ text: [item.name, item.subtitle].filter(Boolean).join(" — "), bold: true })],
            })
          );
        }
        for (const bullet of this.splitBullets(item.bullets)) {
          children.push(new Paragraph({ text: bullet, bullet: { level: 0 } }));
        }
      }
    }

    if (model.education.some((item) => this.hasValue(item.degree) || this.hasValue(item.institution))) {
      children.push(heading("Education"));
      for (const item of model.education) {
        const line = [item.degree, item.institution, item.year].filter(Boolean).join(" — ");
        if (line) children.push(new Paragraph(line));
        if (item.notes) children.push(new Paragraph(item.notes));
      }
    }

    if (model.achievements) {
      children.push(heading("Achievements"));
      for (const bullet of this.splitBullets(model.achievements)) {
        children.push(new Paragraph({ text: bullet, bullet: { level: 0 } }));
      }
    }

    if (model.certifications) {
      children.push(heading("Certifications"));
      for (const bullet of this.splitBullets(model.certifications)) {
        children.push(new Paragraph({ text: bullet, bullet: { level: 0 } }));
      }
    }

    return children;
  }

  private metricDensity(): number {
    const text = [
      this.resume.summary,
      this.resume.achievements,
      ...this.resume.experience.map((item) => item.bullets),
      ...this.resume.projects.map((item) => item.bullets),
    ]
      .join(" ")
      .trim();

    return (text.match(/\b\d+(\.\d+)?%|\b\d+[kKmM]?\b/g) || []).length;
  }

  private hasMeaningfulExperience(): boolean {
    return this.resume.experience.some(
      (item) =>
        this.hasValue(item.role) ||
        this.hasValue(item.company) ||
        this.splitBullets(item.bullets).length > 0
    );
  }

  private hasMeaningfulEducation(): boolean {
    return this.resume.education.some(
      (item) => this.hasValue(item.degree) || this.hasValue(item.institution)
    );
  }

  splitBullets(value: string): string[] {
    return (value || "")
      .split(/\n+/)
      .map((item) => item.replace(/^[•●▪■\-]+\s*/, "").trim())
      .filter(Boolean);
  }

  private hasValue(value: string): boolean {
    return (value || "").trim().length > 0;
  }

  private inferTrackFromText(text: string): NicheTrack {
    const lower = (text || "").toLowerCase();
    let bestTrack = this.nicheTracks[0];
    let bestScore = -1;

    for (const track of this.nicheTracks) {
      const score = track.keywords.reduce(
        (sum, keyword) => sum + (lower.includes(keyword.toLowerCase()) ? 1 : 0),
        0
      );
      if (score > bestScore) {
        bestTrack = track;
        bestScore = score;
      }
    }

    return bestTrack;
  }

  private collectFocusKeywords(track: NicheTrack, normalizedText: string, resumeContext: ResumeBuilderModel): string[] {
    const roleTerms = this.extractTopKeywords(resumeContext.targetRole, []);
    const industryTerms = this.extractTopKeywords(resumeContext.industry, []);
    const draftTerms = this.extractTopKeywords(normalizedText, ["experience", "summary", "education"]);
    return Array.from(new Set([...track.keywords, ...roleTerms, ...industryTerms, ...draftTerms.slice(0, 4)])).slice(0, 10);
  }

  private buildTemplateResume(id: ResumeTemplateId): ResumeBuilderModel {
    const base = this.getTemplateSeed();
    switch (id) {
      case "executive-slate":
        return {
          ...base,
          fullName: "Daniel Ariff Rahman",
          headline: "Regional Operations Leader scaling delivery, process excellence, and cross-functional execution",
          targetRole: "Head of Operations",
          industry: "Operations / Logistics / Regional Delivery",
          summary:
            "Operations leader with a track record of improving service reliability, regional execution, reporting discipline, and stakeholder alignment across fast-moving teams.",
          skills: "Operations strategy, delivery excellence, KPI reporting, stakeholder management, process improvement, budgeting, vendor management",
        };
      case "career-focus":
        return {
          ...base,
          fullName: "Meera Devi",
          headline: "Career returner repositioning project coordination and client service strengths for operations roles",
          targetRole: "Operations Coordinator",
          industry: "Operations / Administration",
          summary:
            "Organized professional returning to the workforce with prior experience in coordination, reporting, vendor follow-up, and client-facing execution. Strong at structure, accountability, and keeping moving parts aligned.",
          skills: "Coordination, reporting, Excel, documentation, scheduling, stakeholder communication, process support",
        };
      case "bold-sidebar":
        return {
          ...base,
          fullName: "Sara Lim",
          headline: "Brand and growth designer creating high-conversion campaigns and polished digital experiences",
          targetRole: "Marketing Designer",
          industry: "Marketing / Brand / Creative",
          summary:
            "Creative designer blending campaign visuals, brand systems, and digital execution to improve engagement, clarity, and conversion across marketing touchpoints.",
          skills: "Brand design, Figma, campaign design, creative direction, landing pages, performance creatives, visual storytelling",
        };
      case "minimal-mono":
        return {
          ...base,
          fullName: "Nur Aiman",
          headline: "Finance and admin professional focused on reporting accuracy and structured documentation",
          targetRole: "Accounts Executive",
          industry: "Finance / Administration",
          summary:
            "Detail-focused finance professional supporting reconciliations, document control, reporting, invoice processing, and accurate day-to-day records.",
          skills: "Excel, reconciliation, reporting, invoicing, documentation, data entry, records management",
        };
      case "impact-grid":
        return {
          ...base,
          fullName: "Farah Nadia",
          headline: "Sales and client growth specialist driving revenue, retention, and account expansion",
          targetRole: "Business Development Executive",
          industry: "Sales / Growth",
          summary:
            "Client-focused growth professional experienced in pipeline building, proposal follow-up, conversion improvement, and ongoing account support.",
          skills: "Sales pipeline, CRM, prospecting, negotiation, retention, account growth, reporting",
        };
      default:
        return base;
    }
  }

  private getTemplateSeed(): ResumeBuilderModel {
    return this.cloneResume({
      fullName: "Alicia Tan",
      headline: "Product-minded Frontend Engineer improving speed, usability, and customer-facing workflows",
      email: "alicia.tan@email.com",
      phone: "+60 12-345 6789",
      location: "Kuala Lumpur, Malaysia",
      linkedin: "linkedin.com/in/aliciatan",
      portfolio: "aliciatan.dev",
      jobStage: "3–7 years",
      targetRole: "Frontend Engineer",
      industry: "Technology / SaaS",
      summary:
        "Frontend engineer with experience building Angular dashboards, admin portals, and customer workflows for SaaS products. Known for improving performance, simplifying user journeys, and partnering closely with product, design, and QA teams to ship reliable releases.",
      skills:
        "Angular, TypeScript, JavaScript, RxJS, REST APIs, design systems, performance optimization, testing, Git, SQL",
      achievements:
        "Improved dashboard load time by 38%.\nReduced support tickets by redesigning onboarding forms.\nShipped reusable component library used across multiple product modules.",
      certifications: "Google UX Design Certificate",
      projects: [
        {
          name: "Customer Onboarding Redesign",
          subtitle: "Angular product workflow refresh",
          bullets:
            "Reworked complex onboarding screens into a faster guided flow, improving completion and reducing support dependency.",
        },
      ],
      experience: [
        {
          role: "Frontend Engineer",
          company: "Nimbus SaaS",
          location: "Kuala Lumpur",
          start: "2022",
          end: "Present",
          bullets:
            "Built Angular dashboards and internal tools for customer operations.\nImproved performance and API rendering workflows across key account pages.\nWorked with product, design, and QA to ship multi-release improvements with measurable user impact.",
        },
        {
          role: "UI Developer",
          company: "BrightStack Digital",
          location: "Remote",
          start: "2020",
          end: "2022",
          bullets:
            "Created responsive interfaces for client platforms.\nSupported reusable UI components and front-end delivery coordination.\nImproved clarity of forms, layouts, and customer-facing web modules.",
        },
      ],
      education: [
        {
          degree: "Bachelor of Computer Science",
          institution: "University of Malaya",
          year: "2020",
          notes: "Focused on software engineering and web development.",
        },
      ],
    });
  }

  private cloneResume(model: ResumeBuilderModel): ResumeBuilderModel {
    return JSON.parse(JSON.stringify(model)) as ResumeBuilderModel;
  }

  private getDefaultResume(): ResumeBuilderModel {
    return {
      fullName: "",
      headline: "",
      email: "",
      phone: "",
      location: "",
      linkedin: "",
      portfolio: "",
      jobStage: "Fresher",
      targetRole: "",
      industry: "",
      summary: "",
      skills: "",
      achievements: "",
      certifications: "",
      projects: [{ name: "", subtitle: "", bullets: "" }],
      experience: [{ role: "", company: "", location: "", start: "", end: "", bullets: "" }],
      education: [{ degree: "", institution: "", year: "", notes: "" }],
    };
  }

  private persistLocalDraftIfNeeded(force = false): void {
    if (typeof localStorage === "undefined") return;
    const snapshot = JSON.stringify({
      selectedTemplate: this.selectedTemplate(),
      previewTemplate: this.previewTemplate(),
      resume: this.resume,
      selectedView: this.selectedView(),
      analysis: this.analysis(),
    });

    if (!force && snapshot === this.lastPersistedSnapshot) return;
    this.lastPersistedSnapshot = snapshot;
    try {
      localStorage.setItem(this.resumeStorageKey, snapshot);
    } catch {
      // ignore storage write failure
    }
  }

  private restoreLocalDraft(): void {
    if (typeof localStorage === "undefined") return;
    try {
      const raw = localStorage.getItem(this.resumeStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        selectedTemplate?: ResumeTemplateId;
        previewTemplate?: ResumeTemplateId;
        resume?: ResumeBuilderModel;
        selectedView?: BuilderView;
        analysis?: ResumeAnalysis | null;
      };
      if (parsed.resume) this.resume = parsed.resume;
      if (parsed.selectedTemplate) this.selectedTemplate.set(parsed.selectedTemplate);
      if (parsed.previewTemplate) this.previewTemplate.set(parsed.previewTemplate);
      else if (parsed.selectedTemplate) this.previewTemplate.set(parsed.selectedTemplate);
      if (parsed.selectedView) this.selectedView.set(parsed.selectedView);
      if (parsed.analysis) this.analysis.set(parsed.analysis);
      this.lastPersistedSnapshot = JSON.stringify({
        selectedTemplate: this.selectedTemplate(),
        previewTemplate: this.previewTemplate(),
        resume: this.resume,
        selectedView: this.selectedView(),
        analysis: this.analysis(),
      });
    } catch {
      this.lastPersistedSnapshot = "";
    }
  }
}
