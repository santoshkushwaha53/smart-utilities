import { Component } from "@angular/core";
import { RouterLink } from "@angular/router";
import { IconComponent } from "../../../shared/ui/icon";

type Tool = { title: string; desc: string; link: string; icon: string; words?: string };
const t = (title: string, desc: string, link: string, icon: string, words = ""): Tool => ({ title, desc, link, icon, words });

const D = "/dev-tools/";
const F = D + "data-formatters/";
const Q = D + "db-query/";
const B = D + "code-beautifiers/";
const json = t("JSON", "Format and check", F + "json", "code", "beautify validate minify");
const sql = t("SQL", "Readable queries", Q + "sql-beautifier", "database", "beautify format database");
const js = t("JavaScript", "Format code", B + "js-formatter", "code", "beautify minify");
const css = t("CSS", "Format code", B + "css-formatter", "code", "beautify minify");
const color = t("Color lab", "Pick and convert colours", "/tools/dev-tools/color-lab", "image", "colour palette");
const favicon = t("Favicon", "Icons for your site", "/tools/dev-tools/favicon", "image", "app icon");

const MAIN: Tool[] = [json, sql, js, css, color, favicon];
const GROUPS = [
  { title: "Data formats", tools: [
    json,
    t("XML", "Format and check", F + "xml", "code"),
    t("YAML", "Format and check", F + "yaml", "code"),
    t("CSV", "View and clean", F + "csv", "office"),
    t("INI", "Tidy config files", F + "ini", "code", "properties"),
    t("Markdown", "Format text", F + "md", "edit"),
    t("Clean text", "Remove extra spaces", F + "clean", "sparkle"),
  ] },
  { title: "Database", tools: [
    { ...sql, title: "SQL beautifier" },
    t("PostgreSQL", "Format queries", Q + "postgresql-formatter", "database"),
    t("SQL Server", "Format queries", Q + "sqlserver-formatter", "database"),
    t("Explain helper", "Understand a query", Q + "sql-explain-helper", "database"),
    t("JSON to SQL", "Make insert statements", Q + "json-to-sql", "database"),
  ] },
  { title: "Site and design", tools: [
    t("Validation and lint", "Check for mistakes", D + "validation-lint", "sparkle", "validate"),
    t("Sitemap and robots", "For search engines", D + "sitemap-generator", "layers", "seo xml"),
    t("Device preview", "Your site on mobile", "/tools/dev-tools/device-preview", "screen", "responsive mobile iphone android tablet simulator"),
    { ...favicon, title: "Favicon and app icons" },
    t("Logo maker", "Simple logos", "/tools/dev-tools/logo-maker", "image"),
    color,
    t("Emoji designer", "Organise emoji sets", D + "emoji-categories-designer", "edit"),
    t("FileSeeker Pro", "Search inside files", D + "file-seeker-pro", "search"),
  ] },
];

@Component({
  standalone: true,
  selector: "app-dev-tools-home",
  imports: [RouterLink, IconComponent],
  templateUrl: "./dev-tools-home.page.html",
  styleUrls: ["./dev-tools-home.page.scss"],
})
export class DevToolsHomePage {
  query = "";
  readonly languages = [
    ["JavaScript", "js"], ["TypeScript", "ts"], ["HTML", "html"], ["CSS", "css"],
    ["SQL", "sql"], ["C#", "csharp"], ["Java", "java"], ["Python", "python"],
  ].map(([name, id]) => ({ name, link: B + id + "-formatter" }));
  readonly main = MAIN;
  readonly groups = GROUPS;
  private readonly all = [
    ...GROUPS.flatMap((g) => g.tools),
    ...this.languages.map((l) => t(l.name + " formatter", "Format or minify code", l.link, "code", "beautify minify")),
  ].filter((x, i, list) => list.findIndex((y) => y.link === x.link) === i);

  results(): Tool[] {
    const terms = this.query.toLowerCase().split(/\s+/).filter(Boolean);
    return this.all.filter((x) => {
      const text = `${x.title} ${x.desc} ${x.words}`.toLowerCase();
      return terms.every((w) => text.includes(w));
    });
  }
}
