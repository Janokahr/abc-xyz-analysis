import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { PublicClientApplication } from '@azure/msal-browser'
import { MsalProvider } from '@azure/msal-react'
import { msalConfig } from './lib/authConfig'
import { AuthGuard } from './components/AuthGuard'
import './index.css'
import App from './App.tsx'

const DEV_BYPASS_AUTH = import.meta.env.DEV && !import.meta.env.VITE_AAD_CLIENT_ID

if (DEV_BYPASS_AUTH) {
  // No Azure AD config — render app directly without auth in dev
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
} else {
  const msalInstance = new PublicClientApplication(msalConfig)
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <MsalProvider instance={msalInstance}>
        <AuthGuard>
          <App />
        </AuthGuard>
      </MsalProvider>
    </StrictMode>,
  )
}
