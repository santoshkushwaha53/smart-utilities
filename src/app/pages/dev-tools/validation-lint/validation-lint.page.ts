import { CommonModule } from "@angular/common";
import { Component, ViewEncapsulation } from "@angular/core";
import { RouterModule } from "@angular/router";

type FeatureItem = {
  icon: string;
  title: string;
  desc: string;
};

type RuleItem = {
  name: string;
  type: string;
  status: string;
};

type FaqItem = {
  q: string;
  a: string;
};

type UseCaseItem = {
  icon: string;
  title: string;
  desc: string;
};

type StatItem = {
  value: string;
  label: string;
};

type TrustItem = {
  icon: string;
  title: string;
  desc: string;
};

@Component({
  selector: "app-validation-lint-page",
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: "./validation-lint.page.html",
  styleUrls: ["./validation-lint.page.scss"],
  encapsulation: ViewEncapsulation.None,
})
export class ValidationLintPage {
  readonly pageTitle = "Payload Validator";
  readonly pageBadge = "Premium";
  readonly pageKicker = "Dev Tools";

  readonly heroTitle = "Validate payloads like a pro";
  readonly heroDesc =
    "Check JSON, XML, YAML, CSV, INI, ENV, and config input with a premium SmartUtilitiesAI experience. Detect issues early, improve payload quality, and reduce failures before data reaches your apps, APIs, or integrations.";

  readonly chips = [
    "JSON",
    "XML",
    "YAML",
    "CSV",
    "INI",
    "ENV",
    "API Payloads",
    "Config Files",
    "Privacy-First",
    "Local-Only",
  ];

  readonly stats: StatItem[] = [
    { value: "Local", label: "Runs in browser for privacy-first validation" },
    { value: "Clear", label: "Readable issue messages for faster fixing" },
    { value: "Smart", label: "Validation + lint-style quality checks" },
    { value: "Dev", label: "Built for developers, testers, and analysts" },
  ];

  readonly features: FeatureItem[] = [
    {
      icon: "🧩",
      title: "Schema Validation",
      desc: "Validate structure, required fields, nested objects, arrays, and expected data types before input is used in production workflows.",
    },
    {
      icon: "⚠️",
      title: "Clear Error Messages",
      desc: "Show readable, field-level issues so developers can quickly identify missing keys, invalid types, broken syntax, and malformed payloads.",
    },
    {
      icon: "✨",
      title: "Lint & Quality Checks",
      desc: "Catch duplicate keys, trailing commas, empty values, inconsistent naming, formatting problems, and other avoidable quality issues.",
    },
    {
      icon: "🔒",
      title: "Privacy-First Processing",
      desc: "Run validation locally in the browser so sensitive input stays on the device during testing, debugging, and cleanup.",
    },
    {
      icon: "🚀",
      title: "Reduce Downstream Failures",
      desc: "Prevent avoidable API errors, parsing failures, config issues, and broken integrations by checking payloads before use.",
    },
    {
      icon: "💻",
      title: "Developer-Friendly Workflow",
      desc: "Support sample payloads, clean previews, issue lists, quick actions, and a premium workspace that developers enjoy revisiting.",
    },
    {
      icon: "🧪",
      title: "Testing Support",
      desc: "Useful for QA teams, testers, and support teams who need a quick way to verify request bodies, config snippets, and structured input.",
    },
    {
      icon: "📦",
      title: "Multi-Format Utility",
      desc: "A single workspace can support JSON, XML, YAML, CSV, INI, ENV, request payloads, config objects, and custom business rules.",
    },
  ];

  readonly rules: RuleItem[] = [
    { name: "Required fields", type: "Validation", status: "Active" },
    { name: "Type checking", type: "Validation", status: "Active" },
    { name: "Array/object structure", type: "Validation", status: "Active" },
    { name: "Duplicate key check", type: "Lint", status: "Active" },
    { name: "Trailing comma check", type: "Lint", status: "Active" },
    { name: "Empty value warnings", type: "Lint", status: "Optional" },
    { name: "Naming consistency", type: "Lint", status: "Optional" },
    { name: "Formatting cleanup", type: "Lint", status: "Optional" },
  ];

  readonly useCases: UseCaseItem[] = [
    {
      icon: "🔌",
      title: "API Request Validation",
      desc: "Check request bodies before sending them to REST APIs, backend services, or third-party integrations.",
    },
    {
      icon: "⚙️",
      title: "Config File Checking",
      desc: "Validate INI, ENV, YAML, and JSON config content before deployment or sharing with teams.",
    },
    {
      icon: "🧾",
      title: "Data Import Cleanup",
      desc: "Review CSV, structured text, and import-ready payloads before loading them into applications or databases.",
    },
    {
      icon: "🛠️",
      title: "Debugging Support",
      desc: "Quickly inspect broken payloads and identify missing values, syntax issues, or invalid structures during development.",
    },
    {
      icon: "🧑‍💻",
      title: "Developer Daily Utility",
      desc: "A practical go-to page for formatting, validating, and checking payload quality during everyday coding work.",
    },
    {
      icon: "🧠",
      title: "Team Review Workflows",
      desc: "Help developers, QA, and analysts review structured data with clearer issue messages and cleaner previews.",
    },
  ];

  readonly trustPoints: TrustItem[] = [
    {
      icon: "🔐",
      title: "Local-first",
      desc: "Designed for browser-side validation so your content stays private during use.",
    },
    {
      icon: "⚡",
      title: "Fast checks",
      desc: "Built for quick copy-paste workflows and frequent developer usage.",
    },
    {
      icon: "🎯",
      title: "Practical output",
      desc: "Focused on real debugging, QA, config, and payload validation tasks.",
    },
  ];

  readonly faqs: FaqItem[] = [
    {
      q: "What does Payload Validator do?",
      a: "It checks structured input, detects common problems, highlights invalid fields, and helps clean payloads before they are used in applications, APIs, config files, or integrations.",
    },
    {
      q: "Why would developers keep using this page?",
      a: "Because it solves a frequent daily problem: checking whether payloads are valid, readable, and safe to use. A good validator becomes a repeat-use utility during development, debugging, testing, and support work.",
    },
    {
      q: "Is this only for developers?",
      a: "No. It is also useful for testers, QA engineers, analysts, implementation teams, support engineers, and anyone who handles structured input or config files.",
    },
    {
      q: "What formats can it support?",
      a: "It can be extended for JSON, XML, YAML, CSV, INI, ENV files, API payloads, request bodies, config objects, and custom business validation rules.",
    },
    {
      q: "What is the difference between validation and linting?",
      a: "Validation checks whether the input is correct and usable. Linting checks whether it is clean, consistent, and follows better structure or quality practices.",
    },
    {
      q: "Does SmartUtilitiesAI keep the data private?",
      a: "Yes. This page is designed around a privacy-first approach, with browser-side processing for safer validation and developer workflows.",
    },
  ];

  readonly revisitReasons: string[] = [
    "Daily payload debugging",
    "Quick syntax checks before API calls",
    "Config verification before deployment",
    "Cleaner data review for teams",
    "One trusted page for multiple structured formats",
  ];

  trackByTitle(_: number, item: FeatureItem) {
    return item.title;
  }

  trackByRule(_: number, item: RuleItem) {
    return item.name;
  }

  trackByFaq(_: number, item: FaqItem) {
    return item.q;
  }

  trackByUseCase(_: number, item: UseCaseItem) {
    return item.title;
  }

  trackByStat(_: number, item: StatItem) {
    return item.label;
  }

  trackByTrust(_: number, item: TrustItem) {
    return item.title;
  }

  trackByReason(_: number, item: string) {
    return item;
  }
}