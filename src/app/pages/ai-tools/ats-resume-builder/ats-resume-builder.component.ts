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

  selectedTemplate = signal<ResumeTemplateId>("ats-clean");
  selectedView = signal<BuilderView>("builder");
  templateModalOpen = signal(false);
  previewTemplate = signal<ResumeTemplateId>("ats-clean");
  exportBusy = signal(false);
  copyState = signal<"none" | "copied">("none");
  uploadState = signal<"idle" | "reading" | "ready" | "error">("idle");
  uploadError = signal("");

  resume: ResumeBuilderModel = this.getDefaultResume();
  analysis = signal<ResumeAnalysis | null>(null);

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

  readonly analysisInsights = computed(() => this.analysis());

  openTemplatePreview(id: ResumeTemplateId): void {
    this.previewTemplate.set(id);
    this.templateModalOpen.set(true);
  }

  applyTemplate(id: ResumeTemplateId): void {
    this.selectedTemplate.set(id);
    this.previewTemplate.set(id);
    this.selectedView.set("preview");
    this.templateModalOpen.set(false);
    this.persistLocalDraftIfNeeded(true);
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
    this.selectedView.set("preview");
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

  async copySummaryPrompt(): Promise<void> {
    const prompt = this.buildImprovementPrompt();
    if (!prompt || typeof navigator === "undefined" || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(prompt);
      this.copyState.set("copied");
      window.setTimeout(() => this.copyState.set("none"), 1800);
    } catch {
      this.copyState.set("none");
    }
  }

  async exportPdf(): Promise<void> {
    const element = this.resumePreviewRef?.nativeElement;
    if (!element) return;
    this.exportBusy.set(true);
    try {
      const html2pdf = (await import("html2pdf.js")).default;
      await html2pdf()
        .set({
          margin: [10, 10, 10, 10],
          filename: this.buildFileName("pdf"),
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

  async exportWord(): Promise<void> {
    this.exportBusy.set(true);
    try {
      const doc = new Document({
        sections: [
          {
            properties: {},
            children: this.buildDocParagraphs(),
          },
        ],
      });

      const blob = await Packer.toBlob(doc);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = this.buildFileName("docx");
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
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
      const analysis = this.analyzeResumeText(file.name, text);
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

  private analyzeResumeText(fileName: string, text: string): ResumeAnalysis {
    const normalized = text.replace(/\s+/g, " ").trim();
    const lower = normalized.toLowerCase();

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

    if (emailFound && phoneFound) strengths.push("Contact information appears to be present.");
    else issues.push("Contact details may be incomplete or harder for recruiters to spot.");

    if (metricMatches.length >= 3) strengths.push("Resume already includes measurable impact language.");
    else suggestions.push("Add more metrics, scale, or outcome signals to strengthen ATS and recruiter impact.");

    if (bulletCount >= 4) strengths.push("Bullet-based structure should be easier to scan.");
    else suggestions.push("Use clearer bullet points for achievements and responsibilities.");

    if (missingSections.length) {
      issues.push(`Key sections missing or unclear: ${missingSections.join(", ")}.`);
      suggestions.push("Add clear section headers so ATS and recruiters can scan the document faster.");
    } else {
      strengths.push("Core resume sections appear to be present.");
    }

    if (!/led|improved|reduced|built|managed|delivered|launched|optimized|coordinated/i.test(lower)) {
      suggestions.push("Use stronger action verbs such as improved, led, built, optimized, delivered, or launched.");
    }

    if (normalized.length < 500) {
      issues.push("Resume content looks short and may need stronger depth or role context.");
      suggestions.push("Expand summary, role scope, tools, and results for a fuller recruiter-ready story.");
    }

    const keywordHighlights = Array.from(
      new Set(
        [
          ...this.extractTopKeywords(normalized, ["skills", "experience", "education", "summary"]),
          ...this.extractTopKeywords(this.resume.targetRole, []),
          ...this.extractTopKeywords(this.resume.industry, []),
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
          Math.min(bulletCount * 2, 12) -
          missingSections.length * 6
      )
    );

    return {
      fileName,
      extractedText: normalized,
      score,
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

  buildImprovementPrompt(): string {
    const analysis = this.analysis();
    const improvementContext = analysis
      ? [
          `Current ATS score estimate: ${analysis.score}/100.`,
          analysis.missingSections.length
            ? `Missing or weak sections: ${analysis.missingSections.join(", ")}.`
            : "Core sections appear to be present.",
          analysis.suggestions.length
            ? `Suggested improvements: ${analysis.suggestions.join(" ")}`
            : "",
        ]
          .filter(Boolean)
          .join(" ")
      : "No uploaded resume analysis is available yet.";

    return [
      "Act as an expert resume writer, recruiter, and ATS optimization specialist.",
      `Help improve a resume for a ${this.resume.targetRole || this.resume.headline || "target job role"} in ${this.resume.industry || "the user's target industry"}.`,
      `Job stage: ${this.resume.jobStage}.`,
      `Current resume context: ${this.resume.summary || "summary not yet provided"}.`,
      `Skills: ${this.resume.skills || "skills not yet provided"}.`,
      `Achievements: ${this.resume.achievements || "achievements not yet provided"}.`,
      improvementContext,
      "Rewrite and strengthen the resume with ATS-friendly section structure, measurable impact language, stronger bullet points, recruiter-friendly clarity, and better keyword alignment.",
      "Do not invent false metrics or employers. If metrics are missing, suggest how to frame impact more effectively without making up facts.",
    ].join(" ");
  }

  private buildFileName(ext: "pdf" | "docx"): string {
    const base = (this.resume.fullName || "smartutilitiesai-resume")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    return `${base || "smartutilitiesai-resume"}.${ext}`;
  }

  private buildDocParagraphs(): Paragraph[] {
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
        children: [new TextRun({ text: this.resume.fullName || "Resume", bold: true })],
      })
    );

    const contactLine = [
      this.resume.headline,
      this.resume.email,
      this.resume.phone,
      this.resume.location,
      this.resume.linkedin,
      this.resume.portfolio,
    ]
      .filter(Boolean)
      .join(" • ");

    if (contactLine) {
      children.push(new Paragraph({ children: [new TextRun(contactLine)] }));
    }

    if (this.resume.summary) {
      children.push(heading("Professional Summary"));
      children.push(new Paragraph(this.resume.summary));
    }

    if (this.resume.skills) {
      children.push(heading("Core Skills"));
      children.push(new Paragraph(this.resume.skills));
    }

    if (this.resume.experience.some((item) => this.hasValue(item.role) || this.hasValue(item.company))) {
      children.push(heading("Experience"));
      for (const item of this.resume.experience) {
        const topLine = [item.role, item.company].filter(Boolean).join(" — ");
        const metaLine = [item.location, item.start, item.end].filter(Boolean).join(" • ");
        if (topLine) children.push(new Paragraph({ children: [new TextRun({ text: topLine, bold: true })] }));
        if (metaLine) children.push(new Paragraph(metaLine));
        for (const bullet of this.splitBullets(item.bullets)) {
          children.push(new Paragraph({ text: bullet, bullet: { level: 0 } }));
        }
      }
    }

    if (this.resume.projects.some((item) => this.hasValue(item.name))) {
      children.push(heading("Projects"));
      for (const item of this.resume.projects) {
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

    if (this.resume.education.some((item) => this.hasValue(item.degree) || this.hasValue(item.institution))) {
      children.push(heading("Education"));
      for (const item of this.resume.education) {
        const line = [item.degree, item.institution, item.year].filter(Boolean).join(" — ");
        if (line) children.push(new Paragraph(line));
        if (item.notes) children.push(new Paragraph(item.notes));
      }
    }

    if (this.resume.achievements) {
      children.push(heading("Achievements"));
      for (const bullet of this.splitBullets(this.resume.achievements)) {
        children.push(new Paragraph({ text: bullet, bullet: { level: 0 } }));
      }
    }

    if (this.resume.certifications) {
      children.push(heading("Certifications"));
      for (const bullet of this.splitBullets(this.resume.certifications)) {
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
