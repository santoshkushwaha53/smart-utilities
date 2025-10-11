export const environment = {
  production: false,
  apiBase: 'http://localhost:4000',
  googleClientId: 'YOUR-DEV-GOOGLE-CLIENT-ID.apps.googleusercontent.com',

  // 👇 add this
  availablePeriods: ['today', 'tomorrow', 'weekly', 'monthly', 'yearly'] as const,
};
export type Period = typeof environment.availablePeriods[number];
