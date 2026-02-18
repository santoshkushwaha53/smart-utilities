export type EmailTemplateId =
  | "promo_approval"
  | "status_update"
  | "meeting_invite"
  | "bug_fix_ready"
  | "payment_followup";

export type EmailTemplate = {
  id: EmailTemplateId;
  name: string;
  style: "formal" | "neutral" | "friendly" | "urgent" | "apology" | "escalation";
  subject: string;
  topic: string;
  action: string;
  deadline?: string;
  context: string;
  includeBullets: boolean;
  mentionAttachments: boolean;
  includeSignaturePlaceholder: boolean;
};

export const EMAIL_TEMPLATES: readonly EmailTemplate[] = [
  {
    id: "promo_approval",
    name: "Promotion Approval Pending",
    style: "formal",
    subject: "Action required: Promotion approval pending",
    topic: "Promotion file approval pending",
    action: "Please review and approve the promotion file.",
    deadline: "Today EOD",
    context:
      "The promotion file is pending approval. Kindly review the details and approve at your earliest convenience. If changes are required, please share comments.",
    includeBullets: true,
    mentionAttachments: true,
    includeSignaturePlaceholder: true,
  },
  {
    id: "status_update",
    name: "Project Status Update",
    style: "neutral",
    subject: "Update: Project status",
    topic: "Project status update",
    action: "Please review the status and share your feedback.",
    deadline: "",
    context:
      "Sharing a quick status update. Key items completed, current blockers (if any), and next planned steps are listed below.",
    includeBullets: true,
    mentionAttachments: false,
    includeSignaturePlaceholder: true,
  },
  {
    id: "meeting_invite",
    name: "Meeting Request",
    style: "friendly",
    subject: "Request: Quick sync",
    topic: "Meeting request",
    action: "Please confirm a suitable time slot.",
    deadline: "This week",
    context:
      "Can we have a quick sync to align on the next steps? Please confirm your availability and preferred time.",
    includeBullets: true,
    mentionAttachments: false,
    includeSignaturePlaceholder: true,
  },
  {
    id: "bug_fix_ready",
    name: "Bug Fix Ready for Testing",
    style: "neutral",
    subject: "Update: Fix ready for QA",
    topic: "Bug fix ready for testing",
    action: "Please validate the fix and confirm results.",
    deadline: "Today / Tomorrow",
    context:
      "The fix has been applied and deployed to the target environment. Requesting QA validation and confirmation. If any issues are found, please share steps to reproduce.",
    includeBullets: true,
    mentionAttachments: false,
    includeSignaturePlaceholder: true,
  },
  {
    id: "payment_followup",
    name: "Payment Follow-up / Reminder",
    style: "formal",
    subject: "Reminder: Payment follow-up",
    topic: "Payment follow-up",
    action: "Please confirm the payment status and expected date.",
    deadline: "Today EOD",
    context:
      "Following up regarding the pending payment. Kindly confirm current status and expected completion date.",
    includeBullets: true,
    mentionAttachments: false,
    includeSignaturePlaceholder: true,
  },
] as const;
