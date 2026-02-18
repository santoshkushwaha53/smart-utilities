/* =========================================================
   FILE: src/app/pages/tools/office-tools/json-to-xml/json-to-xml.page.ts
   (FULL REPLACE)
   ========================================================= */

import { CommonModule } from "@angular/common";
import { Component, computed, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterModule } from "@angular/router";

type AttrInputMode = "attrObject" | "atPrefix" | "off";
type TextInputMode = "textKey" | "off";

@Component({
  standalone: true,
  selector: "app-json-to-xml-page",
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: "./json-to-xml.page.html",
  styleUrl: "./json-to-xml.page.scss",
})
export class JsonToXmlPage {
  // copy
  privacyLine = "Privacy-first: runs locally in your browser — no uploads.";
  adsenseSafeNote = "No files are uploaded to any server. Everything stays on your device.";

  // input
  inputMode = signal<"file" | "paste">("file");
  fileName = signal<string>("");
  fileSize = signal<number>(0);
  isDragging = signal<boolean>(false);
  lastError = signal<string>("");

  jsonText = signal<string>("");

  // options
  rootName = signal<string>("root");
  itemName = signal<string>("item");

  prettyXml = signal<boolean>(true);
  indentSize = signal<number>(2);

  // Attribute + text conventions (match your XML->JSON page)
  attrMode = signal<AttrInputMode>("attrObject"); // _attr object OR @key prefix OR off
  attrObjectKey = signal<string>("_attr");        // when attrMode = attrObject
  attrPrefix = signal<string>("@");              // when attrMode = atPrefix

  textMode = signal<TextInputMode>("textKey");   // #text OR off
  textKey = signal<string>("#text");

  outputName = signal<string>("json-export");

  // preview
  xmlPreview = signal<string>("");

  // computed
  prettySize = computed(() => this.formatBytes(this.fileSize()));
  canConvert = computed(() => (this.jsonText() || "").trim().length > 0);

  setMode(mode: "file" | "paste") {
    this.inputMode.set(mode);
    this.lastError.set("");
  }

  onPickFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    void this.loadJsonFile(f);
    input.value = "";
  }

  onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(false);
    const f = ev.dataTransfer?.files?.[0];
    if (!f) return;
    void this.loadJsonFile(f);
  }

  onDragOver(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(true);
  }

  onDragLeave(ev: DragEvent) {
    ev.preventDefault();
    this.isDragging.set(false);
  }

  async loadJsonFile(file: File) {
    this.lastError.set("");

    const ok =
      file.name.toLowerCase().endsWith(".json") ||
      file.type.includes("json") ||
      file.type.includes("text");

    if (!ok) {
      this.lastError.set("Please upload a valid JSON file (.json).");
      return;
    }

    this.fileName.set(file.name);
    this.fileSize.set(file.size);

    try {
      const text = await file.text();
      this.jsonText.set(text);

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

    this.jsonText.set("");
    this.xmlPreview.set("");
    this.outputName.set("json-export");
    this.rootName.set("root");
    this.itemName.set("item");
  }

  convertPreview() {
    this.lastError.set("");
    const raw = (this.jsonText() || "").trim();
    if (!raw) {
      this.xmlPreview.set("");
      return;
    }

    let data: any;
    try {
      data = JSON.parse(raw);
    } catch (e: any) {
      this.lastError.set("JSON parse error: Please check commas, quotes, and brackets.");
      this.xmlPreview.set("");
      return;
    }

    try {
      const root = this.safeTag(this.rootName() || "root");
      const xml = this.buildXml(root, data);
      this.xmlPreview.set(this.prettyXml() ? this.prettyFormat(xml, this.indentSize()) : xml);
    } catch {
      this.lastError.set("Conversion failed. Please check your JSON structure and try again.");
      this.xmlPreview.set("");
    }
  }

  downloadXml() {
    this.lastError.set("");
    this.convertPreview();
    const xml = this.xmlPreview();
    if (!xml) return;

    const name = (this.outputName() || "export").trim() || "export";
    const filename = `${this.safeName(name)}.xml`;
    const blob = new Blob([xml], { type: "application/xml;charset=utf-8" });
    this.saveBlob(blob, filename);
  }

  copyXml() {
    const text = this.xmlPreview();
    if (!text) return;
    navigator.clipboard?.writeText(text);
  }

  // ---------------- JSON -> XML core ----------------
  private buildXml(rootTag: string, value: any): string {
    const body = this.valueToXml(rootTag, value, 0);
    return `<?xml version="1.0" encoding="UTF-8"?>\n${body}`;
  }

  private valueToXml(tag: string, value: any, depth: number): string {
    // null / undefined
    if (value === null || value === undefined) {
      return `<${tag}/>`;
    }

    // primitive
    if (typeof value !== "object") {
      return `<${tag}>${this.escape(String(value))}</${tag}>`;
    }

    // array
    if (Array.isArray(value)) {
      const itemTag = this.safeTag(this.itemName() || "item");
      const inner = value.map((v) => this.valueToXml(itemTag, v, depth + 1)).join("");
      return `<${tag}>${inner}</${tag}>`;
    }

    // object
    const { attrs, text, children } = this.splitObject(value);

    const attrStr = this.renderAttrs(attrs);

    // no children and maybe text
    const childKeys = Object.keys(children);
    const hasChildren = childKeys.length > 0;

    if (!hasChildren) {
      if (text !== null && text !== undefined && String(text).length > 0) {
        return `<${tag}${attrStr}>${this.escape(String(text))}</${tag}>`;
      }
      return `<${tag}${attrStr}/>`;
    }

    // children exist
    let inner = "";

    // if text is also present, store it first (common convention)
    if (text !== null && text !== undefined && String(text).length > 0) {
      inner += this.escape(String(text));
    }

    for (const k of childKeys) {
      const childTag = this.safeTag(k);
      inner += this.valueToXml(childTag, children[k], depth + 1);
    }

    return `<${tag}${attrStr}>${inner}</${tag}>`;
  }

  private splitObject(obj: Record<string, any>) {
    // text
    let text: any = null;
    if (this.textMode() === "textKey") {
      const tk = (this.textKey() || "#text").trim() || "#text";
      if (Object.prototype.hasOwnProperty.call(obj, tk)) text = obj[tk];
    }

    // attrs
    const attrs: Record<string, any> = {};
    if (this.attrMode() === "attrObject") {
      const ak = (this.attrObjectKey() || "_attr").trim() || "_attr";
      const a = obj[ak];
      if (a && typeof a === "object" && !Array.isArray(a)) {
        for (const key of Object.keys(a)) attrs[key] = a[key];
      }
    } else if (this.attrMode() === "atPrefix") {
      const p = this.attrPrefix() || "@";
      for (const key of Object.keys(obj)) {
        if (key.startsWith(p)) {
          attrs[key.slice(p.length)] = obj[key];
        }
      }
    }

    // children: everything else except attrs/text keys
    const children: Record<string, any> = {};
    const tk = (this.textKey() || "#text").trim() || "#text";
    const ak = (this.attrObjectKey() || "_attr").trim() || "_attr";
    const p = this.attrPrefix() || "@";

    for (const key of Object.keys(obj)) {
      if (this.textMode() === "textKey" && key === tk) continue;
      if (this.attrMode() === "attrObject" && key === ak) continue;
      if (this.attrMode() === "atPrefix" && key.startsWith(p)) continue;
      children[key] = obj[key];
    }

    return { attrs, text, children };
  }

  private renderAttrs(attrs: Record<string, any>) {
    const keys = Object.keys(attrs);
    if (!keys.length) return "";
    const parts = keys.map((k) => {
      const name = this.safeAttr(k);
      const val = this.escape(String(attrs[k]));
      return ` ${name}="${val}"`;
    });
    return parts.join("");
  }

  // ---------------- Pretty format ----------------
  private prettyFormat(xml: string, indentSize: number) {
    // super lightweight formatter (no external libs)
    const indent = " ".repeat(Math.max(0, Math.min(8, indentSize || 2)));
    const tokens = xml
      .replace(/\r\n/g, "\n")
      .replace(/>\s+</g, "><")
      .split(/(?=<)/g)
      .map((t) => t.trim())
      .filter(Boolean);

    let level = 0;
    const out: string[] = [];

    for (const t of tokens) {
      if (t.startsWith("<?xml")) {
        out.push(t);
        continue;
      }

      // closing tag
      if (t.startsWith("</")) level = Math.max(0, level - 1);

      out.push(indent.repeat(level) + t);

      // opening tag that is not self-closing
      const isOpen = /^<[^!?\/][^>]*>$/.test(t);
      const isSelf = /\/>$/.test(t) || /^<[^>]+><\/[^>]+>$/.test(t);
      if (isOpen && !isSelf) level++;
    }

    return out.join("\n") + "\n";
  }

  // ---------------- Tag + escaping ----------------
  private safeTag(name: string) {
    const s = (name || "node").trim() || "node";
    // basic XML name cleanup
    return s
      .replace(/\s+/g, "_")
      .replace(/[^A-Za-z0-9_.:-]/g, "_")
      .replace(/^[^A-Za-z_]/, "_$&");
  }

  private safeAttr(name: string) {
    return this.safeTag(name);
  }

  private escape(s: string) {
    return s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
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
