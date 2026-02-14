export type Accent = 'blue'|'pink'|'orange'|'cyan'|'purple'|'green';

export type SubhomeIcon =
  | 'lock'|'image'|'repeat'|'search'|'folder'|'code'|'qr'|'calc'|'social'|'contact';

export type SubhomeLink = {
  title: string;
  desc: string;
  path: string;
  accent: Accent;
  icon: SubhomeIcon;
  badge?: string;
};

export const SUBHOME_LINKS: readonly SubhomeLink[] = [
  {
    title:'Hashing & Security',
    desc:'Generate cryptographic hashes with 50+ algorithms including MD5, SHA-256, SHA-512, BCrypt, and HMAC.',
    path:'/tools/hash-generator',
    accent:'blue',
    icon:'lock',
  },
  {
    title:'Image Processing',
    desc:'Edit, convert, compress, and optimize images. Apply filters, add text, crop, resize, and more.',
    path:'/tools/image-tools',
    accent:'pink',
    icon:'image',
  },
  {
    title:'QR Code Generator',
    desc:'Create trending QR codes: Wi-Fi, Contact Card, Payment, Location, URL, Text, Email and Phone.',
    path:'/tools/qr-code',
    accent:'cyan',
    icon:'qr',
  },
  {
    title:'File Comparator',
    desc:'Compare text & JSON files locally. Highlight changes, ignore whitespace/case, and export diff.',
    path:'/tools/file-comparator',
    accent:'purple',
    icon:'search',
  },
  {
    title:'Daily Calculators',
    desc:'EMI, GST, Discount, Fuel cost, Salary, Currency, Price Compare & Grocery budget.',
    path:'/tools/calculators',
    accent:'orange',
    icon:'calc',
  },
  {
    title:'File Conversion',
    desc:'Convert between image formats, create PDFs, and work with office documents — all in your browser.',
    path:'/tools/file-conversion',
    accent:'orange',
    icon:'repeat',
  },
  {
    title:'Developer Utilities',
    desc:'UUID generator, JWT decoder, regex tester, URL encoder, code minifier, and formatters.',
    path:'/dev-tools',
    accent:'green',
    icon:'code',
  },
  {
    title:'Social Media Tools',
    desc:'Bios, captions, hashtags, fancy text and WhatsApp links. Fast, privacy-first.',
    path:'/tools/social',
    accent:'pink',
    icon:'social',
  },
] as const;

export function iconEmoji(i: SubhomeIcon): string {
  switch (i) {
    case 'lock': return '🔐';
    case 'image': return '🖼️';
    case 'qr': return '🔳';
    case 'search': return '🔎';
    case 'calc': return '🧮';
    case 'repeat': return '🔁';
    case 'code': return '🛠️';
    case 'social': return '✨';
    case 'contact': return '✉️';
    case 'folder': return '📁';
    default: return '📌';
  }
}
