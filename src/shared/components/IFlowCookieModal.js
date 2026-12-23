"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import Button from "./Button";
import ConnectDialog, { ConnectError, ConnectStep, ConnectSteps, ConnectSuccess } from "./ConnectDialog";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";

/**
 * iFlow Cookie Authentication Modal
 * User pastes browser cookie to get fresh API key
 */
export default function IFlowCookieModal({ isOpen, onSuccess, onClose }) {
  const [cookie, setCookie] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async () => {
    if (!cookie.trim()) {
      setError("Please paste your cookie");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/oauth/iflow/cookie", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cookie: cookie.trim() }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Authentication failed");
      }

      setSuccess(true);
      setTimeout(() => {
        onSuccess?.();
        handleClose();
      }, 1500);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setCookie("");
    setError(null);
    setSuccess(false);
    onClose?.();
  };

  return (
    <ConnectDialog
      isOpen={isOpen}
      onClose={handleClose}
      providerId="iflow"
      name="iFlow"
      description="iFlow has no sign-in page for apps. Your browser cookie is exchanged once for a fresh API key."
      footer={
        success ? null : (
          <>
            <Button variant="outline" onClick={handleClose} disabled={loading}>Cancel</Button>
            <Button onClick={handleSubmit} loading={loading} disabled={!cookie.trim()}>Connect</Button>
          </>
        )
      }
    >
      {success ? (
        <ConnectSuccess name="iFlow" />
      ) : (
        <>
          <ConnectSteps>
            <ConnectStep title="Sign in to iFlow">
              <Button
                variant="outline"
                icon="open_in_new"
                className="self-start"
                onClick={() => window.open("https://platform.iflow.cn", "_blank", "noopener,noreferrer")}
              >
                <span>Open platform.iflow.cn</span>
              </Button>
            </ConnectStep>
            <ConnectStep
              title="Copy the cookie"
              hint="Open DevTools (F12), then Application, then Cookies. Copy the whole string; it must include BXAuth."
            />
            <ConnectStep title="Paste it here">
              <Label htmlFor="iflow-cookie" className="sr-only">Cookie</Label>
              <Textarea
                id="iflow-cookie"
                value={cookie}
                onChange={(event) => setCookie(event.target.value)}
                placeholder="BXAuth=...; ..."
                rows={4}
                disabled={loading}
                autoComplete="off"
                spellCheck={false}
                className="max-h-40 break-all font-mono text-[13px]"
              />
            </ConnectStep>
          </ConnectSteps>
          <ConnectError>{error}</ConnectError>
        </>
      )}
    </ConnectDialog>
  );
}

IFlowCookieModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onSuccess: PropTypes.func,
  onClose: PropTypes.func,
};
