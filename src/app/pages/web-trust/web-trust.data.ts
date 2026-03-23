export interface WebTrustToolItem {
  id: string;
  slug: string;
  title: string;
  short: string;
  description: string;
  icon: string;
  accent: 'saffron' | 'green' | 'navy' | 'purple' | 'rose' | 'cyan';
 category: 'Website Safety' | 'Website Intelligence' | 'Network & Speed' | 'Web Trust & Security';
  badge?: string;
  seoTitle: string;
  seoDescription: string;
  heroKicker: string;
  features: string[];
  faqs: Array<{ q: string; a: string }>;
  route?: string; // custom route for fully working pages
}

export const WEB_TRUST_TOOLS: WebTrustToolItem[] = [
  
  
  {
    id: 'website-safety-checker',
    slug: 'website-safety-checker',
    title: 'Website Safety Checker',
    short: 'Check whether a website looks safe, risky, or suspicious.',
    description:
      'Analyze trust signals like HTTPS, domain age, redirects, suspicious patterns, policy pages, and reputation clues to help users assess whether a website deserves caution.',
    icon: '🛡️',
    accent: 'navy',
    category: 'Website Safety',
    badge: 'Popular',
    seoTitle: 'Website Safety Checker – Check if a Site Looks Genuine or Suspicious',
    seoDescription:
      'Check common website trust signals including HTTPS, domain age, redirects, policy pages, suspicious patterns, and website reputation clues.',
    heroKicker: 'Website Safety',
    features: [
      'Trust summary card',
      'HTTPS and security checks',
      'Domain age and expiry overview',
      'Redirect and canonical checks',
      'Contact, privacy, and terms page detection',
      'Suspicious pattern highlights',
      'Beginner-friendly explanation',
    ],
    faqs: [
      {
        q: 'Can this tool guarantee a website is safe?',
        a: 'No. It can highlight trust signals and risk signals, but it cannot guarantee safety. Users should still be careful before making payments, downloading files, or sharing personal details.',
      },
      {
        q: 'What kind of warning signs can be shown?',
        a: 'Examples include a very new domain, missing legal pages, unusual redirects, broken trust signals, lookalike brand names, or suspicious page patterns.',
      },
    ],
  },
  

  /*
  {
    id: 'domain-origin-checker',
    slug: 'domain-origin-checker',
    title: 'Domain Origin Checker',
    short: 'See domain age, registrar, country, IP, hosting, and origin clues.',
    description:
      'Help users understand where a website comes from by surfacing domain registration details, IP origin, ASN, nameservers, SSL basics, and other technical identity signals.',
    icon: '🌍',
    accent: 'green',
    category: 'Website Intelligence',
    badge: 'SEO Ready',
    seoTitle: 'Domain Origin Checker – Find Website Registration, Hosting and Origin',
    seoDescription:
      'Check website origin details such as domain age, registrar, nameservers, IP, hosting country, ASN, and technical identity clues.',
    heroKicker: 'Website Intelligence',
    features: [
      'Domain age and registration view',
      'Registrar and nameserver summary',
      'IP and ASN lookup layout',
      'Hosting/CDN summary',
      'SSL and HTTPS overview',
      'Origin explanation for beginners',
    ],
    faqs: [
      {
        q: 'Does website origin mean the business is located there?',
        a: 'Not always. A site can be hosted in one country, registered in another, and operated by a business somewhere else. This tool should present clues, not assumptions.',
      },
      {
        q: 'Why does a website use a CDN or cloud provider?',
        a: 'Many legitimate websites use cloud hosting or CDNs for performance and security. That alone is not a red flag.',
      },
    ],
  },
  */

  /*
  {
    id: 'website-history-snapshot',
    slug: 'website-history-snapshot',
    title: 'Website History Snapshot',
    short: 'View timeline-style website identity and history highlights.',
    description:
      'Show users a simple timeline page with first-seen information, key technical changes, archive references, and visible trust evolution across time.',
    icon: '🕘',
    accent: 'purple',
    category: 'Website Intelligence',
    badge: 'New',
    seoTitle: 'Website History Snapshot – Website Timeline, Identity and Change Overview',
    seoDescription:
      'Explore a simplified website history view with archive references, technical changes, and trust-related timeline insights.',
    heroKicker: 'Website History',
    features: [
      'Timeline layout',
      'First-seen and age summary',
      'Technical change notes',
      'Archive/history section',
      'Brand consistency review',
      'Trust evolution summary',
    ],
    faqs: [
      {
        q: 'Can history help identify scam websites?',
        a: 'Sometimes. Very new domains, rapidly changing content, or inconsistent branding can be caution signals, but they do not prove fraud on their own.',
      },
      {
        q: 'What if a site has no public history?',
        a: 'That can happen with newer websites. A lack of history should be treated as limited evidence rather than proof of danger.',
      },
    ],
  },
  */

  {
    id: 'internet-speed-test',
    slug: 'internet-speed-test',
    title: 'Internet Speed Test',
    short: 'Check download, upload, latency, and browsing quality.',
    description:
      'A clean speed test experience that helps users measure internet performance and understand suitability for browsing, streaming, calls, and downloads.',
    icon: '🚀',
    accent: 'cyan',
    category: 'Network & Speed',
    badge: 'Utility',
    route: '/tools/web-trust/internet-speed-test',
    seoTitle: 'Internet Speed Test – Check Download, Upload and Latency',
    seoDescription:
      'Measure download speed, upload speed, ping, and practical internet quality for browsing, streaming, video calls, and more.',
    heroKicker: 'Network & Speed',
    features: [
      'Download and upload result cards',
      'Latency and jitter placeholders',
      'Quality summary for browsing and streaming',
      'Modern test workspace',
      'Mobile-friendly UI',
      'Future API integration ready',
    ],
    faqs: [
      {
        q: 'What is a good internet speed?',
        a: 'That depends on what the user is doing. Browsing needs much less than streaming 4K video or large cloud uploads. The page should explain speed in practical terms.',
      },
      {
        q: 'Why do results change between tests?',
        a: 'Wi-Fi quality, device load, server distance, background apps, and network congestion can all affect speed test results.',
      },
    ],
  },
  {
  id: 'device-security-check',
  slug: 'device-security-check',
  title: 'Device Security Check',
  short: 'Check browser permissions, storage pressure, and suspicious selected files.',
  description:
    'A privacy-friendly browser-based security check that reviews real browser-visible signals such as permission exposure, security context, local storage pressure, device hints, and suspicious files or folders selected by the user.',
  icon: '🛡️',
  accent: 'cyan',
  category: 'Web Trust & Security',
  badge: 'Utility',
  route: '/tools/web-trust/device-security-check',
  seoTitle: 'Device Security Check – Browser Permissions, Storage Risk and Suspicious File Scan',
  seoDescription:
    'Check real browser permissions, security context, storage pressure, device signals, and suspicious selected files with a privacy-friendly device security page.',
  heroKicker: 'Web Trust & Security',
  features: [
    'Real browser permission audit',
    'Secure context and browser safety checks',
    'Storage usage and pressure insights',
    'Suspicious file and folder scan',
    'Security score with issue breakdown',
    'Mobile-friendly responsive UI',
  ],
  faqs: [
    {
      q: 'Can this page scan my full device for malware?',
      a: 'No. A normal website cannot silently inspect all installed software, processes, or system files. It only checks browser-visible signals and files or folders the user explicitly selects.',
    },
    {
      q: 'Is the data real or simulated?',
      a: 'The page uses real browser APIs and selected local files only. Unsupported browser features should be shown as unavailable instead of using fake values.',
    },
    {
      q: 'Why do some checks show unavailable?',
      a: 'Different browsers and devices expose different APIs. Some security, storage, or device details may be limited on iPhone, Android, or privacy-restricted browsers.',
    },
  ],
},
{
  id: 'device-security-check',
  slug: 'device-security-check',
  title: 'Device Security Check',
  short: 'Check browser permissions, storage pressure, and suspicious selected files.',
  description:
    'A privacy-friendly browser-based security check that reviews real browser-visible signals such as permission exposure, security context, local storage pressure, device hints, and suspicious files or folders selected by the user.',
  icon: '🛡️',
  accent: 'cyan',
  category: 'Web Trust & Security',
  badge: 'Utility',
  route: '/tools/web-trust/device-security-check',
  seoTitle: 'Device Security Check – Browser Permissions, Storage Risk and Suspicious File Scan',
  seoDescription:
    'Check real browser permissions, security context, storage pressure, device signals, and suspicious selected files with a privacy-friendly device security page.',
  heroKicker: 'Web Trust & Security',
  features: [
    'Real browser permission audit',
    'Secure context and browser safety checks',
    'Storage usage and pressure insights',
    'Suspicious file and folder scan',
    'Security score with issue breakdown',
    'Mobile-friendly responsive UI',
  ],
  faqs: [
    {
      q: 'Can this page scan my full device for malware?',
      a: 'No. A normal website cannot silently inspect all installed software, processes, or system files. It only checks browser-visible signals and files or folders the user explicitly selects.',
    },
    {
      q: 'Is the data real or simulated?',
      a: 'The page uses real browser APIs and selected local files only. Unsupported browser features should be shown as unavailable instead of using fake values.',
    },
    {
      q: 'Why do some checks show unavailable?',
      a: 'Different browsers and devices expose different APIs. Some security, storage, or device details may be limited on iPhone, Android, or privacy-restricted browsers.',
    },
  ],
},
{
  id: 'device-system-assistant',
  slug: 'device-system-assistant',
  title: 'Device System Assistant',
  short: 'See device, CPU, memory, GPU, network, battery, storage signals, and browser capability details.',
  description:
    'A smart browser-based device assistant that helps users understand their desktop or mobile device profile, including CPU cores, approximate memory, GPU details, screen information, battery status, storage quota signals, network quality, browser support, and practical tips for smoother usage.',
  icon: '🖥️',
  accent: 'cyan',
  category: 'Network & Speed',
  badge: 'New',
  route: '/tools/web-trust/device-system-assistant',
  seoTitle: 'Device System Assistant – Check Device, CPU, GPU, Memory, Network and Battery',
  seoDescription:
    'Inspect browser-visible device details such as CPU, memory, GPU, battery, storage quota, screen, network quality, and helpful optimization tips for desktop and mobile.',
  heroKicker: 'Device & System',
  features: [
    'Device type and OS overview',
    'CPU cores and approximate memory',
    'GPU and graphics capability signals',
    'Battery and charging details',
    'Network quality and connection hints',
    'Screen, viewport, and touch details',
    'Browser capability checks',
    'Helpful performance tips and workload guidance',
  ],
  faqs: [
    {
      q: 'Can this page show everything about the system?',
      a: 'Not everything. A normal browser can show many helpful device signals, but it cannot access all installed apps, full drive details, or exact system-wide free disk space.',
    },
    {
      q: 'Can it detect whether the user is on mobile or desktop?',
      a: 'Yes. The page can estimate whether the device is mobile, tablet, or desktop using browser and screen signals, then present the information in a user-friendly way.',
    },
  ],
},
 
  {
    id: 'data-usage-calculator',
    slug: 'data-usage-calculator',
    title: 'Data Usage Calculator',
    short: 'Estimate how much data browsing, streaming, and downloads consume.',
    description:
      'Let users estimate internet data usage for common activities like browsing, YouTube, meetings, app downloads, gaming, and cloud backups.',
    icon: '📶',
    accent: 'rose',
    category: 'Network & Speed',
    badge: 'Helpful',
    seoTitle: 'Data Usage Calculator – Estimate Browsing, Streaming and Download Data',
    seoDescription:
      'Estimate monthly data usage for browsing, streaming, downloads, calls, gaming, and common internet activities.',
    heroKicker: 'Data Usage',
    features: [
      'Browsing usage estimate',
      'Streaming and meeting estimates',
      'Download size to data use',
      'Monthly plan estimate',
      'Simple household usage view',
      'Beginner-friendly guide',
    ],
    faqs: [
      {
        q: 'Does browsing use much data?',
        a: 'Text-only browsing uses relatively little, but images, autoplay video, app updates, and ads can increase data consumption significantly.',
      },
      {
        q: 'Can this calculator be exact?',
        a: 'No. It should provide realistic estimates because actual data use varies by app, video quality, compression, and device behavior.',
      },
    ],
  },
  
];