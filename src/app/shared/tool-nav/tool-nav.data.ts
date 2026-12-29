export interface NavLink {
  title: string;
  path: string;
}

export interface NavGroup {
  title: string;
  path: string;
  links: NavLink[];
}

const group = (title: string, path: string, links: string[]): NavGroup => ({
  title,
  path,
  links: links.map((l) => {
    const [name, to] = l.split('|');
    return { title: name, path: to.startsWith('/') ? to : `${path}/${to}` };
  }),
});

export const NAV_GROUPS: NavGroup[] = [
  group('PDF tools', '/tools/pdf', ['Merge PDF|merge', 'Split PDF|split', 'PDF to images|to-images', 'Images to PDF|from-images', 'Rotate PDF|rotate', 'Delete pages|delete-pages']),
  group('Image tools', '/tools/image-tools', ['Crop image|crop', 'JPG to PNG|jpg-to-png', 'PNG to JPG|png-to-jpg', 'To WebP|to-webp', 'QR codes|/tools/qr', 'Images to PDF|/tools/pdf/from-images']),
  group('Audio and video', '/tools/audio-video-studio', ['Trim video|video-trim-split', 'Extract audio|extract-audio', 'Resize video|resize-aspect', 'Video editor|video-editor']),
  group('Calculators', '/tools/calculators', ['EMI|finance/emi', 'GST|shopping/gst', 'CTC|ctc-calculator', 'Salary|work/salary', 'Income tax|work/income-tax', 'SIP|finance/sip', 'Currency|currency-converter-forecast']),
  group('Office tools', '/tools/office-tools', ['CSV to Excel|csv-to-excel', 'Excel to CSV|excel-to-csv', 'JSON to CSV|json-to-csv', 'CSV to JSON|csv-to-json', 'PDF tools|/tools/pdf']),
  group('Security tools', '/tools/security', ['Password generator|password-generator', 'Password safety|password-safety-lab', 'Security headers|headers-analyzer', 'CORS checker|cors-validator', 'Web trust|/tools/web-trust']),
  group('Web trust', '/tools/web-trust', ['Speed test|internet-speed-test', 'Device check|device-security-check', 'Data usage|data-usage-calculator', 'Security tools|/tools/security']),
  group('Car tools', '/tools/car', ['Fuel trip cost|car-fuel-calculator', 'Find parked car|find-my-parked-car', 'Car connect|car-connect', 'EMI for a car|/tools/calculators/finance/emi-car-loan']),
  group('File converters', '/tools/file-conversion', ['CSV to Excel|/tools/office-tools/csv-to-excel', 'Excel to CSV|/tools/office-tools/excel-to-csv', 'JSON to CSV|/tools/office-tools/json-to-csv', 'PDF tools|/tools/pdf']),
  group('Excel tools', '/tools/excel-tools', ['Clean Excel|clean-excel', 'CSV to Excel|csv-to-excel', 'Excel to CSV|excel-to-csv', 'Join files|excel-append']),
  group('QR codes', '/tools/qr', ['Website link|url', 'Wi-Fi|wifi', 'Contact card|contact', 'WhatsApp|whatsapp', 'Email|email']),
];

/** pages outside a category still get a way onwards */
export const DEFAULT_GROUP = group('All tools', '/tools', ['PDF tools|/tools/pdf', 'Image tools|/tools/image-tools', 'Calculators|/tools/calculators', 'QR codes|/tools/qr', 'Security tools|/tools/security']);
