"use client";

import { useEffect, useState } from "react";

const UNKNOWN = { ready: false, signedIn: false, isAdmin: false, registrationEnabled: true };
let request = null;

function load() {
  request ??= fetch("/api/auth/status", { cache: "no-store" })
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => ({
      ready: true,
      signedIn: data?.authenticated === true,
      isAdmin: data?.role === "admin",
      registrationEnabled: data?.registrationEnabled !== false,
    }))
    .catch(() => {
      request = null;
      return { ...UNKNOWN, ready: true };
    });
  return request;
}

/** Who is reading a public page. It only chooses which links to show; access is decided on the server. */
export function usePublicSession() {
  const [session, setSession] = useState(UNKNOWN);
  useEffect(() => {
    let alive = true;
    load().then((next) => alive && setSession(next));
    return () => {
      alive = false;
    };
  }, []);
  return session;
}
