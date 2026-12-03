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
import { SignIn, SignUp, Show } from '@clerk/react';
import { registerHardwareBackButton } from './lib/native';

const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
const isAndroidWebView =
  typeof navigator !== 'undefined' &&
  (/; wv\)/i.test(navigator.userAgent) || Boolean(window.ReactNativeWebView));
const oauthFlow = isInIframe ? 'popup' : 'redirect';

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
          {isAndroidWebView && (
            <div className="w-full max-w-md rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-300 text-center">
              Mobile App Tip: Use <strong>Email</strong> sign-in below (Google blocks login inside Android WebViews).
            </div>
          )}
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
  return (
    <Router>
      <HardwareBackHandler />
      <CivicProvider>
        <Layout>
          <Routes>
            {/* Public Landing & Embedded Auth Routes */}
            <Route path="/" element={<Landing />} />
            <Route
              path="/sign-in/*"
              element={
                <div className="min-h-[75vh] flex flex-col items-center justify-center px-4 py-8 gap-4">
                  {isAndroidWebView && (
                    <div className="w-full max-w-md rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-300 text-center">
                      Mobile App Tip: Use <strong>Email</strong> sign-in below (Google blocks login inside Android WebViews).
                    </div>
                  )}
                  <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" oauthFlow={oauthFlow} fallbackRedirectUrl="/feed" />
                </div>
              }
            />
            <Route
              path="/sign-up/*"
              element={
                <div className="min-h-[75vh] flex flex-col items-center justify-center px-4 py-8 gap-4">
                  {isAndroidWebView && (
                    <div className="w-full max-w-md rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-300 text-center">
                      Mobile App Tip: Create an account with <strong>Email</strong> below (Google blocks login inside Android WebViews).
                    </div>
                  )}
                  <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" oauthFlow={oauthFlow} fallbackRedirectUrl="/feed" />
                </div>
              }
            />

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
        </Layout>
      </CivicProvider>
    </Router>
  );
}
