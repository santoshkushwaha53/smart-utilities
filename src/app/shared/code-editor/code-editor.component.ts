/* =========================================================
   FILE: src/app/shared/code-editor/code-editor.component.ts
   (FULL REPLACE)
   ========================================================= */
import { CommonModule } from "@angular/common";
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
} from "@angular/core";

import { Compartment, EditorState } from "@codemirror/state";
import { EditorView, keymap, placeholder as cmPlaceholder } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { indentOnInput, syntaxHighlighting, defaultHighlightStyle } from "@codemirror/language";
import { searchKeymap, highlightSelectionMatches } from "@codemirror/search";
import { autocompletion, completionKeymap } from "@codemirror/autocomplete";

import { javascript } from "@codemirror/lang-javascript";
import { html as cmHtml } from "@codemirror/lang-html";
import { css as cmCss } from "@codemirror/lang-css";
import { python as cmPython } from "@codemirror/lang-python";
import { java as cmJava } from "@codemirror/lang-java";
import { sql as cmSql } from "@codemirror/lang-sql";
import { csharp as cmCsharp } from "@replit/codemirror-lang-csharp";

type Lang = "javascript" | "typescript" | "html" | "css" | "sql" | "python" | "java" | "csharp";

@Component({
  selector: "app-code-editor",
  standalone: true,
  imports: [CommonModule],
  template: `<div #host class="cmHost"></div>`,
  styleUrl: "./code-editor.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CodeEditorComponent implements AfterViewInit, OnChanges, OnDestroy {
  // ✅ Use any to avoid HTMLElement typing errors in non-DOM TS configs
  @ViewChild("host", { static: true }) host!: ElementRef<any>;

  @Input({ required: true }) value = "";
  @Input() readonly = false;
  @Input() lang: Lang = "javascript";
  @Input() tabSize = 2;
  @Input() placeholderText = "";

  @Output() valueChange = new EventEmitter<string>();

  private view?: EditorView;
  private suppressEmit = false;

  private readonly langCompartment = new Compartment();
  private readonly editableCompartment = new Compartment();
  private readonly readOnlyCompartment = new Compartment();
  private readonly tabSizeCompartment = new Compartment();
  private readonly placeholderCompartment = new Compartment();

  ngAfterViewInit(): void {
    this.createEditor();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.view) return;

    if (changes["lang"] || changes["readonly"] || changes["tabSize"] || changes["placeholderText"]) {
      this.reconfigure();
    }

    if (changes["value"] && !this.suppressEmit) {
      const next = String(this.value ?? "");
      const cur = this.view.state.doc.toString();
      if (next !== cur) {
        this.view.dispatch({ changes: { from: 0, to: cur.length, insert: next } });
      }
    }
  }

  ngOnDestroy(): void {
    this.view?.destroy();
    this.view = undefined;
  }

  private createEditor(): void {
    const state = EditorState.create({
      doc: String(this.value ?? ""),
      extensions: this.baseExtensions(),
    });

    this.view = new EditorView({
      state,
      parent: this.host.nativeElement, // host is a real DOM element at runtime
    });
  }

  private reconfigure(): void {
    if (!this.view) return;

    this.view.dispatch({
      effects: [
        this.langCompartment.reconfigure(this.languageExtension(this.lang)),
        this.editableCompartment.reconfigure(EditorView.editable.of(!this.readonly)),
        this.readOnlyCompartment.reconfigure(EditorState.readOnly.of(!!this.readonly)),
        this.tabSizeCompartment.reconfigure(EditorState.tabSize.of(this.safeTabSize(this.tabSize))),
        this.placeholderCompartment.reconfigure(cmPlaceholder(this.placeholderText || "")),
      ],
    });
  }

  private baseExtensions(): any[] {
    const theme = EditorView.theme(
      {
        "&": {
          height: "100%",
          width: "100%",
          color: "rgba(245,248,255,0.94)",
          backgroundColor: "transparent",
          fontSize: "13px",
          outline: "none",
        },
        ".cm-scroller": {
          fontFamily:
            'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
          lineHeight: "1.45",
        },
        ".cm-content": { padding: "12px" },
        ".cm-gutters": {
          backgroundColor: "transparent",
          borderRight: "1px solid rgba(255,255,255,0.08)",
          color: "rgba(245,248,255,0.55)",
        },
        ".cm-activeLine": { backgroundColor: "rgba(255,255,255,0.04)" },
        ".cm-selectionBackground": { backgroundColor: "rgba(92,255,178,0.14) !important" },
        ".cm-cursor": { borderLeftColor: "rgba(92,255,178,0.85)" },
        ".cm-placeholder": { color: "rgba(245,248,255,0.55)" },
      },
      { dark: true }
    );

    const updateListener = EditorView.updateListener.of((u) => {
      if (!u.docChanged) return;
      const next = u.state.doc.toString();

      // prevent feedback loop
      this.suppressEmit = true;
      this.valueChange.emit(next);
      this.suppressEmit = false;
    });

    return [
      theme,
      syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
      indentOnInput(),
      history(),
      highlightSelectionMatches(),
      autocompletion(),
      keymap.of([...defaultKeymap, ...historyKeymap, ...completionKeymap, ...searchKeymap]),
      updateListener,

      this.langCompartment.of(this.languageExtension(this.lang)),
      this.editableCompartment.of(EditorView.editable.of(!this.readonly)),
      this.readOnlyCompartment.of(EditorState.readOnly.of(!!this.readonly)),
      this.tabSizeCompartment.of(EditorState.tabSize.of(this.safeTabSize(this.tabSize))),
      this.placeholderCompartment.of(cmPlaceholder(this.placeholderText || "")),
    ];
  }

  private safeTabSize(v: number): number {
    const n = Number(v);
    if (!Number.isFinite(n)) return 2;
    return Math.max(1, Math.min(8, n));
  }

  private languageExtension(lang: Lang): any {
    switch (lang) {
      case "javascript":
        return javascript({ typescript: false });
      case "typescript":
        return javascript({ typescript: true });
      case "html":
        return cmHtml();
      case "css":
        return cmCss();
      case "python":
        return cmPython();
      case "java":
        return cmJava();
      case "sql":
        return cmSql();
      case "csharp":
        return cmCsharp();
    }
  }
}
