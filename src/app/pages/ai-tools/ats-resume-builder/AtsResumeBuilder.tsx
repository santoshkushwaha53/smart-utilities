"use client";
import React, {
  useState, useMemo, useCallback, useRef, useEffect,
} from "react";

/* ─────────────────────────────────────────────────────────────────────────────
   TYPES
───────────────────────────────────────────────────────────────────────────── */
interface PersonalInfo {
  name: string; title: string; email: string; phone: string;
  location: string; linkedin: string; website: string;
}
interface WorkExperience {
  id: string; jobTitle: string; company: string;
  startDate: string; endDate: string; current: boolean; bullets: string[];
}
interface Education {
  id: string; degree: string; institution: string;
  year: string; gpa: string; notes: string;
}
interface Certification { id: string; name: string; issuer: string; year: string; }
interface Project { id: string; name: string; description: string; bullets: string[]; }
interface ResumeData {
  personal: PersonalInfo; summary: string;
  experience: WorkExperience[]; education: Education[];
  skills: string[]; certifications: Certification[]; projects: Project[];
}
type TemplateId = "clean" | "modern" | "compact" | "executive";
type Spacing    = "compact" | "normal" | "relaxed";
type MarginSize = "narrow" | "standard" | "wide";
type MobileTab  = "form" | "preview" | "score";
interface StyleSettings {
  fontSize: number; accentColor: string; spacing: Spacing; margin: MarginSize;
}
interface TemplateProps { data: ResumeData; rs: StyleSettings; hl: string[]; }
interface AtsScore {
  overall: number; sectionScore: number; contactScore: number;
  bulletScore: number; keywordScore: number; fileScore: number;
  matchedKw: string[]; missingKw: string[]; sections: boolean[];
}

/* ─────────────────────────────────────────────────────────────────────────────
   CONSTANTS
───────────────────────────────────────────────────────────────────────────── */
const ACTION_VERBS = new Set([
  "achieved","accelerated","architected","built","championed","collaborated",
  "coordinated","created","delivered","designed","developed","drove","enhanced",
  "established","executed","expanded","facilitated","generated","grew",
  "implemented","improved","increased","initiated","launched","led","managed",
  "mentored","optimized","oversaw","partnered","produced","reduced","resolved",
  "scaled","shaped","shipped","spearheaded","streamlined","strengthened",
  "transformed","unified","upgraded","validated",
]);

const ACCENT_PRESETS = [
  { label: "Navy",    hex: "#1e3a5f" },
  { label: "Slate",   hex: "#334155" },
  { label: "Indigo",  hex: "#4338ca" },
  { label: "Teal",    hex: "#0d9488" },
  { label: "Emerald", hex: "#059669" },
  { label: "Crimson", hex: "#be123c" },
];

const SECTION_LABELS = [
  "Contact","Summary","Experience","Education","Skills (3+)","Certifications","Projects",
];

/* ─────────────────────────────────────────────────────────────────────────────
   SAMPLE DATA
───────────────────────────────────────────────────────────────────────────── */
const SAMPLE: ResumeData = {
  personal: {
    name: "Alexandra Chen", title: "Senior Product Manager",
    email: "alex.chen@email.com", phone: "+1 (415) 555-0192",
    location: "San Francisco, CA", linkedin: "linkedin.com/in/alexchen",
    website: "alexchen.io",
  },
  summary:
    "Results-driven Product Manager with 7+ years delivering SaaS products from 0→1 and scaling to millions of users. Track record of growing ARR by 40%, reducing churn by 28%, and leading cross-functional teams across design, engineering, and marketing.",
  experience: [
    {
      id: "e1", jobTitle: "Senior Product Manager", company: "Nimbus Technologies",
      startDate: "Jan 2021", endDate: "", current: true,
      bullets: [
        "Led product roadmap for flagship SaaS dashboard, driving 40% ARR growth to $18M in 18 months",
        "Collaborated with engineering and design to ship 3 major releases with zero critical defects",
        "Reduced customer churn by 28% through data-driven onboarding redesign and health scoring",
        "Managed cross-functional team of 12 across 3 time zones using agile sprints and OKRs",
      ],
    },
    {
      id: "e2", jobTitle: "Product Manager", company: "BrightStack Digital",
      startDate: "Mar 2018", endDate: "Dec 2020", current: false,
      bullets: [
        "Launched mobile MVP from zero to 50k DAUs in 6 months, earning Product of the Year award",
        "Streamlined go-to-market process, reducing time-to-ship by 35%",
        "Built and prioritized backlog across 5 squads using RICE scoring and user interviews",
      ],
    },
  ],
  education: [
    { id: "u1", degree: "MBA, Strategy & Innovation", institution: "UC Berkeley Haas", year: "2018", gpa: "3.9", notes: "Beta Gamma Sigma Honor Society" },
    { id: "u2", degree: "B.S. Computer Science", institution: "Stanford University", year: "2014", gpa: "", notes: "" },
  ],
  skills: ["Product Strategy","Roadmapping","Agile / Scrum","OKRs","SQL","Figma","Mixpanel","A/B Testing","User Research","Go-to-Market","Python"],
  certifications: [
    { id: "c1", name: "Certified Scrum Product Owner (CSPO)", issuer: "Scrum Alliance", year: "2022" },
    { id: "c2", name: "Google Analytics Certified", issuer: "Google", year: "2021" },
  ],
  projects: [
    {
      id: "p1", name: "AI-Powered Onboarding Engine", description: "Personalized user flow tool",
      bullets: [
        "Designed ML-driven segmentation improving activation rate by 33%",
        "Delivered in 6 weeks partnering with data science and growth teams",
      ],
    },
  ],
};

/* ─────────────────────────────────────────────────────────────────────────────
   HELPERS
───────────────────────────────────────────────────────────────────────────── */
const uid = () => Math.random().toString(36).slice(2, 9);

function getResumeText(d: ResumeData) {
  return [
    d.personal.name, d.personal.title, d.summary,
    ...d.experience.flatMap(e => [e.jobTitle, e.company, ...e.bullets]),
    ...d.education.flatMap(e => [e.degree, e.institution]),
    ...d.skills,
    ...d.certifications.map(c => c.name),
    ...d.projects.flatMap(p => [p.name, p.description, ...p.bullets]),
  ].filter(Boolean).join(" ");
}

function computeAts(d: ResumeData, jd: string): AtsScore {
  const sections: boolean[] = [
    !!(d.personal.name && d.personal.email),
    !!d.summary,
    d.experience.length > 0 && !!d.experience[0]?.jobTitle,
    d.education.length > 0 && !!d.education[0]?.degree,
    d.skills.length >= 3,
    d.certifications.length > 0,
    d.projects.length > 0,
  ];
  const sectionScore = Math.round(sections.filter(Boolean).length / sections.length * 100);
  const cf = [d.personal.name, d.personal.email, d.personal.phone, d.personal.location];
  const contactScore = Math.round(cf.filter(Boolean).length / cf.length * 100);

  const bullets = [
    ...d.experience.flatMap(e => e.bullets),
    ...d.projects.flatMap(p => p.bullets),
  ].filter(Boolean);
  const avHits = bullets.filter(b => {
    const first = b.trim().split(/\s+/)[0].toLowerCase().replace(/[^a-z]/g, "");
    return ACTION_VERBS.has(first);
  }).length;
  const bulletScore = bullets.length ? Math.round(avHits / bullets.length * 100) : 0;

  let keywordScore = 50, matchedKw: string[] = [], missingKw: string[] = [];
  if (jd.trim()) {
    const words = Array.from(new Set(
      jd.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(w => w.length > 3)
    ));
    const rt = getResumeText(d).toLowerCase();
    matchedKw = words.filter(w => rt.includes(w)).slice(0, 15);
    missingKw = words.filter(w => !rt.includes(w) && w.length > 4).slice(0, 10);
    keywordScore = Math.min(100, Math.round(matchedKw.length / Math.max(1, Math.min(words.length, 20)) * 100));
  }
  const fileScore = 90;
  const overall = Math.min(100, Math.round(
    sectionScore * 0.3 + contactScore * 0.2 + bulletScore * 0.25 + keywordScore * 0.15 + fileScore * 0.1
  ));
  return { overall, sectionScore, contactScore, bulletScore, keywordScore, fileScore, matchedKw, missingKw, sections };
}

function scoreColor(s: number) {
  return s >= 75 ? "#16a34a" : s >= 50 ? "#d97706" : "#dc2626";
}
function scoreBg(s: number) {
  return s >= 75 ? "#dcfce7" : s >= 50 ? "#fef3c7" : "#fee2e2";
}
function scoreLabel(s: number) {
  return s >= 85 ? "🏆 Excellent" : s >= 75 ? "✅ Strong" : s >= 60 ? "⚠️ Needs work" : "❌ Weak";
}

/* ─────────────────────────────────────────────────────────────────────────────
   HOOKS
───────────────────────────────────────────────────────────────────────────── */
function useIsMobile() {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const check = () => setMobile(window.innerWidth < 1024);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);
  return mobile;
}

/* ─────────────────────────────────────────────────────────────────────────────
   MICRO COMPONENTS
───────────────────────────────────────────────────────────────────────────── */

/** Keyword highlight span */
function Hl({ text, hl }: { text: string; hl: string[] }) {
  if (!hl.length || !text) return <>{text}</>;
  const rx = new RegExp(
    `(${hl.map(h => h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi"
  );
  return (
    <>
      {text.split(rx).map((p, i) =>
        hl.some(h => h.toLowerCase() === p.toLowerCase())
          ? <mark key={i} style={{ background: "#fde047", color: "#1c1917", borderRadius: 2 }}>{p}</mark>
          : <span key={i}>{p}</span>
      )}
    </>
  );
}

/** Animated circular ATS score ring */
function ScoreRing({ score, size = 110 }: { score: number; size?: number }) {
  const r    = size * 0.37;
  const circ = 2 * Math.PI * r;
  const dash = circ - score / 100 * circ;
  const cx   = size / 2;
  const col  = scoreColor(score);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-label={`ATS score: ${score}`}>
      <circle cx={cx} cy={cx} r={r} fill="none" stroke="#f1f5f9" strokeWidth={size * 0.09} />
      <circle cx={cx} cy={cx} r={r} fill="none" stroke={col} strokeWidth={size * 0.09}
        strokeDasharray={circ} strokeDashoffset={dash} strokeLinecap="round"
        transform={`rotate(-90 ${cx} ${cx})`}
        style={{ transition: "stroke-dashoffset 0.8s cubic-bezier(.4,0,.2,1)" }} />
      <text x={cx} y={cx - 4} textAnchor="middle" dominantBaseline="central"
        fontSize={size * 0.24} fontWeight="800" fill={col}>{score}</text>
      <text x={cx} y={cx + size * 0.19} textAnchor="middle"
        fontSize={size * 0.1} fill="#94a3b8">/100</text>
    </svg>
  );
}

/** Progress bar */
function Bar({ label, score, emoji }: { label: string; score: number; emoji: string }) {
  const col = scoreColor(score);
  return (
    <div className="mb-3">
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs text-gray-600 flex items-center gap-1">{emoji} {label}</span>
        <span className="text-xs font-bold" style={{ color: col }}>{score}%</span>
      </div>
      <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${score}%`, background: col, transition: "width 0.7s cubic-bezier(.4,0,.2,1)" }} />
      </div>
    </div>
  );
}

/** Collapsible form section */
function Section({
  title, icon, badge, open, onToggle, children, onAi,
}: {
  title: string; icon: string; badge?: number;
  open: boolean; onToggle: () => void;
  children: React.ReactNode; onAi?: () => void;
}) {
  return (
    <div style={{ border: "1px solid #e2e8f0", borderRadius: 12, overflow: "hidden", marginBottom: 10 }}>
      <button type="button" onClick={onToggle} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 16px", background: open ? "#f8fafc" : "#fff", border: "none", cursor: "pointer", textAlign: "left" }}>
        <span style={{ fontWeight: 700, fontSize: 13, color: "#1e293b", display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 16 }}>{icon}</span>
          {title}
          {badge !== undefined && badge > 0 && (
            <span style={{ background: "#e0e7ff", color: "#4338ca", fontSize: 10, fontWeight: 800, padding: "1px 7px", borderRadius: 20 }}>{badge}</span>
          )}
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {onAi && (
            <button type="button" onClick={e => { e.stopPropagation(); onAi(); }}
              style={{ fontSize: 10, background: "linear-gradient(135deg,#7c3aed,#6d28d9)", color: "#fff", border: "none", borderRadius: 20, padding: "3px 10px", cursor: "pointer", fontWeight: 700 }}>
              ✨ AI
            </button>
          )}
          <svg width="14" height="14" viewBox="0 0 20 20" fill="none" style={{ transform: open ? "rotate(180deg)" : "rotate(0)", transition: "transform .25s" }}>
            <path d="M5 8l5 5 5-5" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </button>
      {open && <div style={{ padding: "16px", background: "#fff" }}>{children}</div>}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   RESUME TEMPLATES — all render to a white A4 canvas using inline styles
───────────────────────────────────────────────────────────────────────────── */

function TemplateClean({ data: d, rs: s, hl }: TemplateProps) {
  const pad = s.margin === "narrow" ? "28px" : s.margin === "wide" ? "56px" : "40px";
  const lh  = s.spacing === "compact" ? 1.35 : s.spacing === "relaxed" ? 1.75 : 1.55;
  const fs  = s.fontSize;
  const SH  = ({ ch }: { ch: string }) => (
    <h3 style={{ margin: "16px 0 7px", fontSize: fs + 1 + "px", fontWeight: 700, color: s.accentColor, borderBottom: `2px solid ${s.accentColor}`, paddingBottom: 3, textTransform: "uppercase" as const, letterSpacing: "0.06em", fontFamily: "Georgia,serif" }}>{ch}</h3>
  );
  return (
    <div style={{ padding: pad, fontFamily: "Georgia,serif", fontSize: fs + "px", lineHeight: lh, color: "#1e293b" }}>
      <div style={{ textAlign: "center", marginBottom: 16 }}>
        <h1 style={{ margin: "0 0 4px", fontSize: fs + 11 + "px", fontWeight: 800, color: "#0f172a", letterSpacing: "-0.3px" }}><Hl text={d.personal.name} hl={hl} /></h1>
        {d.personal.title && <p style={{ margin: "0 0 8px", color: s.accentColor, fontSize: fs + 1 + "px", fontWeight: 600 }}>{d.personal.title}</p>}
        <div style={{ fontSize: fs - 1 + "px", color: "#64748b", display: "flex", flexWrap: "wrap" as const, justifyContent: "center", gap: 6 }}>
          {d.personal.email    && <span>{d.personal.email}</span>}
          {d.personal.phone    && <span>• {d.personal.phone}</span>}
          {d.personal.location && <span>• {d.personal.location}</span>}
          {d.personal.linkedin && <span>• {d.personal.linkedin}</span>}
          {d.personal.website  && <span>• {d.personal.website}</span>}
        </div>
      </div>
      {d.summary && (<><SH ch="Professional Summary" /><p style={{ margin: 0 }}><Hl text={d.summary} hl={hl} /></p></>)}
      {d.experience.length > 0 && (<><SH ch="Experience" />
        {d.experience.map(e => (
          <div key={e.id} style={{ marginBottom: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 2 }}>
              <strong><Hl text={`${e.jobTitle} — ${e.company}`} hl={hl} /></strong>
              <span style={{ color: "#94a3b8", fontSize: fs - 1 + "px" }}>{e.startDate}{(e.startDate && (e.endDate || e.current)) ? " – " : ""}{e.current ? "Present" : e.endDate}</span>
            </div>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {e.bullets.filter(Boolean).map((b, i) => <li key={i} style={{ marginBottom: 2 }}><Hl text={b} hl={hl} /></li>)}
            </ul>
          </div>
        ))}
      </>)}
      {d.education.length > 0 && (<><SH ch="Education" />
        {d.education.map(e => (
          <div key={e.id} style={{ marginBottom: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <strong><Hl text={e.degree} hl={hl} /></strong>
              <span style={{ color: "#94a3b8" }}>{e.year}</span>
            </div>
            <div style={{ color: "#475569" }}>{e.institution}{e.gpa ? ` · GPA ${e.gpa}` : ""}</div>
            {e.notes && <div style={{ color: "#94a3b8", fontSize: fs - 1 + "px" }}>{e.notes}</div>}
          </div>
        ))}
      </>)}
      {d.skills.length > 0 && (<><SH ch="Core Skills" /><p style={{ margin: 0 }}><Hl text={d.skills.join(" • ")} hl={hl} /></p></>)}
      {d.certifications.length > 0 && (<><SH ch="Certifications" />
        {d.certifications.map(c => <div key={c.id} style={{ marginBottom: 4 }}><strong><Hl text={c.name} hl={hl} /></strong> — {c.issuer}, {c.year}</div>)}
      </>)}
      {d.projects.length > 0 && (<><SH ch="Projects" />
        {d.projects.map(p => (
          <div key={p.id} style={{ marginBottom: 10 }}>
            <strong><Hl text={p.name} hl={hl} /></strong>{p.description ? ` — ${p.description}` : ""}
            <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
              {p.bullets.filter(Boolean).map((b, i) => <li key={i}><Hl text={b} hl={hl} /></li>)}
            </ul>
          </div>
        ))}
      </>)}
    </div>
  );
}

function TemplateModern({ data: d, rs: s, hl }: TemplateProps) {
  const pad = s.margin === "narrow" ? "22px" : s.margin === "wide" ? "50px" : "34px";
  const lh  = s.spacing === "compact" ? 1.35 : s.spacing === "relaxed" ? 1.75 : 1.55;
  const fs  = s.fontSize;
  const SH  = ({ ch }: { ch: string }) => (
    <div style={{ fontSize: fs + "px", fontWeight: 800, color: s.accentColor, textTransform: "uppercase" as const, letterSpacing: "0.1em", margin: "16px 0 8px" }}>{ch}</div>
  );
  return (
    <div style={{ fontFamily: "'Helvetica Neue',Arial,sans-serif", fontSize: fs + "px", lineHeight: lh, color: "#1e293b", display: "flex" }}>
      <div style={{ width: 7, background: s.accentColor, flexShrink: 0 }} />
      <div style={{ flex: 1, padding: pad }}>
        <div style={{ marginBottom: 18, borderBottom: `1px solid ${s.accentColor}22`, paddingBottom: 14 }}>
          <h1 style={{ margin: "0 0 3px", fontSize: fs + 13 + "px", fontWeight: 900, color: "#0f172a" }}><Hl text={d.personal.name} hl={hl} /></h1>
          {d.personal.title && <div style={{ color: s.accentColor, fontWeight: 600, fontSize: fs + 1 + "px", marginBottom: 8 }}>{d.personal.title}</div>}
          <div style={{ display: "flex", flexWrap: "wrap" as const, gap: 10, fontSize: fs - 1 + "px", color: "#64748b" }}>
            {d.personal.email    && <span>✉ {d.personal.email}</span>}
            {d.personal.phone    && <span>✆ {d.personal.phone}</span>}
            {d.personal.location && <span>📍 {d.personal.location}</span>}
            {d.personal.linkedin && <span>in {d.personal.linkedin}</span>}
            {d.personal.website  && <span>🌐 {d.personal.website}</span>}
          </div>
        </div>
        {d.summary && (<><SH ch="Profile" /><p style={{ margin: 0 }}><Hl text={d.summary} hl={hl} /></p></>)}
        {d.experience.length > 0 && (<><SH ch="Experience" />
          {d.experience.map(e => (
            <div key={e.id} style={{ marginBottom: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <strong style={{ fontSize: fs + 1 + "px" }}><Hl text={e.jobTitle} hl={hl} /></strong>
                <span style={{ fontSize: fs - 1 + "px", color: "#94a3b8" }}>{e.startDate}{(e.startDate && (e.endDate || e.current)) ? " – " : ""}{e.current ? "Present" : e.endDate}</span>
              </div>
              <div style={{ color: s.accentColor, fontWeight: 600, marginBottom: 4 }}>{e.company}</div>
              <ul style={{ margin: 0, paddingLeft: 16 }}>
                {e.bullets.filter(Boolean).map((b, i) => <li key={i} style={{ marginBottom: 2 }}><Hl text={b} hl={hl} /></li>)}
              </ul>
            </div>
          ))}
        </>)}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20, marginTop: 8 }}>
          <div>
            {d.skills.length > 0 && (<><SH ch="Skills" />
              <div style={{ display: "flex", flexWrap: "wrap" as const, gap: 4 }}>
                {d.skills.map((sk, i) => (
                  <span key={i} style={{ background: `${s.accentColor}15`, color: s.accentColor, padding: "2px 8px", borderRadius: 4, fontSize: fs - 1 + "px", fontWeight: 700 }}><Hl text={sk} hl={hl} /></span>
                ))}
              </div>
            </>)}
            {d.projects.length > 0 && (<><SH ch="Projects" />
              {d.projects.map(p => (
                <div key={p.id} style={{ marginBottom: 8 }}>
                  <strong><Hl text={p.name} hl={hl} /></strong>
                  {p.description && <div style={{ color: "#64748b", fontSize: fs - 1 + "px" }}>{p.description}</div>}
                  <ul style={{ margin: "2px 0 0", paddingLeft: 14 }}>
                    {p.bullets.filter(Boolean).map((b, i) => <li key={i}><Hl text={b} hl={hl} /></li>)}
                  </ul>
                </div>
              ))}
            </>)}
          </div>
          <div>
            {d.education.length > 0 && (<><SH ch="Education" />
              {d.education.map(e => (
                <div key={e.id} style={{ marginBottom: 8 }}>
                  <strong>{e.degree}</strong>
                  <div>{e.institution}</div>
                  <div style={{ color: "#94a3b8", fontSize: fs - 1 + "px" }}>{e.year}{e.notes ? ` · ${e.notes}` : ""}</div>
                </div>
              ))}
            </>)}
            {d.certifications.length > 0 && (<><SH ch="Certifications" />
              {d.certifications.map(c => (
                <div key={c.id} style={{ marginBottom: 5 }}>
                  <strong style={{ fontSize: fs - 1 + "px" }}><Hl text={c.name} hl={hl} /></strong>
                  <div style={{ color: "#94a3b8", fontSize: fs - 1 + "px" }}>{c.issuer} · {c.year}</div>
                </div>
              ))}
            </>)}
          </div>
        </div>
      </div>
    </div>
  );
}

function TemplateCompact({ data: d, rs: s, hl }: TemplateProps) {
  const pad = s.margin === "narrow" ? "18px" : s.margin === "wide" ? "40px" : "26px";
  const fs  = s.fontSize - 1;
  const SH  = ({ ch }: { ch: string }) => (
    <div style={{ fontSize: fs + 1 + "px", fontWeight: 800, color: s.accentColor, borderBottom: `1px solid ${s.accentColor}`, margin: "9px 0 4px", paddingBottom: 1 }}>{ch}</div>
  );
  return (
    <div style={{ padding: pad, fontFamily: "Arial,sans-serif", fontSize: fs + "px", lineHeight: 1.35, color: "#1e293b" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 8 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: fs + 9 + "px", fontWeight: 800, color: "#0f172a" }}><Hl text={d.personal.name} hl={hl} /></h1>
          {d.personal.title && <div style={{ color: s.accentColor, fontWeight: 700, marginTop: 2 }}>{d.personal.title}</div>}
        </div>
        <div style={{ textAlign: "right", fontSize: fs - 1 + "px", color: "#64748b" }}>
          {d.personal.email    && <div>{d.personal.email}</div>}
          {d.personal.phone    && <div>{d.personal.phone}</div>}
          {d.personal.location && <div>{d.personal.location}</div>}
          {d.personal.linkedin && <div>{d.personal.linkedin}</div>}
        </div>
      </div>
      {d.summary && (<><SH ch="Summary" /><p style={{ margin: "2px 0 0" }}><Hl text={d.summary} hl={hl} /></p></>)}
      {d.experience.length > 0 && (<><SH ch="Experience" />
        {d.experience.map(e => (
          <div key={e.id} style={{ marginBottom: 6 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <strong><Hl text={`${e.jobTitle}, ${e.company}`} hl={hl} /></strong>
              <span style={{ color: "#94a3b8" }}>{e.startDate}{(e.startDate && (e.endDate || e.current)) ? "–" : ""}{e.current ? "Present" : e.endDate}</span>
            </div>
            <ul style={{ margin: "1px 0 0", paddingLeft: 14 }}>
              {e.bullets.filter(Boolean).map((b, i) => <li key={i}><Hl text={b} hl={hl} /></li>)}
            </ul>
          </div>
        ))}
      </>)}
      <div style={{ display: "grid", gridTemplateColumns: "58% 38%", gap: 16, marginTop: 4 }}>
        <div>
          {d.education.length > 0 && (<><SH ch="Education" />
            {d.education.map(e => (
              <div key={e.id} style={{ marginBottom: 4 }}>
                <strong><Hl text={e.degree} hl={hl} /></strong>, {e.institution} ({e.year})
                {e.notes && <div style={{ color: "#94a3b8" }}>{e.notes}</div>}
              </div>
            ))}
          </>)}
          {d.projects.length > 0 && (<><SH ch="Projects" />
            {d.projects.map(p => (
              <div key={p.id} style={{ marginBottom: 5 }}>
                <strong><Hl text={p.name} hl={hl} /></strong>{p.description && ` — ${p.description}`}
                <ul style={{ margin: "1px 0 0", paddingLeft: 13 }}>
                  {p.bullets.filter(Boolean).map((b, i) => <li key={i}><Hl text={b} hl={hl} /></li>)}
                </ul>
              </div>
            ))}
          </>)}
        </div>
        <div>
          {d.skills.length > 0 && (<><SH ch="Skills" /><p style={{ margin: 0 }}><Hl text={d.skills.join(", ")} hl={hl} /></p></>)}
          {d.certifications.length > 0 && (<><SH ch="Certs" />
            {d.certifications.map(c => <div key={c.id} style={{ marginBottom: 3 }}><Hl text={c.name} hl={hl} /> ({c.year})</div>)}
          </>)}
        </div>
      </div>
    </div>
  );
}

function TemplateExecutive({ data: d, rs: s, hl }: TemplateProps) {
  const pad = s.margin === "narrow" ? "28px" : s.margin === "wide" ? "56px" : "42px";
  const lh  = s.spacing === "compact" ? 1.35 : s.spacing === "relaxed" ? 1.75 : 1.55;
  const fs  = s.fontSize;
  const SH  = ({ ch }: { ch: string }) => (
    <h3 style={{ margin: "18px 0 9px", fontSize: fs + 1 + "px", fontWeight: 700, color: "#0f172a", letterSpacing: "0.07em", textTransform: "uppercase" as const, borderBottom: "1.5px solid #e2e8f0", paddingBottom: 4 }}>{ch}</h3>
  );
  return (
    <div style={{ fontFamily: "'Times New Roman',Georgia,serif", fontSize: fs + "px", lineHeight: lh, color: "#1e293b" }}>
      <div style={{ background: s.accentColor, color: "#fff", padding: `${pad} ${pad} 18px`, textAlign: "center" }}>
        <h1 style={{ margin: "0 0 6px", fontSize: fs + 14 + "px", fontWeight: 800, letterSpacing: "0.04em" }}><Hl text={d.personal.name} hl={hl} /></h1>
        {d.personal.title && <div style={{ fontSize: fs + 2 + "px", opacity: 0.9, marginBottom: 10 }}>{d.personal.title}</div>}
        <div style={{ display: "flex", justifyContent: "center", gap: 16, fontSize: fs - 1 + "px", opacity: 0.82, flexWrap: "wrap" as const }}>
          {d.personal.email    && <span>{d.personal.email}</span>}
          {d.personal.phone    && <span>| {d.personal.phone}</span>}
          {d.personal.location && <span>| {d.personal.location}</span>}
          {d.personal.linkedin && <span>| {d.personal.linkedin}</span>}
          {d.personal.website  && <span>| {d.personal.website}</span>}
        </div>
      </div>
      <div style={{ padding: `18px ${pad} ${pad}` }}>
        {d.summary && (<><SH ch="Executive Summary" /><p>{<Hl text={d.summary} hl={hl} />}</p></>)}
        {d.experience.length > 0 && (<><SH ch="Professional Experience" />
          {d.experience.map(e => (
            <div key={e.id} style={{ marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px dotted #cbd5e1", paddingBottom: 3, marginBottom: 4 }}>
                <div>
                  <strong style={{ fontSize: fs + 1 + "px" }}><Hl text={e.jobTitle} hl={hl} /></strong>
                  {" — "}<em>{e.company}</em>
                </div>
                <span style={{ color: "#94a3b8", fontSize: fs - 1 + "px" }}>{e.startDate}{(e.startDate && (e.endDate || e.current)) ? " – " : ""}{e.current ? "Present" : e.endDate}</span>
              </div>
              <ul style={{ margin: 0, paddingLeft: 20 }}>
                {e.bullets.filter(Boolean).map((b, i) => <li key={i} style={{ marginBottom: 3 }}><Hl text={b} hl={hl} /></li>)}
              </ul>
            </div>
          ))}
        </>)}
        {d.skills.length > 0 && (<><SH ch="Core Competencies" />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 4 }}>
            {d.skills.map((sk, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ color: s.accentColor, fontWeight: 800 }}>▪</span>
                <Hl text={sk} hl={hl} />
              </div>
            ))}
          </div>
        </>)}
        {d.education.length > 0 && (<><SH ch="Education" />
          {d.education.map(e => (
            <div key={e.id} style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
              <div>
                <strong>{e.degree}</strong>
                <div style={{ fontStyle: "italic" }}>{e.institution}</div>
                {e.notes && <div style={{ color: "#94a3b8", fontSize: fs - 1 + "px" }}>{e.notes}</div>}
              </div>
              <span style={{ color: "#94a3b8" }}>{e.year}</span>
            </div>
          ))}
        </>)}
        {d.certifications.length > 0 && (<><SH ch="Certifications" />
          {d.certifications.map(c => <div key={c.id} style={{ marginBottom: 4 }}><strong><Hl text={c.name} hl={hl} /></strong> — {c.issuer}, {c.year}</div>)}
        </>)}
        {d.projects.length > 0 && (<><SH ch="Key Initiatives" />
          {d.projects.map(p => (
            <div key={p.id} style={{ marginBottom: 10 }}>
              <strong><Hl text={p.name} hl={hl} /></strong>{p.description ? ` — ${p.description}` : ""}
              <ul style={{ margin: "4px 0 0", paddingLeft: 20 }}>
                {p.bullets.filter(Boolean).map((b, i) => <li key={i}><Hl text={b} hl={hl} /></li>)}
              </ul>
            </div>
          ))}
        </>)}
      </div>
    </div>
  );
}

const TEMPLATES: Record<TemplateId, React.ComponentType<TemplateProps>> = {
  clean: TemplateClean, modern: TemplateModern,
  compact: TemplateCompact, executive: TemplateExecutive,
};

const TEMPLATE_META: { id: TemplateId; label: string; icon: string; desc: string; color: string }[] = [
  { id: "clean",     label: "Clean",     icon: "🗒",  desc: "Serif · Classic",   color: "#1e3a5f" },
  { id: "modern",    label: "Modern",    icon: "🎨",  desc: "Bold · Accent bar", color: "#4338ca" },
  { id: "compact",   label: "Compact",   icon: "📐",  desc: "Tight · 1-page",   color: "#0d9488" },
  { id: "executive", label: "Executive", icon: "🏛",  desc: "Formal · Banner",   color: "#be123c" },
];

/* ─────────────────────────────────────────────────────────────────────────────
   MAIN COMPONENT
───────────────────────────────────────────────────────────────────────────── */
export default function AtsResumeBuilder() {
  const isMobile = useIsMobile();

  /* ── State ────────────────────────────────────── */
  const [data,     setData]     = useState<ResumeData>(SAMPLE);
  const [tmpl,     setTmpl]     = useState<TemplateId>("clean");
  const [rs,       setRs]       = useState<StyleSettings>({ fontSize: 11, accentColor: "#1e3a5f", spacing: "normal", margin: "standard" });
  const [jobDesc,  setJobDesc]  = useState("");
  const [mTab,     setMTab]     = useState<MobileTab>("form");
  const [toast,    setToast]    = useState({ msg: "", ok: true });
  const [skillIn,  setSkillIn]  = useState("");
  const [jobIn,    setJobIn]    = useState(false); // keyword drawer open
  const [open, setOpen] = useState({
    personal: true, summary: true, experience: true,
    education: false, skills: false, certifications: false, projects: false,
  });
  const previewRef = useRef<HTMLDivElement>(null);

  /* ── Scoring ──────────────────────────────────── */
  const score = useMemo(() => computeAts(data, jobDesc), [data, jobDesc]);
  const hl    = useMemo(() => score.matchedKw, [score]);

  /* ── Toast helper ─────────────────────────────── */
  const notify = useCallback((msg: string, ok = true) => {
    setToast({ msg, ok });
    setTimeout(() => setToast({ msg: "", ok: true }), 2400);
  }, []);

  /* ── Data helpers ─────────────────────────────── */
  const upd = useCallback(<K extends keyof ResumeData>(k: K, v: ResumeData[K]) =>
    setData(p => ({ ...p, [k]: v })), []);
  const updP = useCallback((f: keyof PersonalInfo, v: string) =>
    setData(p => ({ ...p, personal: { ...p.personal, [f]: v } })), []);
  const tog = (k: keyof typeof open) => setOpen(p => ({ ...p, [k]: !p[k] }));

  // Experience
  const addExp    = () => upd("experience", [...data.experience, { id: uid(), jobTitle: "", company: "", startDate: "", endDate: "", current: false, bullets: [""] }]);
  const rmExp     = (id: string) => upd("experience", data.experience.filter(e => e.id !== id));
  const updExp    = (id: string, f: keyof WorkExperience, v: any) => upd("experience", data.experience.map(e => e.id === id ? { ...e, [f]: v } : e));
  const addBullet = (id: string) => upd("experience", data.experience.map(e => e.id === id ? { ...e, bullets: [...e.bullets, ""] } : e));
  const updBullet = (id: string, i: number, v: string) => upd("experience", data.experience.map(e => e.id === id ? { ...e, bullets: e.bullets.map((b, bi) => bi === i ? v : b) } : e));
  const rmBullet  = (id: string, i: number) => upd("experience", data.experience.map(e => e.id === id ? { ...e, bullets: e.bullets.filter((_, bi) => bi !== i) } : e));

  // Education
  const addEdu = () => upd("education", [...data.education, { id: uid(), degree: "", institution: "", year: "", gpa: "", notes: "" }]);
  const rmEdu  = (id: string) => upd("education", data.education.filter(e => e.id !== id));
  const updEdu = (id: string, f: keyof Education, v: string) => upd("education", data.education.map(e => e.id === id ? { ...e, [f]: v } : e));

  // Skills
  const addSkill = () => { const t = skillIn.trim(); if (t && !data.skills.includes(t)) upd("skills", [...data.skills, t]); setSkillIn(""); };
  const rmSkill  = (s: string) => upd("skills", data.skills.filter(x => x !== s));

  // Certifications
  const addCert = () => upd("certifications", [...data.certifications, { id: uid(), name: "", issuer: "", year: "" }]);
  const rmCert  = (id: string) => upd("certifications", data.certifications.filter(c => c.id !== id));
  const updCert = (id: string, f: keyof Certification, v: string) => upd("certifications", data.certifications.map(c => c.id === id ? { ...c, [f]: v } : c));

  // Projects
  const addProj    = () => upd("projects", [...data.projects, { id: uid(), name: "", description: "", bullets: [""] }]);
  const rmProj     = (id: string) => upd("projects", data.projects.filter(p => p.id !== id));
  const updProj    = (id: string, f: keyof Project, v: any) => upd("projects", data.projects.map(p => p.id === id ? { ...p, [f]: v } : p));
  const addPBullet = (id: string) => upd("projects", data.projects.map(p => p.id === id ? { ...p, bullets: [...p.bullets, ""] } : p));
  const updPBullet = (id: string, i: number, v: string) => upd("projects", data.projects.map(p => p.id === id ? { ...p, bullets: p.bullets.map((b, bi) => bi === i ? v : b) } : p));
  const rmPBullet  = (id: string, i: number) => upd("projects", data.projects.map(p => p.id === id ? { ...p, bullets: p.bullets.filter((_, bi) => bi !== i) } : p));

  /* ── Exports ──────────────────────────────────── */
  const copyPlain = () => {
    navigator.clipboard.writeText(getResumeText(data));
    notify("Plain text copied! ✅");
  };

  const printResume = () => {
    const content = previewRef.current?.innerHTML;
    if (!content) return;
    const win = window.open("", "_blank");
    if (!win) return;
    win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${data.personal.name || "Resume"}</title>
      <style>*{margin:0;box-sizing:border-box}body{background:#fff}@page{size:A4;margin:0}@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style>
      </head><body>${content}</body></html>`);
    win.document.close();
    win.focus();
    setTimeout(() => { win.print(); win.close(); }, 400);
  };

  const downloadHtml = () => {
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${data.personal.name} Resume</title><style>*{box-sizing:border-box}body{margin:0;background:#f8fafc;display:flex;justify-content:center;padding:32px}.resume{background:#fff;width:794px;min-height:1123px;box-shadow:0 20px 60px rgba(0,0,0,.15)}</style></head><body><div class="resume">${previewRef.current?.innerHTML || ""}</div></body></html>`;
    const a = Object.assign(document.createElement("a"), {
      href: URL.createObjectURL(new Blob([html], { type: "text/html" })),
      download: `${(data.personal.name || "resume").toLowerCase().replace(/\s+/g, "-")}-resume.html`,
    });
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    notify("HTML downloaded ✅");
  };

  const aiImprove = (section: string) => {
    const prompt = `You are an expert resume writer and ATS optimization specialist.\n\nImprove the "${section}" section of this resume for maximum ATS compatibility.\nUse strong action verbs, quantifiable metrics, and relevant keywords.\nDo NOT invent facts or employers.\n\nSection data:\n${JSON.stringify((data as any)[section], null, 2)}`;
    navigator.clipboard.writeText(prompt);
    notify(`✨ AI prompt for "${section}" copied — paste into ChatGPT or Claude`);
  };

  const share = async () => {
    const text = `I just built my ATS resume with SmartUtilitiesAI! My score: ${score.overall}/100 🎯`;
    if (navigator.share) {
      try { await navigator.share({ title: "My ATS Resume", text, url: window.location.href }); }
      catch { /* cancelled */ }
    } else {
      await navigator.clipboard.writeText(text + "\n" + window.location.href);
      notify("Share text copied! ✅");
    }
  };

  /* ── Reusable field styles ──────────────────────── */
  const inp = {
    width: "100%", border: "1.5px solid #e2e8f0", borderRadius: 8, padding: "8px 12px",
    fontSize: 13, outline: "none", color: "#1e293b", background: "#fff",
    transition: "border-color .15s",
    fontFamily: "inherit",
  } as React.CSSProperties;
  const lbl = { display: "block", fontSize: 11, fontWeight: 700, color: "#64748b", marginBottom: 4, textTransform: "uppercase" as const, letterSpacing: "0.04em" } as React.CSSProperties;

  /* ── Preview scale for mobile ────────────────────── */
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const [previewScale, setPreviewScale] = useState(1);
  useEffect(() => {
    const el = previewContainerRef.current;
    if (!el) return;
    const update = () => {
      const available = el.clientWidth - 32;
      setPreviewScale(Math.min(1, available / 794));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mTab]);

  const ActiveTemplate = TEMPLATES[tmpl];

  /* ────────────────────────────────────────────────────────────────────────────
     PANELS
  ──────────────────────────────────────────────────────────────────────────── */

  /** Left panel: form editor */
  const FormPanel = (
    <div style={{ padding: isMobile ? "12px 16px 100px" : "16px", overflowY: "auto", height: "100%" }}>
      <p style={{ fontSize: 12, color: "#94a3b8", marginBottom: 12 }}>Fill each section — preview updates live.</p>

      {/* Personal */}
      <Section title="Personal Info" icon="👤" open={open.personal} onToggle={() => tog("personal")} onAi={() => aiImprove("personal")}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          {(["name","title","email","phone","location","linkedin","website"] as (keyof PersonalInfo)[]).map(f => (
            <div key={f} style={{ gridColumn: f === "name" || f === "title" ? "1 / -1" : undefined }}>
              <label style={lbl}>{f}</label>
              <input style={inp} value={data.personal[f]} onChange={e => updP(f, e.target.value)} placeholder={f} />
            </div>
          ))}
        </div>
      </Section>

      {/* Summary */}
      <Section title="Professional Summary" icon="✍️" open={open.summary} onToggle={() => tog("summary")} onAi={() => aiImprove("summary")}>
        <textarea style={{ ...inp, resize: "vertical", minHeight: 90 }} value={data.summary}
          onChange={e => upd("summary", e.target.value)} placeholder="Impact-first summary with metrics…" />
        <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 4 }}>{data.summary.length} chars — aim for 250–400</div>
      </Section>

      {/* Experience */}
      <Section title="Work Experience" icon="💼" badge={data.experience.length} open={open.experience} onToggle={() => tog("experience")} onAi={() => aiImprove("experience")}>
        {data.experience.map((e, idx) => (
          <div key={e.id} style={{ border: "1.5px solid #e2e8f0", borderRadius: 10, padding: "12px", marginBottom: 12, background: "#f8fafc" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Position {idx + 1}</span>
              {data.experience.length > 1 && (
                <button onClick={() => rmExp(e.id)} style={{ fontSize: 11, color: "#ef4444", background: "#fee2e2", border: "none", borderRadius: 6, padding: "2px 8px", cursor: "pointer" }}>Remove</button>
              )}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 8 }}>
              <div><label style={lbl}>Job Title</label><input style={inp} value={e.jobTitle} onChange={ev => updExp(e.id, "jobTitle", ev.target.value)} /></div>
              <div><label style={lbl}>Company</label><input style={inp} value={e.company} onChange={ev => updExp(e.id, "company", ev.target.value)} /></div>
              <div><label style={lbl}>Start</label><input style={inp} value={e.startDate} onChange={ev => updExp(e.id, "startDate", ev.target.value)} placeholder="Jan 2022" /></div>
              <div>
                <label style={lbl}>End</label>
                <input style={{ ...inp, opacity: e.current ? 0.5 : 1 }} value={e.current ? "Present" : e.endDate} disabled={e.current} onChange={ev => updExp(e.id, "endDate", ev.target.value)} placeholder="Dec 2024" />
              </div>
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#475569", cursor: "pointer", marginBottom: 8 }}>
              <input type="checkbox" checked={e.current} onChange={ev => updExp(e.id, "current", ev.target.checked)} style={{ accentColor: "#4338ca" }} />
              Currently working here
            </label>
            <label style={lbl}>Bullet Points — start with an action verb</label>
            {e.bullets.map((b, i) => (
              <div key={i} style={{ display: "flex", gap: 6, marginBottom: 6 }}>
                <input style={{ ...inp, flex: 1, borderColor: b && !ACTION_VERBS.has(b.trim().split(/\s+/)[0].toLowerCase()) ? "#fbbf24" : undefined }} value={b} onChange={ev => updBullet(e.id, i, ev.target.value)} placeholder="Led, Built, Reduced…" />
                {e.bullets.length > 1 && <button onClick={() => rmBullet(e.id, i)} style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer", fontSize: 16, padding: "0 4px" }}>✕</button>}
              </div>
            ))}
            <button onClick={() => addBullet(e.id)} style={{ fontSize: 12, color: "#4338ca", background: "none", border: "none", cursor: "pointer", padding: 0, fontWeight: 700 }}>+ Add bullet</button>
          </div>
        ))}
        <button onClick={addExp} style={{ width: "100%", border: "2px dashed #cbd5e1", borderRadius: 10, padding: "10px", background: "none", color: "#94a3b8", cursor: "pointer", fontSize: 13 }}>+ Add position</button>
      </Section>

      {/* Education */}
      <Section title="Education" icon="🎓" badge={data.education.length} open={open.education} onToggle={() => tog("education")}>
        {data.education.map((e, idx) => (
          <div key={e.id} style={{ border: "1.5px solid #e2e8f0", borderRadius: 10, padding: 12, marginBottom: 10, background: "#f8fafc" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Entry {idx + 1}</span>
              {data.education.length > 1 && <button onClick={() => rmEdu(e.id)} style={{ fontSize: 11, color: "#ef4444", background: "#fee2e2", border: "none", borderRadius: 6, padding: "2px 8px", cursor: "pointer" }}>Remove</button>}
            </div>
            {(["degree","institution","year","gpa","notes"] as (keyof Education)[]).filter(f => f !== "id").map(f => (
              <div key={f} style={{ marginBottom: 8 }}>
                <label style={lbl}>{f}</label>
                {f === "notes" ? <textarea style={{ ...inp, resize: "none", minHeight: 48 }} value={(e as any)[f] || ""} onChange={ev => updEdu(e.id, f, ev.target.value)} />
                  : <input style={inp} value={(e as any)[f] || ""} onChange={ev => updEdu(e.id, f, ev.target.value)} />}
              </div>
            ))}
          </div>
        ))}
        <button onClick={addEdu} style={{ width: "100%", border: "2px dashed #cbd5e1", borderRadius: 10, padding: 10, background: "none", color: "#94a3b8", cursor: "pointer", fontSize: 13 }}>+ Add education</button>
      </Section>

      {/* Skills */}
      <Section title="Skills" icon="⚡" badge={data.skills.length} open={open.skills} onToggle={() => tog("skills")}>
        <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
          <input style={{ ...inp, flex: 1 }} value={skillIn} onChange={e => setSkillIn(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addSkill(); } }}
            placeholder="Type skill + Enter" />
          <button onClick={addSkill} style={{ background: "#4338ca", color: "#fff", border: "none", borderRadius: 8, padding: "0 14px", cursor: "pointer", fontWeight: 700, fontSize: 13 }}>Add</button>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {data.skills.map(s => (
            <span key={s} style={{ display: "flex", alignItems: "center", gap: 4, background: "#ede9fe", color: "#5b21b6", fontSize: 12, fontWeight: 700, padding: "4px 10px", borderRadius: 20 }}>
              {s}
              <button onClick={() => rmSkill(s)} style={{ background: "none", border: "none", color: "#7c3aed", cursor: "pointer", fontSize: 14, lineHeight: 1, padding: 0 }}>×</button>
            </span>
          ))}
        </div>
      </Section>

      {/* Certifications */}
      <Section title="Certifications" icon="🏅" badge={data.certifications.length} open={open.certifications} onToggle={() => tog("certifications")}>
        {data.certifications.map((c, idx) => (
          <div key={c.id} style={{ border: "1.5px solid #e2e8f0", borderRadius: 10, padding: 12, marginBottom: 10, background: "#f8fafc" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Cert {idx + 1}</span>
              <button onClick={() => rmCert(c.id)} style={{ fontSize: 11, color: "#ef4444", background: "#fee2e2", border: "none", borderRadius: 6, padding: "2px 8px", cursor: "pointer" }}>Remove</button>
            </div>
            {(["name","issuer","year"] as (keyof Certification)[]).filter(f => f !== "id").map(f => (
              <div key={f} style={{ marginBottom: 8 }}>
                <label style={lbl}>{f}</label>
                <input style={inp} value={c[f] as string} onChange={e => updCert(c.id, f, e.target.value)} />
              </div>
            ))}
          </div>
        ))}
        <button onClick={addCert} style={{ width: "100%", border: "2px dashed #cbd5e1", borderRadius: 10, padding: 10, background: "none", color: "#94a3b8", cursor: "pointer", fontSize: 13 }}>+ Add certification</button>
      </Section>

      {/* Projects */}
      <Section title="Projects" icon="🚀" badge={data.projects.length} open={open.projects} onToggle={() => tog("projects")} onAi={() => aiImprove("projects")}>
        {data.projects.map((p, idx) => (
          <div key={p.id} style={{ border: "1.5px solid #e2e8f0", borderRadius: 10, padding: 12, marginBottom: 10, background: "#f8fafc" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Project {idx + 1}</span>
              {data.projects.length > 1 && <button onClick={() => rmProj(p.id)} style={{ fontSize: 11, color: "#ef4444", background: "#fee2e2", border: "none", borderRadius: 6, padding: "2px 8px", cursor: "pointer" }}>Remove</button>}
            </div>
            <div style={{ marginBottom: 8 }}><label style={lbl}>Name</label><input style={inp} value={p.name} onChange={e => updProj(p.id, "name", e.target.value)} /></div>
            <div style={{ marginBottom: 8 }}><label style={lbl}>Description</label><input style={inp} value={p.description} onChange={e => updProj(p.id, "description", e.target.value)} /></div>
            <label style={lbl}>Bullets</label>
            {p.bullets.map((b, i) => (
              <div key={i} style={{ display: "flex", gap: 6, marginBottom: 6 }}>
                <input style={{ ...inp, flex: 1 }} value={b} onChange={e => updPBullet(p.id, i, e.target.value)} placeholder="Delivered, built, designed…" />
                {p.bullets.length > 1 && <button onClick={() => rmPBullet(p.id, i)} style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer", fontSize: 16, padding: "0 4px" }}>✕</button>}
              </div>
            ))}
            <button onClick={() => addPBullet(p.id)} style={{ fontSize: 12, color: "#4338ca", background: "none", border: "none", cursor: "pointer", padding: 0, fontWeight: 700 }}>+ Add bullet</button>
          </div>
        ))}
        <button onClick={addProj} style={{ width: "100%", border: "2px dashed #cbd5e1", borderRadius: 10, padding: 10, background: "none", color: "#94a3b8", cursor: "pointer", fontSize: 13 }}>+ Add project</button>
      </Section>
    </div>
  );

  /** Center panel: preview canvas */
  const PreviewPanel = (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}>
      {/* Template switcher */}
      <div style={{ padding: "12px 16px", background: "#fff", borderBottom: "1px solid #f1f5f9", display: "flex", gap: 8, overflowX: "auto" }}>
        {TEMPLATE_META.map(t => (
          <button key={t.id} onClick={() => setTmpl(t.id)}
            style={{ flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "center", padding: "8px 14px", borderRadius: 10, border: `2px solid ${tmpl === t.id ? t.color : "#e2e8f0"}`, background: tmpl === t.id ? t.color + "10" : "#fff", cursor: "pointer", gap: 2, transition: "all .2s" }}>
            <span style={{ fontSize: 18 }}>{t.icon}</span>
            <span style={{ fontSize: 11, fontWeight: 800, color: tmpl === t.id ? t.color : "#64748b" }}>{t.label}</span>
            <span style={{ fontSize: 9, color: "#94a3b8" }}>{t.desc}</span>
          </button>
        ))}
      </div>

      {/* Style controls */}
      <div style={{ padding: "10px 16px", background: "#fff", borderBottom: "1px solid #f1f5f9", display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: "#64748b" }}>Size: {rs.fontSize}px</span>
          <input type="range" min={10} max={14} step={0.5} value={rs.fontSize} onChange={e => setRs(s => ({ ...s, fontSize: +e.target.value }))} style={{ accentColor: "#4338ca", width: 80 }} />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: "#64748b" }}>Color:</span>
          {ACCENT_PRESETS.map(c => (
            <button key={c.hex} title={c.label} onClick={() => setRs(s => ({ ...s, accentColor: c.hex }))}
              style={{ width: 20, height: 20, borderRadius: "50%", background: c.hex, border: rs.accentColor === c.hex ? "3px solid #fff" : "2px solid transparent", outline: rs.accentColor === c.hex ? `3px solid ${c.hex}` : "none", cursor: "pointer", outlineOffset: 1 }} />
          ))}
        </div>
        <div style={{ display: "flex", gap: 4 }}>
          {(["compact","normal","relaxed"] as Spacing[]).map(sp => (
            <button key={sp} onClick={() => setRs(s => ({ ...s, spacing: sp }))}
              style={{ fontSize: 10, padding: "3px 8px", borderRadius: 6, border: `1.5px solid ${rs.spacing === sp ? "#4338ca" : "#e2e8f0"}`, background: rs.spacing === sp ? "#4338ca" : "#fff", color: rs.spacing === sp ? "#fff" : "#64748b", cursor: "pointer", fontWeight: 700 }}>
              {sp}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 4 }}>
          {(["narrow","standard","wide"] as MarginSize[]).map(m => (
            <button key={m} onClick={() => setRs(s => ({ ...s, margin: m }))}
              style={{ fontSize: 10, padding: "3px 8px", borderRadius: 6, border: `1.5px solid ${rs.margin === m ? "#4338ca" : "#e2e8f0"}`, background: rs.margin === m ? "#4338ca" : "#fff", color: rs.margin === m ? "#fff" : "#64748b", cursor: "pointer", fontWeight: 700 }}>
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* A4 canvas */}
      <div ref={previewContainerRef} style={{ flex: 1, overflowY: "auto", background: "#e2e8f0", padding: 16 }}>
        <div style={{ transformOrigin: "top left", transform: `scale(${previewScale})`, width: 794, height: `${(1 / previewScale) * 100}%`, minHeight: 1123 }}>
          <div ref={previewRef} style={{ background: "#fff", width: 794, minHeight: 1123, boxShadow: "0 20px 60px rgba(0,0,0,.18)" }}>
            <ActiveTemplate data={data} rs={rs} hl={hl} />
          </div>
        </div>
      </div>
    </div>
  );

  /** Right panel: ATS score + keyword checker */
  const ScorePanel = (
    <div style={{ padding: isMobile ? "16px 16px 100px" : "16px", overflowY: "auto", height: "100%" }}>
      {/* Score ring */}
      <div style={{ background: "linear-gradient(135deg,#f8fafc,#f1f5f9)", border: "1.5px solid #e2e8f0", borderRadius: 16, padding: 20, textAlign: "center", marginBottom: 16 }}>
        <div style={{ fontSize: 11, fontWeight: 800, color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 10 }}>ATS Score</div>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}>
          <ScoreRing score={score.overall} size={isMobile ? 130 : 110} />
        </div>
        <div style={{ fontSize: 14, fontWeight: 800, color: scoreColor(score.overall) }}>{scoreLabel(score.overall)}</div>
        <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 4 }}>
          {score.overall >= 75 ? "Your resume is ATS-ready 🎉" : score.overall >= 50 ? "Getting there — keep improving" : "Add more sections & action verbs"}
        </div>
      </div>

      {/* Score breakdown */}
      <div style={{ background: "#fff", border: "1.5px solid #e2e8f0", borderRadius: 14, padding: 16, marginBottom: 14 }}>
        <div style={{ fontSize: 11, fontWeight: 800, color: "#475569", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 12 }}>Score Breakdown</div>
        <Bar label="Section completeness" score={score.sectionScore} emoji="📋" />
        <Bar label="Contact info"          score={score.contactScore}  emoji="📞" />
        <Bar label="Bullet quality"        score={score.bulletScore}   emoji="✅" />
        <Bar label="Keyword match"         score={score.keywordScore}  emoji="🔍" />
        <Bar label="File-friendliness"     score={score.fileScore}     emoji="📄" />
      </div>

      {/* Section checklist */}
      <div style={{ background: "#fff", border: "1.5px solid #e2e8f0", borderRadius: 14, padding: 14, marginBottom: 14 }}>
        <div style={{ fontSize: 11, fontWeight: 800, color: "#475569", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10 }}>Sections Checklist</div>
        {SECTION_LABELS.map((s, i) => (
          <div key={s} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, padding: "4px 0", color: score.sections[i] ? "#15803d" : "#dc2626" }}>
            <span style={{ width: 18, height: 18, borderRadius: "50%", background: score.sections[i] ? "#dcfce7" : "#fee2e2", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 800, flexShrink: 0 }}>
              {score.sections[i] ? "✓" : "✗"}
            </span>
            {s}
          </div>
        ))}
      </div>

      {/* Keyword checker */}
      <div style={{ background: "#fff", border: "1.5px solid #e2e8f0", borderRadius: 14, padding: 14, marginBottom: 14 }}>
        <button onClick={() => setJobIn(o => !o)} style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", background: "none", border: "none", cursor: "pointer", padding: 0 }}>
          <span style={{ fontSize: 11, fontWeight: 800, color: "#475569", textTransform: "uppercase", letterSpacing: "0.08em" }}>🔍 Keyword Checker</span>
          <svg width="14" height="14" viewBox="0 0 20 20" fill="none" style={{ transform: jobIn ? "rotate(180deg)" : "none", transition: "transform .2s" }}>
            <path d="M5 8l5 5 5-5" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        {jobIn && (
          <div style={{ marginTop: 10 }}>
            <textarea style={{ ...inp, resize: "none", minHeight: 80, fontSize: 12 }} rows={4}
              placeholder="Paste job description here to check keyword match and get highlights in the preview…"
              value={jobDesc} onChange={e => setJobDesc(e.target.value)} />
          </div>
        )}
        {jobDesc && (
          <>
            {score.matchedKw.length > 0 && (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: "#15803d", marginBottom: 6 }}>✓ Matched ({score.matchedKw.length})</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                  {score.matchedKw.map(k => <span key={k} style={{ fontSize: 11, background: "#dcfce7", color: "#15803d", padding: "2px 8px", borderRadius: 20, fontWeight: 600 }}>{k}</span>)}
                </div>
              </div>
            )}
            {score.missingKw.length > 0 && (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: "#dc2626", marginBottom: 6 }}>✗ Missing ({score.missingKw.length})</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                  {score.missingKw.map(k => <span key={k} style={{ fontSize: 11, background: "#fee2e2", color: "#dc2626", padding: "2px 8px", borderRadius: 20, fontWeight: 600, border: "1px solid #fecaca" }}>{k}</span>)}
                </div>
                <p style={{ fontSize: 11, color: "#94a3b8", marginTop: 8 }}>Add these keywords naturally into your bullets and summary.</p>
              </div>
            )}
          </>
        )}
      </div>

      {/* Tips */}
      <div style={{ background: "linear-gradient(135deg,#fffbeb,#fef3c7)", border: "1.5px solid #fde68a", borderRadius: 14, padding: 14, marginBottom: 14 }}>
        <div style={{ fontSize: 12, fontWeight: 800, color: "#92400e", marginBottom: 8 }}>💡 Pro ATS Tips</div>
        {["Start every bullet with a strong action verb (Led, Built, Reduced…)","Add numbers — %, $, users, time saved, team size","Fill all 7 sections for the highest completeness score","Match keywords from the job description naturally","Keep formatting clean — no tables, no graphics"].map((t, i) => (
          <div key={i} style={{ fontSize: 11, color: "#78350f", padding: "3px 0", display: "flex", gap: 6 }}>
            <span style={{ color: "#d97706", fontWeight: 800, flexShrink: 0 }}>•</span>{t}
          </div>
        ))}
      </div>
    </div>
  );

  /* ────────────────────────────────────────────────────────────────────────────
     RENDER
  ──────────────────────────────────────────────────────────────────────────── */

  const scoreCol = scoreColor(score.overall);

  return (
    <div style={{ minHeight: "100vh", background: "#f1f5f9", fontFamily: "system-ui,-apple-system,sans-serif", fontSize: 14 }}>

      {/* ── Toast ──────────────────────────────────────────── */}
      {toast.msg && (
        <div style={{ position: "fixed", top: 16, right: 16, left: isMobile ? 16 : undefined, background: toast.ok ? "#1e293b" : "#dc2626", color: "#fff", padding: "10px 18px", borderRadius: 12, boxShadow: "0 8px 32px rgba(0,0,0,.2)", zIndex: 1000, fontSize: 13, fontWeight: 600, animation: "fadeIn .3s ease" }}>
          {toast.msg}
        </div>
      )}

      {/* ── Header ─────────────────────────────────────────── */}
      <header style={{ background: "linear-gradient(135deg,#1e1b4b 0%,#312e81 50%,#4338ca 100%)", color: "#fff", padding: isMobile ? "14px 16px" : "14px 24px", position: "sticky", top: 0, zIndex: 100, boxShadow: "0 4px 20px rgba(67,56,202,.3)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", maxWidth: 1400, margin: "0 auto" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ fontSize: isMobile ? 18 : 22, fontWeight: 900, letterSpacing: "-0.3px" }}>📄 ATS Resume Builder</span>
            {!isMobile && <span style={{ fontSize: 11, background: "rgba(255,255,255,.15)", padding: "3px 10px", borderRadius: 20, fontWeight: 600 }}>Free · No sign-up</span>}
            {/* Score badge */}
            <div style={{ display: "flex", alignItems: "center", gap: 6, background: scoreBg(score.overall), borderRadius: 20, padding: "4px 12px" }}>
              <span style={{ fontSize: 13, fontWeight: 900, color: scoreCol }}>{score.overall}</span>
              <span style={{ fontSize: 11, color: scoreCol, fontWeight: 700 }}>/100 ATS</span>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {!isMobile && (
              <>
                <button onClick={copyPlain} style={{ fontSize: 12, background: "rgba(255,255,255,.12)", color: "#fff", border: "1px solid rgba(255,255,255,.2)", borderRadius: 8, padding: "6px 14px", cursor: "pointer", fontWeight: 600, backdropFilter: "blur(4px)" }}>
                  Copy text
                </button>
                <button onClick={downloadHtml} style={{ fontSize: 12, background: "rgba(255,255,255,.12)", color: "#fff", border: "1px solid rgba(255,255,255,.2)", borderRadius: 8, padding: "6px 14px", cursor: "pointer", fontWeight: 600 }}>
                  ⬇ HTML
                </button>
              </>
            )}
            <button onClick={printResume} style={{ fontSize: 12, background: "#fff", color: "#4338ca", border: "none", borderRadius: 8, padding: "6px 16px", cursor: "pointer", fontWeight: 800, boxShadow: "0 2px 8px rgba(0,0,0,.15)" }}>
              🖨 {isMobile ? "Print" : "Print / PDF"}
            </button>
            <button onClick={share} style={{ fontSize: 12, background: "rgba(255,255,255,.12)", color: "#fff", border: "1px solid rgba(255,255,255,.2)", borderRadius: 8, padding: "6px 14px", cursor: "pointer", fontWeight: 700 }}>
              Share
            </button>
          </div>
        </div>
      </header>

      {/* ── Desktop: 3-column layout ────────────────────────── */}
      {!isMobile && (
        <div style={{ display: "flex", height: "calc(100vh - 57px)", maxWidth: 1400, margin: "0 auto" }}>
          {/* Left */}
          <aside style={{ width: 320, flexShrink: 0, background: "#fff", borderRight: "1px solid #e2e8f0", overflowY: "auto" }}>
            {FormPanel}
          </aside>
          {/* Center */}
          <main style={{ flex: 1, overflow: "hidden", background: "#e2e8f0" }}>
            {PreviewPanel}
          </main>
          {/* Right */}
          <aside style={{ width: 280, flexShrink: 0, background: "#fff", borderLeft: "1px solid #e2e8f0", overflowY: "auto" }}>
            {ScorePanel}
          </aside>
        </div>
      )}

      {/* ── Mobile: tab-based layout ────────────────────────── */}
      {isMobile && (
        <>
          <div style={{ height: "calc(100vh - 57px - 64px)", overflow: "hidden", position: "relative" }}>
            {mTab === "form"    && <div style={{ height: "100%", overflowY: "auto", background: "#fff" }}>{FormPanel}</div>}
            {mTab === "preview" && <div style={{ height: "100%", overflow: "hidden", background: "#e2e8f0" }}>{PreviewPanel}</div>}
            {mTab === "score"   && <div style={{ height: "100%", overflowY: "auto", background: "#fff" }}>{ScorePanel}</div>}
          </div>

          {/* Mobile action bar + tab nav */}
          <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, background: "#fff", borderTop: "1px solid #e2e8f0", zIndex: 100, boxShadow: "0 -4px 20px rgba(0,0,0,.08)" }}>
            {/* Quick action row */}
            <div style={{ display: "flex", gap: 8, padding: "8px 16px 4px", borderBottom: "1px solid #f1f5f9" }}>
              <button onClick={copyPlain} style={{ flex: 1, fontSize: 12, background: "#f8fafc", border: "1.5px solid #e2e8f0", borderRadius: 8, padding: "7px 4px", cursor: "pointer", fontWeight: 700, color: "#475569" }}>Copy text</button>
              <button onClick={downloadHtml} style={{ flex: 1, fontSize: 12, background: "#f8fafc", border: "1.5px solid #e2e8f0", borderRadius: 8, padding: "7px 4px", cursor: "pointer", fontWeight: 700, color: "#475569" }}>⬇ HTML</button>
              <button onClick={printResume} style={{ flex: 1, fontSize: 12, background: "linear-gradient(135deg,#4338ca,#6d28d9)", border: "none", borderRadius: 8, padding: "7px 4px", cursor: "pointer", fontWeight: 800, color: "#fff" }}>🖨 Print</button>
            </div>
            {/* Tab bar */}
            <div style={{ display: "flex" }}>
              {([
                { id: "form"    as MobileTab, icon: "📝", label: "Form"    },
                { id: "preview" as MobileTab, icon: "👁",  label: "Preview" },
                { id: "score"   as MobileTab, icon: "📊",  label: "Score"   },
              ]).map(t => (
                <button key={t.id} onClick={() => setMTab(t.id)}
                  style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", padding: "8px 4px 10px", background: "none", border: "none", cursor: "pointer", borderTop: `3px solid ${mTab === t.id ? "#4338ca" : "transparent"}` }}>
                  <span style={{ fontSize: 18 }}>{t.icon}</span>
                  <span style={{ fontSize: 10, fontWeight: mTab === t.id ? 800 : 600, color: mTab === t.id ? "#4338ca" : "#94a3b8" }}>{t.label}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Global CSS injected once */}
      <style>{`
        *,:before,:after{box-sizing:border-box}
        input:focus,textarea:focus,select:focus{border-color:#4338ca!important;box-shadow:0 0 0 3px rgba(67,56,202,.12)}
        button:focus-visible{outline:2px solid #4338ca;outline-offset:2px}
        ::-webkit-scrollbar{width:6px;height:6px}
        ::-webkit-scrollbar-track{background:transparent}
        ::-webkit-scrollbar-thumb{background:#cbd5e1;border-radius:8px}
        @keyframes fadeIn{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:translateY(0)}}
        @media print{.no-print{display:none!important}}
      `}</style>
    </div>
  );
}
