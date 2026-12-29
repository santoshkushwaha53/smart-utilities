import { Component } from "@angular/core";
import { RouterLink } from "@angular/router";
import { IconComponent } from "../../../shared/ui/icon";

type Tool = { title: string; desc: string; link: string; icon: string; words?: string };
const t = (title: string, desc: string, link: string, icon: string, words = ""): Tool => ({ title, desc, link, icon, words });

const O = "/tools/office-tools/";
const X = "/tools/excel-tools/";
const clean = t("Clean Excel", "Remove duplicates and blank rows", X + "clean-excel", "sparkle", "duplicates trim headers");
const bank = t("Clean bank statement", "Tidy dates and categories", X + "clean-bank-statement", "office", "finance debit credit ledger");
const toXlsx = t("CSV to Excel", "Make an .xlsx file", X + "csv-to-excel", "office", "xlsx spreadsheet");
const toCsv = t("Excel to CSV", "Export a sheet", X + "excel-to-csv", "office", "xlsx spreadsheet");
const join = t("Join Excel files", "Append sheets into one", X + "excel-append", "merge", "append combine merge");
const invoice = t("Invoice maker", "Create and print an invoice", O + "invoice-generator", "edit", "billing gst vat bill");

const MAIN: Tool[] = [invoice, clean, { ...bank, title: "Bank statement" }, toXlsx, toCsv, join];
const GROUPS = [
  { title: "Excel and CSV", tools: [clean, bank, toXlsx, toCsv, join] },
  { title: "Convert data", tools: [
    t("JSON to CSV", "Open JSON as a table", O + "json-to-csv", "code"),
    t("CSV to JSON", "Turn a table into JSON", O + "csv-to-json", "code"),
    t("XML to JSON", "Convert XML", O + "xml-to-json", "code"),
    t("JSON to XML", "Convert JSON", O + "json-to-xml", "code"),
  ] },
  { title: "Documents and daily work", tools: [
    invoice,
    t("HTML to PDF", "Save a page as PDF", O + "html-to-pdf", "pdf"),
    t("Markdown to HTML", "Convert notes", O + "markdown-to-html", "code"),
    t("Rename files", "Many files at once", O + "file-renaming", "edit", "batch rename zip"),
    t("Email and text helpers", "Templates, signatures, case change", O + "email-text-utils", "edit", "signature format"),
  ] },
];

@Component({
  standalone: true,
  selector: "app-office-tools",
  imports: [RouterLink, IconComponent],
  templateUrl: "./office-tools.page.html",
  styleUrls: ["./office-tools.page.scss"],
})
export class OfficeToolsPage {
  query = "";
  readonly main = MAIN;
  readonly groups = GROUPS;
  private readonly all = GROUPS.flatMap((g) => g.tools);

  results(): Tool[] {
    const terms = this.query.toLowerCase().split(/\s+/).filter(Boolean);
    return this.all.filter((x) => {
      const text = `${x.title} ${x.desc} ${x.words}`.toLowerCase();
      return terms.every((w) => text.includes(w));
    });
  }
}
