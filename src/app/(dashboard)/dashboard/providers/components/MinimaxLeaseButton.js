"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { Button } from "@/shared/components";
import { useNotificationStore } from "@/store/notificationStore";
import { requestJson } from "../request";

const UNREACHABLE = "Could not reach the MiniMax Code desktop app";

// MiniMax refresh tokens are single use. This creates a connection that borrows the desktop
// app's session over its local broker, so the app keeps refreshing and the two never race.
export default function MinimaxLeaseButton({ providerId, onConnected, size = "sm" }) {
  const [busy, setBusy] = useState(false);
  const notify = useNotificationStore();

  const connect = async () => {
    setBusy(true);
    try {
      await requestJson(`/api/oauth/${providerId}/lease-connect`, { method: "POST", body: {} }, UNREACHABLE);
      notify.success("Connected through the MiniMax Code desktop app");
      onConnected?.();
    } catch (error) {
      notify.error(error.message || UNREACHABLE);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      size={size}
      icon="desktop_windows"
      variant="outline"
      loading={busy}
      onClick={connect}
      title="Uses the account already signed in to the MiniMax Code desktop app"
    >
      Use desktop app
    </Button>
  );
}

MinimaxLeaseButton.propTypes = {
  providerId: PropTypes.string.isRequired,
  onConnected: PropTypes.func,
  size: PropTypes.oneOf(["sm", "md", "lg"]),
};
