import { Component, computed, input } from "@angular/core";

const PATHS: Record<string, string> = {
  home: "m4 11 8-7 8 7v9H4z",
  pdf: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 8.5h.01",
  video: "M4 6h11v12H4zM15 10l5-3v10l-5-3",
  office: "M4 5h16v14H4zM4 10h16M10 5v14",
  calc: "M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01",
  code: "m9 8-4 4 4 4M15 8l4 4-4 4",
  qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h3v3h-3zM20 17v3h-3",
  merge: "M8 4v5a4 4 0 0 0 4 4v7M16 4v5a4 4 0 0 1-4 4",
  compress: "M12 3v6m0 0 3-3m-3 3L9 6M12 21v-6m0 0 3 3m-3-3-3 3M4 12h16",
  split: "M12 3v18M8 8l-4 4 4 4M16 8l4 4-4 4",
  edit: "M4 20h16M6 15l9-9 3 3-9 9H6z",
  lock: "M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3",
  unlock: "M6 11h12v9H6zM8 11V8a4 4 0 0 1 7.5-2",
  trash: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13",
  rotate: "M20 12a8 8 0 1 1-2.5-5.8M20 3v4h-4",
  search: "M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM16 16l4 4",
  menu: "M4 7h16M4 12h16M4 17h16",
  moon: "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.500z",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.500 1.5M6.5 17.5 5 19",
  crop: "M7 3v14h14M3 7h14v14",
  scissors: "M9 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM9 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM8.5 8.5 20 18M8.5 15.5 20 6",
  music: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  mic: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
  screen: "M3 5h18v12H3zM9 21h6",
  expand: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
  device: "M7 3h10v18H7zM11 18h2",
  download: "M12 4v11M7 10l5 5 5-5M5 20h14",
  upload: "M12 20V9M7 14l5-5 5 5M5 4h14",
  layers: "M12 3 3 8l9 5 9-5zM3 13l9 5 9-5",
  close: "m6 6 12 12M18 6 6 18",
  back: "m14 6-6 6 6 6",
  money: "M3 6h18v12H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  work: "M4 8h16v11H4zM9 8V5h6v3M4 13h16",
  bag: "M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2",
  percent: "M19 5 5 19M7 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM17 14.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  sparkle: "m12 4 2 6 6 2-6 2-2 6-2-6-6-2 6-2z",
  database: "M5 6c0-4 14-4 14 0s-14 4-14 0v12c0 4 14 4 14 0V6M5 12c0 4 14 4 14 0",
  barcode: "M4 6v12M7 6v12M10 6v12M14 6v12M17 6v12M20 6v12",
  share: "M18 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM6 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM18 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM8.6 10.6l6.8-3.200M8.600 13.400l6.800 3.200",
  chat: "M4 5h16v11H9l-5 4z",
  camera: "M4 8h4l2-3h4l2 3h4v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z",
  shield: "M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6zM9 12l2 2 4-4",
  coin: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v8M10 10h4M10 14h4",
  car: "M5 17v2M19 17v2M4 17h16v-5l-2-5H6l-2 5zM4 12h16M7.500 14.500h.01M16.500 14.500h.01",
  grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.500h.01",
  mail: "M3 6h18v12H3zM3 7l9 7 9-7",
  more: "M5 12h.01M12 12h.01M19 12h.01",
};

@Component({
  selector: "su-icon",
  standalone: true,
  template: `<svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="d()" /></svg>`,
  styles: [
    `:host{display:inline-flex;width:22px;height:22px;flex:none}
     svg{width:100%;height:100%;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}`,
  ],
})
export class IconComponent {
  readonly name = input.required<string>();
  readonly d = computed(() => PATHS[this.name()] ?? PATHS["more"]);
}
