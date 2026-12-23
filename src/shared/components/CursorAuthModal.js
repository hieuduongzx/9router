"use client";

import { useState, useEffect } from "react";
import PropTypes from "prop-types";
import Button from "./Button";
import ConnectDialog, { ConnectError, ConnectNotice, ConnectWaiting, SecretField } from "./ConnectDialog";

/**
 * Cursor Auth Modal
 * Auto-detect and import token from Cursor IDE's local SQLite database
 */
export default function CursorAuthModal({ isOpen, onSuccess, onClose }) {
  const [accessToken, setAccessToken] = useState("");
  const [machineId, setMachineId] = useState("");
  const [error, setError] = useState(null);
  const [importing, setImporting] = useState(false);
  const [autoDetecting, setAutoDetecting] = useState(false);
  const [autoDetected, setAutoDetected] = useState(false);
  const [detectMessage, setDetectMessage] = useState(null);

  const runAutoDetect = async () => {
    setAutoDetecting(true);
    setError(null);
    setAutoDetected(false);
    setDetectMessage(null);

    try {
      const res = await fetch("/api/oauth/cursor/auto-import");
      const data = await res.json();

      if (data.found) {
        setAccessToken(data.accessToken);
        setMachineId(data.machineId);
        setAutoDetected(true);
      } else if (data.windowsManual) {
        setDetectMessage("The Cursor database could not be read. Open Cursor once, then look again. You can also paste both values below.");
      } else {
        setDetectMessage(data.error || "Sign in to Cursor on the machine that runs Router2k, then look again. You can also paste both values below.");
      }
    } catch (err) {
      setDetectMessage("The Cursor app could not be read. Look again, or paste both values below.");
    } finally {
      setAutoDetecting(false);
    }
  };

  // Auto-detect tokens when modal opens
  useEffect(() => {
    if (!isOpen) return;
    runAutoDetect();
  }, [isOpen]);

  const handleImportToken = async () => {
    if (!accessToken.trim()) {
      setError("Please enter an access token");
      return;
    }

    if (!machineId.trim()) {
      setError("Please enter a machine ID");
      return;
    }

    setImporting(true);
    setError(null);

    try {
      const res = await fetch("/api/oauth/cursor/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accessToken: accessToken.trim(),
          machineId: machineId.trim(),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Import failed");
      }

      onSuccess?.();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <ConnectDialog
      isOpen={isOpen}
      onClose={onClose}
      providerId="cursor"
      name="Cursor"
      description="Router2k reads the sign-in that the Cursor app keeps on this machine. If it cannot, paste the two values yourself."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            onClick={handleImportToken}
            loading={importing}
            disabled={autoDetecting || !accessToken.trim() || !machineId.trim()}
          >
            Connect
          </Button>
        </>
      }
    >
      {autoDetecting ? (
        <ConnectWaiting>Reading the Cursor app on this machine</ConnectWaiting>
      ) : (
        <>
          {autoDetected ? (
            <ConnectNotice tone="success" title="Found your Cursor sign-in">
              Both values are filled in. Choose Connect to add the account.
            </ConnectNotice>
          ) : (
            <ConnectNotice
              title="No Cursor sign-in was found on this machine"
              action={<Button variant="outline" size="sm" onClick={runAutoDetect}>Look again</Button>}
            >
              {detectMessage}
            </ConnectNotice>
          )}
          <SecretField
            label="Access token"
            required
            value={accessToken}
            onChange={(event) => setAccessToken(event.target.value)}
            placeholder="Cursor access token"
          />
          <SecretField
            label="Machine ID"
            required
            value={machineId}
            onChange={(event) => setMachineId(event.target.value)}
            placeholder="Cursor machine ID"
          />
          <ConnectError>{error}</ConnectError>
        </>
      )}
    </ConnectDialog>
  );
}

CursorAuthModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onSuccess: PropTypes.func,
  onClose: PropTypes.func.isRequired,
};
