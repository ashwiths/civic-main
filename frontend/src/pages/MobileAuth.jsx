import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SignIn, useAuth, useSignIn } from '@clerk/react';
import { Loader2, ExternalLink } from 'lucide-react';
import api from '../lib/api';

const STORAGE_REDIRECT_KEY = 'civic_mobile_redirect_uri';

function isAllowedMobileUri(rawUri) {
  if (!rawUri) return false;
  try {
    const parsed = new URL(rawUri);
    return (
      parsed.protocol === 'civictn:' ||
      parsed.protocol === 'exp:' ||
      parsed.protocol === 'exps:'
    );
  } catch {
    return false;
  }
}

function resolveSafeRedirectUri(rawUri) {
  if (isAllowedMobileUri(rawUri)) {
    try {
      sessionStorage.setItem(STORAGE_REDIRECT_KEY, rawUri);
      localStorage.setItem(STORAGE_REDIRECT_KEY, rawUri);
    } catch {}
    return rawUri;
  }
  try {
    const stored =
      sessionStorage.getItem(STORAGE_REDIRECT_KEY) ||
      localStorage.getItem(STORAGE_REDIRECT_KEY);
    if (isAllowedMobileUri(stored)) return stored;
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
  const [handoffUrl, setHandoffUrl] = useState('');
  const ticketConsumedRef = useRef(false);
  const handoffStartedRef = useRef(false);
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const ticket =
    getParam('mobile_ticket') ||
    getParam('ticket') ||
    getParam('__clerk_ticket');
  const mode = getParam('mobile_auth') || getParam('mode') || 'browser';
  const redirectUri = resolveSafeRedirectUri(getParam('redirect_uri'));

  // 1. Inside WebView: consume the single-use ticket issued from Chrome Custom Tab
  useEffect(() => {
    if (!ticket) return;
    if (!isLoaded) return;

    if (isSignedIn) {
      window.location.replace('/#/feed');
      return;
    }

    if (!signIn || ticketConsumedRef.current) return;
    ticketConsumedRef.current = true;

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
        window.location.replace('/#/feed');
      } catch (err) {
        console.error('Mobile ticket sign-in failed:', err);
        ticketConsumedRef.current = false;
        setErrorMsg(err.message || 'Could not complete mobile sign-in. Please try again.');
      }
    })();
  }, [ticket, isLoaded, isSignedIn, signIn]);

  // 2. Inside Chrome Custom Tab (mobile_auth=browser): once signed in, mint ticket & return to app
  useEffect(() => {
    if (ticket || mode !== 'browser') return;
    if (!isLoaded || !isSignedIn) return;
    if (handoffStartedRef.current) return;
    handoffStartedRef.current = true;

    (async () => {
      try {
        setStatusMsg('Generating secure login pass...');

        let jwt = null;
        for (let i = 0; i < 6; i += 1) {
          jwt = await getTokenRef.current?.();
          if (jwt) break;
          await new Promise((r) => setTimeout(r, 300));
        }

        if (!jwt) {
          throw new Error('Could not read session token.');
        }

        const res = await api.post(
          '/auth/mobile-ticket',
          {},
          {
            headers: { Authorization: `Bearer ${jwt}` },
            timeout: 12000,
          }
        );

        const appTicket = res.data?.token;
        if (!appTicket) {
          throw new Error('No sign-in ticket returned from server.');
        }

        const sep = redirectUri.includes('?') ? '&' : '?';
        const targetDeepLink = `${redirectUri}${sep}ticket=${encodeURIComponent(appTicket)}`;
        setHandoffUrl(targetDeepLink);
        setStatusMsg('Google sign-in complete! Opening CivicTN app...');

        try {
          sessionStorage.removeItem(STORAGE_REDIRECT_KEY);
          localStorage.removeItem(STORAGE_REDIRECT_KEY);
        } catch {}

        // Trigger automatic redirect; if Android Chrome blocks non-gesture scheme redirect,
        // the "Open CivicTN App" button rendered below lets one tap launch the deep link.
        window.location.assign(targetDeepLink);
      } catch (err) {
        console.error('Failed to hand off session to mobile app:', err);
        handoffStartedRef.current = false;
        setErrorMsg(err.response?.data?.error || err.message || 'Could not return to app.');
      }
    })();
  }, [ticket, mode, isLoaded, isSignedIn, redirectUri]);

  if (errorMsg) {
    return (
      <div className="min-h-[75vh] flex flex-col items-center justify-center px-4 text-center gap-4">
        <div className="max-w-sm rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 space-y-3">
          <p className="text-sm font-bold text-rose-400">Sign-In Handoff Failed</p>
          <p className="text-xs text-[var(--text-secondary)]">{errorMsg}</p>
          <button
            onClick={() => {
              handoffStartedRef.current = false;
              setErrorMsg('');
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-[var(--teal-500)] text-white text-xs font-bold cursor-pointer border-none"
          >
            Retry Returning to App
          </button>
          <button
            onClick={() => window.location.replace('/#/')}
            className="w-full py-2 px-4 rounded-xl bg-transparent text-[var(--text-muted)] text-xs font-semibold cursor-pointer border border-[var(--border-default)]"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  if (ticket || (mode === 'browser' && isSignedIn)) {
    return (
      <div className="min-h-[75vh] flex flex-col items-center justify-center px-4 gap-4 text-center">
        {!handoffUrl && <Loader2 size={32} className="text-[var(--teal-500)] animate-spin" />}
        <p className="text-sm font-semibold text-[var(--text-primary)]">{statusMsg}</p>
        {handoffUrl && (
          <div className="max-w-xs w-full space-y-2.5">
            <a
              href={handoffUrl}
              className="w-full py-3.5 px-5 rounded-xl bg-[var(--teal-500)] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg no-underline"
            >
              <span>Open CivicTN App</span>
              <ExternalLink size={16} />
            </a>
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              Tap the button above if Chrome does not switch back automatically.
            </p>
          </div>
        )}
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
