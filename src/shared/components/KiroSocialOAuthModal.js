"use client";

import { useState, useEffect, useRef } from "react";
import PropTypes from "prop-types";
import Button from "./Button";
import Input from "./Input";
import ConnectDialog, {
  ConnectFailure,
  ConnectStep,
  ConnectSteps,
  ConnectSuccess,
  ConnectWaiting,
  SignInLink,
} from "./ConnectDialog";

/**
 * Kiro Social OAuth Modal (Google/GitHub)
 * Handles manual callback URL flow for social login
 */
export default function KiroSocialOAuthModal({ isOpen, provider, onSuccess, onClose }) {
  const [step, setStep] = useState("loading"); // loading | input | success | error
  const [authUrl, setAuthUrl] = useState("");
  const [authData, setAuthData] = useState(null);
  const [callbackUrl, setCallbackUrl] = useState("");
  const [error, setError] = useState(null);
  const openedRef = useRef(false);

  // Reset auto-open guard when modal closes so it can re-open next session.
  useEffect(() => {
    if (!isOpen) openedRef.current = false;
  }, [isOpen]);

  // Initialize auth flow
  useEffect(() => {
    if (!isOpen || !provider) return;

    const initAuth = async () => {
      try {
        setError(null);
        setStep("loading");

        const res = await fetch(`/api/oauth/kiro/social-authorize?provider=${provider}`);
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error);
        }

        setAuthData(data);
        setAuthUrl(data.authUrl);
        setStep("input");

        // Auto-open browser once per modal session.
        if (!openedRef.current) {
          openedRef.current = true;
          window.open(data.authUrl, "_blank");
        }
      } catch (err) {
        setError(err.message);
        setStep("error");
      }
    };

    initAuth();
  }, [isOpen, provider]);

  const handleManualSubmit = async () => {
    try {
      setError(null);
      
      // Parse callback URL - can be either kiro:// or http://localhost format
      let url;
      try {
        url = new URL(callbackUrl);
      } catch (e) {
        // If URL parsing fails, might be malformed
        throw new Error("Invalid callback URL format");
      }

      const code = url.searchParams.get("code");
      const state = url.searchParams.get("state");
      const errorParam = url.searchParams.get("error");

      if (errorParam) {
        throw new Error(url.searchParams.get("error_description") || errorParam);
      }

      if (!code) {
        throw new Error("No authorization code found in URL");
      }

      // Exchange code for tokens
      const res = await fetch("/api/oauth/kiro/social-exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          codeVerifier: authData.codeVerifier,
          provider,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setStep("success");
      onSuccess?.();
    } catch (err) {
      setError(err.message);
      setStep("error");
    }
  };

  const providerName = provider === "google" ? "Google" : "GitHub";

  return (
    <ConnectDialog
      isOpen={isOpen}
      onClose={onClose}
      providerId="kiro"
      name={`Kiro with ${providerName}`}
      description="You approve access on the provider's own page, then bring the resulting address back here."
      footer={
        step === "success" ? (
          <Button onClick={onClose}>Done</Button>
        ) : (
          <>
            <Button variant="outline" onClick={onClose}>Back</Button>
            {step === "input" ? <Button onClick={handleManualSubmit} disabled={!callbackUrl}>Connect</Button> : null}
            {step === "error" && authData ? <Button onClick={() => setStep("input")}>Try again</Button> : null}
          </>
        )
      }
    >
      {step === "loading" ? <ConnectWaiting>Preparing the sign-in page</ConnectWaiting> : null}
      {step === "success" ? <ConnectSuccess name="Kiro" /> : null}
      {step === "error" ? <ConnectFailure message={error} /> : null}
      {step === "input" ? (
        <ConnectSteps>
          <ConnectStep title="Approve access on the sign-in page" hint="It should already be open in a new tab.">
            <SignInLink url={authUrl} onOpen={() => window.open(authUrl, "_blank")} />
          </ConnectStep>
          <ConnectStep title="Bring the result back" hint="After you approve, the browser may land on a page that does not load. That is expected.">
            <Input
              label="Address of that page"
              hint="Copy the whole address from the browser's address bar. It starts with kiro:// or http://localhost."
              value={callbackUrl}
              onChange={(event) => setCallbackUrl(event.target.value)}
              placeholder="kiro://kiro.kiroAgent/authenticate-success?code=..."
              inputClassName="font-mono text-[13px]"
              autoComplete="off"
              spellCheck={false}
            />
          </ConnectStep>
        </ConnectSteps>
      ) : null}
    </ConnectDialog>
  );
}

KiroSocialOAuthModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  provider: PropTypes.oneOf(["google", "github"]).isRequired,
  onSuccess: PropTypes.func,
  onClose: PropTypes.func.isRequired,
};

