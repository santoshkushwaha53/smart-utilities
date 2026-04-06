export const environment = {
  production: true,
  apiBase: "https://api.smartutilitiesai.com",
  // SHA-256 of your chosen admin password — replace with your own hash in production
  // Generate: await crypto.subtle.digest('SHA-256', new TextEncoder().encode('yourpassword'))
  //   then hex-encode the result
  adminPasswordHash: "240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9",
};