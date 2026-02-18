/* =========================================================
   FILE: src/app/pages/tools/office-tools/xml-to-json/xml-to-json.page.ts
   (FULL REPLACE)
   ========================================================= */

import { CommonModule } from "@angular/common";
import { Component, computed, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";

type AttrMode = "prefix" | "object" | "ignore";
type TextMode = "key" | "raw" | "ignore";

@Component({
  standalone: true,
  selector: "app-xml-to-json-page",
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./xml-to-json.page.html",
  styleUrl: "./xml-to-json.page.scss",
})
export class XmlToJsonPage {
  // copy
  privacyLine = "Privacy-first: runs locally in your browser — no uploads.";
  adsenseSafeNote = "No files are uploaded to any server. Everything stays on your device.";

  // input
  inputMode = signal<"file" | "paste">("file");
  fileName = signal<string>("");
  fileSize = signal<number>(0);
  isDragging = signal<boolean>(false);
  lastError = signal<string>("");

  xmlText = signal<string>("");

  // options
  prettyJson = signal<boolean>(true);
  outputName = signal<string>("xml-export");

  attrMode = signal<AttrMode>("prefix"); // @attr OR _attr object OR ignore
  textMode = signal<TextMode>("key"); // #text key OR raw string OR ignore
  attrPrefix = signal<string>("@");
  textKey = signal<string>("#text");
  coerceNumbers = signal<boolean>(true);
  coerceBooleans = signal<boolean>(true);
  trimText = signal<boolean>(true);

  // preview
  jsonPreview = signal<string>("");

  // computed
  prettySize = computed(() => this.formatBytes(this.fileSize()));
  canConvert = computed(() => (this.xmlText() || "").trim().length > 0);

  setMode(mode: "file" | "paste") {
    this.inputMode.set(mode);
    this.lastError.set("");
  }

  onPickFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    void this.loadXmlFile(f);
    input.value = "";
  }

  onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(false);
    const f = ev.dataTransfer?.files?.[0];
    if (!f) return;
    void this.loadXmlFile(f);
  }

  onDragOver(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(true);
  }

  onDragLeave(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(false);
  }

  async loadXmlFile(file: File) {
    this.lastError.set("");

    const ok =
      file.name.toLowerCase().endsWith(".xml") ||
      file.type.includes("xml") ||
      file.type.includes("text");

    if (!ok) {
      this.lastError.set("Please upload a valid XML file (.xml).");
      return;
    }

    this.fileName.set(file.name);
    this.fileSize.set(file.size);

    try {
      const text = await file.text();
      this.xmlText.set(text);

      const base = this.stripExt(file.name);
      this.outputName.set(`${base}`.slice(0, 80));

      this.convertPreview();
    } catch {
      this.lastError.set("Could not read this file. Try downloading it again and re-upload.");
    }
  }

  reset() {
    this.fileName.set("");
    this.fileSize.set(0);
    this.isDragging.set(false);
    this.lastError.set("");

    this.xmlText.set("");
    this.jsonPreview.set("");
    this.outputName.set("xml-export");
  }

  convertPreview() {
    this.lastError.set("");
    const xml = (this.xmlText() || "").trim();
    if (!xml) {
      this.jsonPreview.set("");
      return;
    }

    try {
      const doc = new DOMParser().parseFromString(xml, "text/xml");
      const parserError = doc.getElementsByTagName("parsererror")[0];
      if (parserError) {
        const msg = (parserError.textContent || "Invalid XML").replace(/\s+/g, " ").trim();
        this.lastError.set(`XML parse error: ${msg}`);
        this.jsonPreview.set("");
        return;
      }

      const root = doc.documentElement;
      const obj = this.nodeToObject(root);

      const out = JSON.stringify(
        { [root.nodeName]: obj },
        null,
        this.prettyJson() ? 2 : 0
      );

      this.jsonPreview.set(out);
    } catch {
      this.lastError.set("Conversion failed. Please check the XML format and try again.");
      this.jsonPreview.set("");
    }
  }

  downloadJson() {
    this.lastError.set("");
    this.convertPreview();
    const json = this.jsonPreview();
    if (!json) return;

    const name = (this.outputName() || "export").trim() || "export";
    const filename = `${this.safeName(name)}.json`;

    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    this.saveBlob(blob, filename);
  }

  copyJson() {
    const text = this.jsonPreview();
    if (!text) return;
    navigator.clipboard?.writeText(text);
  }

  // ---------------- Core: XML -> JS object ----------------
  private nodeToObject(node: Element): any {
    // attributes
    const attrs: Record<string, any> = {};
    if (this.attrMode() !== "ignore" && node.attributes?.length) {
      for (let i = 0; i < node.attributes.length; i++) {
        const a = node.attributes[i];
        const v = this.coerceValue(a.value);
        attrs[a.name] = v;
      }
    }

    // children (elements + text)
    const childElements: Element[] = [];
    const textParts: string[] = [];

    for (let i = 0; i < node.childNodes.length; i++) {
      const c = node.childNodes[i];

      if (c.nodeType === Node.ELEMENT_NODE) {
        childElements.push(c as Element);
      } else if (c.nodeType === Node.TEXT_NODE) {
        const t = (c.nodeValue ?? "");
        const trimmed = this.trimText() ? t.trim() : t;
        if (trimmed.length) textParts.push(trimmed);
      }
    }

    const textValue = textParts.join(" ").trim();

    // If no element children and no attrs: return text or empty string
    const hasAttrs = this.attrMode() !== "ignore" && Object.keys(attrs).length > 0;
    const hasChildren = childElements.length > 0;

    if (!hasChildren) {
      if (!hasAttrs) {
        if (this.textMode() === "ignore") return "";
        // raw: return coerced primitive
        return this.coerceValue(textValue);
      }

      // attrs exist + no children
      const out: any = {};
      this.applyAttributes(out, attrs);

      if (this.textMode() !== "ignore" && textValue.length) {
        this.applyText(out, textValue);
      }
      return out;
    }

    // There are element children
    const out: any = {};
    if (hasAttrs) this.applyAttributes(out, attrs);

    // group by tag name, convert each child
    const groups = new Map<string, any[]>();
    for (const el of childElements) {
      const name = el.nodeName;
      const arr = groups.get(name) ?? [];
      arr.push(this.nodeToObject(el));
      groups.set(name, arr);
    }

    for (const [name, arr] of groups.entries()) {
      out[name] = arr.length === 1 ? arr[0] : arr;
    }

    if (this.textMode() !== "ignore" && textValue.length) {
      this.applyText(out, textValue);
    }

    return out;
  }

  private applyAttributes(out: any, attrs: Record<string, any>) {
    if (this.attrMode() === "ignore") return;

    if (this.attrMode() === "object") {
      out["_attr"] = attrs;
      return;
    }

    // prefix
    const p = this.attrPrefix() || "@";
    for (const k of Object.keys(attrs)) {
      out[`${p}${k}`] = attrs[k];
    }
  }

  private applyText(out: any, textValue: string) {
    if (this.textMode() === "ignore") return;

    if (this.textMode() === "raw") {
      // if out has only attrs, store raw on #text anyway to avoid losing
      const k = (this.textKey() || "#text").trim() || "#text";
      out[k] = this.coerceValue(textValue);
      return;
    }

    // key mode
    const k = (this.textKey() || "#text").trim() || "#text";
    out[k] = this.coerceValue(textValue);
  }

  private coerceValue(v: string): any {
    const s = (v ?? "");
    const t = this.trimText() ? s.trim() : s;

    if (this.coerceBooleans()) {
      const low = t.toLowerCase();
      if (low === "true") return true;
      if (low === "false") return false;
    }

    if (this.coerceNumbers()) {
      if (/^-?\d+(\.\d+)?$/.test(t)) {
        const n = Number(t);
        if (!Number.isNaN(n)) return n;
      }
    }

    return t;
  }

  // ---------------- Utils ----------------
  private stripExt(name: string) {
    return name.replace(/\.[^.]+$/, "");
  }

  private safeName(name: string) {
    return name
      .replace(/[\/\\?%*:|"<>]/g, "-")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120);
  }

  private saveBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  private formatBytes(bytes: number) {
    if (!bytes || bytes < 0) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    let n = bytes;
    let i = 0;
    while (n >= 1024 && i < units.length - 1) {
      n = n / 1024;
      i++;
    }
    const val = i === 0 ? String(Math.round(n)) : n.toFixed(2);
    return `${val} ${units[i]}`;
  }
}
