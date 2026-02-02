/* =========================================================
   OPTION A (RECOMMENDED): Server-accurate formatters
   + CodeMirror 6 per language editor

   Install deps (Angular app):
     npm i @codemirror/state @codemirror/view @codemirror/language @codemirror/commands \
           @codemirror/autocomplete @codemirror/search @codemirror/lang-javascript \
           @codemirror/lang-html @codemirror/lang-css @codemirror/lang-python \
           @codemirror/lang-java @codemirror/lang-sql @replit/codemirror-lang-csharp

   Server (Node) is provided at bottom (optional).
   ========================================================= */


/* =========================================================
   FILE: src/app/pages/dev-tools/code-beautifiers/code-beautifiers.store.ts
   (FULL REPLACE)
   ========================================================= */
import { Injectable } from "@angular/core";
import { BehaviorSubject } from "rxjs";
import { CODE_BEAUTIFIER_TOOLS } from "./tools/tool-registry";
import type { BeautifierOptions, BeautifierTool, SqlDialect } from "./types";

type Engine = "local" | "server";

type State = {
  tools: BeautifierTool[];
  activeTool: BeautifierTool;
  input: string;
  output: string;
  busy: boolean;
  error?: string;
  options: BeautifierOptions & { engine: Engine };
};

const SERVER_ACCURATE_LANGS = new Set(["python", "java", "csharp"]);

function defaultEngineFor(tool: BeautifierTool): Engine {
  // "best accuracy" default for these languages
  if (tool.mode === "format" && SERVER_ACCURATE_LANGS.has(tool.language)) return "server";
  return "local";
}

function initialState(): State {
  const activeTool = CODE_BEAUTIFIER_TOOLS[0];
  return {
    tools: CODE_BEAUTIFIER_TOOLS,
    activeTool,
    input: activeTool.defaultInput,
    output: "",
    busy: false,
    error: undefined,
    options: {
      mode: activeTool.mode,
      language: activeTool.language,
      engine: defaultEngineFor(activeTool),
      prettier: { printWidth: 100, tabWidth: 2, semi: true, singleQuote: true, useTabs: false },
      sqlDialect: "postgresql",
      minifyPretty: false,
      jsModule: false,
    },
  };
}

@Injectable()
export class CodeBeautifiersStore {
  private readonly _state = new BehaviorSubject<State>(initialState());
  readonly state$ = this._state.asObservable();

  get snapshot(): State {
    return this._state.value;
  }

  setActiveTool(toolId: string): void {
    const st = this.snapshot;
    const tool = st.tools.find((t) => t.id === toolId);
    if (!tool) return;

    this._state.next({
      ...st,
      activeTool: tool,
      input: tool.defaultInput,
      output: "",
      error: undefined,
      options: {
        ...st.options,
        mode: tool.mode,
        language: tool.language,
        engine: defaultEngineFor(tool),
      },
    });
  }

  setInput(input: string): void {
    const st = this.snapshot;
    this._state.next({ ...st, input });
  }

  setSqlDialect(d: SqlDialect): void {
    const st = this.snapshot;
    this._state.next({ ...st, options: { ...st.options, sqlDialect: d } });
  }

  setEngine(engine: Engine): void {
    const st = this.snapshot;
    this._state.next({ ...st, options: { ...st.options, engine } });
  }

  setPrettierOption<K extends keyof NonNullable<State["options"]["prettier"]>>(
    key: K,
    value: NonNullable<State["options"]["prettier"]>[K]
  ): void {
    const st = this.snapshot;
    this._state.next({
      ...st,
      options: { ...st.options, prettier: { ...(st.options.prettier ?? {}), [key]: value } },
    });
  }

  setMinifyPretty(v: boolean): void {
    const st = this.snapshot;
    this._state.next({ ...st, options: { ...st.options, minifyPretty: v } });
  }

  setJsModule(v: boolean): void {
    const st = this.snapshot;
    this._state.next({ ...st, options: { ...st.options, jsModule: v } });
  }

  setResult(out: { output: string; error?: string }): void {
    const st = this.snapshot;
    this._state.next({ ...st, output: out.output, error: out.error, busy: false });
  }

  setBusy(busy: boolean): void {
    const st = this.snapshot;
    this._state.next({ ...st, busy, error: undefined });
  }
}
