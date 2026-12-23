"use client";

import { useState, useEffect, useRef, useCallback, useSyncExternalStore } from "react";

// Hydration-safe client detection: the server snapshot is false so SSR renders
// the neutral defaults, and the first client render reads `window` without a
// setState-in-effect round trip.
const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

// Providers using the dynamic-port local callback proxy.
// Browser OAuth: popup → auto callback → auto exchange → poll-status.
export const PROXY_OAUTH_PROVIDERS = new Set(["trae", "windsurf", "zed", "google-ai-plan"]);

// Providers offering a paste-token fallback (import-token flow).
// UX warns if the IDE (which issues the token) is not installed.
export const PASTE_TOKEN_PROVIDERS = {
  trae: {
    label: "Cloud-IDE-JWT",
    instructions:
      "Sign in at trae.ai (or solo.trae.ai), open DevTools → Network, copy the Cloud-IDE-JWT token from any request's Authorization header (~14-day lifetime).",
    placeholder: "Paste Cloud-IDE-JWT here...",
    ideName: "Trae",
    ideOptional: true, // token can be grabbed from DevTools without the IDE
  },
  windsurf: {
    label: "Windsurf API key",
    instructions:
      "In the Windsurf/VS Code IDE, run the \"Windsurf: Provide Auth Token\" command, then copy the displayed sk-ws-... key.",
    placeholder: "Paste sk-ws-... key here...",
    ideName: "Windsurf",
    ideOptional: false,
  },
};

/**
 * Every OAuth flow behind the sign-in dialog: popup + callback message, loopback
 * proxies, device codes and pasted tokens. State, PKCE verifier and origin checks
 * live here; `OAuthModal` only draws what this returns.
 */
export function useOAuthFlow({ isOpen, provider, onSuccess, onClose, oauthMeta, idcConfig, reconnectConnectionId }) {
  const [step, setStep] = useState("waiting"); // waiting | input | success | error
  const [authData, setAuthData] = useState(null);
  const [callbackUrl, setCallbackUrl] = useState("");
  const [manualSubmitting, setManualSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [isDeviceCode, setIsDeviceCode] = useState(false);
  const [deviceData, setDeviceData] = useState(null);
  const [polling, setPolling] = useState(false);
  // trae/windsurf: choose between browser OAuth (proxy) and paste-token (import)
  const [authMode, setAuthMode] = useState("browser"); // "browser" | "paste-token"
  const [pasteToken, setPasteToken] = useState("");
  const [ideStatus, setIdeStatus] = useState(null);
  const popupRef = useRef(null);
  const pollingAbortRef = useRef(false);
  const openedRef = useRef(false);
  // Proxy-flow session ledger: which provider's proxy THIS modal session
  // started, and whether its stop was already sent. Every stop-proxy call is
  // gated on this — parent re-renders can never spam it, and a close stops
  // the owned proxy exactly once.
  const flowRef = useRef({ proxyStarted: false, proxyProvider: null, stopSent: false });
  // Parent callbacks are stored in refs so effect/callback identities stay
  // stable across parent re-renders (the page passes fresh inline closures).
  // Synced by the ref-sync effect below (placed after all callbacks are
  // defined); the open effect then depends only on stable primitives.
  const onSuccessRef = useRef(onSuccess);
  const onCloseRef = useRef(onClose);
  const isOpenRef = useRef(isOpen);
  const startOAuthFlowRef = useRef(null);

  // State for client-only values to avoid hydration mismatch
  const isClient = useSyncExternalStore(emptySubscribe, getClientSnapshot, getServerSnapshot);
  const isLocalhost = isClient
    && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");
  const placeholderUrl = isClient
    ? `${window.location.origin}/callback?code=...`
    : "/callback?code=...";
  const callbackProcessedRef = useRef(false);

  // Define all useCallback hooks BEFORE the useEffects that reference them

  // Exchange tokens
  const exchangeTokens = useCallback(async (code, state) => {
    if (!authData) return;
    try {
      if (provider === "antigravity" && (!state || state !== authData.state)) {
        throw new Error("This callback does not match the current Antigravity sign-in. Start sign-in again.");
      }
      const res = await fetch(`/api/oauth/${provider}/exchange`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          redirectUri: authData.redirectUri,
          codeVerifier: authData.codeVerifier,
          state,
          // Zed: thread the login attempt's system_id so the stored
          // connection keeps the id sent to zed.dev (see register-session).
          ...(authData.systemId ? { systemId: authData.systemId } : {}),
          ...(oauthMeta ? { meta: oauthMeta } : {}),
          ...(reconnectConnectionId ? { reconnectConnectionId } : {}),
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setStep("success");
      onSuccessRef.current?.();
    } catch (err) {
      setError(err.message);
      setStep("error");
    }
  }, [authData, provider, oauthMeta, reconnectConnectionId]);

  const completeXaiManualCode = useCallback(async (code) => {
    if (!authData?.state) return;
    try {
      const res = await fetch("/api/oauth/xai/manual-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, state: authData.state }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setStep("success");
      onSuccessRef.current?.();
    } catch (err) {
      setError(err.message);
      setStep("error");
    }
  }, [authData]);

  // Poll for device code token
  const startPolling = useCallback(async (deviceCode, codeVerifier, interval, extraData, deadlineMs) => {
    pollingAbortRef.current = false;
    setPolling(true);
    // Honor the upstream's expires_in when supplied (qoder sets 300s) so we
    // don't time out earlier than the device code itself. Default 120s
    // matches the prior behavior for providers that don't surface a value.
    const startedAt = Date.now();
    const deadline = startedAt + (Number.isFinite(deadlineMs) && deadlineMs > 0 ? deadlineMs : 120_000);

    while (Date.now() < deadline) {
      // Check if polling should be aborted
      if (pollingAbortRef.current) {
        console.log("[OAuthModal] Polling aborted");
        setPolling(false);
        return;
      }

      await new Promise((r) => setTimeout(r, interval * 1000));

      // Check again after sleep
      if (pollingAbortRef.current) {
        console.log("[OAuthModal] Polling aborted after sleep");
        setPolling(false);
        return;
      }

      try {
        const res = await fetch(`/api/oauth/${provider}/poll`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ deviceCode, codeVerifier, extraData, ...(reconnectConnectionId ? { reconnectConnectionId } : {}) }),
        });

        const data = await res.json();

        if (data.success) {
          pollingAbortRef.current = true; // Stop polling immediately
          setStep("success");
          setPolling(false);
          onSuccessRef.current?.();
          return;
        }

        if (data.error === "expired_token" || data.error === "access_denied" || data.fatal) {
          throw new Error(data.errorDescription || data.error);
        }

        if (data.error === "slow_down") {
          interval = Math.min(interval + 5, 30);
        }
      } catch (err) {
        setError(err.message);
        setStep("error");
        setPolling(false);
        return;
      }
    }

    setError("Authorization timeout");
    setStep("error");
    setPolling(false);
  }, [provider, reconnectConnectionId]);

  // Stop the proxy owned by THIS modal session, at most once. Re-renders,
  // repeated closes, and post-completion calls are all no-ops by construction.
  const stopOwnedProxy = useCallback(() => {
    const flow = flowRef.current;
    if (flow.proxyStarted && !flow.stopSent && flow.proxyProvider) {
      flow.stopSent = true;
      fetch(`/api/oauth/${flow.proxyProvider}/stop-proxy`).catch(() => {});
    }
  }, []);

  // Trae/Windsurf/Zed proxy OAuth flow: dynamic-port local callback → auto exchange.
  const startProxyFlow = useCallback(async (providerId) => {
    if (providerId === "google-ai-plan") {
      callbackProcessedRef.current = true; // Stop polling any previous attempt.
      setAuthData(null);
      setCallbackUrl("");
      setStep("waiting");
    }
    // 1. Start the local callback server (returns a dynamic port + callback URL).
    const startRes = await fetch(`/api/oauth/${providerId}/start-proxy`);
    const startData = await startRes.json();
    if (!startRes.ok || !startData.success || !startData.callbackUrl) {
      throw new Error(startData.reason || startData.error || `Failed to start ${providerId} callback server`);
    }
    // Take ownership immediately so a close during the remaining flight still
    // cleans this proxy up (via the close effect or the abort below).
    flowRef.current.proxyStarted = true;
    flowRef.current.proxyProvider = providerId;
    flowRef.current.stopSent = false;
    if (!isOpenRef.current) {
      stopOwnedProxy();
      return;
    }
    // 2. Build the authorize URL with redirect_uri = proxy callback URL.
    const authorizeUrl = new URL(`/api/oauth/${providerId}/authorize`, window.location.origin);
    authorizeUrl.searchParams.set("redirect_uri", startData.callbackUrl);
    // Reconnect replaces an existing grant and needs a fresh refresh token.
    if (reconnectConnectionId) authorizeUrl.searchParams.set("force_consent", "1");
    const authRes = await fetch(authorizeUrl);
    const authData = await authRes.json();
    if (!authRes.ok) {
      stopOwnedProxy();
      throw new Error(authData.error);
    }
    if (!isOpenRef.current) {
      stopOwnedProxy();
      return;
    }
    // 3. Register the session so the proxy can match the incoming callback.
    //    Zed also passes code_verifier (encodes the RSA private key for decrypt)
    //    + systemId; sent via POST body so secrets never land in URL/query logs.
    const regBody = { state: authData.state };
    if (authData.codeVerifier) regBody.codeVerifier = authData.codeVerifier;
    if (authData.systemId) regBody.systemId = authData.systemId;
    // The loopback proxy exchanges server-side, so it needs the exact redirect
    // URI and (for re-login) the connection to update in place.
    if (authData.redirectUri) regBody.redirectUri = authData.redirectUri;
    if (reconnectConnectionId) regBody.reconnectConnectionId = reconnectConnectionId;
    const regRes = await fetch(`/api/oauth/${providerId}/register-session`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(regBody),
    });
    let regData = null;
    try {
      regData = await regRes.json();
    } catch {
      regData = null;
    }
    if (!regRes.ok || regData?.success === false) {
      stopOwnedProxy();
      throw new Error(regData?.error || "Failed to register login session; please retry");
    }
    if (!isOpenRef.current) return; // closed mid-flight: close effect owns cleanup now
    // 4. Open popup; proxy auto-exchanges on callback, modal polls poll-status.
    if (providerId === "google-ai-plan") callbackProcessedRef.current = false;
    setAuthData({ ...authData, proxyProvider: providerId });
    setStep("waiting");
    popupRef.current = window.open(authData.authUrl, "oauth_popup", "width=600,height=700");
    if (!popupRef.current) setStep("input"); // popup blocked → fall back to manual paste
  }, [stopOwnedProxy, reconnectConnectionId]);

  // Start OAuth flow (plain function by design: it is only invoked from the
  // open effect via ref and from user actions, so memoization would only add
  // an identity that re-triggers effects on every parent re-render).
  // `mode` is passed in when it changes in the same tick, before `authMode` has re-rendered.
  const startOAuthFlow = async (mode = authMode) => {
    if (!provider) return;
    try {
      setError(null);

      // Trae/Windsurf: proxy OAuth (browser mode) — handled by dedicated flow.
      // Paste-token mode is handled by handleManualSubmit (no /authorize call).
      if (PROXY_OAUTH_PROVIDERS.has(provider) && mode === "browser") {
        await startProxyFlow(provider);
        return;
      }

      // Device code flow providers (must match oauth providers with flowType: "device_code")
      const deviceCodeProviders = [
        "github",
        "kiro",
        "kimi",
        "kimi-coding",
        "kilocode",
        "codebuddy-cn",
        "codebuddy-intl",
        "qoder",
        "qoder-cn",
        "grok-cli",
        "muse",
        "glm",
        "minimax-code",
        "minimax-code-global",
        "nous",
        "opencode-go",
        "opencode-zen",
        "opendesign-go",
      ];
      if (deviceCodeProviders.includes(provider)) {
        setIsDeviceCode(true);
        setStep("waiting");

        const deviceCodeUrl = new URL(`/api/oauth/${provider}/device-code`, window.location.origin);
        if (provider === "kiro" && idcConfig?.startUrl) {
          deviceCodeUrl.searchParams.set("start_url", idcConfig.startUrl);
          if (idcConfig.region) {
            deviceCodeUrl.searchParams.set("region", idcConfig.region);
          }
          deviceCodeUrl.searchParams.set("auth_method", "idc");
        }
        const res = await fetch(deviceCodeUrl.toString());
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);

        setDeviceData(data);

        // Auto-open verification URL in new tab
        const verifyUrl = data.verification_uri_complete || data.verification_uri;
        if (verifyUrl) window.open(verifyUrl, "_blank", "noopener,noreferrer");

        // Pass extraData for Kiro (contains _clientId, _clientSecret) and
        // Qoder (contains _qoderMachineId / _qoderNonce — needed so mapTokens
        // can persist the machine id alongside the token).
        const extraData = provider === "kiro"
          ? {
              _clientId: data._clientId,
              _clientSecret: data._clientSecret,
              _region: data._region,
              _authMethod: data._authMethod,
              _startUrl: data._startUrl,
            }
          : (provider === "qoder" || provider === "qoder-cn")
          ? {
              _qoderNonce: data._qoderNonce,
              _qoderMachineId: data._qoderMachineId,
              _qoderVerifier: data.codeVerifier,
            }
          : (provider === "kimi" || provider === "kimi-coding")
          ? { _kimiDeviceId: data._kimiDeviceId }
          : provider === "glm"
          ? { _zcodePollToken: data._zcodePollToken }
          : (provider === "minimax-code" || provider === "minimax-code-global")
          ? { _minimaxPollByUser: data._minimaxPollByUser }
          : provider === "opendesign-go"
          ? { _deviceSecret: data._deviceSecret }
          : null;
        startPolling(
          // MiniMax's device-code variant returns no device_code: the token
          // endpoint is polled with the user_code itself.
          data.device_code || data.user_code,
          data.codeVerifier,
          data.interval || 5,
          extraData,
          // Use the upstream's expires_in if present so we don't time out
          // before the device code itself (qoder gives 300s).
          Number.isFinite(data.expires_in) && data.expires_in > 0
            ? data.expires_in * 1000
            : undefined,
        );
        return;
      }

      // Authorization code flow - build redirect URI (some providers require fixed ports)
      const appPort = window.location.port || (window.location.protocol === "https:" ? "443" : "80");
      let redirectUri;
      if (provider === "codex") {
        redirectUri = "http://localhost:1455/auth/callback";
      } else if (provider === "chatgpt") {
        redirectUri = "http://127.0.0.1:1456/auth/callback";
      } else if (provider === "xai") {
        redirectUri = "http://127.0.0.1:56121/callback";
      } else {
        redirectUri = `http://localhost:${appPort}/callback`;
      }

      // Build authorize URL first to get codeVerifier/state for codex server-side mode
      const authorizeUrl = new URL(`/api/oauth/${provider}/authorize`, window.location.origin);
      authorizeUrl.searchParams.set("redirect_uri", redirectUri);
      if (oauthMeta) {
        Object.entries(oauthMeta).forEach(([k, v]) => { if (v) authorizeUrl.searchParams.set(k, v); });
      }
      const res = await fetch(authorizeUrl.toString());
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      // Codex: start proxy with server-side session (auto-exchange) + fallback to channels
      let codexProxyActive = false;
      let codexServerSide = false;
      if (provider === "codex") {
        try {
          const proxyUrl = new URL(`/api/oauth/codex/start-proxy`, window.location.origin);
          proxyUrl.searchParams.set("app_port", appPort);
          proxyUrl.searchParams.set("state", data.state);
          proxyUrl.searchParams.set("code_verifier", data.codeVerifier);
          proxyUrl.searchParams.set("redirect_uri", redirectUri);
          const proxyRes = await fetch(proxyUrl.toString());
          const proxyData = await proxyRes.json();
          codexProxyActive = proxyData.success;
          codexServerSide = !!proxyData.serverSide;
        } catch {
          codexProxyActive = false;
        }
      }

      // xAI: same fixed-port server-side proxy pattern as codex (port 56121)
      let xaiProxyActive = false;
      let xaiServerSide = false;
      if (provider === "xai") {
        try {
          const proxyUrl = new URL(`/api/oauth/xai/start-proxy`, window.location.origin);
          proxyUrl.searchParams.set("app_port", appPort);
          proxyUrl.searchParams.set("state", data.state);
          proxyUrl.searchParams.set("code_verifier", data.codeVerifier);
          proxyUrl.searchParams.set("redirect_uri", redirectUri);
          const proxyRes = await fetch(proxyUrl.toString());
          const proxyData = await proxyRes.json();
          xaiProxyActive = proxyData.success;
          xaiServerSide = !!proxyData.serverSide;
          if (!xaiProxyActive && proxyData.reason === "port_busy") {
            throw new Error("Port 56121 in use; close the conflicting process and retry");
          }
        } catch (e) {
          if (e?.message) throw e;
          xaiProxyActive = false;
        }
      }

      // ChatGPT: fixed-port loopback proxy (port 1456). The token exchange needs
      // the client_id ChatGPT issues on the redirect, so the proxy completes it.
      let chatgptServerSide = false;
      if (provider === "chatgpt") {
        try {
          const proxyUrl = new URL(`/api/oauth/chatgpt/start-proxy`, window.location.origin);
          proxyUrl.searchParams.set("state", data.state);
          proxyUrl.searchParams.set("code_verifier", data.codeVerifier);
          proxyUrl.searchParams.set("redirect_uri", redirectUri);
          proxyUrl.searchParams.set("nonce", data.nonce || "");
          if (reconnectConnectionId) proxyUrl.searchParams.set("reconnect_connection_id", reconnectConnectionId);
          const proxyRes = await fetch(proxyUrl.toString());
          const proxyData = await proxyRes.json();
          chatgptServerSide = !!proxyData.serverSide;
          if (!chatgptServerSide) {
            // A listener without a registered session can never complete; free the port.
            fetch("/api/oauth/chatgpt/stop-proxy").catch(() => {});
          }
          if (!proxyData.success) {
            throw new Error(
              proxyData.reason === "port_busy"
                ? "Port 1456 in use; close the conflicting process and retry"
                : proxyData.reason || "Could not start the ChatGPT callback server"
            );
          }
        } catch (e) {
          if (e?.message) throw e;
        }
      }

      setAuthData({ ...data, redirectUri, codexServerSide, xaiServerSide, chatgptServerSide });

      // Take ownership of server-side proxies so close stops them exactly once
      // (replaces the per-provider stop branches; same behavior, one ledger).
      if ((provider === "codex" && codexProxyActive) || (provider === "xai" && xaiProxyActive) || (provider === "chatgpt" && chatgptServerSide)) {
        flowRef.current.proxyStarted = true;
        flowRef.current.proxyProvider = provider;
        flowRef.current.stopSent = false;
      }

      // Guard: device_code providers return authUrl:null from /authorize. Never window.open(null)
      // (browsers coerce it to the relative path ".../null").
      if (!data.authUrl) {
        if (data.flowType === "device_code") {
          throw new Error(
            `Provider ${provider} uses device-code login but is not wired in the OAuth modal device-code list`
          );
        }
        throw new Error("No authorization URL returned from OAuth provider");
      }

      if (provider === "codex" && codexProxyActive) {
        // Proxy active: callback will be handled server-side (auto-exchange) or via channels (fallback)
        setStep("waiting");
        popupRef.current = window.open(data.authUrl, "oauth_popup", "width=600,height=700");
        if (!popupRef.current) {
          setStep("input");
        }
      } else if (provider === "xai" && xaiProxyActive) {
        setStep("waiting");
        popupRef.current = window.open(data.authUrl, "oauth_popup", "width=600,height=700");
        if (!popupRef.current) {
          setStep("input");
        }
      } else if (provider === "chatgpt" && chatgptServerSide) {
        setStep("waiting");
        popupRef.current = window.open(data.authUrl, "oauth_popup", "width=600,height=700");
        if (!popupRef.current) {
          setStep("input");
        }
      } else if (!isLocalhost || provider === "codex" || provider === "xai" || provider === "chatgpt") {
        // Non-localhost or proxy failed: manual input mode
        setStep("input");
        window.open(data.authUrl, "_blank");
      } else {
        // Localhost (non-Codex/xAI): Open popup and wait for message
        setStep("waiting");
        popupRef.current = window.open(data.authUrl, "oauth_popup", "width=600,height=700");
        if (!popupRef.current) {
          setStep("input");
        }
      }
    } catch (err) {
      setError(err.message);
      setStep("error");
    }
  };

  // Sync latest props/flow into refs after every render (no dep array).
  // The open effect below then depends only on stable primitives.
  useEffect(() => {
    onSuccessRef.current = onSuccess;
    onCloseRef.current = onClose;
    isOpenRef.current = isOpen;
    startOAuthFlowRef.current = startOAuthFlow;
  });

  // Reset state and start OAuth when modal opens — exactly once per open.
  // Guarded by openedRef so StrictMode/effect re-runs never open extra tabs.
  useEffect(() => {
    if (!isOpen || !provider) return;
    if (openedRef.current) return;
    openedRef.current = true;
    setStep("waiting");
    setAuthData(null);
    setCallbackUrl("");
    setManualSubmitting(false);
    setError(null);
    setIsDeviceCode(false);
    setDeviceData(null);
    setPolling(false);
    setAuthMode("browser");
    setPasteToken("");
    setIdeStatus(null);
    pollingAbortRef.current = false;
    flowRef.current = { proxyStarted: false, proxyProvider: null, stopSent: false };
    // Best-effort IDE detection for paste-token providers (Trae/Windsurf)
    if (PASTE_TOKEN_PROVIDERS[provider]) {
      fetch(`/api/oauth/${provider}/ide-status`)
        .then((r) => r.json())
        .then((data) => setIdeStatus(data))
        .catch(() => setIdeStatus({ installed: false, path: null }));
    }
    startOAuthFlowRef.current("browser");
  }, [isOpen, provider]);

  // Cleanup when the modal closes: abort polling and stop the proxy THIS
  // session started, exactly once. Deps are stable primitives, so unrelated
  // parent re-renders cannot reach the stop call (previously every parent
  // render re-fired stop-proxy while the modal was closed).
  useEffect(() => {
    if (isOpen) return;
    pollingAbortRef.current = true;
    openedRef.current = false;
    stopOwnedProxy();
    flowRef.current = { proxyStarted: false, proxyProvider: null, stopSent: false };
  }, [isOpen, provider, stopOwnedProxy]);

  // Server-side proxy mode (codex/xai fixed-port + trae/windsurf dynamic-port):
  // poll status until the proxy auto-exchanges and saves the connection.
  useEffect(() => {
    const pollProvider = authData?.codexServerSide
      ? "codex"
      : authData?.xaiServerSide
        ? "xai"
        : authData?.chatgptServerSide
          ? "chatgpt"
          : authData?.proxyProvider
            ? authData.proxyProvider
            : null;
    if (!pollProvider || !authData?.state) return;
    if (callbackProcessedRef.current) return;
    let cancelled = false;
    const POLL_INTERVAL_MS = 1500;
    // Google's consent/plan-upgrade screen can run past 5 minutes; its proxy
    // keeps the listener for 10, so poll at least that long.
    const MAX_ATTEMPTS = pollProvider === "google-ai-plan" ? 400 : 200;
    let attempts = 0;

    const tick = async () => {
      if (cancelled || callbackProcessedRef.current) return;
      attempts += 1;
      try {
          const res = await fetch(`/api/oauth/${pollProvider}/poll-status?state=${encodeURIComponent(authData.state)}`);
        const data = await res.json();
        if (cancelled || callbackProcessedRef.current) return;
        if (data.status === "done") {
          callbackProcessedRef.current = true;
          setStep("success");
          onSuccessRef.current?.();
          return;
        }
        if (data.status === "error") {
          callbackProcessedRef.current = true;
          setError(data.error || "Authentication failed");
          setStep("error");
          return;
        }
      } catch {
        // Network error, keep polling
      }
      if (attempts >= MAX_ATTEMPTS) {
        callbackProcessedRef.current = true;
        setError("Authentication timeout");
        setStep("error");
        return;
      }
      setTimeout(tick, POLL_INTERVAL_MS);
    };
    setTimeout(tick, POLL_INTERVAL_MS);
    return () => { cancelled = true; };
  }, [authData]);

  // Listen for OAuth callback via multiple methods
  useEffect(() => {
    if (!authData) return;
    callbackProcessedRef.current = false; // Reset when authData changes
    if (authData.proxyProvider === "google-ai-plan") return; // The server owns this callback.

    // Handler for callback data - only process once
    const handleCallback = async (data) => {
      if (callbackProcessedRef.current) return; // Already processed
      // A different sign-in can publish on the same browser channel.
      if (provider === "antigravity" && (!data?.state || data.state !== authData.state)) return;

      const { code, token, state, error: callbackError, errorDescription } = data;

      if (callbackError) {
        callbackProcessedRef.current = true;
        setError(errorDescription || callbackError);
        setStep("error");
        return;
      }

      if (token || code) {
        callbackProcessedRef.current = true;
        await exchangeTokens(token || code, state);
      }
    };

    // Method 1: postMessage from popup
    const handleMessage = (event) => {
      // Allow messages from same origin or localhost (any port)
      const isLocalhost = event.origin.includes("localhost") || event.origin.includes("127.0.0.1");
      const isSameOrigin = event.origin === window.location.origin;
      if (!isLocalhost && !isSameOrigin) return;
      
      if (event.data?.type === "oauth_callback") {
        handleCallback(event.data.data);
      }
    };
    window.addEventListener("message", handleMessage);

    // Method 2: BroadcastChannel
    let channel;
    try {
      channel = new BroadcastChannel("oauth_callback");
      channel.onmessage = (event) => handleCallback(event.data);
    } catch (e) {
      console.log("BroadcastChannel not supported");
    }

    // Method 3: localStorage event
    const handleStorage = (event) => {
      if (event.key === "oauth_callback" && event.newValue) {
        try {
          const data = JSON.parse(event.newValue);
          handleCallback(data);
          localStorage.removeItem("oauth_callback");
        } catch (e) {
          console.log("Failed to parse localStorage data");
        }
      }
    };
    window.addEventListener("storage", handleStorage);

    // Also check localStorage on mount (in case callback already happened)
    try {
      const stored = localStorage.getItem("oauth_callback");
      if (stored) {
        const data = JSON.parse(stored);
        if (data.timestamp && Date.now() - data.timestamp < 30000) {
          handleCallback(data);
        }
        localStorage.removeItem("oauth_callback");
      }
    } catch {
      // localStorage may be unavailable or data may be malformed - ignore silently
    }

    return () => {
      window.removeEventListener("message", handleMessage);
      window.removeEventListener("storage", handleStorage);
      if (channel) channel.close();
    };
  }, [authData, exchangeTokens, provider]);

  // Handle manual URL input
  const handleManualSubmit = async () => {
    try {
      setError(null);

      // Paste-token mode (Trae/Windsurf): token goes straight to /exchange
      if (authMode === "paste-token" && PASTE_TOKEN_PROVIDERS[provider]) {
        const token = pasteToken.trim();
        if (!token) throw new Error("Missing token");
        const res = await fetch(`/api/oauth/${provider}/exchange`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: token }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setStep("success");
        onSuccessRef.current?.();
        return;
      }

      const input = callbackUrl.trim();

      if (provider === "google-ai-plan") {
        if (!authData?.state || !input || manualSubmitting || callbackProcessedRef.current) return;
        let code = input;
        if (input.includes("://")) {
          const callback = new URL(input);
          if (callback.searchParams.get("state") !== authData.state) {
            throw new Error("This callback does not match the current sign-in attempt.");
          }
          const callbackError = callback.searchParams.get("error");
          if (callbackError) throw new Error(callback.searchParams.get("error_description") || callbackError);
          code = callback.searchParams.get("code");
          if (!code) throw new Error("No authorization code found in URL");
        }
        setManualSubmitting(true);
        try {
          const res = await fetch("/api/oauth/google-ai-plan/exchange", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code, state: authData.state }),
          });
          const data = await res.json();
          if (callbackProcessedRef.current) return; // Polling may already have completed the flow.
          if (!res.ok) throw new Error(data.error);
          callbackProcessedRef.current = true;
          setStep("success");
          onSuccessRef.current?.();
        } finally {
          setManualSubmitting(false);
        }
        return;
      }

      // ChatGPT (SIWC): the callback carries the issued client_id the token
      // exchange must reuse; the server-side proxy normally consumes this.
      if (provider === "chatgpt" && input.includes("://")) {
        const callback = new URL(input);
        const callbackError = callback.searchParams.get("error");
        if (callbackError) {
          throw new Error(callback.searchParams.get("error_description") || callbackError);
        }
        const code = callback.searchParams.get("code") || "";
        if (!code) throw new Error("No authorization code found in URL");
        const res = await fetch("/api/oauth/chatgpt/exchange", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code,
            state: callback.searchParams.get("state") || authData?.state,
            redirectUri: authData?.redirectUri,
            codeVerifier: authData?.codeVerifier,
            meta: {
              clientId: callback.searchParams.get("client_id") || undefined,
              nonce: authData?.nonce,
            },
            ...(reconnectConnectionId ? { reconnectConnectionId } : {}),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setStep("success");
        onSuccessRef.current?.();
        return;
      }

      // Trae/Windsurf/Zed proxy flow fallback (popup blocked): paste the full callback URL
      if (PROXY_OAUTH_PROVIDERS.has(provider) && input) {
        const res = await fetch(`/api/oauth/${provider}/exchange`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: input,
            state: authData?.state,
            // Zed manual fallback needs the same attempt material as the
            // automatic path (redirectUri + RSA verifier + system_id).
            ...(authData?.redirectUri ? { redirectUri: authData.redirectUri } : {}),
            ...(authData?.codeVerifier ? { codeVerifier: authData.codeVerifier } : {}),
            ...(authData?.systemId ? { systemId: authData.systemId } : {}),
            ...(reconnectConnectionId ? { reconnectConnectionId } : {}),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setStep("success");
        onSuccessRef.current?.();
        return;
      }

      // Detect raw JWT access token (starts with eyJ) — skip URL parsing
      if (input.startsWith("eyJ") && input.includes(".")) {
        await exchangeTokens(input, null);
        return;
      }

      if (provider === "xai" && input && !input.includes("://") && !input.includes("?") && !input.includes("code=")) {
        await completeXaiManualCode(input);
        return;
      }

      if (provider === "kimchi" && input && !input.includes("://") && !input.includes("?")) {
        await exchangeTokens(input, null);
        return;
      }

      const url = new URL(input);
      const code = url.searchParams.get("code");
      const token = url.searchParams.get("token");
      const state = url.searchParams.get("state");
      const errorParam = url.searchParams.get("error");

      if (errorParam) {
        throw new Error(url.searchParams.get("error_description") || errorParam);
      }

      if (!code && !token) {
        throw new Error(
          provider === "xai"
            ? "Paste the callback URL or copied xAI code"
            : provider === "kimchi"
              ? "No Kimchi token found in URL"
              : "No authorization code found in URL"
        );
      }

      await exchangeTokens(token || code, state);
    } catch (err) {
      if (provider === "google-ai-plan") {
        if (!callbackProcessedRef.current) setError(err.message);
        return;
      }
      setError(err.message);
      setStep("error");
    }
  };

  // Clear session on modal close + cleanup proxy (idempotent: the owned
  // proxy is stopped at most once across effect-close, button-close, and
  // Escape/backdrop-close — all funnel through here or the close effect).
  const handleClose = useCallback(() => {
    stopOwnedProxy();
    onCloseRef.current();
  }, [stopOwnedProxy]);

  const chooseMode = (mode) => {
    if (mode === authMode) return;
    setAuthMode(mode);
    setError(null);
    setStep(mode === "browser" ? "waiting" : "input");
    if (mode === "browser") startOAuthFlow("browser");
  };

  const retry = () => {
    // A rejected pasted token goes back to its field; there is no browser flow to restart.
    if (authMode === "paste-token") {
      setError(null);
      setStep("input");
      return Promise.resolve();
    }
    return startOAuthFlow();
  };

  return {
    step,
    error,
    authData,
    isDeviceCode,
    deviceData,
    polling,
    authMode,
    chooseMode,
    ideStatus,
    pasteToken,
    setPasteToken,
    callbackUrl,
    setCallbackUrl,
    manualSubmitting,
    placeholderUrl,
    submitManual: handleManualSubmit,
    retry,
    close: handleClose,
  };
}
