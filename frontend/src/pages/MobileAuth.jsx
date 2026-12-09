import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SignIn, useAuth, useSignIn } from '@clerk/react';
import { Loader2 } from 'lucide-react';
import api from '../lib/api';

function getSafeRedirectUri(rawUri) {
  if (!rawUri) return 'civictn://auth';
  try {
    const parsed = new URL(rawUri);
    if (parsed.protocol === 'civictn:' || parsed.protocol === 'exp:') {
      return rawUri;
    }
  } catch {}
  return 'civictn://auth';
}

export default function MobileAuth() {
  const [hashSearchParams] = useSearchParams();
  const windowSearchParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const getParam = (key) => windowSearchParams?.get(key) || hashSearchParams.get(key);
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const { signIn } = useSignIn();
  const [statusMsg, setStatusMsg] = useState('Preparing secure sign-in...');
  const [errorMsg, setErrorMsg] = useState('');

  const ticket =
    getParam('mobile_ticket') ||
    getParam('ticket') ||
    getParam('__clerk_ticket');
  const mode = getParam('mobile_auth') || getParam('mode');
  const redirectUri = getSafeRedirectUri(getParam('redirect_uri'));

  // 1. Inside WebView: consume the single-use ticket issued from Chrome Custom Tab
  useEffect(() => {
    if (!ticket) return;
    if (!isLoaded) return;

    if (isSignedIn) {
      window.location.replace('/#/feed');
      return;
    }

    if (!signIn) return;

    let cancelled = false;
    (async () => {
      try {
        setStatusMsg('Completing Google sign-in...');
        const { error } = await signIn.ticket({ ticket });
        if (error) {
          throw new Error(error.longMessage || error.message || 'Sign-in ticket expired.');
        }
        const finalizeRes = await signIn.finalize();
        if (finalizeRes?.error) {
          throw new Error(finalizeRes.error.longMessage || finalizeRes.error.message || 'Could not finalize session.');
        }
        if (!cancelled) {
          window.location.replace('/#/feed');
        }
      } catch (err) {
        console.error('Mobile ticket sign-in failed:', err);
        if (!cancelled) {
          setErrorMsg(err.message || 'Could not complete mobile sign-in. Please try again.');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [ticket, isLoaded, isSignedIn, signIn]);

  // 2. Inside Chrome Custom Tab (mobile_auth=browser): once signed in, mint ticket & return to app
  useEffect(() => {
    if (ticket || mode !== 'browser') return;
    if (!isLoaded || !isSignedIn) return;

    let cancelled = false;
    (async () => {
      try {
        setStatusMsg('Returning to CivicTN app...');
        const jwt = await getToken();
        if (!jwt) {
          throw new Error('Could not read session token.');
        }
        const res = await api.post(
          '/auth/mobile-ticket',
          {},
          { headers: { Authorization: `Bearer ${jwt}` } }
        );
        const appTicket = res.data?.token;
        if (!appTicket) {
          throw new Error('No sign-in ticket returned from server.');
        }
        const sep = redirectUri.includes('?') ? '&' : '?';
        window.location.href = `${redirectUri}${sep}ticket=${encodeURIComponent(appTicket)}`;
      } catch (err) {
        console.error('Failed to hand off session to mobile app:', err);
        if (!cancelled) {
          setErrorMsg(err.response?.data?.error || err.message || 'Could not return to app.');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [ticket, mode, isLoaded, isSignedIn, getToken, redirectUri]);

  if (errorMsg) {
    return (
      <div className="min-h-[75vh] flex flex-col items-center justify-center px-4 text-center gap-4">
        <div className="max-w-sm rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 space-y-3">
          <p className="text-sm font-bold text-rose-400">Sign-In Handoff Failed</p>
          <p className="text-xs text-[var(--text-secondary)]">{errorMsg}</p>
          <button
            onClick={() => window.location.replace('/#/')}
            className="w-full py-2.5 px-4 rounded-xl bg-[var(--teal-500)] text-white text-xs font-bold cursor-pointer border-none"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  if (ticket || (mode === 'browser' && isSignedIn)) {
    return (
      <div className="min-h-[75vh] flex flex-col items-center justify-center px-4 gap-3">
        <Loader2 size={32} className="text-[var(--teal-500)] animate-spin" />
        <p className="text-sm font-semibold text-[var(--text-muted)]">{statusMsg}</p>
      </div>
    );
  }

  // Signed-out in Chrome Custom Tab: keep everything on root `/` with query params so it never 404s
  const currentCallbackUrl = `${window.location.pathname}${window.location.search}`;
  return (
    <div className="min-h-[75vh] flex flex-col items-center justify-center px-4 py-8 gap-3">
      <p className="text-xs font-semibold text-[var(--text-muted)] text-center max-w-sm">
        Sign in with Google or Email below — you will return to the CivicTN app automatically.
      </p>
      <SignIn
        routing="hash"
        oauthFlow="redirect"
        fallbackRedirectUrl={currentCallbackUrl}
        forceRedirectUrl={currentCallbackUrl}
      />
    </div>
  );
}
