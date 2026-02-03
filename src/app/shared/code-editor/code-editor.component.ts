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

  // ✅ theme + highlighting are reconfigurable (for dark/light toggle)
  private readonly themeCompartment = new Compartment();
  private readonly highlightCompartment = new Compartment();

  private themeObserver?: MutationObserver;

  ngAfterViewInit(): void {
    this.createEditor();
    this.watchThemeClass();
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
    this.themeObserver?.disconnect();
    this.themeObserver = undefined;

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
      parent: this.host.nativeElement,
    });
  }

  private reconfigure(): void {
    if (!this.view) return;

    const isLight = this.isLightTheme();

    this.view.dispatch({
      effects: [
        this.themeCompartment.reconfigure(this.cmTheme(isLight)),
        this.highlightCompartment.reconfigure(this.cmHighlight()),

        this.langCompartment.reconfigure(this.languageExtension(this.lang)),
        this.editableCompartment.reconfigure(EditorView.editable.of(!this.readonly)),
        this.readOnlyCompartment.reconfigure(EditorState.readOnly.of(!!this.readonly)),
        this.tabSizeCompartment.reconfigure(EditorState.tabSize.of(this.safeTabSize(this.tabSize))),
        this.placeholderCompartment.reconfigure(cmPlaceholder(this.placeholderText || "")),
      ],
    });
  }

  private baseExtensions(): any[] {
    const isLight = this.isLightTheme();

    const updateListener = EditorView.updateListener.of((u) => {
      if (!u.docChanged) return;
      const next = u.state.doc.toString();

      this.suppressEmit = true;
      this.valueChange.emit(next);
      this.suppressEmit = false;
    });

    return [
      this.themeCompartment.of(this.cmTheme(isLight)),
      this.highlightCompartment.of(this.cmHighlight()),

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

  /** ✅ Detect light theme by checking nearest .theme.theme-light wrapper */
  private isLightTheme(): boolean {
    const hostEl: HTMLElement = this.host?.nativeElement as any;
    const themeRoot = hostEl?.closest?.(".theme");
    return !!themeRoot?.classList?.contains("theme-light");
  }

  /** ✅ Watch for theme toggle on the nearest .theme wrapper (not documentElement) */
  private watchThemeClass(): void {
    const hostEl: HTMLElement = this.host?.nativeElement as any;
    const themeRoot: HTMLElement | null = hostEl?.closest?.(".theme") ?? null;

    if (!themeRoot) return;

    this.themeObserver = new MutationObserver(() => {
      this.reconfigure();
    });

    this.themeObserver.observe(themeRoot, { attributes: true, attributeFilter: ["class"] });
  }

  /** ✅ Theme: always readable + uses CSS vars from component scss */
  private cmTheme(isLight: boolean) {
    return EditorView.theme(
      {
        "&": {
          height: "100%",
          width: "100%",
          color: "var(--cmText)",
          backgroundColor: "transparent",
          fontSize: "13px",
          outline: "none",
        },

        ".cm-editor": { height: "100%" },

        ".cm-scroller": {
          fontFamily:
            'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
          lineHeight: "1.55",
          backgroundColor: "var(--cmBg)",
        },

        ".cm-content": { padding: "12px" },

        /* ✅ Force ALL normal text visible (fixes your “too black / missing text”) */
        ".cm-line": { color: "var(--cmText)" },

        ".cm-gutters": {
          backgroundColor: "transparent",
          borderRight: "1px solid var(--cmBorder)",
          color: "var(--cmGutterText)",
        },

        ".cm-activeLine": { backgroundColor: "var(--cmActiveLine)" },
        ".cm-activeLineGutter": { backgroundColor: "var(--cmActiveLine)" },

        ".cm-selectionBackground": { backgroundColor: "var(--cmSelection) !important" },
        ".cm-cursor": { borderLeftColor: "var(--cmCursor)" },
        ".cm-placeholder": { color: "var(--cmPlaceholder)" },
      },
      { dark: !isLight }
    );
  }

  /** ✅ Highlighting: uses built-in default style (no @codemirror/highlight needed) */
  private cmHighlight() {
    return syntaxHighlighting(defaultHighlightStyle, { fallback: true });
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
