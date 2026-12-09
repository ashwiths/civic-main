import React, { useEffect, useRef } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { CivicProvider, useCivic } from './context/CivicContext';
import Layout from './components/Layout';
import Landing from './pages/Landing';
import Feed from './pages/Feed';
import PostDetail from './pages/PostDetail';
import SubmitPost from './pages/SubmitPost';
import MapView from './pages/MapView';
import ChatRooms from './pages/ChatRooms';
import StrikeRooms from './pages/StrikeRooms';
import MyAccount from './pages/MyAccount';
import MobileAuth from './pages/MobileAuth';
import { SignIn, SignUp, Show } from '@clerk/react';
import { registerHardwareBackButton } from './lib/native';

const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
const isAndroidWebView =
  typeof navigator !== 'undefined' &&
  (/; wv\)/i.test(navigator.userAgent) || Boolean(window.ReactNativeWebView));
const oauthFlow = isInIframe ? 'popup' : 'redirect';

function WebViewGoogleButton() {
  if (!isAndroidWebView) return null;

  const handleGoogleBrowserLogin = () => {
    window.ReactNativeWebView?.postMessage(JSON.stringify({ type: 'GOOGLE_LOGIN' }));
  };

  return (
    <button
      type="button"
      onClick={handleGoogleBrowserLogin}
      className="w-full max-w-md flex items-center justify-center gap-2.5 py-3 px-4 rounded-xl bg-white text-slate-900 font-bold text-sm border border-slate-200 shadow-md hover:bg-slate-50 active:scale-[0.99] transition-all cursor-pointer"
    >
      <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
        <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
        <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
      </svg>
      <span>Continue with Google (Secure Browser)</span>
    </button>
  );
}

function HardwareBackHandler() {
  const navigate = useNavigate();
  const location = useLocation();
  const locationRef = useRef(location);

  useEffect(() => {
    locationRef.current = location;
  }, [location]);

  useEffect(() => {
    const unregister = registerHardwareBackButton(navigate, locationRef);
    return () => {
      if (typeof unregister === 'function') unregister();
    };
  }, [navigate]);

  return null;
}

function ProtectedRoute({ children }) {
  const { loadingProfile } = useCivic();

  if (loadingProfile) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center space-y-4">
          <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-teal-500"></div>
          <p className="text-gray-400 text-sm animate-pulse font-sans">Initializing session...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <Show when="signed-in">{children}</Show>
      <Show when="signed-out">
        <div className="min-h-[75vh] flex flex-col items-center justify-center px-4 py-8 gap-4">
          <WebViewGoogleButton />
          <div className="w-full max-w-md flex flex-col items-center">
            <SignIn
              routing="hash"
              signUpUrl="/sign-up"
              oauthFlow={oauthFlow}
              fallbackRedirectUrl={window.location.pathname || '/feed'}
            />
          </div>
          <a
            href="/"
            className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--teal-500)] transition-colors no-underline"
          >
            ← Back to Home
          </a>
        </div>
      </Show>
    </>
  );
}

export default function App() {
  const search = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const isMobileAuthFlow = Boolean(
    search?.get('mobile_auth') || search?.get('mobile_ticket')
  );

  return (
    <Router>
      <HardwareBackHandler />
      <CivicProvider>
        <Layout>
          {isMobileAuthFlow ? (
            <MobileAuth />
          ) : (
            <Routes>
            {/* Public Landing & Embedded Auth Routes */}
            <Route path="/" element={<Landing />} />
            <Route
              path="/sign-in/*"
              element={
                <div className="min-h-[75vh] flex flex-col items-center justify-center px-4 py-8 gap-4">
                  <WebViewGoogleButton />
                  <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" oauthFlow={oauthFlow} fallbackRedirectUrl="/feed" />
                </div>
              }
            />
            <Route
              path="/sign-up/*"
              element={
                <div className="min-h-[75vh] flex flex-col items-center justify-center px-4 py-8 gap-4">
                  <WebViewGoogleButton />
                  <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" oauthFlow={oauthFlow} fallbackRedirectUrl="/feed" />
                </div>
              }
            />
            <Route path="/mobile-auth" element={<MobileAuth />} />

            {/* Authenticated Feed & Incident Tracking */}
            <Route path="/feed" element={<ProtectedRoute><Feed /></ProtectedRoute>} />
            <Route path="/posts/:id" element={<ProtectedRoute><PostDetail /></ProtectedRoute>} />
            <Route path="/submit" element={<ProtectedRoute><SubmitPost /></ProtectedRoute>} />

            {/* GIS heat mapping */}
            <Route path="/map" element={<ProtectedRoute><MapView /></ProtectedRoute>} />

            {/* Ephemeral Realtime Chatrooms */}
            <Route path="/chat" element={<ProtectedRoute><ChatRooms /></ProtectedRoute>} />

            {/* Mobilization Strike Rooms */}
            <Route path="/strikes" element={<ProtectedRoute><StrikeRooms /></ProtectedRoute>} />

            {/* Private citizen logging */}
            <Route path="/my-account" element={<ProtectedRoute><MyAccount /></ProtectedRoute>} />

            {/* Catch-all Redirect */}
            <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          )}
        </Layout>
      </CivicProvider>
    </Router>
  );
}
