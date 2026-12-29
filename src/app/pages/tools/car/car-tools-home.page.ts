import { Component } from "@angular/core";
import { Hub, ToolHubComponent, tool as t } from "../../../shared/ui/tool-hub";

@Component({
  standalone: true,
  selector: "app-car-tools-home",
  imports: [ToolHubComponent],
  template: `<app-tool-hub [hub]="hub" />`,
})
export class CarToolsHomePage {
  readonly hub: Hub = {
    title: "Car tools",
    tone: "car",
    search: "Search parking, fuel, contact",
    groups: [
      { title: "Parking", tools: [
        t("Find my parked car", "Save the spot, floor, photo and timer", "/tools/car/find-my-parked-car", "car", "parking locator mall airport"),
        t("Car connect", "Printable sticker so people can reach you", "/tools/car/car-connect", "chat", "emergency contact qr call"),
      ] },
      { title: "Costs", tools: [
        t("Fuel trip cost", "Distance, fuel, tolls and maintenance", "/tools/car/car-fuel-calculator", "money", "journey petrol diesel toll"),
        t("Car loan EMI", "Monthly payment for a car", "/tools/calculators/finance/emi-car-loan", "calc", "finance"),
      ] },
    ],
  };
}
