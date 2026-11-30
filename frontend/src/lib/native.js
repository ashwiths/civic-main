import { isTauri } from '@tauri-apps/api/core';
import { openUrl } from '@tauri-apps/plugin-opener';
import { confirm as dialogConfirm, message as dialogMessage } from '@tauri-apps/plugin-dialog';
import { writeText as clipWriteText } from '@tauri-apps/plugin-clipboard-manager';
import { onBackButtonPress } from '@tauri-apps/api/app';
import toast from 'react-hot-toast';

/**
 * Check if running inside a Tauri container (desktop or mobile)
 */
export const checkIsTauri = () => {
  try {
    return isTauri();
  } catch {
    return typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__);
  }
};

/**
 * Open external URLs safely
 * In Tauri: uses system browser via plugin-opener
 * In Browser: uses window.open
 */
export const openExternalUrl = async (url) => {
  if (!url) return;
  if (checkIsTauri()) {
    try {
      await openUrl(url);
      return;
    } catch (err) {
      console.warn('Tauri openUrl failed, falling back to window.open:', err);
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
};

/**
 * Native confirmation dialog
 * In Tauri: native mobile/desktop modal dialog
 * In Browser: window.confirm
 */
export const nativeConfirm = async (messageText, title = 'CivicTN Confirmation') => {
  if (checkIsTauri()) {
    try {
      return await dialogConfirm(messageText, {
        title,
        kind: 'warning',
        okLabel: 'Confirm',
        cancelLabel: 'Cancel',
      });
    } catch (err) {
      console.warn('Tauri dialogConfirm failed, falling back to window.confirm:', err);
    }
  }
  return window.confirm(messageText);
};

/**
 * Native alert dialog
 */
export const nativeAlert = async (messageText, title = 'CivicTN Notice') => {
  if (checkIsTauri()) {
    try {
      await dialogMessage(messageText, { title, kind: 'info' });
      return;
    } catch (err) {
      console.warn('Tauri dialogMessage failed, falling back to window.alert:', err);
    }
  }
  window.alert(messageText);
};

/**
 * Native clipboard writer
 * In Tauri: @tauri-apps/plugin-clipboard-manager
 * In Browser: navigator.clipboard.writeText with fallback
 */
export const copyToClipboard = async (text) => {
  if (!text) return false;
  if (checkIsTauri()) {
    try {
      await clipWriteText(text);
      return true;
    } catch (err) {
      console.warn('Tauri clipWriteText failed, falling back:', err);
    }
  }

  if (navigator?.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (err) {
      console.warn('navigator.clipboard failed:', err);
    }
  }

  // Legacy textarea fallback
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'absolute';
    el.style.left = '-9999px';
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
    return true;
  } catch (err) {
    console.error('All clipboard methods failed:', err);
    return false;
  }
};

/**
 * Register Android hardware back button handler
 * Cleanly navigates React Router history or exits if at root.
 */
export const registerHardwareBackButton = (navigate, locationRef) => {
  if (!checkIsTauri()) return () => {};

  let unlistenFn = null;
  let lastBackPressTime = 0;

  onBackButtonPress(async (event) => {
    // If we're not at root, navigate back in SPA router
    const currentPath = locationRef?.current?.pathname || window.location.pathname;
    
    // Check if on a root or landing page
    const isRoot = currentPath === '/' || currentPath === '/feed';

    if (!isRoot) {
      if (navigate) {
        navigate(-1);
      } else {
        window.history.back();
      }
      return;
    }

    // Double tap back within 2 seconds to exit / minimize
    const now = Date.now();
    if (now - lastBackPressTime < 2000) {
      window.history.back();
    } else {
      lastBackPressTime = now;
      try {
        toast('Press back again to exit', { id: 'back-exit', duration: 1500 });
      } catch {}
    }
  }).then((unlisten) => {
    unlistenFn = unlisten;
  }).catch((err) => {
    console.warn('onBackButtonPress not supported or permission denied on this platform:', err);
  });

  return () => {
    if (unlistenFn) unlistenFn();
  };
};
