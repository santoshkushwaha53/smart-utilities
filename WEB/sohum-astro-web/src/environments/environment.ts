export const environment = {
  production: false,
  //  apiBase: 'https://sohumastroai.onrender.com/api',
   apiBase: 'http://localhost:4000/api',
  //apiBase: 'https://sohumastroai.onrender.com',
 googleClientId: '370363819520-69lo8q87h9rmabk9v25tc8vvmmaqm152.apps.googleusercontent.com',
  availablePeriods: ['today','tomorrow','weekly','monthly','yearly'] as const,
};
export type Period = typeof environment.availablePeriods[number];
