export const environment = {
  production: true,
  apiBase: 'https://sohumastroai.onrender.com/api',
  googleClientId: 'YOUR-PROD-GOOGLE-CLIENT-ID.apps.googleusercontent.com',
  availablePeriods: ['today','tomorrow','weekly','monthly','yearly'] as const,
};
export type Period = typeof environment.availablePeriods[number];
