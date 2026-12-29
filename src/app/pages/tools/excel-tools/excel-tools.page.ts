import { Component } from "@angular/core";
import { Hub, ToolHubComponent, tool as t } from "../../../shared/ui/tool-hub";

@Component({
  standalone: true,
  selector: "app-excel-tools-page",
  imports: [ToolHubComponent],
  template: `<app-tool-hub [hub]="hub" />`,
})
export class ExcelToolsPage {
  readonly hub: Hub = {
    title: "Excel tools",
    tone: "office",
    search: "Search Excel tools",
    groups: [
      { title: "Tidy up", tools: [
        t("Excel beautifier", "Make a messy sheet look professional", "/tools/excel-tools/excel-beautifier", "sparkle", "format style"),
        t("Clean my Excel sheet", "Remove duplicates and blank rows, fix headers", "/tools/excel-tools/clean-excel", "edit", "trim"),
        t("Clean bank statement", "Tidy dates, debits and credits", "/tools/excel-tools/clean-bank-statement", "money", "finance ledger"),
      ] },
      { title: "Convert and join", tab: "Convert", tools: [
        t("CSV to Excel", "Make an .xlsx file", "/tools/excel-tools/csv-to-excel", "office", "xlsx"),
        t("Excel to CSV", "Export a sheet", "/tools/excel-tools/excel-to-csv", "office", "xlsx"),
        t("Join Excel files", "Append sheets into one", "/tools/excel-tools/excel-append", "merge", "combine append"),
      ] },
    ],
    note: "Your files stay on your device.",
  };
}
