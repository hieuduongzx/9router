"use client";

import { useState } from "react";

export const DEFAULT_ENTITY_ID = "urn:router2k:sp";
const DEFAULT_SCOPES = "openid profile email";
const SSO_ONLY = new Set(["sso", "saml", "oidc"]);

/** Older installs store the protocol as the mode; the form only knows three choices. */
export function normalizeMode(authMode) {
  if (SSO_ONLY.has(authMode)) return "sso";
  return authMode === "both" ? "both" : "password";
}

function oidcFrom(data) {
  return {
    oidcIssuerUrl: data?.oidcIssuerUrl || "",
    oidcClientId: data?.oidcClientId || "",
    oidcScopes: data?.oidcScopes || DEFAULT_SCOPES,
    oidcLoginLabel: data?.oidcLoginLabel || "Sign in with OIDC",
  };
}

function samlFrom(data) {
  return {
    samlEntryPoint: data?.samlEntryPoint || "",
    samlIssuer: data?.samlIssuer || DEFAULT_ENTITY_ID,
    samlCert: data?.samlCert || "",
    samlLoginLabel: data?.samlLoginLabel || "Sign in with SAML SSO",
    samlAttributeEmail: data?.samlAttributeEmail || "email",
    samlAttributeName: data?.samlAttributeName || "name",
  };
}

const trimmed = (form) => Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim()]));

function readMetadata(xml) {
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  if (doc.querySelector("parsererror")) throw new Error("This file is not valid SAML metadata.");
  const services = Array.from(doc.getElementsByTagNameNS("*", "SingleSignOnService")).filter((node) => node.getAttribute("Location"));
  const redirect = services.find((node) => (node.getAttribute("Binding") || "").includes("HTTP-Redirect"));
  return {
    url: (redirect || services.at(-1))?.getAttribute("Location") || "",
    cert: doc.getElementsByTagNameNS("*", "X509Certificate")[0]?.textContent.trim() || "",
  };
}

/** Form state, saving and connection tests for both SSO protocols. */
export function useSsoForms({ settings, save }) {
  const [protocol, setProtocol] = useState(settings.ssoType === "oidc" && settings.oidcConfigured ? "oidc" : settings.authMode === "oidc" ? "oidc" : "saml");
  const [mode, setMode] = useState(normalizeMode(settings.authMode));
  const [oidc, setOidc] = useState(() => oidcFrom(settings));
  const [secret, setSecret] = useState("");
  const [saml, setSaml] = useState(() => samlFrom(settings));
  const [busy, setBusy] = useState("");
  const [status, setStatus] = useState(null);

  const setField = (setter) => (field) => (event) => setter((current) => ({ ...current, [field]: event.target.value }));

  /** The reason these fields can't be used to sign in yet, or "". */
  const missing = () => {
    if (mode === "password") return "";
    if (protocol === "saml") {
      return saml.samlEntryPoint.trim() && saml.samlCert.trim()
        ? ""
        : "SAML sign-in needs the sign-on URL and the certificate from your identity provider.";
    }
    const complete = oidc.oidcIssuerUrl.trim() && oidc.oidcClientId.trim() && (secret.trim() || settings.oidcConfigured);
    return complete ? "" : "OIDC sign-in needs an issuer URL, a client ID and a client secret.";
  };

  const payload = () => {
    if (protocol === "saml") {
      const form = trimmed(saml);
      return { ...form, samlIssuer: form.samlIssuer || DEFAULT_ENTITY_ID, samlLoginLabel: form.samlLoginLabel || "Sign in with SAML SSO", samlAttributeEmail: form.samlAttributeEmail || "email", samlAttributeName: form.samlAttributeName || "name" };
    }
    const form = trimmed(oidc);
    return {
      ...form,
      oidcScopes: form.oidcScopes || DEFAULT_SCOPES,
      oidcLoginLabel: form.oidcLoginLabel || "Sign in with OIDC",
      ...(secret.trim() ? { oidcClientSecret: secret.trim() } : {}),
    };
  };

  const accept = (data) => {
    if (protocol === "saml") setSaml(samlFrom(data));
    else {
      setOidc(oidcFrom(data));
      setSecret("");
    }
  };

  const run = async (kind, task) => {
    setBusy(kind);
    setStatus(null);
    try {
      setStatus({ type: "success", message: await task() });
    } catch (failure) {
      setStatus({ type: "error", message: failure.message || "Something went wrong" });
    } finally {
      setBusy("");
    }
  };

  const submit = () =>
    run("save", async () => {
      accept(await save({ authMode: mode, ssoType: protocol, ...payload() }));
      if (mode === "password") return "Saved. People still sign in with a password only.";
      return mode === "both" ? "Saved. People can use a password or single sign-on." : "Saved. Single sign-on is now the only way in.";
    });

  const testSaml = async () => {
    const { samlEntryPoint, samlIssuer, samlCert } = trimmed(saml);
    const response = await fetch("/api/auth/saml/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ samlEntryPoint, samlIssuer, samlCert }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) throw new Error(data.error || "The SAML settings did not pass the test");
    return data.message || "The SAML settings are valid.";
  };

  const testOidc = async () => {
    if (!oidc.oidcIssuerUrl.trim() || !oidc.oidcClientId.trim()) throw new Error("Enter the issuer URL and client ID first.");
    // The server tests against the stored secret, so the fields are saved first.
    // The sign-in mode is left out: a test must never change who can get in.
    const saved = await save(payload());
    accept(saved);
    const response = await fetch("/api/auth/oidc/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ issuerUrl: saved.oidcIssuerUrl, clientId: saved.oidcClientId, scopes: saved.oidcScopes }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data?.ok) throw new Error(data.error || "The identity provider could not be reached");
    const base = `Connected to ${data.issuerUrl}.`;
    if (!data.clientSecretTested) return base;
    return data.clientSecretValid === true ? `${base} The client secret works.` : `${base} The client secret was not checked.`;
  };

  const importMetadata = (file) =>
    run("import", async () => {
      const { url, cert } = readMetadata(await file.text());
      if (!url && !cert) throw new Error("The file has no sign-on URL and no certificate.");
      setSaml((current) => ({ ...current, samlEntryPoint: url || current.samlEntryPoint, samlCert: cert || current.samlCert }));
      if (!url) return "Certificate filled in. The file has no sign-on URL.";
      if (!cert) return "Sign-on URL filled in. The file has no certificate.";
      return "Sign-on URL and certificate filled in. Save to use them.";
    });

  const importCertificate = (file) =>
    run("import", async () => {
      const text = (await file.text()).trim();
      setSaml((current) => ({ ...current, samlCert: text }));
      return "Certificate filled in. Save to use it.";
    });

  return {
    protocol,
    setProtocol: (next) => { setProtocol(next); setStatus(null); },
    mode,
    setMode,
    oidc,
    setOidcField: setField(setOidc),
    secret,
    setSecret,
    saml,
    setSamlField: setField(setSaml),
    busy,
    status,
    setStatus,
    missing,
    submit,
    test: () => run("test", protocol === "saml" ? testSaml : testOidc),
    importMetadata,
    importCertificate,
  };
}
