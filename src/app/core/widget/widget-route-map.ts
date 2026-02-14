export const WIDGET_MODULE_MAP: Array<{ prefix: string; json: string }> = [
  { prefix: '/tools/image-tools', json: 'assets/content/widgets/image-tools.json' },
  { prefix: '/tools/calculators', json: 'assets/content/widgets/calculators.json' },
  { prefix: '/tools/qr',          json: 'assets/content/widgets/qr-tools.json' },
  { prefix: '/dev-tools',         json: 'assets/content/widgets/dev-tools.json' },
  { prefix: '/social-tools',      json: 'assets/content/widgets/social-tools.json' },
  { prefix: '/pdf-tools',         json: 'assets/content/widgets/pdf-tools.json' },

  // fallback
  { prefix: '/',                  json: 'assets/content/widgets/misc.json' }
];
