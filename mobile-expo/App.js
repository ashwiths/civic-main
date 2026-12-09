import React, { useRef, useState, useEffect } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ActivityIndicator,
  BackHandler,
  Linking,
  Platform,
  TouchableOpacity,
  PermissionsAndroid,
  Alert,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import * as ExpoLinking from 'expo-linking';
import * as Location from 'expo-location';

WebBrowser.maybeCompleteAuthSession();

// Bridges navigator.geolocation inside Android/iOS WebView directly to native Expo Location
const WEBVIEW_GEO_BRIDGE_JS = `
(function() {
  if (!window.ReactNativeWebView || window.__civicGeoPatched) return;
  window.__civicGeoPatched = true;
  var pending = {};
  var watchMap = {};
  var nextId = 1;

  window.__civicResolveGeo = function(reqId, position, error) {
    var entry = pending[reqId];
    if (!entry) return;
    delete pending[reqId];
    if (error) {
      if (typeof entry.error === 'function') entry.error(error);
    } else if (position && typeof entry.success === 'function') {
      entry.success(position);
    }
  };

  function requestNativeGeo(success, error, options) {
    var reqId = nextId++;
    pending[reqId] = { success: success, error: error };
    var timeoutMs = (options && typeof options.timeout === 'number') ? options.timeout : 12000;
    try {
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'GET_LOCATION',
        reqId: reqId,
        highAccuracy: Boolean(options && options.enableHighAccuracy),
        timeout: timeoutMs
      }));
    } catch (e) {
      delete pending[reqId];
      if (typeof error === 'function') error({ code: 2, message: 'Location bridge failed' });
    }
  }

  if (navigator && navigator.geolocation) {
    navigator.geolocation.getCurrentPosition = requestNativeGeo;
    navigator.geolocation.watchPosition = function(success, error, options) {
      var id = nextId++;
      watchMap[id] = true;
      requestNativeGeo(function(pos) {
        if (watchMap[id] && typeof success === 'function') success(pos);
      }, error, options);
      return id;
    };
    navigator.geolocation.clearWatch = function(id) {
      delete watchMap[id];
    };
  }
})();
true;
`;

/**
 * Configure your Web App URL:
 * - Web preview / local dev: points to local Vite server
 * - Mobile native: points to local server IP or production URL
 */
const LOCAL_VITE_URL = 'http://localhost:5173';
const PROD_WEB_URL = 'https://civic-main-qqza.vercel.app';
const WEB_APP_URL = process.env.EXPO_PUBLIC_WEB_URL || PROD_WEB_URL;

// Viewport Breakpoints for Web Preview Testing
const VIEWPORT_BREAKPOINTS = [
  { id: '360', width: 360, label: '360px (Compact Android)' },
  { id: '390', width: 390, label: '390px (Standard)' },
  { id: '412', width: 412, label: '412px (Pixel/Samsung)' },
];

// Web Preview: Centered Mobile Phone Frame Component
function WebMobilePreview() {
  const [key, setKey] = useState(0);
  const [activeWidth, setActiveWidth] = useState(390);

  const handleReload = () => {
    setKey((prev) => prev + 1);
  };

  const handleOpenStandalone = () => {
    if (typeof window !== 'undefined') {
      window.open(
        LOCAL_VITE_URL,
        'CivicTNMobileWindow',
        `width=${activeWidth + 16},height=844,resizable=yes,scrollbars=yes`
      );
    }
  };

  return (
    <View style={webStyles.pageBackground}>
      {/* Top Banner / Toolbar */}
      <View style={webStyles.toolbar}>
        <View style={webStyles.titleRow}>
          <Text style={webStyles.badge}>MOBILE PREVIEW</Text>
          <Text style={webStyles.title}>CivicTN Mobile App</Text>
        </View>
        <View style={webStyles.actionsRow}>
          <View style={webStyles.statusPill}>
            <View style={webStyles.statusDot} />
            <Text style={webStyles.statusText}>Vite: {LOCAL_VITE_URL}</Text>
          </View>
          <TouchableOpacity style={webStyles.openButton} onPress={handleOpenStandalone}>
            <Text style={webStyles.openButtonText}>↗ Open App</Text>
          </TouchableOpacity>
          <TouchableOpacity style={webStyles.reloadButton} onPress={handleReload}>
            <Text style={webStyles.reloadButtonText}>↻ Reload</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Breakpoint Switcher Toolbar */}
      <View style={webStyles.viewportSwitcherContainer}>
        <View style={webStyles.breakpointToolbar}>
          {VIEWPORT_BREAKPOINTS.map((vp) => {
            const isActive = activeWidth === vp.width;
            return (
              <TouchableOpacity
                key={vp.width}
                style={[webStyles.breakpointBtn, isActive && webStyles.breakpointBtnActive]}
                onPress={() => setActiveWidth(vp.width)}
                activeOpacity={0.8}
              >
                <Text style={[webStyles.breakpointBtnText, isActive && webStyles.breakpointBtnTextActive]}>
                  {vp.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Centered Mobile Phone Frame */}
      <View style={[webStyles.phoneContainer, { maxWidth: activeWidth + 20 }]}>
        {/* Device Outer Chassis */}
        <View style={[webStyles.phoneBezel, { width: activeWidth + 20 }]}>
          {/* Top Dynamic Island / Speaker Pill */}
          <View style={webStyles.phoneSpeaker}>
            <View style={webStyles.cameraLens} />
          </View>

          {/* Screen Content: iframe rendering the React web app */}
          <iframe
            key={`${key}-${activeWidth}`}
            src={LOCAL_VITE_URL}
            title="CivicTN Mobile App"
            allow="geolocation; camera; microphone; clipboard-read; clipboard-write"
            allowFullScreen
            style={{
              width: '100%',
              height: '100%',
              border: 'none',
              backgroundColor: '#090d16',
            }}
          />

          {/* Bottom Home Indicator Bar */}
          <View style={webStyles.homeIndicatorContainer} pointerEvents="none">
            <View style={webStyles.homeIndicator} />
          </View>
        </View>
      </View>
    </View>
  );
}

// Native Mobile (Android / iOS) WebView Component
function NativeMobileApp() {
  const { WebView } = require('react-native-webview');
  const webViewRef = useRef(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [webError, setWebError] = useState(null);
  const authInFlightRef = useRef(false);
  const handledTicketsRef = useRef(new Set());

  const consumeAuthRedirectUrl = (url) => {
    if (!url) return false;
    const match = url.match(/[?&]ticket=([^&]+)/);
    const ticket = match ? decodeURIComponent(match[1]) : null;
    if (!ticket || handledTicketsRef.current.has(ticket)) return false;

    handledTicketsRef.current.add(ticket);
    if (webViewRef.current) {
      const baseOrigin = new URL(WEB_APP_URL).origin;
      const targetUrl = `${baseOrigin}/?mobile_ticket=${encodeURIComponent(ticket)}`;
      webViewRef.current.injectJavaScript(
        `window.location.href = ${JSON.stringify(targetUrl)}; true;`
      );
      if (Platform.OS === 'ios') {
        WebBrowser.dismissBrowser().catch(() => {});
      }
    }
    return true;
  };

  useEffect(() => {
    const sub = ExpoLinking.addEventListener('url', ({ url }) => {
      consumeAuthRedirectUrl(url);
    });
    ExpoLinking.getInitialURL()
      .then((url) => {
        if (url) consumeAuthRedirectUrl(url);
      })
      .catch(() => {});

    return () => sub.remove();
  }, []);

  const launchGoogleAuth = async () => {
    if (authInFlightRef.current) return;
    authInFlightRef.current = true;
    try {
      const redirectUrl = ExpoLinking.createURL('auth');
      const baseOrigin = new URL(WEB_APP_URL).origin;
      const authUrl = `${baseOrigin}/?mobile_auth=browser&redirect_uri=${encodeURIComponent(redirectUrl)}`;
      const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);

      if (result.type === 'success' && result.url) {
        consumeAuthRedirectUrl(result.url);
      }
    } catch (err) {
      console.warn('Mobile Google auth handoff failed:', err);
      Alert.alert('Sign-In Error', 'Could not complete Google Sign-In. Please try again or use Email login.');
    } finally {
      authInFlightRef.current = false;
    }
  };

  const resolveWebViewGeo = (reqId, position, error) => {
    if (!webViewRef.current) return;
    webViewRef.current.injectJavaScript(
      `window.__civicResolveGeo && window.__civicResolveGeo(${JSON.stringify(reqId)}, ${JSON.stringify(position)}, ${JSON.stringify(error)}); true;`
    );
  };

  const handleNativeLocationRequest = async (reqId, highAccuracy, timeoutMs = 12000) => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        resolveWebViewGeo(reqId, null, {
          code: 1,
          message: 'Location permission denied. Please grant Location access in Expo Go / Settings.',
        });
        return;
      }

      const withTimeout = (promise, ms) =>
        Promise.race([
          promise,
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('GPS fix timed out')), ms)
          ),
        ]);

      let loc = null;
      const clampedTimeout = Math.min(Math.max(Number(timeoutMs) || 10000, 4000), 15000);

      try {
        loc = await withTimeout(
          Location.getCurrentPositionAsync({
            accuracy: highAccuracy ? Location.Accuracy.High : Location.Accuracy.Balanced,
          }),
          clampedTimeout
        );
      } catch {
        // Fallback 1: Balanced network/WiFi location
        try {
          loc = await withTimeout(
            Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
            6000
          );
        } catch {
          // Fallback 2: Cached last known coordinates
          loc = await Location.getLastKnownPositionAsync();
        }
      }

      if (!loc?.coords) {
        resolveWebViewGeo(reqId, null, {
          code: 2,
          message: 'Location unavailable. Please make sure device GPS / Location is turned on.',
        });
        return;
      }

      resolveWebViewGeo(
        reqId,
        {
          coords: {
            latitude: loc.coords.latitude,
            longitude: loc.coords.longitude,
            accuracy: loc.coords.accuracy ?? 25,
            altitude: loc.coords.altitude ?? null,
            altitudeAccuracy: loc.coords.altitudeAccuracy ?? null,
            heading: loc.coords.heading ?? null,
            speed: loc.coords.speed ?? null,
          },
          timestamp: loc.timestamp || Date.now(),
        },
        null
      );
    } catch (err) {
      console.warn('Native GPS error:', err);
      resolveWebViewGeo(reqId, null, {
        code: 2,
        message: err?.message || 'Unable to retrieve device GPS coordinates.',
      });
    }
  };

  const handleWebViewMessage = (event) => {
    try {
      const payload = JSON.parse(event?.nativeEvent?.data || '{}');
      if (payload?.type === 'GOOGLE_LOGIN') {
        launchGoogleAuth();
      } else if (payload?.type === 'GET_LOCATION' && payload?.reqId != null) {
        handleNativeLocationRequest(payload.reqId, payload.highAccuracy, payload.timeout);
      }
    } catch {}
  };

  useEffect(() => {
    Location.requestForegroundPermissionsAsync().catch((err) =>
      console.warn('Expo location permission request failed:', err)
    );

    if (Platform.OS !== 'android') return;

    // Request Camera & Location permissions so GPS geotagging and live camera work in WebView
    PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.CAMERA,
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
    ]).catch((err) => console.warn('Android permissions request failed:', err));
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;

    const onBackPress = () => {
      if (canGoBack && webViewRef.current) {
        webViewRef.current.goBack();
        return true;
      }
      return false;
    };

    const backHandlerSubscription = BackHandler.addEventListener(
      'hardwareBackPress',
      onBackPress
    );

    return () => backHandlerSubscription.remove();
  }, [canGoBack]);

  const handleShouldStartLoadWithRequest = (request) => {
    const { url } = request;
    if (!url) return true;

    if (
      url.startsWith('tel:') ||
      url.startsWith('mailto:') ||
      url.startsWith('sms:') ||
      url.startsWith('whatsapp:')
    ) {
      Linking.openURL(url).catch((err) =>
        console.warn('Could not open custom scheme URL:', err)
      );
      return false;
    }

    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      return true;
    }

    try {
      const targetUrlObj = new URL(url);
      const baseUrlObj = new URL(WEB_APP_URL);

      const isSameHost =
        targetUrlObj.hostname === baseUrlObj.hostname ||
        targetUrlObj.hostname === 'localhost' ||
        targetUrlObj.hostname === '10.0.2.2';

      const isGoogleOAuth = targetUrlObj.hostname.includes('accounts.google.com');
      if (isGoogleOAuth) {
        launchGoogleAuth();
        return false;
      }

      const isClerkAuth =
        targetUrlObj.hostname.endsWith('.accounts.dev') ||
        targetUrlObj.hostname.endsWith('.clerk.com') ||
        targetUrlObj.hostname.endsWith('.clerk.services') ||
        targetUrlObj.hostname.includes('clerk.accounts.dev') ||
        targetUrlObj.hostname.includes('clerk.com') ||
        targetUrlObj.hostname.includes('challenges.cloudflare.com') ||
        targetUrlObj.hostname.includes('hcaptcha.com') ||
        targetUrlObj.hostname.includes('recaptcha.net') ||
        targetUrlObj.hostname.includes('gstatic.com');

      if (!isSameHost && !isClerkAuth) {
        Linking.openURL(url).catch((err) =>
          console.warn('Failed to open external link in system browser:', err)
        );
        return false;
      }
    } catch {
      return true;
    }

    return true;
  };

  if (webError) {
    return (
      <SafeAreaView style={nativeStyles.container} edges={['top', 'bottom', 'left', 'right']}>
        <StatusBar style="light" backgroundColor="#090d16" />
        <View style={nativeStyles.errorContainer}>
          <Text style={nativeStyles.errorTitle}>Unable to load CivicTN</Text>
          <Text style={nativeStyles.errorMessage}>{webError}</Text>
          <TouchableOpacity
            style={nativeStyles.retryButton}
            onPress={() => {
              setWebError(null);
              webViewRef.current?.reload();
            }}
          >
            <Text style={nativeStyles.retryButtonText}>Retry Home Page</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={nativeStyles.container} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar style="light" backgroundColor="#090d16" />
      <WebView
        ref={webViewRef}
        source={{ uri: WEB_APP_URL }}
        originWhitelist={['*']}
        injectedJavaScriptBeforeContentLoaded={WEBVIEW_GEO_BRIDGE_JS}
        style={nativeStyles.webview}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        thirdPartyCookiesEnabled={true}
        sharedCookiesEnabled={true}
        startInLoadingState={true}
        allowsBackForwardNavigationGestures={true}
        pullToRefreshEnabled={false}
        overScrollMode="content"
        nestedScrollEnabled={true}
        scrollEnabled={true}
        geolocationEnabled={true}
        allowFileAccess={true}
        allowsInlineMediaPlayback={true}
        mediaPlaybackRequiresUserAction={false}
        setSupportMultipleWindows={false}
        mixedContentMode="compatibility"
        renderLoading={() => (
          <View style={nativeStyles.loaderContainer}>
            <ActivityIndicator size="large" color="#6366f1" />
          </View>
        )}
        onNavigationStateChange={(navState) => {
          setCanGoBack(navState.canGoBack);
        }}
        onError={(syntheticEvent) => {
          const { nativeEvent } = syntheticEvent;
          setWebError(nativeEvent?.description || 'Network error while loading page.');
        }}
        onMessage={handleWebViewMessage}
        onShouldStartLoadWithRequest={handleShouldStartLoadWithRequest}
      />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      {Platform.OS === 'web' ? <WebMobilePreview /> : <NativeMobileApp />}
    </SafeAreaProvider>
  );
}

const webStyles = StyleSheet.create({
  pageBackground: {
    flex: 1,
    minHeight: '100vh',
    backgroundColor: '#030712',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingVertical: 16,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 440,
    paddingHorizontal: 16,
    marginBottom: 14,
  },
  titleRow: {
    flexDirection: 'column',
  },
  badge: {
    fontSize: 9,
    fontWeight: '800',
    color: '#818cf8',
    letterSpacing: 1.2,
    marginBottom: 2,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: '#f8fafc',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1f2937',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#22c55e',
    marginRight: 6,
  },
  statusText: {
    fontSize: 11,
    color: '#94a3b8',
    fontWeight: '500',
  },
  openButton: {
    backgroundColor: '#1f2937',
    borderWidth: 1,
    borderColor: '#374151',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  openButtonText: {
    color: '#e2e8f0',
    fontSize: 12,
    fontWeight: '600',
  },
  reloadButton: {
    backgroundColor: '#6366f1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  reloadButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  viewportSwitcherContainer: {
    width: '100%',
    maxWidth: 480,
    paddingHorizontal: 16,
    marginBottom: 16,
    alignItems: 'center',
  },
  breakpointToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1f2937',
    borderRadius: 12,
    padding: 3,
    gap: 4,
    maxWidth: '100%',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  breakpointBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'transparent',
  },
  breakpointBtnActive: {
    backgroundColor: '#6366f1',
    shadowColor: '#6366f1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
  },
  breakpointBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#94a3b8',
  },
  breakpointBtnTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  phoneContainer: {
    flex: 1,
    width: '100%',
    maxWidth: 430,
    height: 'calc(100vh - 80px)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  phoneBezel: {
    width: '100%',
    height: '100%',
    backgroundColor: '#090d16',
    borderRadius: 48,
    borderWidth: 10,
    borderColor: '#1f2937',
    overflow: 'hidden',
    position: 'relative',
    boxShadow: '0 25px 60px -15px rgba(0,0,0,0.8), 0 0 0 1px rgba(255,255,255,0.08)',
  },
  phoneSpeaker: {
    position: 'absolute',
    top: 10,
    alignSelf: 'center',
    width: 96,
    height: 22,
    backgroundColor: '#111827',
    borderRadius: 14,
    zIndex: 9999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraLens: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#030712',
    borderWidth: 1,
    borderColor: '#374151',
  },
  homeIndicatorContainer: {
    position: 'absolute',
    bottom: 6,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 9999,
  },
  homeIndicator: {
    width: 120,
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.4)',
    borderRadius: 2,
  },
});

const nativeStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090d16',
  },
  webview: {
    flex: 1,
    backgroundColor: '#090d16',
  },
  loaderContainer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#090d16',
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#f8fafc',
    marginBottom: 8,
    textAlign: 'center',
  },
  errorMessage: {
    fontSize: 13,
    color: '#94a3b8',
    textAlign: 'center',
    marginBottom: 20,
  },
  retryButton: {
    backgroundColor: '#6366f1',
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  retryButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
});
