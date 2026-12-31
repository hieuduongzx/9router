"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Globe } from "lucide-react";

import GatewayDrawing from "@/app/landing/components/GatewayDrawing";
import ModelReel from "@/app/landing/components/ModelReel";
import { useWeekRanking } from "@/app/landing/components/useWeekRanking";
import BrandMark from "@/shared/components/BrandMark";
import Button from "@/shared/components/Button";
import Input from "@/shared/components/Input";
import LanguageSwitcher from "@/shared/components/LanguageSwitcher";
import SegmentedControl from "@/shared/components/SegmentedControl";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button as BareButton } from "@/shared/components/ui/button";
import { Checkbox } from "@/shared/components/ui/checkbox";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { APP_CONFIG } from "@/shared/constants/config";
import { usePublishedModels } from "@/shared/hooks/usePublishedModels";

const REMEMBER_KEY = "router2k.login.remember";
const REMEMBERED_USER_KEY = "router2k.login.username";

function readRememberedLogin() {
  try {
    const remember = window.localStorage.getItem(REMEMBER_KEY);
    return {
      // Default to remembering — the dashboard is a long-lived operator tool.
      remember: remember === null ? true : remember === "1",
      username: window.localStorage.getItem(REMEMBERED_USER_KEY) || "",
    };
  } catch {
    return { remember: true, username: "" };
  }
}

function persistRememberedLogin(remember, username) {
  try {
    window.localStorage.setItem(REMEMBER_KEY, remember ? "1" : "0");
    if (remember && username) window.localStorage.setItem(REMEMBERED_USER_KEY, username);
    else window.localStorage.removeItem(REMEMBERED_USER_KEY);
  } catch {}
}

/**
 * Where to go after signing in: the console page named by `?next=`, or home.
 * Only this origin's own console paths, so a crafted link cannot send a person
 * who just typed a password to another site.
 */
function destination() {
  const next = new URLSearchParams(window.location.search).get("next") || "";
  try {
    const url = new URL(next, window.location.origin);
    if (url.origin === window.location.origin && /^\/(dashboard|admin)(\/|$)/.test(url.pathname)) return `${url.pathname}${url.search}${url.hash}`;
  } catch {}
  return "/dashboard";
}

const enter = () => window.location.assign(destination());

/** A password field with a word that shows what was typed. */
function PasswordField({ shown, onToggle, ...props }) {
  return (
    <div className="relative">
      <Input {...props} type={shown ? "text" : "password"} autoCapitalize="none" spellCheck={false} />
      {onToggle ? (
        <button
          type="button"
          onClick={onToggle}
          aria-pressed={shown}
          aria-label="Show password"
          className="absolute -right-1.5 -top-1.5 rounded-xs p-1.5 text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          {shown ? "Hide" : "Show"}
        </button>
      ) : null}
    </div>
  );
}

function RememberMe({ id, checked, onChange }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer select-none items-center gap-2.5 text-sm font-medium">
      <Checkbox id={id} checked={checked} onCheckedChange={(next) => onChange(next === true)} />
      Keep me signed in for 30 days
    </label>
  );
}

function FormError({ children }) {
  if (!children) return null;
  return (
    <Alert variant="destructive" role="alert">
      <AlertDescription className="col-start-1 col-end-3 font-medium">{children}</AlertDescription>
    </Alert>
  );
}

export default function LoginPage() {
  const { models, loading: loadingModels } = usePublishedModels();
  const week = useWeekRanking();
  const [languageOpen, setLanguageOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [locked, setLocked] = useState(false);
  const [retryAfter, setRetryAfter] = useState(0);
  const [loading, setLoading] = useState(false);
  const [authMode, setAuthMode] = useState("password");
  const [ssoType, setSsoType] = useState("oidc");
  const [oidcConfigured, setOidcConfigured] = useState(false);
  const [oidcLoginLabel, setOidcLoginLabel] = useState("Sign in with OIDC");
  const [registrationEnabled, setRegistrationEnabled] = useState(true);
  const [samlConfigured, setSamlConfigured] = useState(false);
  const [samlLoginLabel, setSamlLoginLabel] = useState("Sign in with SAML SSO");
  const [mustChange, setMustChange] = useState(false);
  // Known when the person has just signed in with it, asked for after a reload.
  const [temporaryPassword, setTemporaryPassword] = useState(null);
  const [rememberMe, setRememberMe] = useState(true);

  /* eslint-disable react-hooks/set-state-in-effect -- Initialize client-only URL and localStorage state after hydration. */
  useEffect(() => {
    if (retryAfter <= 0) return;
    const id = window.setInterval(() => setRetryAfter((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearInterval(id);
  }, [retryAfter]);

  useEffect(() => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 5000);
    const params = new URLSearchParams(window.location.search);
    const requestedMode = params.get("mode");
    if (requestedMode === "register") setMode("register");
    if (params.get("error")) setError(params.get("error"));

    const remembered = readRememberedLogin();
    setRememberMe(remembered.remember);
    if (remembered.username) setUsername(remembered.username);

    fetch("/api/auth/status", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        window.clearTimeout(timeoutId);
        if (!response.ok) throw new Error("Status unavailable");
        const data = await response.json();
        // Not on `requireLogin === false`: an administrator still has to sign in
        // here to reach /admin, where that setting is turned back on.
        if (data.authenticated === true) {
          // The guard sends this session back here until the password changes,
          // so going to the dashboard would only loop.
          if (data.user?.mustChangePassword) {
            setMustChange(true);
            setReady(true);
          } else enter();
          return;
        }
        setAuthMode(data.authMode || "password");
        setSsoType(data.ssoType || "oidc");
        setOidcConfigured(data.oidcConfigured === true);
        setOidcLoginLabel(data.oidcLoginLabel || "Sign in with OIDC");
        setSamlConfigured(data.samlConfigured === true);
        setSamlLoginLabel(data.samlLoginLabel || "Sign in with SAML SSO");
        setRegistrationEnabled(data.registrationEnabled !== false);
        setReady(true);
      })
      .catch(() => {
        window.clearTimeout(timeoutId);
        setReady(true);
      });

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const clearFeedback = () => {
    setError("");
    setLocked(false);
  };

  const switchMode = (nextMode) => {
    clearFeedback();
    setMode(nextMode);
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    setLoading(true);
    clearFeedback();

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password, rememberMe }),
      });
      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Unable to sign in.");
        if (data.resetHint) setLocked(true);
        if (data.retryAfter) setRetryAfter(Number(data.retryAfter));
        return;
      }
      persistRememberedLogin(rememberMe, username);
      if (data.mustChangePassword) {
        setTemporaryPassword(password);
        setMustChange(true);
        return;
      }
      enter();
    } catch {
      setError("Unable to reach Router2k. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (event) => {
    event.preventDefault();
    clearFeedback();
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, email, password, rememberMe }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Unable to create account.");
        return;
      }
      persistRememberedLogin(rememberMe, username);
      enter();
    } catch {
      setError("Unable to reach Router2k. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSetNewPassword = async (event) => {
    event.preventDefault();
    clearFeedback();
    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setLoading(true);
    try {
      // Account-scoped endpoint: works for every role (/api/settings is admin-only).
      const response = await fetch("/api/account/password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: temporaryPassword ?? password, newPassword }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Unable to update password.");
        return;
      }
      enter();
    } catch {
      setError("Unable to reach Router2k. Try again.");
    } finally {
      setLoading(false);
    }
  };

  // The temporary password may be the one thing this person no longer has.
  const leave = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    window.location.reload();
  };

  const isSsoEnabled = ["sso", "oidc", "saml", "both"].includes(authMode);
  const activeSsoType = ssoType || (authMode === "saml" ? "saml" : "oidc");

  const samlAvailable = isSsoEnabled && activeSsoType === "saml" && samlConfigured;
  const oidcAvailable = isSsoEnabled && activeSsoType === "oidc" && oidcConfigured;
  const ssoAvailable = samlAvailable || oidcAvailable;
  const accountAvailable = authMode === "password" || authMode === "both" || !ssoAvailable;

  const registering = mode === "register" && accountAvailable && registrationEnabled;

  let title = "Sign in";
  let intro = "Use your username or email.";
  if (mustChange) {
    title = "Set a new password";
    intro = "Your current password is temporary. Choose your own to continue.";
  } else if (registering) {
    title = "Create an account";
    intro = "You get your own keys, balance and usage history.";
  } else if (samlAvailable || oidcAvailable) {
    intro = accountAvailable ? "Use your organization or an account on this gateway." : "Continue with your organization.";
  }

  const mismatch = confirmPassword !== "" && !password.startsWith(confirmPassword);
  const reveal = { shown: showPassword, onToggle: () => setShowPassword((value) => !value) };
  const passwordRules = { minLength: 8, maxLength: 128, autoComplete: "new-password", required: true };

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-grid-line px-4 sm:px-5">
        <Link href="/" className="flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60">
          <BrandMark className="size-5" />
          <span className="font-mono text-sm font-semibold">{APP_CONFIG.name}</span>
        </Link>
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-md text-sm font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60"
          >
            <ArrowLeft aria-hidden className="size-4" />
            Back to home
          </Link>
          <BareButton variant="ghost" size="icon" onClick={() => setLanguageOpen(true)} aria-label="Language" title="Language">
            <Globe />
          </BareButton>
        </div>
        <LanguageSwitcher isOpen={languageOpen} onClose={() => setLanguageOpen(false)} />
      </header>
      <main className="flex flex-1 px-3 sm:px-6">
        <div className="mx-auto grid w-full max-w-[1080px] border-x border-grid-line lg:grid-cols-2">
          <div className="flex justify-center px-5 pb-16 pt-12 sm:pt-[12vh]">
        <div className="w-full max-w-[21rem]">
          {!ready ? (
            <div role="status" aria-label="Loading sign-in" className="grid gap-5">
              <Skeleton className="h-9 w-40" />
              <Skeleton className="h-9" />
              <Skeleton className="h-9" />
              <Skeleton className="h-11" />
            </div>
          ) : (
            <>
              <h1 className="font-headline text-[1.75rem] leading-9">{title}</h1>
              <p className="mt-1.5 text-base text-muted-foreground">{intro}</p>

              {mustChange ? (
                <form onSubmit={handleSetNewPassword} className="mt-8 grid gap-5">
                  {temporaryPassword === null ? (
                    <PasswordField id="temporary-password" label="Temporary password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required autoFocus shown={showPassword} />
                  ) : null}
                  <PasswordField {...reveal} id="new-password" label="New password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} hint="At least 8 characters." autoFocus={temporaryPassword !== null} {...passwordRules} />
                  <FormError>{error}</FormError>
                  <Button type="submit" size="lg" fullWidth loading={loading}>Save password and continue</Button>
                  <Button type="button" variant="ghost" fullWidth onClick={leave}>Use another account</Button>
                </form>
              ) : (
                <>
                  {accountAvailable && registrationEnabled ? (
                    <SegmentedControl
                      ariaLabel="Sign in or create an account"
                      className="mt-7 grid w-full grid-cols-2"
                      size="lg"
                      value={mode}
                      onChange={switchMode}
                      options={[
                        { value: "login", label: "Sign in" },
                        { value: "register", label: "New account" },
                      ]}
                    />
                  ) : null}

                  {registering ? (
                    <form onSubmit={handleRegister} className="mt-6 grid gap-5">
                      <Input id="register-username" label="Username" value={username} onChange={(event) => setUsername(event.target.value)} minLength={3} maxLength={32} autoComplete="username" required autoFocus />
                      <Input id="register-email" label="Email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} autoComplete="email" required />
                      <PasswordField {...reveal} id="register-password" label="Password" value={password} onChange={(event) => setPassword(event.target.value)} hint="At least 8 characters." {...passwordRules} />
                      <PasswordField shown={showPassword} id="confirm-password" label="Repeat password" error={mismatch ? "Passwords do not match." : undefined} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} {...passwordRules} />
                      <RememberMe id="register-remember" checked={rememberMe} onChange={setRememberMe} />
                      <FormError>{error}</FormError>
                      <Button type="submit" size="lg" fullWidth loading={loading}>Create account</Button>
                    </form>
                  ) : (
                    <div className="mt-6 grid gap-5">
                      {samlAvailable ? (
                        <Button type="button" size="lg" fullWidth variant={accountAvailable ? "outline" : "primary"} onClick={() => { window.location.href = "/api/auth/saml/start"; }}>
                          {samlLoginLabel}
                        </Button>
                      ) : null}
                      {oidcAvailable ? (
                        <>
                          <Button
                            type="button"
                            size="lg"
                            fullWidth
                            variant={accountAvailable ? "outline" : "primary"}
                            onClick={() => {
                              persistRememberedLogin(rememberMe, username);
                              window.location.href = `/api/auth/oidc/start?remember=${rememberMe ? "1" : "0"}`;
                            }}
                          >
                            {oidcLoginLabel}
                          </Button>
                          {accountAvailable ? null : <RememberMe id="oidc-remember" checked={rememberMe} onChange={setRememberMe} />}
                        </>
                      ) : null}
                      {ssoAvailable && accountAvailable ? (
                        <p className="flex items-center gap-3 text-sm text-muted-foreground">
                          <span aria-hidden className="h-px flex-1 bg-border" />
                          or with a password
                          <span aria-hidden className="h-px flex-1 bg-border" />
                        </p>
                      ) : null}
                      {accountAvailable ? (
                        <form onSubmit={handleLogin} className="grid gap-5">
                          <Input id="login-username" label="Username or email" value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required autoFocus={!ssoAvailable} />
                          <PasswordField {...reveal} id="login-password" label="Password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required />
                          <RememberMe id="login-remember" checked={rememberMe} onChange={setRememberMe} />
                          <FormError>{error}</FormError>
                          <Button type="submit" size="lg" fullWidth loading={loading} disabled={retryAfter > 0}>
                            {retryAfter > 0 ? `Try again in ${retryAfter}s` : "Sign in"}
                          </Button>
                          <details key={locked ? "locked" : "idle"} open={locked} className="text-sm text-muted-foreground">
                            <summary className="w-fit cursor-pointer rounded-xs font-medium outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">Forgot your password?</summary>
                            <p className="mt-2 text-pretty">Ask the administrator of this gateway. They can give you a temporary password, and your keys and balance stay as they are.</p>
                            <p className="mt-2 text-pretty">
                              Forgot the admin password? On the server, run <code className="font-mono text-foreground">9router</code> and choose Settings, then Reset Admin Account.
                            </p>
                          </details>
                        </form>
                      ) : (
                        <FormError>{error}</FormError>
                      )}
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
          </div>
          <div className="relative hidden flex-col justify-center overflow-hidden border-l border-grid-line px-12 lg:flex">
            <div aria-hidden className="dot-field pointer-events-none absolute inset-x-0 bottom-0 h-1/2 opacity-30" />
            <div className="relative">
              <ModelReel models={models} loading={loadingModels} fallback={<GatewayDrawing week={week} />} />
            </div>
            <p className="relative mx-auto mt-10 max-w-[36ch] text-pretty text-center text-sm text-muted-foreground">One balance and one key for every published model.</p>
          </div>
        </div>
      </main>
    </div>
  );
}
