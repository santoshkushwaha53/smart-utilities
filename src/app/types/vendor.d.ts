// FILE: src/types/vendor.d.ts

declare module "csso" {
  export type MinifyOptions = {
    restructure?: boolean;
    comments?: boolean | "exclamation";
    sourceMap?: boolean;
    filename?: string;
  };

  export type MinifyResult = {
    css: string;
    map?: any;
    stats?: any;
  };

  const csso: {
    minify(css: string, options?: MinifyOptions): MinifyResult;
  };

  export default csso;
}

declare module "html-minifier-terser" {
  export type HtmlMinifierOptions = {
    collapseWhitespace?: boolean;
    removeComments?: boolean;
    removeRedundantAttributes?: boolean;
    removeEmptyAttributes?: boolean;
    minifyCSS?: boolean | ((text: string, type?: string) => string);
    minifyJS?: boolean | ((text: string, inline?: boolean) => string);
  } & Record<string, unknown>;

  export function minify(input: string, options?: HtmlMinifierOptions): Promise<string>;
}
