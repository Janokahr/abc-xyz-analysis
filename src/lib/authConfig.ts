import type { Configuration, RedirectRequest } from '@azure/msal-browser'

// ── These values come from your Azure App Registration ────────────────────────
// Set them in .env.local for local dev, and as GitHub Actions secrets for prod.
// Neither value is a secret — they are safe to commit if you prefer.
const CLIENT_ID = import.meta.env.VITE_AAD_CLIENT_ID as string
const TENANT_ID = import.meta.env.VITE_AAD_TENANT_ID as string

export const msalConfig: Configuration = {
  auth: {
    clientId:    CLIENT_ID,
    authority:   `https://login.microsoftonline.com/${TENANT_ID}`,
    redirectUri: window.location.origin + import.meta.env.BASE_URL,
  },
  cache: {
    cacheLocation: 'sessionStorage',
    storeAuthStateInCookie: false,
  },
}

// Scopes requested at login — openid/profile give us name + email
export const loginRequest: RedirectRequest = {
  scopes: ['openid', 'profile', 'email'],
}
