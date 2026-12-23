"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { Check, Circle, CircleCheck, LoaderCircle } from "lucide-react";
import { Button, Input, Modal } from "@/shared/components";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Label } from "@/shared/components/ui/label";
import { cn } from "@/shared/utils/cn";
import { requestJson } from "../request";

// Client mirror of open-sse/services/webLoginConfig.js keys — the server list
// stays authoritative (POST rejects anything not configured there).
export const WEB_LOGIN_PROVIDERS = new Set([
  "grok-web",
  "chatgpt-web",
  "gemini-web",
  "muse-web",
  "deepseek-web",
  "uc-web",
]);

const DEFAULT_PROFILE = "default";
const POLL_MS = 2000;
const CLOSE_AFTER_MS = 1500;
const STEPS = ["Opening the browser window", "Waiting for you to sign in", "Saving the connection"];
const STEP_INDEX = { opening: 0, waiting: 1, success: 3 };

const profileStorageKey = (providerId) => `weblogin:profile:${providerId}`;

function Steps({ phase }) {
  const current = STEP_INDEX[phase];
  return (
    <ol className="flex flex-col gap-2 rounded-lg bg-muted px-4 py-3 text-sm" role="status">
      {STEPS.map((step, index) => {
        const done = index < current;
        const StepIcon = done ? CircleCheck : index === current ? LoaderCircle : Circle;
        return (
          <li key={step} className={cn("flex items-center gap-2", index > current && "text-muted-foreground")}>
            <StepIcon aria-hidden className={cn("size-4 shrink-0", done && "text-success", index === current && "animate-spin")} />
            <span>{step}</span>
          </li>
        );
      })}
    </ol>
  );
}

Steps.propTypes = { phase: PropTypes.string.isRequired };

/**
 * "Sign in with browser" for web-cookie providers: opens a visible Chrome window on a shared
 * browser profile, polls the capture session, and the server saves the connection. No cookie
 * ever reaches this component, only the status.
 */
export default function WebLoginButton({ providerId, onConnected, size = "sm" }) {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState("idle"); // idle | opening | waiting | success | error
  const [message, setMessage] = useState("");
  const [profiles, setProfiles] = useState([DEFAULT_PROFILE]);
  const [profile, setProfile] = useState(DEFAULT_PROFILE);
  const [newProfile, setNewProfile] = useState(null);
  const pollTimer = useRef(null);
  const closeTimer = useRef(null);
  const attempt = useRef(0);
  const busy = phase === "opening" || phase === "waiting";
  const sessionUrl = `/api/providers/web-login?provider=${encodeURIComponent(providerId)}`;

  const stopPolling = useCallback(() => {
    clearInterval(pollTimer.current);
    pollTimer.current = null;
  }, []);

  useEffect(() => () => {
    clearInterval(pollTimer.current);
    clearTimeout(closeTimer.current);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    requestJson("/api/providers/web-login")
      .then((data) => {
        if (cancelled || !Array.isArray(data.profiles)) return;
        const list = [...new Set([DEFAULT_PROFILE, ...data.profiles])];
        const saved = window.localStorage.getItem(profileStorageKey(providerId));
        setProfiles(list);
        setProfile(list.includes(saved) ? saved : DEFAULT_PROFILE);
      })
      .catch(() => { /* the default profile always works */ });
    return () => { cancelled = true; };
  }, [open, providerId]);

  const pickProfile = (name) => {
    setProfile(name);
    window.localStorage.setItem(profileStorageKey(providerId), name);
  };

  const addProfile = () => {
    const name = newProfile.trim().replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 40);
    setNewProfile(null);
    if (!name) return;
    setProfiles((previous) => (previous.includes(name) ? previous : [...previous, name]));
    pickProfile(name);
  };

  const fail = (text) => {
    setPhase("error");
    setMessage(text || "Sign-in failed");
  };

  const checkSession = async () => {
    let data;
    try {
      data = await (await fetch(sessionUrl, { cache: "no-store" })).json();
    } catch {
      return; // a dropped request; the next poll tries again
    }
    // A slow answer can land after Cancel stopped the timer.
    if (!pollTimer.current) return;
    if (data.status === "success") {
      stopPolling();
      setPhase("success");
      setMessage(data.email || "");
      onConnected?.();
      closeTimer.current = setTimeout(() => setOpen(false), CLOSE_AFTER_MS);
    } else if (["error", "timeout", "cancelled"].includes(data.status)) {
      stopPolling();
      fail(data.error);
    }
  };

  const start = async () => {
    const id = ++attempt.current;
    setPhase("opening");
    setMessage("");
    try {
      await requestJson("/api/providers/web-login", { method: "POST", body: { provider: providerId, profile } }, "Could not open the browser window");
      if (id !== attempt.current) return;
      setPhase("waiting");
      stopPolling();
      pollTimer.current = setInterval(checkSession, POLL_MS);
    } catch (error) {
      if (id === attempt.current) fail(error.message);
    }
  };

  const cancel = () => {
    attempt.current += 1;
    fetch(sessionUrl, { method: "DELETE" }).catch(() => { /* the session also times out by itself */ });
    stopPolling();
    setPhase("idle");
  };

  return (
    <>
      <Button
        size={size}
        icon="public"
        variant="outline"
        onClick={() => {
          clearTimeout(closeTimer.current);
          setPhase("idle");
          setMessage("");
          setNewProfile(null);
          setOpen(true);
        }}
      >
        Sign in with browser
      </Button>

      <Modal
        isOpen={open}
        onClose={() => { if (!busy) setOpen(false); }}
        title="Sign in with browser"
        description="A Chrome window opens on this server. Sign in there and the session is saved here for you."
        footer={busy ? (
          <Button variant="outline" onClick={cancel}>Cancel sign-in</Button>
        ) : phase === "success" ? (
          <Button onClick={() => setOpen(false)}>Done</Button>
        ) : (
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>Close</Button>
            <Button onClick={start}>{phase === "error" ? "Try again" : "Open browser"}</Button>
          </>
        )}
      >
        <div className="flex flex-col gap-5">
          <fieldset disabled={busy} className="flex flex-col gap-2 disabled:opacity-60">
            <legend className="mb-2 text-sm font-medium">Browser profile</legend>
            <div className="divide-y rounded-lg border">
              {profiles.map((name) => (
                <Label key={name} className="flex min-h-10 cursor-pointer items-center gap-3 px-3 py-2 font-normal">
                  <input
                    type="radio"
                    name={`profile-${providerId}`}
                    className="size-4 accent-foreground"
                    checked={name === profile}
                    onChange={() => pickProfile(name)}
                  />
                  <span className="min-w-0 truncate">{name}</span>
                </Label>
              ))}
            </div>
            <p className="text-[13px] text-muted-foreground">
              A profile keeps its sign-ins, so one Google sign-in covers every provider that accepts it.
            </p>
            {newProfile === null ? (
              <Button type="button" size="sm" variant="ghost" icon="add" className="self-start" onClick={() => setNewProfile("")}>New profile</Button>
            ) : (
              <div className="flex items-end gap-2">
                <Input
                  label="Profile name"
                  className="min-w-0 flex-1"
                  value={newProfile}
                  onChange={(event) => setNewProfile(event.target.value)}
                  onKeyDown={(event) => { if (event.key === "Enter") addProfile(); }}
                  placeholder="work"
                  autoFocus
                />
                <Button type="button" variant="outline" onClick={addProfile} disabled={!newProfile.trim()}>Add</Button>
              </div>
            )}
          </fieldset>

          {busy ? <Steps phase={phase} /> : null}
          {phase === "success" ? (
            <Alert variant="success">
              <Check />
              <AlertTitle>Connected</AlertTitle>
              {message ? <AlertDescription>{message}</AlertDescription> : null}
            </Alert>
          ) : null}
          {phase === "error" ? (
            <Alert variant="destructive"><AlertDescription>{message}</AlertDescription></Alert>
          ) : null}
        </div>
      </Modal>
    </>
  );
}

WebLoginButton.propTypes = {
  providerId: PropTypes.string.isRequired,
  onConnected: PropTypes.func,
  size: PropTypes.oneOf(["sm", "md", "lg"]),
};
