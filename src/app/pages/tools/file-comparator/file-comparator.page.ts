/* =========================================================
   FILE: src/app/pages/tools/file-comparator/file-comparator.page.ts
   (FULL REPLACE)
   ========================================================= */

import { CommonModule, DOCUMENT } from "@angular/common";
import {
  Component,
  ViewEncapsulation,
  computed,
  signal,
  AfterViewInit,
  OnInit,
  inject,
} from "@angular/core";
import { RouterModule, ActivatedRoute, Router } from "@angular/router";
import { FormsModule } from "@angular/forms";
import { Title } from "@angular/platform-browser";

/** ✅ decisions (MUST be outside class) */
type LineDecision = "keep" | "applyLeft" | "applyRight" | "remove";

/** ✅ Diff line with stable idx for selection + merge decisions */
type DiffLine = {
  idx: number;
  leftNo: number | null;
  rightNo: number | null;
  leftText: string;
  rightText: string;
  kind: "same" | "add" | "del" | "chg";
};

/** Base diff line (no idx) */
type BaseDiffLine = Omit<DiffLine, "idx">;

@Component({
  selector: "app-file-comparator-page",
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: "./file-comparator.page.html",
  styleUrls: ["./file-comparator.page.scss"],
  encapsulation: ViewEncapsulation.None,
})
export class FileComparatorPage implements OnInit, AfterViewInit {
  private doc = inject(DOCUMENT);
  private titleSvc = inject(Title);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  isSwapped = signal(false);

  // 10+ comparator types
  TYPES = [
    { slug: "text", label: "Text (generic)" },
    { slug: "json", label: "JSON (pretty + sort keys)" },
    { slug: "yaml", label: "YAML" },
    { slug: "xml", label: "XML" },
    { slug: "csv", label: "CSV" },
    { slug: "ini", label: "INI / Config" },
    { slug: "env", label: ".env / Key-Value" },
    { slug: "log", label: "Logs" },
    { slug: "markdown", label: "Markdown" },
    { slug: "code", label: "Code (JS/TS/SQL/etc)" },
    { slug: "html", label: "HTML" },
  ];

  compareType = signal<string>("text");

  // ===== UI mode =====
  isCompareMode = signal<boolean>(false);

  // ===== Inputs =====
  leftName = signal<string>("Left file");
  rightName = signal<string>("Right file");
  leftText = signal<string>("");
  rightText = signal<string>("");

  // ===== Options =====
  mode = signal<"auto" | "text" | "json">("auto");
  ignoreWhitespace = signal<boolean>(true);
  ignoreCase = signal<boolean>(false);
  ignoreEmptyLines = signal<boolean>(false);
  jsonSortKeys = signal<boolean>(true);

  // ===== FAQ accordion =====
  openFaq = signal<number>(0);

  // ===== SEO content (<= 500 chars) =====
  aboutText =
    "Compare two files side-by-side and get a GitHub-style diff in seconds. Paste or upload TXT, JSON, logs, configs, and code files. Ignore whitespace/case/empty lines to reduce noise. JSON mode can pretty-print and sort keys for stable diffs. Runs 100% locally in your browser — no uploads, no tracking of your file content.";

  faqItems = [
    {
      q: "Does SmartUtilitiesAI upload my files?",
      a: "No. All comparison happens locally in your browser. Your files are not uploaded or stored on our servers.",
    },
    {
      q: "Which file types can I compare?",
      a: "Any text-based file: TXT, JSON, logs, config files, and code files. JSON mode also pretty-prints and can sort keys.",
    },
    {
      q: "Why use JSON mode?",
      a: "JSON mode normalizes formatting so you can compare meaningful changes more easily. Optional key sorting makes diffs stable.",
    },
    {
      q: "Can I ignore whitespace and casing?",
      a: "Yes. Turn on Ignore whitespace, Ignore case, and Ignore empty lines to reduce noise in comparisons.",
    },
    {
      q: "How do I share the diff?",
      a: "Use Copy to copy a text diff to clipboard, or Download diff to save it as a .txt file.",
    },
  ];

  trackByIdx(index: number) {
    return index;
  }

  // =========================================================
  // ✅ Line-level merge + change navigator
  // =========================================================
  lineDecisions = signal<Record<number, LineDecision>>({});
  selectedIdx = signal<number | null>(null);

  /** list of diff idx that are changes */
  changes = computed(() =>
    this.diffLines()
      .filter((l) => l.kind !== "same")
      .map((l) => l.idx)
  );
// ✅ what to show instantly in UI after clicking Move/Remove
showLeftRow(d: DiffLine): boolean {
  if (d.kind === "same") return true;

  const decision = this.lineDecisions()[d.idx] ?? "keep";
  if (decision === "remove") return false;

  // Move → Right hides it from LEFT side
  if (decision === "applyRight") return false;

  // default: keep visible on left
  return true;
}

showRightRow(d: DiffLine): boolean {
  if (d.kind === "same") return true;

  const decision = this.lineDecisions()[d.idx] ?? "keep";
  if (decision === "remove") return false;

  // Move → Left hides it from RIGHT side
  if (decision === "applyLeft") return false;

  // default: keep visible on right
  return true;
}

leftViewText(d: DiffLine): string {
  const decision = this.lineDecisions()[d.idx] ?? "keep";

  // if moved to left, left should show the RIGHT version (if any)
  if (decision === "applyLeft") {
    // add/chg has rightText, del becomes removed
    return d.kind === "del" ? "" : (d.rightText ?? "");
  }

  // default left text
  return d.leftText ?? "";
}

rightViewText(d: DiffLine): string {
  const decision = this.lineDecisions()[d.idx] ?? "keep";

  // if moved to right, right should show the LEFT version (if any)
  if (decision === "applyRight") {
    // add becomes removed, del/chg shows leftText
    return d.kind === "add" ? "" : (d.leftText ?? "");
  }

  // default right text
  return d.rightText ?? "";
}

rowDecision(d: DiffLine): "keep" | "applyLeft" | "applyRight" | "remove" {
  return (this.lineDecisions()[d.idx] ?? "keep") as any;
}

  changeCount = computed(() => this.changes().length);

  selectedChangePos = computed(() => {
    const sel = this.selectedIdx();
    const list = this.changes();
    if (sel === null) return -1;
    return list.indexOf(sel);
  });

  selectLine(idx: number) {
    this.selectedIdx.set(idx);
  }

  clearSelection() {
    this.selectedIdx.set(null);
  }

  prevChange() {
    const list = this.changes();
    if (!list.length) return;

    const pos = this.selectedChangePos();
    const nextPos = pos <= 0 ? 0 : pos - 1;
    this.selectedIdx.set(list[nextPos]);
    this.scrollToSelected();
  }

  nextChange() {
    const list = this.changes();
    if (!list.length) return;

    const pos = this.selectedChangePos();
    const nextPos = pos < 0 ? 0 : Math.min(list.length - 1, pos + 1);
    this.selectedIdx.set(list[nextPos]);
    this.scrollToSelected();
  }

  private scrollToSelected() {
    queueMicrotask(() => {
      const sel = this.selectedIdx();
      if (sel === null) return;
      const el = this.doc.querySelector(`[data-diff-idx="${sel}"]`) as HTMLElement | null;
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }

  private setDecision(idx: number, d: LineDecision) {
    this.lineDecisions.update((m) => ({ ...m, [idx]: d }));
  }

  applySelectedToLeft() {
  const idx = this.selectedIdx();
  if (idx === null) return;
  this.setDecision(idx, "applyLeft");
  // keep selected to show instant result
}

applySelectedToRight() {
  const idx = this.selectedIdx();
  if (idx === null) return;
  this.setDecision(idx, "applyRight");
}

removeSelectedChange() {
  const idx = this.selectedIdx();
  if (idx === null) return;
  this.setDecision(idx, "remove");
  this.selectedIdx.set(null); // ✅ close after remove
}


  resetLineMerges() {
    this.lineDecisions.set({});
    this.selectedIdx.set(null);
  }

  // =========================================================
  // ✅ Init
  // =========================================================
  ngOnInit(): void {
    // (optional) title
    this.titleSvc.setTitle("File Comparator — SmartUtilitiesAI");

    this.route.paramMap.subscribe((pm) => {
      const type = (pm.get("type") || "text").toLowerCase();
      const ok = this.TYPES.some((t) => t.slug === type);
      this.compareType.set(ok ? type : "text");
      this.applyPreset(this.compareType());
    });
  }

  onTypeChange(type: string) {
    const slug = (type || "text").toLowerCase();
    this.router.navigate(["/tools/file-comparator", slug]);
  }

  private applyPreset(type: string) {
    // defaults
    this.ignoreWhitespace.set(true);
    this.ignoreEmptyLines.set(false);
    this.ignoreCase.set(false);
    this.jsonSortKeys.set(true);

    switch (type) {
      case "json":
        this.mode.set("json");
        this.ignoreWhitespace.set(true);
        this.ignoreEmptyLines.set(true);
        break;

      case "yaml":
      case "xml":
      case "html":
      case "code":
        this.mode.set("text");
        this.ignoreWhitespace.set(false);
        break;

      case "csv":
      case "env":
      case "ini":
      case "log":
        this.mode.set("text");
        this.ignoreWhitespace.set(true);
        this.ignoreEmptyLines.set(true);
        break;

      case "markdown":
        this.mode.set("text");
        this.ignoreWhitespace.set(false);
        break;

      default:
        this.mode.set("auto");
        break;
    }
  }

  // =========================================================
  // ✅ Merge / download merged (decision-aware)
  // =========================================================
  private lastMergedText = signal<string>("");

  mergeTo(target: "left" | "right") {
    const merged = this.buildMergedText(target);
    this.lastMergedText.set(merged);

    if (target === "left") {
      this.leftName.set(`${this.leftName()} (merged)`);
      this.leftText.set(merged);
    } else {
      this.rightName.set(`${this.rightName()} (merged)`);
      this.rightText.set(merged);
    }

    this.isCompareMode.set(false);
  }

  downloadMerged() {
    const merged = this.lastMergedText() || this.buildMergedText("right");
    const blob = new Blob([merged], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = this.doc.createElement("a");
    a.href = url;
    a.download = "smartutilitiesai-merged.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  private buildMergedText(target: "left" | "right"): string {
    const lines = this.diffLines();
    const decisions = this.lineDecisions();

    // default behaviors
    // - Merge → Left: take RIGHT for add/chg, drop del
    // - Merge → Right: take LEFT for del/chg, keep RIGHT add
    // line decisions can override per idx.

    if (target === "left") {
      const out: string[] = [];

      for (const l of lines) {
        const d = decisions[l.idx] ?? "keep";

        if (l.kind === "same") {
          out.push(l.leftText);
          continue;
        }

        if (d === "remove") continue;

        if (d === "applyLeft") {
          // force LEFT to use RIGHT version
          if (l.kind === "del") continue;
          out.push(l.kind === "add" || l.kind === "chg" ? l.rightText : l.leftText);
          continue;
        }

        if (d === "applyRight") {
          // revert to LEFT version
          if (l.kind === "add") continue;
          out.push(l.leftText);
          continue;
        }

        // keep (default merge→left)
        if (l.kind === "del") continue;
        if (l.kind === "add") out.push(l.rightText);
        if (l.kind === "chg") out.push(l.rightText);
      }

      return out.join("\n");
    }

    // target === "right"
    const out: string[] = [];

    for (const l of lines) {
      const d = decisions[l.idx] ?? "keep";

      if (l.kind === "same") {
        out.push(l.rightText);
        continue;
      }

      if (d === "remove") continue;

      if (d === "applyRight") {
        // force RIGHT to use LEFT version
        if (l.kind === "add") continue;
        out.push(l.kind === "del" || l.kind === "chg" ? l.leftText : l.rightText);
        continue;
      }

      if (d === "applyLeft") {
        // revert to RIGHT version
        if (l.kind === "del") continue;
        out.push(l.rightText);
        continue;
      }

      // keep (default merge→right)
      if (l.kind === "add") out.push(l.rightText);
      if (l.kind === "del") out.push(l.leftText);
      if (l.kind === "chg") out.push(l.leftText);
    }

    return out.join("\n");
  }

  // =========================================================
  // ✅ Diff (with idx)
  // =========================================================
  diffLines = computed<DiffLine[]>(() => {
    const { left, right } = this.prepareTexts(this.leftText(), this.rightText());
    const base = this.makeDiff(left, right);
    return base.map((x, idx) => ({ ...x, idx }));
  });

  removals = computed(() => this.diffLines().filter((l) => l.kind === "del").length);
  additions = computed(() => this.diffLines().filter((l) => l.kind === "add").length);

  stats = computed(() => {
    const lines = this.diffLines();
    const adds = lines.filter((l) => l.kind === "add").length;
    const dels = lines.filter((l) => l.kind === "del").length;
    const chg = lines.filter((l) => l.kind === "chg").length;
    return { adds, dels, chg, total: lines.length };
  });

  ngAfterViewInit(): void {
    this.tryAdsRefresh();
  }

  // =========================================================
  // Actions
  // =========================================================
  async onPickFile(which: "left" | "right", ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const text = await file.text();

    if (which === "left") {
      this.leftName.set(file.name);
      this.leftText.set(text);
    } else {
      this.rightName.set(file.name);
      this.rightText.set(text);
    }

    input.value = "";
  }

  compare() {
    if (!this.leftText().trim() || !this.rightText().trim()) return;
    this.resetLineMerges();
    this.isCompareMode.set(true);
    queueMicrotask(() => this.tryAdsRefresh());
  }

  resetCompare() {
    this.isCompareMode.set(false);
    this.clearSelection();
    queueMicrotask(() => this.tryAdsRefresh());
  }

  swap() {
    const ln = this.leftName();
    const rn = this.rightName();
    const lt = this.leftText();
    const rt = this.rightText();

    this.leftName.set(rn);
    this.rightName.set(ln);
    this.leftText.set(rt);
    this.rightText.set(lt);

    this.isSwapped.update((v) => !v);
  }

  clearAll() {
    this.leftName.set("Left file");
    this.rightName.set("Right file");
    this.leftText.set("");
    this.rightText.set("");

    this.isCompareMode.set(false);
    this.isSwapped.set(false);
    this.resetLineMerges();

    queueMicrotask(() => this.tryAdsRefresh());
  }

  async copy(which: "left" | "right" | "diff") {
    const text =
      which === "left"
        ? this.leftText()
        : which === "right"
        ? this.rightText()
        : this.renderDiffAsText(this.diffLines());

    await navigator.clipboard.writeText(text);
  }

  downloadDiff() {
    const content = this.renderDiffAsText(this.diffLines());
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = this.doc.createElement("a");
    a.href = url;
    a.download = "smartutilitiesai-diff.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  // =========================================================
  // AdSense helper
  // =========================================================
  private tryAdsRefresh() {
    try {
      const w = window as any;
      if (!w || !w.adsbygoogle) return;

      const slots = this.doc.querySelectorAll("ins.adsbygoogle");
      if (!slots || slots.length === 0) return;

      w.adsbygoogle.push({});
    } catch {
      // ignore
    }
  }

  // =========================================================
  // FAQ
  // =========================================================
  toggleFaq(i: number) {
    this.openFaq.set(this.openFaq() === i ? -1 : i);
  }

  // =========================================================
  // Normalization
  // =========================================================
  private prepareTexts(leftRaw: string, rightRaw: string) {
    let left = leftRaw ?? "";
    let right = rightRaw ?? "";

    const mode = this.mode();
    const treatAsJson =
      mode === "json" ||
      (mode === "auto" && this.looksLikeJson(left) && this.looksLikeJson(right));

    if (treatAsJson) {
      left = this.normalizeJson(left, this.jsonSortKeys());
      right = this.normalizeJson(right, this.jsonSortKeys());
    }

    const pre = (s: string) => {
      let out = s.replace(/\r\n/g, "\n");

      if (this.ignoreEmptyLines()) {
        out = out
          .split("\n")
          .filter((l) => l.trim().length > 0)
          .join("\n");
      }

      if (this.ignoreWhitespace()) {
        out = out
          .split("\n")
          .map((l) => l.replace(/[ \t]+/g, " ").trimEnd())
          .join("\n");
      }

      if (this.ignoreCase()) out = out.toLowerCase();
      return out;
    };

    return { left: pre(left), right: pre(right) };
  }

  private looksLikeJson(s: string) {
    const t = (s || "").trim();
    return (t.startsWith("{") && t.endsWith("}")) || (t.startsWith("[") && t.endsWith("]"));
  }

  private normalizeJson(s: string, sortKeys: boolean) {
    try {
      const obj = JSON.parse(s);
      const stable = sortKeys ? this.sortKeysDeep(obj) : obj;
      return JSON.stringify(stable, null, 2);
    } catch {
      return s.replace(/\r\n/g, "\n");
    }
  }

  private sortKeysDeep(value: any): any {
    if (Array.isArray(value)) return value.map((v) => this.sortKeysDeep(v));
    if (value && typeof value === "object") {
      const out: any = {};
      Object.keys(value)
        .sort((a, b) => a.localeCompare(b))
        .forEach((k) => (out[k] = this.sortKeysDeep(value[k])));
      return out;
    }
    return value;
  }

  // =========================================================
  // Diff engine (LCS)
  // =========================================================
  private makeDiff(leftText: string, rightText: string): BaseDiffLine[] {
    const A = leftText.split("\n");
    const B = rightText.split("\n");
    const n = A.length;
    const m = B.length;

    const maxCells = 2_000_000;
    if (n * m > maxCells) {
      const len = Math.max(n, m);
      const out: BaseDiffLine[] = [];
      for (let i = 0; i < len; i++) {
        const a = A[i] ?? "";
        const b = B[i] ?? "";
        let kind: BaseDiffLine["kind"] = "same";
        if (i >= n) kind = "add";
        else if (i >= m) kind = "del";
        else if (a !== b) kind = "chg";
        out.push({
          leftNo: i < n ? i + 1 : null,
          rightNo: i < m ? i + 1 : null,
          leftText: a,
          rightText: b,
          kind,
        });
      }
      return out;
    }

    const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));

    for (let i = 1; i <= n; i++) {
      const ai = A[i - 1];
      for (let j = 1; j <= m; j++) {
        dp[i][j] =
          ai === B[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }

    const result: BaseDiffLine[] = [];
    let i = n,
      j = m;

    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && A[i - 1] === B[j - 1]) {
        result.push({
          leftNo: i,
          rightNo: j,
          leftText: A[i - 1],
          rightText: B[j - 1],
          kind: "same",
        });
        i--;
        j--;
      } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
        result.push({ leftNo: null, rightNo: j, leftText: "", rightText: B[j - 1], kind: "add" });
        j--;
      } else {
        result.push({ leftNo: i, rightNo: null, leftText: A[i - 1], rightText: "", kind: "del" });
        i--;
      }
    }

    result.reverse();

    const merged: BaseDiffLine[] = [];
    for (let k = 0; k < result.length; k++) {
      const cur = result[k];
      const next = result[k + 1];
      if (cur.kind === "del" && next?.kind === "add") {
        merged.push({
          leftNo: cur.leftNo,
          rightNo: next.rightNo,
          leftText: cur.leftText,
          rightText: next.rightText,
          kind: "chg",
        });
        k++;
      } else merged.push(cur);
    }

    return merged;
  }

  private renderDiffAsText(lines: DiffLine[]) {
    const pad = (n: number | null, w: number) =>
      n === null ? " ".repeat(w) : String(n).padStart(w, " ");
    const leftW = Math.max(3, ...lines.map((l) => (l.leftNo ? String(l.leftNo).length : 1)));
    const rightW = Math.max(3, ...lines.map((l) => (l.rightNo ? String(l.rightNo).length : 1)));

    return lines
      .map((l) => {
        const mark = l.kind === "same" ? " " : l.kind === "add" ? "+" : l.kind === "del" ? "-" : "~";
        return `${mark} ${pad(l.leftNo, leftW)} | ${pad(l.rightNo, rightW)} | ${l.leftText}  ||  ${l.rightText}`;
      })
      .join("\n");
  }
}
