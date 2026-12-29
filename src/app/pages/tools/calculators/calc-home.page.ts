import { Component, inject } from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import { CALC_CARDS } from "./calc-catalog";
import { IconComponent } from "../../../shared/ui/icon";

type Tool = { title: string; desc: string; link: string; icon: string; words?: string };
const t = (title: string, desc: string, link: string, icon: string, words = ""): Tool => ({ title, desc, link, icon, words });

const C = "/tools/calculators/";
const FOLDER: Record<string, string> = { Finance: "finance", Work: "work", Shopping: "shopping", Combo: "shopping" };
/** slug, short name, one-line description */
const NAMES: Record<string, [string, string]> = {
  "emi": ["EMI", "Monthly loan payment"], "loan-eligibility": ["Loan eligibility", "How much you can borrow"],
  "simple-interest": ["Simple interest", "Interest on the principal"], "compound-interest": ["Compound interest", "Interest on interest"],
  "sip": ["SIP", "Monthly investment growth"], "fd": ["Fixed deposit", "Maturity amount"], "rd": ["Recurring deposit", "Maturity amount"],
  "emi-car-loan": ["Car loan EMI", "Monthly car payment"], "cc-balance-transfer": ["Card balance transfer", "Cost of moving a balance"],
  "loan-transfer": ["Loan refinance", "Is switching worth it?"],
  "emi-home-loan": ["Home loan EMI", "Monthly home payment"], "emi-personal-loan": ["Personal loan EMI", "Monthly payment"],
  "emi-credit-card-loan": ["Card loan EMI", "Monthly payment"], "cc-cash-withdrawal": ["Card cash withdrawal", "Fees and interest"],
  "salary": ["Salary", "Take-home pay"], "income-tax": ["Income tax", "Quick estimate"], "hra": ["HRA exemption", "India"],
  "pf": ["PF / EPF", "Employee and employer"], "gratuity": ["Gratuity", "India"], "ctc-to-inhand": ["CTC to in-hand", "Payroll estimate"],
  "inhand-to-ctc": ["In-hand to CTC", "Reverse estimate"], "salary-hike": ["Salary hike", "Your appraisal in numbers"],
  "hourly-rate": ["Hourly rate", "From a monthly salary"], "overtime-pay": ["Overtime pay", "Extra hours"],
  "leave-encashment": ["Leave encashment", "Value of unused leave"], "notice-period-buyout": ["Notice buyout", "Cost of leaving early"],
  "wfh-cost": ["Work from home cost", "Internet, power and meals"], "commute-cost": ["Commute cost", "Office days per month"],
  "discount": ["Discount", "Price after discount"], "percentage-off": ["Percentage off", "Work out the saving"],
  "unit-price": ["Unit price", "Which pack is cheaper"], "price-compare": ["Price compare", "Compare two offers"],
  "grocery-budget": ["Grocery budget", "Plan your spend"], "gst": ["GST", "Add or remove tax"],
  "gst-discount": ["GST and discount", "Both in one go"], "discount-tax": ["Discount and tax", "Final price"],
  "profit-margin": ["Profit margin", "Cost and selling price"],
};
const ICON: Record<string, string> = { Money: "money", Work: "work", Shopping: "bag" };

function group(title: string, cats: string[]) {
  const icon = ICON[title.split(" ")[0]];
  const tools = CALC_CARDS.filter((c) => cats.includes(c.category)).map((c) => {
    const [name, desc] = NAMES[c.slug] ?? [c.title, c.desc];
    return t(name, desc, C + FOLDER[c.category] + "/" + c.slug, icon, `${c.title} ${c.keywords.join(" ")}`);
  });
  return { title, tools };
}

const GROUPS = [group("Money and loans", ["Finance"]), group("Work and tax", ["Work"]), group("Shopping and GST", ["Shopping", "Combo"])];
GROUPS[0].tools.push(t("Currency converter", "Live rates and forecast", C + "currency-converter-forecast", "calc", "exchange forex"));

GROUPS[2].tools.push(t("Fuel trip cost", "Fuel, toll and time for a drive", "/tools/car/car-fuel-calculator", "bag", "petrol diesel journey mileage"));

// CTC has its own full page
Object.assign(GROUPS[1].tools.find((x) => x.link === C + "work/ctc-to-inhand")!, {
  title: "CTC calculator", desc: "Full breakup and in-hand", link: C + "ctc-calculator", words: "ctc salary offer in hand take home breakup pf gratuity",
});

const find = (path: string) => GROUPS.flatMap((g) => g.tools).find((x) => x.link === C + path)!;
const MAIN: Tool[] = ["finance/emi", "shopping/gst", "finance/sip", "ctc-calculator", "work/income-tax", "shopping/discount"]
  .map(find).map((x) => (x.title === "GST" ? { ...x, icon: "percent" } : x));

@Component({
  standalone: true,
  selector: "app-calc-home",
  imports: [RouterLink, IconComponent],
  templateUrl: "./calc-home.page.html",
  styleUrls: ["./calc-home.page.scss"],
})
export class CalcHomePage {
  private readonly router = inject(Router);
  query = "";
  tab = 0;
  readonly main = MAIN;
  readonly groups = GROUPS;
  readonly count = GROUPS.reduce((n, g) => n + g.tools.length, 0);
  /** big symbol on the popular tiles */
  readonly marks = ["₹", "%", "↗", "💼", "🧾", "🏷️"];
  private readonly all = GROUPS.flatMap((g) => g.tools);

  go(): void {
    const first = this.query.trim() ? this.results()[0] : undefined;
    if (first) this.router.navigateByUrl(first.link);
  }

  results(): Tool[] {
    const terms = this.query.toLowerCase().split(/\s+/).filter(Boolean);
    return this.all.filter((x) => {
      const text = `${x.title} ${x.desc} ${x.words}`.toLowerCase();
      return terms.every((w) => text.includes(w));
    });
  }
}
