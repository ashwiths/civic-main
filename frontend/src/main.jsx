import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ClerkProvider } from '@clerk/react'
import { AccessibilityProvider } from './context/AccessibilityContext'
import './index.css'
import App from './App.jsx'

const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

// Check if a valid Clerk key is provided
const isValidKey = 
  PUBLISHABLE_KEY && 
  PUBLISHABLE_KEY !== 'pk_test_placeholder' && 
  (PUBLISHABLE_KEY.startsWith('pk_test_') || PUBLISHABLE_KEY.startsWith('pk_live_')) &&
  PUBLISHABLE_KEY.length > 20;

function SetupScreen() {
  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: '#090d16',
      color: '#f8fafc',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      padding: '24px'
    }}>
      <div style={{
        maxWidth: '560px',
        width: '100%',
        backgroundColor: '#111827',
        border: '1px solid #1f2937',
        borderRadius: '16px',
        padding: '32px',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '10px',
            backgroundColor: '#0d9488',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '22px'
          }}>
            🏙️
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 700 }}>CivicTN Platform</h1>
            <p style={{ margin: 0, fontSize: '13px', color: '#94a3b8' }}>Smart Infrastructure & Civic Monitoring</p>
          </div>
        </div>

        <div style={{
          backgroundColor: '#1e293b',
          borderLeft: '4px solid #f59e0b',
          padding: '16px',
          borderRadius: '8px',
          marginBottom: '24px'
        }}>
          <h2 style={{ margin: '0 0 6px 0', fontSize: '15px', color: '#fbbf24', fontWeight: 600 }}>
            ⚠️ Configuration Required: Clerk Publishable Key
          </h2>
          <p style={{ margin: 0, fontSize: '13.5px', color: '#cbd5e1', lineHeight: '1.5' }}>
            The frontend requires a valid Clerk Publishable Key to initialize authentication. Without it, Clerk causes a blank screen.
          </p>
        </div>

        <div style={{ marginBottom: '24px', fontSize: '14px', lineHeight: '1.6', color: '#e2e8f0' }}>
          <p style={{ fontWeight: 600, margin: '0 0 8px 0', color: '#38bdf8' }}>How to fix this:</p>
          <ol style={{ margin: 0, paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <li>Go to <a href="https://dashboard.clerk.com" target="_blank" rel="noreferrer" style={{ color: '#38bdf8', textDecoration: 'underline' }}>dashboard.clerk.com</a> and sign in / create a free app.</li>
            <li>Copy your <strong>Publishable key</strong> (starts with <code>pk_test_...</code>).</li>
            <li>Open <code style={{ backgroundColor: '#0f172a', padding: '2px 6px', borderRadius: '4px', border: '1px solid #334155' }}>frontend/.env</code> in your editor.</li>
            <li>Replace <code style={{ color: '#f87171' }}>pk_test_placeholder</code> with your real key:
              <pre style={{
                backgroundColor: '#030712',
                padding: '12px',
                borderRadius: '8px',
                fontSize: '12.5px',
                marginTop: '8px',
                overflowX: 'auto',
                border: '1px solid #1e293b'
              }}>VITE_CLERK_PUBLISHABLE_KEY=pk_test_your_real_key_here</pre>
            </li>
            <li>Save the file — this page will automatically reload!</li>
          </ol>
        </div>

        <div style={{
          borderTop: '1px solid #1f2937',
          paddingTop: '16px',
          fontSize: '12px',
          color: '#64748b',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <span>Frontend server: <strong>http://localhost:5173</strong></span>
          <span style={{ color: '#22c55e' }}>● Running</span>
        </div>
      </div>
    </div>
  )
}

const root = createRoot(document.getElementById('root'));

if (!isValidKey) {
  root.render(<SetupScreen />);
} else {
  root.render(
    <StrictMode>
      <ClerkProvider
        publishableKey={PUBLISHABLE_KEY}
        signInUrl="/#/sign-in"
        signUpUrl="/#/sign-up"
        signInFallbackRedirectUrl="/#/feed"
        signUpFallbackRedirectUrl="/#/feed"
        afterSignOutUrl="/#/"
      >
        <AccessibilityProvider>
          <App />
        </AccessibilityProvider>
      </ClerkProvider>
    </StrictMode>
  );
}
