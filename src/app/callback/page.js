"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import BrandMark from "@/shared/components/BrandMark";
import TerminalBlock from "@/shared/components/TerminalBlock";

const COPY = {
  processing: ["Finishing sign-in", "This takes a moment."],
  success: ["Provider connected", "This window closes by itself."],
  done: ["Provider connected", "You can close this tab."],
  failed: ["The provider refused the sign-in", "Close this tab and start the connection again."],
  manual: ["Copy this address", "Paste it into the connection window you started from."],
};

function Frame({ status, children }) {
  const [title, body] = COPY[status];
  return (
    <div className="on-field flex min-h-dvh items-center justify-center bg-field p-5">
      <main className="w-full max-w-md rounded-xl bg-card p-8 text-card-foreground" role="status" aria-live="polite">
        <BrandMark className="size-10" />
        <h1 className="font-display mt-6 text-2xl">{title}</h1>
        <p className="mt-1.5 text-muted-foreground">{body}</p>
        {children}
      </main>
    </div>
  );
}

/** Relays the provider's answer back to the window that opened this one. */
function CallbackContent() {
  const searchParams = useSearchParams();
  const [status, setStatus] = useState("processing");

  useEffect(() => {
    const code = searchParams.get("code");
    const token = searchParams.get("token");
    const state = searchParams.get("state");
    const error = searchParams.get("error");
    const errorDescription = searchParams.get("error_description");

    const callbackData = {
      code,
      token,
      state,
      error,
      errorDescription,
      fullUrl: window.location.href,
    };

    let relayed = false;

    // Trusted origins that may receive this callback. The OAuth code/state
    // must only be relayed to the dashboard window we expect to be the opener
    // (same origin) or the Codex helper that listens on a fixed loopback port.
    // Any other origin is treated as hostile (drive-by attacker that opened
    // the popup against the well-known redirect_uri to phish the code).
    const expectedOrigins = [
      window.location.origin, // Same origin (for most providers)
      "http://localhost:1455", // Codex specific port
    ];

    // Method 1: postMessage to opener (popup mode)
    // Send once per expected origin. The browser delivers the message only
    // when the opener's origin matches the targetOrigin we pass — using "*"
    // here would leak the code/state to any opener (e.g. an attacker page
    // that opened this URL in a popup), so iterate over the allowlist.
    if (window.opener) {
      for (const origin of expectedOrigins) {
        try {
          window.opener.postMessage({ type: "oauth_callback", data: callbackData }, origin);
          relayed = true;
        } catch (e) {
          console.log("postMessage failed:", e);
        }
      }
    }

    // Method 2: BroadcastChannel (same origin tabs)
    try {
      const channel = new BroadcastChannel("oauth_callback");
      channel.postMessage(callbackData);
      channel.close();
      relayed = true;
    } catch (e) {
      console.log("BroadcastChannel failed:", e);
    }

    // Method 3: localStorage event (fallback)
    try {
      localStorage.setItem("oauth_callback", JSON.stringify({ ...callbackData, timestamp: Date.now() }));
      relayed = true;
    } catch (e) {
      console.log("localStorage failed:", e);
    }

    if (!(code || token || error)) {
      setTimeout(() => setStatus("manual"), 0);
      return;
    }

    // A refused sign-in is relayed too, but it must not read as a success.
    if (error) {
      setTimeout(() => setStatus("failed"), 0);
      return;
    }

    setTimeout(() => setStatus("success"), 0);
    setTimeout(() => {
      window.close();
      setTimeout(() => setStatus("done"), 500);
    }, 1500);
  }, [searchParams]);

  return (
    <Frame status={status}>
      {status === "failed" && (searchParams.get("error_description") || searchParams.get("error")) ? (
        <p className="mt-4 break-words rounded-lg bg-muted p-3 text-sm">
          {searchParams.get("error_description") || searchParams.get("error")}
        </p>
      ) : null}
      {status === "manual" ? <TerminalBlock className="mt-5" command={window.location.href} prompt="" /> : null}
    </Frame>
  );
}

/**
 * OAuth callback page: receives the provider redirect and hands the result back.
 */
export default function CallbackPage() {
  return (
    <Suspense fallback={<Frame status="processing" />}>
      <CallbackContent />
    </Suspense>
  );
}
