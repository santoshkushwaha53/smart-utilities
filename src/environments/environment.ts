export const environment = {
  production: false,
  apiBase: "http://localhost:4000",
  // SHA-256 of "admin123" — change in prod via environment.prod.ts
  // Generate: await crypto.subtle.digest('SHA-256', new TextEncoder().encode('yourpassword'))
  //   then convert to hex
  adminPasswordHash: "240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9",
};