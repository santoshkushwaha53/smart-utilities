import { Component } from "@angular/core";
import { Hub, ToolHubComponent, tool as t } from "../../../shared/ui/tool-hub";

@Component({
  standalone: true,
  selector: "app-file-conversion-home",
  imports: [ToolHubComponent],
  template: `<app-tool-hub [hub]="hub" />`,
})
export class FileConversionHomePage {
  readonly hub: Hub = {
    title: "File converters",
    tone: "office",
    search: "Search converters, e.g. CSV or PDF",
    groups: [
      { title: "Spreadsheets", tools: [
        t("Excel to CSV", "Export a sheet", "/tools/office-tools/excel-to-csv", "office", "xlsx"),
        t("CSV to Excel", "Make an .xlsx file", "/tools/office-tools/csv-to-excel", "office", "xlsx"),
      ] },
      { title: "Data formats", tab: "Data", tools: [
        t("JSON to CSV", "Open JSON as a table", "/tools/office-tools/json-to-csv", "code"),
        t("CSV to JSON", "Turn a table into JSON", "/tools/office-tools/csv-to-json", "code"),
        t("XML to JSON", "Convert XML", "/tools/office-tools/xml-to-json", "code"),
        t("JSON to XML", "Convert JSON", "/tools/office-tools/json-to-xml", "code"),
      ] },
      { title: "Documents", tools: [
        t("Markdown to HTML", "Convert notes", "/tools/office-tools/markdown-to-html", "code"),
        t("HTML to PDF", "Save a page as PDF", "/tools/office-tools/html-to-pdf", "pdf"),
        t("Word to PDF", "Turn a .docx into PDF", "/tools/pdf/word-to-pdf", "pdf", "doc docx"),
        t("PDF to Word", "Get an editable file", "/tools/pdf/pdf-to-word", "edit", "doc docx"),
        t("Images to PDF", "Photos into one file", "/tools/pdf/from-images", "image", "jpg png"),
      ] },
    ],
    note: "Your files stay on your device.",
  };
}
