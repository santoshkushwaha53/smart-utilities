export const environment = {
  production: false,
   apiBase: 'https://sohumastroai.onrender.com/api',
  //apiBase: 'https://sohumastroai.onrender.com',
  googleClientId: 'YOUR-DEV-GOOGLE-CLIENT-ID.apps.googleusercontent.com',
  availablePeriods: ['today','tomorrow','weekly','monthly','yearly'] as const,
};
export type Period = typeof environment.availablePeriods[number];
