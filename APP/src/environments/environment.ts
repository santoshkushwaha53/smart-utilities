export const environment = {
  production: false,
  apiBase: 'http://localhost:4000/api',

  // Show these periods in UI. If an endpoint is missing, the service will auto-hide it after the first call.
  availablePeriods: ['daily', 'weekly', 'monthly', 'yearly'] as const,

  // Default provider order used by your backend too
  defaultPrefer: 'aztro,horoscope-app,ohmanda',
  googleClientId: '370363819520-69lo8q87h9rmabk9v25tc8vvmmaqm152.apps.googleusercontent.com'
};
