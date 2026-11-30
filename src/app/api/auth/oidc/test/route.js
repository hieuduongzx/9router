import { NextResponse } from "next/server";
import { getSettings } from "@/lib/localDb";
import { fetchOidcDiscovery, getPublicOrigin, probeOidcClientSecret } from "@/lib/auth/oidc";
import { getDashboardAccount } from "@/lib/auth/dashboardSession";
import { assertPublicUrlResolved } from "@/shared/utils/ssrfGuard.js";

// Administrator-only: this route makes the server fetch an issuer URL and POST to
// the discovered token endpoint, so it must never be reachable by regular accounts.
async function canAccessTestRoute(request) {
  const account = await getDashboardAccount(request);
  return account?.role === "admin";
}

export async function POST(request) {
  try {
    if (!(await canAccessTestRoute(request))) {
      return NextResponse.json({ error: "Administrator access required" }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const settings = await getSettings();

    const issuerUrl = String(body.issuerUrl || settings.oidcIssuerUrl || "").trim();
    const clientId = String(body.clientId || settings.oidcClientId || "").trim();
    const scopes = String(body.scopes || settings.oidcScopes || "openid profile email").trim() || "openid profile email";
    // Only fall back to the stored secret when testing the stored issuer; otherwise a
    // caller-supplied issuer could have the saved secret POSTed to its token endpoint.
    const storedIssuer = String(settings.oidcIssuerUrl || "").trim();
    const clientSecret = String(
      Object.prototype.hasOwnProperty.call(body, "clientSecret")
        ? body.clientSecret
        : (issuerUrl === storedIssuer ? settings.oidcClientSecret || "" : "")
    ).trim();

    if (!issuerUrl) {
      return NextResponse.json({ error: "Issuer URL is required" }, { status: 400 });
    }
    if (!clientId) {
      return NextResponse.json({ error: "Client ID is required" }, { status: 400 });
    }

    try {
      await assertPublicUrlResolved(issuerUrl);
    } catch (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    const discovery = await fetchOidcDiscovery(issuerUrl);
    if (discovery?.token_endpoint) {
      try {
        await assertPublicUrlResolved(discovery.token_endpoint);
      } catch (error) {
        return NextResponse.json({ error: `Token endpoint rejected: ${error.message}` }, { status: 400 });
      }
    }
    const redirectUri = `${getPublicOrigin(request)}/api/auth/oidc/callback`;
    const secretProbe = await probeOidcClientSecret({
      tokenEndpoint: discovery.token_endpoint,
      clientId,
      clientSecret,
      redirectUri,
    });

    if (secretProbe.tested && secretProbe.valid === false) {
      return NextResponse.json({
        ok: false,
        discoveryOk: true,
        clientSecretTested: true,
        clientSecretValid: false,
        issuerUrl,
        clientId,
        scopes,
        redirectUri,
        authorizationEndpoint: discovery.authorization_endpoint || "",
        tokenEndpoint: discovery.token_endpoint || "",
        jwksUri: discovery.jwks_uri || "",
        error: `Discovery loaded, but the client secret is not valid: ${secretProbe.message}`,
      });
    }

    return NextResponse.json({
      ok: true,
      discoveryOk: true,
      clientSecretTested: secretProbe.tested,
      clientSecretValid: secretProbe.valid,
      issuerUrl,
      clientId,
      scopes,
      redirectUri,
      authorizationEndpoint: discovery.authorization_endpoint || "",
      tokenEndpoint: discovery.token_endpoint || "",
      jwksUri: discovery.jwks_uri || "",
      message: secretProbe.message,
    });
  } catch (error) {
    return NextResponse.json({ error: error.message || "OIDC test failed" }, { status: 500 });
  }
}
