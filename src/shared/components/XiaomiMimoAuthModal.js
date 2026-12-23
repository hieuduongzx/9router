"use client";

import { useState, useEffect, useRef } from "react";
import PropTypes from "prop-types";
import { translate } from "@/i18n/runtime";
import Button from "./Button";
import ConnectDialog, {
  ConnectError,
  ConnectNotice,
  ConnectWaiting,
  MethodList,
} from "./ConnectDialog";

/**
 * Xiaomi MiMo Desktop Plan auth modal.
 *
 * Desktop Plan = Xiaomi account weekly quota (mimo-v2.6 family). Two ways in:
 *   1. Import local MiMo Desktop credentials (~/.local/share/mimocode/auth.json)
 *   2. Server-side login — no Desktop needed; picks a MiMo account cluster
 *      (cn / sgp / ams / ru / in). The account session (passToken) is captured
 *      server-side and stored per connection.
 *
 * Token Plan (cloud sk- API key) uses the standard "API Key" entry point.
 */

const CLUSTERS = [
  { id: "cn", title: "China (mainland)" },
  { id: "sgp", title: "Singapore" },
  { id: "ams", title: "Europe (Amsterdam)" },
  { id: "ru", title: "Russia" },
  { id: "in", title: "India" },
];

export default function XiaomiMimoAuthModal({ isOpen, onSuccess, onClose }) {
  const [phase, setPhase] = useState("detecting"); // detecting | found | not-found | importing
  const [detectResult, setDetectResult] = useState(null);
  const [existingConnection, setExistingConnection] = useState(null);
  const [error, setError] = useState(null);

  // Server-side session login
  const [choosingRegion, setChoosingRegion] = useState(false);
  const [sessBusy, setSessBusy] = useState(false);
  const [sessPolling, setSessPolling] = useState(false);
  const [sessError, setSessError] = useState(null);
  const [sessPageUrl, setSessPageUrl] = useState(null);
  const [sessRegion, setSessRegion] = useState("cn");
  const sessTimerRef = useRef(null);

  const stopSessionPoll = () => {
    if (sessTimerRef.current) {
      clearInterval(sessTimerRef.current);
      sessTimerRef.current = null;
    }
    setSessPolling(false);
  };

  useEffect(() => () => stopSessionPoll(), []);

  // Detect local credentials when the modal opens (non-blocking: never trap the spinner)
  useEffect(() => {
    if (!isOpen) return;

    setPhase("detecting");
    setError(null);
    setDetectResult(null);
    setExistingConnection(null);
    setChoosingRegion(false);
    setSessError(null);

    const runDetect = async () => {
      try {
        const res = await fetch("/api/oauth/xiaomi-mimo/auto-import", {
          signal: AbortSignal.timeout(5000),
        });
        const data = await res.json();

        if (data.found && data.apiKey) {
          setDetectResult(data);
          setPhase("found");

          // Non-blocking: flag an already-imported account
          fetch("/api/providers", { signal: AbortSignal.timeout(3000) })
            .then((r) => r.json())
            .then((provData) => {
              const foundConn = (provData.connections || []).find(
                (c) =>
                  c.provider === "xiaomi-mimo" &&
                  data.uid &&
                  (c.email === `${data.uid}@xiaomi` ||
                    c.providerSpecificData?.uid === data.uid ||
                    c.providerSpecificData?.mimoUserId === data.uid),
              );
              if (foundConn) setExistingConnection(foundConn);
            })
            .catch(() => {});
        } else {
          setPhase("not-found");
        }
      } catch {
        setPhase("not-found");
      }
    };

    runDetect();
  }, [isOpen]);

  // Import the auto-detected local desktop credentials
  const handleImportLocal = async () => {
    if (!detectResult?.apiKey) return;
    setPhase("importing");
    setError(null);

    try {
      const res = await fetch("/api/oauth/xiaomi-mimo/api-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: detectResult.apiKey,
          uid: detectResult.uid,
          baseUrl: detectResult.baseUrl,
          mimoPassToken: detectResult.mimoPassToken || null,
          mimoUserId: detectResult.mimoUserId || null,
          mimoCUserId: detectResult.mimoCUserId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Import failed");
      onSuccess?.(data.connection);
      onClose();
    } catch (err) {
      setPhase("found");
      setError(err.message);
    }
  };

  // Server-side login (account.xiaomi.com) for the chosen cluster
  const startSessionLogin = async (region) => {
    setSessBusy(true);
    setSessError(null);
    setChoosingRegion(false);
    setSessRegion(region);
    try {
      const res = await fetch("/api/oauth/xiaomi-mimo/login/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ region }),
      });
      const data = await res.json();
      if (!res.ok || !data.pageUrl) throw new Error(data.error || "Failed to start login");
      setSessPageUrl(data.pageUrl);
      window.open(data.pageUrl, "mimo-session-login", "width=500,height=760");
      setSessPolling(true);
      const startedAt = Date.now();
      sessTimerRef.current = setInterval(async () => {
        if (Date.now() - startedAt > 14 * 60 * 1000) {
          stopSessionPoll();
          setSessError("Login timed out. Please retry.");
          return;
        }
        try {
          const sres = await fetch(`/api/oauth/xiaomi-mimo/login/status?state=${data.state}`);
          const sd = await sres.json();
          if (sd.status === "pending") return;
          stopSessionPoll();
          if (sd.status !== "done") {
            setSessError(sd.error || "Login session expired — please retry.");
            return;
          }
          const save = await fetch("/api/oauth/xiaomi-mimo/api-key", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              apiKey: "",
              uid: sd.userId || null,
              mimoPassToken: sd.passToken,
              mimoUserId: sd.userId || null,
              mimoCUserId: sd.cUserId || null,
              region: sd.region || sessRegion,
            }),
          });
          const saved = await save.json();
          if (!save.ok || !saved.success) throw new Error(saved.error || "Failed to save credentials");
          onSuccess?.(saved.connection);
          onClose();
        } catch (err) {
          stopSessionPoll();
          setSessError(err.message);
        }
      }, 2500);
    } catch (err) {
      setSessError(err.message);
    } finally {
      setSessBusy(false);
    }
  };

  const reopenLogin = () => window.open(sessPageUrl, "mimo-session-login", "width=500,height=760");
  const settled = phase === "found" || phase === "not-found";
  const found = phase === "found" && detectResult;

  const footer = choosingRegion ? (
    <Button variant="outline" onClick={() => setChoosingRegion(false)}>Back</Button>
  ) : (
    <>
      <Button variant="outline" onClick={onClose}>Cancel</Button>
      {found ? (
        <Button
          variant={existingConnection ? "secondary" : "primary"}
          onClick={handleImportLocal}
          disabled={sessPolling || sessBusy}
        >
          {existingConnection ? "Import again" : "Use this account"}
        </Button>
      ) : null}
    </>
  );

  return (
    <ConnectDialog
      isOpen={isOpen}
      onClose={onClose}
      providerId="xiaomi-mimo"
      name="Xiaomi MiMo"
      description="Uses the weekly quota of a Xiaomi account. For a Token Plan key, add an API key instead."
      footer={footer}
    >
      {phase === "detecting" ? <ConnectWaiting>Reading MiMo Desktop on this machine</ConnectWaiting> : null}
      {phase === "importing" ? <ConnectWaiting>Adding the account</ConnectWaiting> : null}

      {settled && choosingRegion ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm font-semibold">Where is the Xiaomi account registered?</p>
          <MethodList methods={CLUSTERS} onSelect={startSessionLogin} />
        </div>
      ) : null}

      {settled && !choosingRegion ? (
        <>
          {found ? (
            <ConnectNotice
              tone="success"
              title={existingConnection ? "This account is already connected" : "Found a MiMo Desktop sign-in on this machine"}
            >
              <p>
                <span>Account ID</span> <span data-i18n-skip>{detectResult.uid || "unknown"}</span>
              </p>
              <p>
                {existingConnection
                  ? "Import it again only if it stopped working."
                  : "Choose Use this account to add it, or sign in to another one below."}
              </p>
            </ConnectNotice>
          ) : (
            <ConnectNotice title="No MiMo Desktop sign-in was found on this machine">
              You can sign in with the browser instead. The desktop app is not needed.
            </ConnectNotice>
          )}
          {error ? <ConnectError>{translate(error)}</ConnectError> : null}

          {sessPolling ? (
            <>
              <ConnectWaiting hint="This dialog closes by itself once the account is added.">Waiting for your sign-in at Xiaomi</ConnectWaiting>
              {sessPageUrl ? (
                <Button variant="outline" icon="open_in_new" className="self-start" onClick={reopenLogin}>
                  <span>Reopen sign-in window</span>
                </Button>
              ) : null}
            </>
          ) : (
            <Button
              variant={found ? "outline" : "primary"}
              className="self-start"
              onClick={() => setChoosingRegion(true)}
              loading={sessBusy}
            >
              <span>Sign in with browser</span>
            </Button>
          )}
          {sessError ? <ConnectError>{translate(sessError)}</ConnectError> : null}
        </>
      ) : null}
    </ConnectDialog>
  );
}

XiaomiMimoAuthModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onSuccess: PropTypes.func,
  onClose: PropTypes.func.isRequired,
};
