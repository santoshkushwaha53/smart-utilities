import { CommonModule } from "@angular/common";
import { Component, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";

type ExperienceLevel =
  | "Student"
  | "Fresher"
  | "1–3 years"
  | "3–7 years"
  | "7–15 years"
  | "Senior / Leadership"
  | "Freelancer / Consultant"
  | "Career returner";

type ToneStyle =
  | "Professional"
  | "ATS-focused"
  | "Confident"
  | "Modern"
  | "Executive"
  | "Concise";

type ResumeOutputType =
  | "Resume prompt"
  | "ATS improvement prompt"
  | "Cover letter prompt"
  | "LinkedIn headline prompt"
  | "LinkedIn About prompt"
  | "Interview prep prompt"
  | "Career switch prompt"
  | "Student/Fresher prompt"
  | "Executive resume prompt";

type PromptQualityMode = "Standard" | "Advanced" | "Expert recruiter style";

interface ResumePromptForm {
  experienceLevel: ExperienceLevel;
  profession: string;
  industry: string;
  country: string;
  targetJobTitle: string;
  skills: string;
  achievements: string;
  currentResumeText: string;
  jobDescription: string;
  tone: ToneStyle;
  outputType: ResumeOutputType;
}

interface ProfessionPreset {
  id: string;
  label: string;
  icon: string;
  profession: string;
  industry: string;
  targetJobTitle: string;
  experienceLevel?: ExperienceLevel;
  skills?: string;
  tone?: ToneStyle;
  promptHint: string;
}

interface OutputDefinition {
  id: ResumeOutputType;
  label: string;
  shortLabel: string;
  persona: string;
  description: string;
  bestFor: string[];
  whatItDoes: string[];
  tips: string[];
}

interface QualityModeDefinition {
  id: PromptQualityMode;
  label: string;
  helper: string;
}

interface FaqItem {
  question: string;
  answer: string;
}

interface RelatedToolLink {
  label: string;
  desc: string;
  route: string;
}

interface ChecklistItem {
  label: string;
  done: boolean;
}

@Component({
  selector: "app-resume-prompt-generator",
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./resume-prompt-generator.component.html",
  styleUrls: ["./resume-prompt-generator.component.scss"],
})
export class ResumePromptGeneratorComponent {
  readonly h1 = "AI Resume Prompt Generator";
  readonly introCopy =
    "Build sharper prompts for resumes, ATS optimization, cover letters, LinkedIn updates, and interview preparation without leaving your browser.";

  readonly trustChips = [
    "Privacy-first",
    "No sign-up needed",
    "Works on mobile",
    "ATS-focused",
  ];

  readonly experienceLevels: ExperienceLevel[] = [
    "Student",
    "Fresher",
    "1–3 years",
    "3–7 years",
    "7–15 years",
    "Senior / Leadership",
    "Freelancer / Consultant",
    "Career returner",
  ];

  readonly tones: ToneStyle[] = [
    "Professional",
    "ATS-focused",
    "Confident",
    "Modern",
    "Executive",
    "Concise",
  ];

  readonly qualityModes: QualityModeDefinition[] = [
    {
      id: "Standard",
      label: "Standard",
      helper: "Fast, practical, and clean for most users.",
    },
    {
      id: "Advanced",
      label: "Advanced",
      helper: "Adds stronger structure, recruiter logic, and keyword strategy.",
    },
    {
      id: "Expert recruiter style",
      label: "Expert recruiter style",
      helper: "Most detailed mode with sharper ATS and recruiter-facing guidance.",
    },
  ];

  readonly outputDefinitions: OutputDefinition[] = [
    {
      id: "Resume prompt",
      label: "Resume rewrite",
      shortLabel: "Resume",
      persona: "expert resume writer and recruiter",
      description: "Rewrite and strengthen a resume for real applications.",
      bestFor: [
        "Resume refresh before applying",
        "Sharper bullets and measurable impact",
        "Cleaner structure for recruiters",
      ],
      whatItDoes: [
        "Turns rough resume text into a more polished recruiter-friendly prompt.",
        "Pushes the AI to improve clarity, metrics, keywords, and readability.",
        "Keeps the output practical even if only a few details are filled.",
      ],
      tips: [
        "Paste your current resume if you have one for the strongest rewrite prompt.",
        "Add achievements or business results if you want stronger bullet suggestions.",
        "Use a job description when possible for better targeting.",
      ],
    },
    {
      id: "ATS improvement prompt",
      label: "ATS optimization",
      shortLabel: "ATS",
      persona: "ATS optimization specialist and recruiter",
      description: "Improve keyword alignment and recruiter scanability.",
      bestFor: [
        "Improving ATS match rate",
        "Tailoring resume keywords to a job post",
        "Making bullet points easier to scan",
      ],
      whatItDoes: [
        "Pushes the AI to align wording with ATS and recruiter expectations.",
        "Highlights keyword gaps, structure improvements, and missing impact language.",
        "Works even if the resume is still incomplete.",
      ],
      tips: [
        "Paste the target job description for better keyword matching.",
        "List your top tools, systems, and domain skills in the skills field.",
        "If you do not know the metrics, ask the AI to suggest metric placeholders, not fake data.",
      ],
    },
    {
      id: "Cover letter prompt",
      label: "Cover letter",
      shortLabel: "Cover letter",
      persona: "career copywriter and hiring manager",
      description: "Generate stronger cover letter instructions for targeted applications.",
      bestFor: [
        "Quick job application cover letters",
        "Role-specific motivation and alignment",
        "Turning resume points into a readable letter",
      ],
      whatItDoes: [
        "Builds a prompt for a role-specific cover letter with better structure and tone.",
        "Uses experience, target title, and job description to keep the letter relevant.",
        "Keeps the message recruiter-friendly, concise, and grounded.",
      ],
      tips: [
        "Add the company and role details inside the job description field if available.",
        "Use confident or professional tone for most roles.",
        "Include one or two real achievements for stronger credibility.",
      ],
    },
    {
      id: "LinkedIn headline prompt",
      label: "LinkedIn headline",
      shortLabel: "Headline",
      persona: "LinkedIn branding strategist",
      description: "Create a stronger LinkedIn headline prompt with role and value focus.",
      bestFor: [
        "Profile refresh",
        "Job search visibility",
        "Clearer positioning in search results",
      ],
      whatItDoes: [
        "Generates prompt instructions for LinkedIn headlines that are concise and search-friendly.",
        "Improves clarity around profession, keywords, and niche strength.",
        "Helps users stand out without sounding overly generic.",
      ],
      tips: [
        "Keep profession and target job title filled for better headline quality.",
        "Mention a niche skill or measurable strength when possible.",
        "Use concise or confident tone for a stronger headline direction.",
      ],
    },
    {
      id: "LinkedIn About prompt",
      label: "LinkedIn About",
      shortLabel: "About",
      persona: "LinkedIn profile writer and recruiter",
      description: "Generate a stronger About section prompt for LinkedIn.",
      bestFor: [
        "Profile summary rewrite",
        "Career storytelling with recruiter-friendly language",
        "Showing strengths, direction, and credibility",
      ],
      whatItDoes: [
        "Builds a prompt for a cleaner, stronger, more readable LinkedIn About section.",
        "Uses tone and career context to shape how the summary should feel.",
        "Can work with or without current resume text.",
      ],
      tips: [
        "Add achievements and target role for a better career story.",
        "Modern or professional tone usually works well here.",
        "Use this together with the headline prompt for better consistency.",
      ],
    },
    {
      id: "Interview prep prompt",
      label: "Interview prep",
      shortLabel: "Interview",
      persona: "interview coach and hiring manager",
      description: "Create practical interview prep prompts based on role and experience.",
      bestFor: [
        "Role-specific interview preparation",
        "Behavioral and technical answer framing",
        "Preparing from a resume and job description together",
      ],
      whatItDoes: [
        "Creates an AI prompt for likely questions, answer framing, and talking points.",
        "Uses the job title, job description, and experience level to keep prep relevant.",
        "Can help users turn resume bullets into interview stories.",
      ],
      tips: [
        "Paste the job description for the most useful prep prompt.",
        "Add achievements to get stronger STAR-style talking points.",
        "Use expert recruiter style for more targeted preparation.",
      ],
    },
    {
      id: "Career switch prompt",
      label: "Career switch",
      shortLabel: "Career switch",
      persona: "career transition strategist and recruiter",
      description: "Position transferable skills for a new job path.",
      bestFor: [
        "Moving to a different industry or role",
        "Reframing transferable skills",
        "Reducing generic career-change wording",
      ],
      whatItDoes: [
        "Guides the AI to reposition past experience toward a new target role.",
        "Focuses on transferable skills, business impact, and relevance.",
        "Helps users avoid vague career-change language.",
      ],
      tips: [
        "Use target job title and skills together for better direction.",
        "Add achievements from older roles that show transferable value.",
        "If resume text is available, paste it for better reframing.",
      ],
    },
    {
      id: "Student/Fresher prompt",
      label: "Student / fresher",
      shortLabel: "Student",
      persona: "campus recruiter and entry-level resume writer",
      description: "Build job-ready prompts for students and early-career applicants.",
      bestFor: [
        "Students with limited experience",
        "Freshers building first resume versions",
        "Internship and graduate role applications",
      ],
      whatItDoes: [
        "Guides the AI to highlight projects, coursework, internships, and skills clearly.",
        "Creates structure without requiring long experience history.",
        "Keeps the resume tone practical and job-ready.",
      ],
      tips: [
        "Use projects, coursework, tools, or certifications in the skills field.",
        "Add achievements from internships, academic work, volunteering, or leadership.",
        "Professional or ATS-focused tone works well for student resumes.",
      ],
    },
    {
      id: "Executive resume prompt",
      label: "Executive resume",
      shortLabel: "Executive",
      persona: "executive recruiter and leadership resume strategist",
      description: "Create sharper prompts for senior and leadership resumes.",
      bestFor: [
        "VP, director, head, and CXO-level resume updates",
        "Board-facing or leadership profile positioning",
        "Sharper executive summaries and impact framing",
      ],
      whatItDoes: [
        "Pushes the AI toward strategic impact, scale, leadership scope, and business outcomes.",
        "Emphasizes transformation, revenue, cost, growth, and stakeholder leadership where relevant.",
        "Keeps the tone premium and recruiter-friendly.",
      ],
      tips: [
        "List team size, business scope, or strategic outcomes when possible.",
        "Executive tone works best for leadership profiles.",
        "Use job description or target role to sharpen positioning.",
      ],
    },
  ];

  readonly professionPresets: ProfessionPreset[] = [
    {
      id: "software-engineer",
      label: "Software Engineer",
      icon: "💻",
      profession: "Software Engineer",
      industry: "Technology / SaaS",
      targetJobTitle: "Software Engineer",
      experienceLevel: "1–3 years",
      skills: "JavaScript, TypeScript, Angular, React, APIs, SQL, Git, problem solving",
      tone: "ATS-focused",
      promptHint: "Highlight shipped features, system impact, scale, and measurable engineering outcomes.",
    },
    {
      id: "teacher",
      label: "Teacher",
      icon: "📚",
      profession: "Teacher",
      industry: "Education",
      targetJobTitle: "Teacher",
      skills: "Lesson planning, classroom management, communication, curriculum delivery, student engagement",
      tone: "Professional",
      promptHint: "Emphasize student outcomes, engagement, class results, and curriculum impact.",
    },
    {
      id: "accountant",
      label: "Accountant",
      icon: "📊",
      profession: "Accountant",
      industry: "Finance",
      targetJobTitle: "Accountant",
      skills: "Bookkeeping, reconciliation, accounts payable, accounts receivable, Excel, audit support",
      tone: "ATS-focused",
      promptHint: "Use accuracy, controls, compliance, and reporting language with quantifiable savings or volume.",
    },
    {
      id: "nurse",
      label: "Nurse",
      icon: "🩺",
      profession: "Nurse",
      industry: "Healthcare",
      targetJobTitle: "Registered Nurse",
      skills: "Patient care, triage, clinical documentation, medication administration, teamwork",
      tone: "Professional",
      promptHint: "Highlight patient care quality, safety, documentation, and multidisciplinary coordination.",
    },
    {
      id: "sales-executive",
      label: "Sales Executive",
      icon: "📈",
      profession: "Sales Executive",
      industry: "Sales / Business Development",
      targetJobTitle: "Sales Executive",
      skills: "Lead generation, client management, negotiations, CRM, pipeline management, closing deals",
      tone: "Confident",
      promptHint: "Focus on revenue, targets, win rates, retention, territory growth, and pipeline impact.",
    },
    {
      id: "hr",
      label: "HR",
      icon: "🧭",
      profession: "HR Specialist",
      industry: "Human Resources",
      targetJobTitle: "HR Executive",
      skills: "Recruitment, employee relations, onboarding, policy support, HR operations",
      tone: "Professional",
      promptHint: "Show hiring volume, process improvement, employee support, and compliance accuracy.",
    },
    {
      id: "designer",
      label: "Designer",
      icon: "🎨",
      profession: "Designer",
      industry: "Design / Product / Marketing",
      targetJobTitle: "UI/UX Designer",
      skills: "Figma, design systems, wireframes, user research, prototyping, visual communication",
      tone: "Modern",
      promptHint: "Highlight portfolio outcomes, conversion improvements, usability gains, and collaboration.",
    },
    {
      id: "data-analyst",
      label: "Data Analyst",
      icon: "📉",
      profession: "Data Analyst",
      industry: "Analytics / Business Intelligence",
      targetJobTitle: "Data Analyst",
      skills: "SQL, Excel, dashboards, Power BI, Tableau, reporting, data cleaning",
      tone: "ATS-focused",
      promptHint: "Focus on insights, reporting accuracy, automation, and decision support outcomes.",
    },
    {
      id: "marketing",
      label: "Marketing Executive",
      icon: "📣",
      profession: "Marketing Executive",
      industry: "Marketing",
      targetJobTitle: "Marketing Executive",
      skills: "Campaign management, social media, content planning, analytics, SEO, lead generation",
      tone: "Modern",
      promptHint: "Use campaign growth, engagement, lead numbers, and conversion language.",
    },
    {
      id: "customer-support",
      label: "Customer Support",
      icon: "🎧",
      profession: "Customer Support Specialist",
      industry: "Customer Operations",
      targetJobTitle: "Customer Support Executive",
      skills: "Ticket handling, customer communication, troubleshooting, CRM, SLA management",
      tone: "Professional",
      promptHint: "Highlight response quality, CSAT, resolution speed, and process improvements.",
    },
    {
      id: "project-manager",
      label: "Project Manager",
      icon: "🗂️",
      profession: "Project Manager",
      industry: "Operations / Delivery",
      targetJobTitle: "Project Manager",
      skills: "Project planning, stakeholder management, delivery, budgeting, risk management, reporting",
      tone: "Confident",
      promptHint: "Focus on delivery, timelines, budgets, stakeholder alignment, and business outcomes.",
    },
    {
      id: "business-analyst",
      label: "Business Analyst",
      icon: "📌",
      profession: "Business Analyst",
      industry: "Business / Technology",
      targetJobTitle: "Business Analyst",
      skills: "Requirements gathering, process mapping, stakeholder workshops, documentation, analysis",
      tone: "ATS-focused",
      promptHint: "Highlight process improvements, requirement clarity, and collaboration with delivery teams.",
    },
    {
      id: "freelancer",
      label: "Freelancer",
      icon: "🧰",
      profession: "Freelancer / Consultant",
      industry: "Independent / Consulting",
      targetJobTitle: "Freelancer / Consultant",
      experienceLevel: "Freelancer / Consultant",
      skills: "Client delivery, proposals, project ownership, communication, multi-project handling",
      tone: "Confident",
      promptHint: "Position client outcomes, repeat work, delivery ownership, and cross-functional skills.",
    },
    {
      id: "student",
      label: "Student",
      icon: "🎓",
      profession: "Student",
      industry: "Education / Early Career",
      targetJobTitle: "Intern / Graduate Trainee",
      experienceLevel: "Student",
      skills: "Projects, coursework, presentations, teamwork, research, communication",
      tone: "Professional",
      promptHint: "Highlight projects, internships, tools, coursework, and early-career readiness.",
    },
    {
      id: "government",
      label: "Government Job Applicant",
      icon: "🏛️",
      profession: "Government Job Applicant",
      industry: "Public Sector",
      targetJobTitle: "Government Officer / Administrative Role",
      skills: "Administration, records, public service, process discipline, communication",
      tone: "Concise",
      promptHint: "Keep language clear, formal, credible, and aligned to public-sector expectations.",
    },
    {
      id: "delivery-operations",
      label: "Delivery / Operations",
      icon: "🚚",
      profession: "Operations Executive",
      industry: "Logistics / Operations",
      targetJobTitle: "Operations Executive",
      skills: "Coordination, dispatch, routing, process monitoring, reporting, vendor support",
      tone: "ATS-focused",
      promptHint: "Show service levels, coordination, volume handling, and process discipline.",
    },
    {
      id: "admin",
      label: "Admin / Office Assistant",
      icon: "🗃️",
      profession: "Administrative Assistant",
      industry: "Office Administration",
      targetJobTitle: "Office Assistant",
      skills: "Scheduling, documentation, office coordination, communication, MS Office, records management",
      tone: "Professional",
      promptHint: "Focus on coordination, reliability, documentation accuracy, and office support impact.",
    },
  ];

  readonly faqs: FaqItem[] = [
    {
      question: "What is a resume prompt generator?",
      answer:
        "A resume prompt generator helps you create better AI instructions for rewriting, improving, or tailoring a resume. Instead of starting from a blank page, you get a structured prompt that tells ChatGPT, Claude, Gemini, or similar tools exactly how to improve your resume.",
    },
    {
      question: "How do I generate an ATS-friendly resume prompt?",
      answer:
        "Choose the ATS improvement output, add your role, skills, and target job title, and paste the job description if you have it. The tool then builds a prompt focused on keyword alignment, readability, recruiter scanability, and measurable impact.",
    },
    {
      question: "Can students use this resume prompt generator?",
      answer:
        "Yes. The tool supports students and freshers, even when they do not have much work experience yet. It can guide AI toward projects, internships, coursework, leadership, volunteer work, and practical skills instead of forcing a full career history.",
    },
    {
      question: "Can I create cover letter prompts here?",
      answer:
        "Yes. You can switch the output type to cover letter prompt and generate role-aware instructions that use your background, target job title, and job description to shape a stronger letter.",
    },
    {
      question: "Can I generate LinkedIn prompts too?",
      answer:
        "Yes. The page includes LinkedIn headline and LinkedIn About prompt modes, so you can create sharper profile copy alongside your resume prompt.",
    },
    {
      question: "Is my resume data private?",
      answer:
        "In this version, your content stays in your browser. There is no mandatory sign-up and no server-side save flow required for the prompt generator itself.",
    },
    {
      question: "Can I use these prompts with ChatGPT or Claude?",
      answer:
        "Yes. The prompts are written to work well in modern AI assistants such as ChatGPT, Claude, Gemini, and similar tools that respond to structured natural-language instructions.",
    },
    {
      question: "How do I improve a resume for a job description?",
      answer:
        "Paste the job description, choose ATS improvement or resume rewrite, and add your current resume or key achievements if possible. The resulting prompt will push the AI to align keywords, improve structure, and sharpen relevance without inventing false facts.",
    },
  ];

  readonly relatedTools: RelatedToolLink[] = [
    {
      label: "PDF Tools",
      desc: "Clean, merge, convert, and manage resume PDFs quickly.",
      route: "/tools/pdf",
    },
    {
      label: "Office Tools",
      desc: "Use practical document tools for job-ready files and forms.",
      route: "/tools/office-tools",
    },
    {
      label: "Excel Tools",
      desc: "Organize job applications, interview trackers, and career sheets.",
      route: "/tools/excel-tools",
    },
    {
      label: "QR Tools",
      desc: "Create smart QR codes for portfolio, LinkedIn, or digital business cards.",
      route: "/tools/qr",
    },
  ];

  form: ResumePromptForm = this.getDefaultForm();

  selectedQualityMode = signal<PromptQualityMode>("Advanced");
  copiedState = signal<"prompt" | null>(null);
  activeOutputType = signal<ResumeOutputType>("Resume prompt");
  activePresetId = signal<string | null>(null);
  variationIndex = signal(0);

  generatedPrompt = "";
  dirtySinceGenerate = false;

  readonly seoIntro =
    "Use this resume prompt generator to create ATS-aware, recruiter-friendly prompts for resume rewrites, cover letters, LinkedIn summaries, interview prep, and job-specific applications.";

  setField<K extends keyof ResumePromptForm>(key: K, value: ResumePromptForm[K]): void {
    this.form = { ...this.form, [key]: value };
    this.markDirty();
  }

  selectOutputType(type: ResumeOutputType, regenerate = false): void {
    this.form = { ...this.form, outputType: type };
    this.activeOutputType.set(type);
    if (regenerate && this.generatedPrompt) {
      this.generatePrompt();
      return;
    }
    this.markDirty();
  }

  setQualityMode(mode: PromptQualityMode): void {
    this.selectedQualityMode.set(mode);
    if (this.generatedPrompt) {
      this.generatePrompt();
    }
  }

  applyProfessionPreset(preset: ProfessionPreset): void {
    this.activePresetId.set(preset.id);
    this.form = {
      ...this.form,
      profession: preset.profession,
      industry: preset.industry,
      targetJobTitle: preset.targetJobTitle,
      experienceLevel: preset.experienceLevel || this.form.experienceLevel,
      skills: this.mergePresetText(this.form.skills, preset.skills),
      tone: preset.tone || this.form.tone,
    };
    this.markDirty();
  }

  fillExampleInput(): void {
    this.activePresetId.set("software-engineer");
    this.form = {
      experienceLevel: "3–7 years",
      profession: "Software Engineer",
      industry: "Technology / SaaS",
      country: "Malaysia",
      targetJobTitle: "Frontend Engineer",
      skills:
        "Angular, TypeScript, JavaScript, RxJS, REST APIs, performance optimization, testing, UI architecture",
      achievements:
        "Improved dashboard load speed by 38%, shipped reusable component system, reduced support tickets by improving form usability, collaborated with product and QA across multi-release projects",
      currentResumeText:
        "Frontend developer with experience building web applications, dashboards, admin panels, reusable UI components, and API integrations. Worked with Angular, TypeScript, and modern frontend workflows.",
      jobDescription:
        "Looking for a Frontend Engineer to build scalable Angular interfaces, collaborate across product, improve performance, support design systems, and deliver high-quality user experiences in a SaaS environment.",
      tone: "ATS-focused",
      outputType: "Resume prompt",
    };
    this.selectOutputType("Resume prompt");
  }

  triggerHeroPrompt(type: ResumeOutputType): void {
    this.selectOutputType(type);
    this.generatePrompt();
  }

  generatePrompt(): void {
    const type = this.form.outputType;
    const mode = this.selectedQualityMode();
    const definition = this.getOutputDefinition(type);
    this.generatedPrompt = this.composePrompt(definition, mode);
    this.copiedState.set(null);
    this.dirtySinceGenerate = false;
  }

  generateAnotherVariation(): void {
    this.variationIndex.update((value) => value + 1);
    this.generatePrompt();
  }

  resetAll(): void {
    this.form = this.getDefaultForm();
    this.generatedPrompt = "";
    this.dirtySinceGenerate = false;
    this.activePresetId.set(null);
    this.activeOutputType.set(this.form.outputType);
    this.selectedQualityMode.set("Advanced");
    this.variationIndex.set(0);
    this.copiedState.set(null);
  }

  async copyPrompt(): Promise<void> {
    if (!this.generatedPrompt || typeof navigator === "undefined" || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(this.generatedPrompt);
      this.copiedState.set("prompt");
      window.setTimeout(() => this.copiedState.set(null), 1800);
    } catch {
      this.copiedState.set(null);
    }
  }

  promptChecklist(): ChecklistItem[] {
    return [
      { label: "Role or profession added", done: this.hasValue(this.form.profession) },
      { label: "Target job title added", done: this.hasValue(this.form.targetJobTitle) },
      { label: "Skills added", done: this.hasValue(this.form.skills) },
      { label: "Achievements added", done: this.hasValue(this.form.achievements) },
      { label: "Resume text pasted", done: this.hasValue(this.form.currentResumeText) },
      { label: "Job description pasted", done: this.hasValue(this.form.jobDescription) },
    ];
  }

  checklistScore(): number {
    const items = this.promptChecklist();
    const completed = items.filter((item) => item.done).length;
    return Math.round((completed / items.length) * 100);
  }

  promptStrengthLabel(): string {
    const score = this.checklistScore();
    if (score >= 80) return "Strong prompt inputs";
    if (score >= 45) return "Good start";
    return "Add a little more detail";
  }

  currentDefinition(): OutputDefinition {
    return this.getOutputDefinition(this.form.outputType);
  }

  qualityHelper(): string {
    return (
      this.qualityModes.find((mode) => mode.id === this.selectedQualityMode())?.helper ||
      this.qualityModes[0].helper
    );
  }

  hasStarted(): boolean {
    return Boolean(
      this.hasValue(this.form.profession) ||
        this.hasValue(this.form.targetJobTitle) ||
        this.hasValue(this.form.skills) ||
        this.hasValue(this.form.currentResumeText) ||
        this.hasValue(this.form.jobDescription)
    );
  }

  textCount(value: string): number {
    return this.clean(value).length;
  }

  outputTabs(): OutputDefinition[] {
    return this.outputDefinitions;
  }

  bestForItems(): string[] {
    const base = [...this.currentDefinition().bestFor];
    if (this.form.experienceLevel === "Student" || this.form.experienceLevel === "Fresher") {
      base.push("Early-career applications and internship profiles");
    }
    if (this.hasValue(this.form.jobDescription)) {
      base.push("Job-specific tailoring with recruiter language");
    }
    return base;
  }

  whatThisPromptDoesItems(): string[] {
    const base = [...this.currentDefinition().whatItDoes];
    if (!this.hasValue(this.form.currentResumeText)) {
      base.push("Still useful even without a pasted resume because it can guide a structure-first rewrite.");
    }
    return base;
  }

  tipItems(): string[] {
    const base = [...this.currentDefinition().tips];
    if (!this.hasValue(this.form.achievements)) {
      base.push(
        "If you do not have hard numbers yet, ask the AI to suggest where metrics can be added without inventing facts."
      );
    }
    return base;
  }

  private markDirty(): void {
    this.dirtySinceGenerate = Boolean(this.generatedPrompt);
  }

  private getDefaultForm(): ResumePromptForm {
    return {
      experienceLevel: "Fresher",
      profession: "",
      industry: "",
      country: "",
      targetJobTitle: "",
      skills: "",
      achievements: "",
      currentResumeText: "",
      jobDescription: "",
      tone: "ATS-focused",
      outputType: "Resume prompt",
    };
  }

  private getOutputDefinition(type: ResumeOutputType): OutputDefinition {
    return this.outputDefinitions.find((item) => item.id === type) || this.outputDefinitions[0];
  }

  private composePrompt(definition: OutputDefinition, mode: PromptQualityMode): string {
    const contextBlock = this.buildContextBlock();
    const sourceTextBlock = this.buildSourceTextBlock();
    const instructionBlock = this.buildInstructionBlock(definition.id, mode);
    const outputFormatBlock = this.buildOutputFormatBlock(definition.id, mode);
    const guardrails = this.buildGuardrails(mode);
    const variationNote = this.buildVariationNote();

    return [
      `Act as an ${definition.persona}.`,
      `Create a high-quality ${definition.id.toLowerCase()} for real job application use.`,
      this.buildModeDirective(mode),
      variationNote,
      "",
      "User context:",
      contextBlock,
      "",
      "Source material:",
      sourceTextBlock,
      "",
      "Instructions:",
      instructionBlock,
      "",
      "Output requirements:",
      outputFormatBlock,
      "",
      "Guardrails:",
      guardrails,
      "",
      "Use practical, recruiter-friendly language that improves clarity, relevance, measurable impact, ATS alignment, and overall job-readiness.",
    ]
      .filter(Boolean)
      .join("\n");
  }

  private buildContextBlock(): string {
    const lines = [
      `- Experience level: ${this.form.experienceLevel}`,
      `- Profession / current role: ${this.clean(this.form.profession) || "Not provided"}`,
      `- Industry: ${this.clean(this.form.industry) || "Not provided"}`,
      `- Country: ${this.clean(this.form.country) || "Not provided"}`,
      `- Target job title: ${this.clean(this.form.targetJobTitle) || "Not provided"}`,
      `- Tone / style: ${this.form.tone}`,
      `- Key skills: ${this.clean(this.form.skills) || "Not provided"}`,
      `- Achievements / results: ${this.clean(this.form.achievements) || "Not provided"}`,
    ];

    const preset = this.professionPresets.find((item) => item.id === this.activePresetId());
    if (preset) {
      lines.push(`- Profession guidance: ${preset.promptHint}`);
    }

    return lines.join("\n");
  }

  private buildSourceTextBlock(): string {
    const resumeText = this.clean(this.form.currentResumeText)
      ? this.form.currentResumeText.trim()
      : "No current resume text provided. Build a strong structure-first approach and tell the AI how to improve the resume from the supplied role, skills, and experience level.";

    const jobDescription = this.clean(this.form.jobDescription)
      ? this.form.jobDescription.trim()
      : "No job description provided. Use a general recruiter-friendly approach that still improves ATS alignment and clarity for the target role.";

    return [
      "Current resume text:",
      resumeText,
      "",
      "Job description / target role context:",
      jobDescription,
    ].join("\n");
  }

  private buildInstructionBlock(type: ResumeOutputType, mode: PromptQualityMode): string {
    const common = [
      "- Tailor the output to the user’s experience level, profession, industry, target job title, and tone.",
      "- Improve keywords, readability, and recruiter clarity.",
      "- Emphasize measurable impact, ownership, business value, and relevance where possible.",
      "- If achievements are missing, improve bullet structure and suggest where metrics could be added without inventing false facts.",
      "- If resume text is weak or incomplete, rebuild the prompt so the AI can still create a useful job-ready result.",
    ];

    const advanced = [
      "- Optimize wording for ATS and recruiter scanability without sounding robotic.",
      "- Reduce generic fluff and replace it with stronger, role-relevant phrasing.",
      "- Keep the final output suitable for real applications, not academic examples.",
    ];

    const expert = [
      "- Prioritize hiring-manager readability, relevance to the target role, and confidence without exaggeration.",
      "- Improve section structure, keyword depth, scope of ownership, and outcome framing.",
      "- Push the AI to rewrite weak bullet points into stronger accomplishment-driven statements.",
    ];

    const typeSpecific = this.getTypeSpecificInstructions(type);
    const modeSpecific =
      mode === "Standard" ? [] : mode === "Advanced" ? advanced : [...advanced, ...expert];

    return [...common, ...modeSpecific, ...typeSpecific].join("\n");
  }

  private getTypeSpecificInstructions(type: ResumeOutputType): string[] {
    switch (type) {
      case "Resume prompt":
        return [
          "- Rewrite the resume with a sharper professional summary, stronger achievement bullets, improved ATS terms, and cleaner section order.",
        ];
      case "ATS improvement prompt":
        return [
          "- Identify likely missing keywords and instruct the AI to improve ATS match while keeping the language natural and honest.",
        ];
      case "Cover letter prompt":
        return [
          "- Build a role-aware cover letter prompt that connects the user’s background to the target role with believable motivation and business value.",
        ];
      case "LinkedIn headline prompt":
        return [
          "- Generate multiple LinkedIn headline directions that combine role, niche value, keywords, and professional clarity.",
        ];
      case "LinkedIn About prompt":
        return [
          "- Create a LinkedIn About prompt that sounds polished, recruiter-friendly, and easy to read, with a clear story arc and value proposition.",
        ];
      case "Interview prep prompt":
        return [
          "- Generate likely interview themes, strong talking points, and role-aware answer preparation based on the resume and job context.",
        ];
      case "Career switch prompt":
        return [
          "- Reposition transferable skills, overlap, adjacent strengths, and credibility for a career transition without overstating experience.",
        ];
      case "Student/Fresher prompt":
        return [
          "- Focus on projects, internships, coursework, certifications, volunteering, and signs of readiness for entry-level hiring.",
        ];
      case "Executive resume prompt":
        return [
          "- Focus on strategic leadership, scale, transformation, stakeholder influence, revenue or cost impact, and executive presence.",
        ];
      default:
        return [];
    }
  }

  private buildOutputFormatBlock(type: ResumeOutputType, mode: PromptQualityMode): string {
    const base = [
      "- Write the final answer in clear sections and practical steps.",
      "- Use concise but strong recruiter-friendly language.",
      "- Ask for bullet points with metrics or scope when possible.",
      "- Do not invent employers, degrees, dates, tools, revenue, or achievements.",
    ];

    const modeLayer =
      mode === "Expert recruiter style"
        ? ["- Include stronger recruiter notes, positioning choices, and sharper phrasing options."]
        : mode === "Advanced"
          ? ["- Include improvement notes and stronger alternatives where helpful."]
          : ["- Keep the output simple and immediately usable."];

    const typeLayer = (() => {
      switch (type) {
        case "Resume prompt":
          return [
            "- Output a complete AI prompt that asks for: improved summary, stronger bullet points, ATS keyword upgrades, and a cleaner resume structure.",
          ];
        case "ATS improvement prompt":
          return [
            "- Output a complete AI prompt that asks for: missing keyword detection, ATS phrasing improvements, and recruiter-readable bullet rewrites.",
          ];
        case "Cover letter prompt":
          return [
            "- Output a complete AI prompt that asks for: a targeted cover letter, strong opening, role alignment, and concise closing.",
          ];
        case "LinkedIn headline prompt":
          return [
            "- Output a complete AI prompt that asks for: 10 to 15 LinkedIn headline options with keyword-rich but natural wording.",
          ];
        case "LinkedIn About prompt":
          return [
            "- Output a complete AI prompt that asks for: 2 to 3 About section versions with different tone intensity.",
          ];
        case "Interview prep prompt":
          return [
            "- Output a complete AI prompt that asks for: likely interview questions, answer strategy, recruiter concerns, and STAR-style talking points.",
          ];
        case "Career switch prompt":
          return [
            "- Output a complete AI prompt that asks for: transferable skill framing, resume repositioning, and transition-friendly summary language.",
          ];
        case "Student/Fresher prompt":
          return [
            "- Output a complete AI prompt that asks for: a fresher-ready summary, project bullets, internship framing, and ATS-friendly entry-level positioning.",
          ];
        case "Executive resume prompt":
          return [
            "- Output a complete AI prompt that asks for: executive summary, leadership impact bullets, strategic outcomes, and premium recruiter-facing structure.",
          ];
        default:
          return [];
      }
    })();

    return [...base, ...modeLayer, ...typeLayer].join("\n");
  }

  private buildGuardrails(mode: PromptQualityMode): string {
    const lines = [
      "- Never create false achievements or fake metrics.",
      "- If information is missing, improve language and structure while clearly relying only on provided facts.",
      "- Keep outputs suitable for ChatGPT, Claude, Gemini, or similar AI tools.",
    ];

    if (mode !== "Standard") {
      lines.push("- Prefer measurable, concise, keyword-rich phrasing over generic resume clichés.");
    }

    return lines.join("\n");
  }

  private buildModeDirective(mode: PromptQualityMode): string {
    switch (mode) {
      case "Standard":
        return "Make the prompt practical, simple to paste, and easy to use quickly.";
      case "Advanced":
        return "Make the prompt detailed enough to improve ATS alignment, recruiter readability, and stronger bullet-point quality.";
      case "Expert recruiter style":
        return "Make the prompt feel like it was designed by a senior recruiter who understands hiring filters, decision-making, and candidate positioning.";
      default:
        return "";
    }
  }

  private buildVariationNote(): string {
    const variationIdeas = [
      "Variation focus: balanced recruiter clarity and ATS keyword coverage.",
      "Variation focus: stronger measurable-impact language and sharper bullet rewrites.",
      "Variation focus: cleaner executive presence and high-signal professional storytelling.",
      "Variation focus: concise job-targeted phrasing and faster recruiter scanability.",
    ];

    return variationIdeas[this.variationIndex() % variationIdeas.length];
  }

  private mergePresetText(current: string, presetValue?: string): string {
    if (!presetValue) return current;
    if (!this.clean(current)) return presetValue;

    const existingItems = new Set(
      current
        .split(",")
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean)
    );
    const additions = presetValue
      .split(",")
      .map((item) => item.trim())
      .filter((item) => item && !existingItems.has(item.toLowerCase()));

    return additions.length ? `${current}, ${additions.join(", ")}` : current;
  }

  private hasValue(value: string): boolean {
    return this.clean(value).length > 0;
  }

  private clean(value: string): string {
    return (value || "").trim();
  }
}
