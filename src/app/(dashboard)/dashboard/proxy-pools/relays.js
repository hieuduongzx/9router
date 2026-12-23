/**
 * Hosts Router2k can put a relay on. Field keys are the request body of
 * `/api/proxy-pools/<id>-deploy`; `defaults` seed the form.
 */
export const RELAYS = [
  {
    id: "cloudflare",
    name: "Cloudflare",
    summary: "A Worker on Cloudflare's network. The free plan covers 100,000 requests a day.",
    tokenUrl: "https://dash.cloudflare.com/profile/api-tokens",
    tokenSteps: [
      "Open My Profile, then API Tokens, and choose Create Token.",
      "Pick Custom Token.",
      "Give it the permission Account, Workers Scripts, Edit.",
      "Limit it to your account, then create it.",
    ],
    defaults: { accountId: "", apiToken: "", projectName: "cloudflare-relay" },
    fields: [
      { key: "accountId", label: "Account ID", required: true, hint: "Shown on the right of the Cloudflare dashboard overview." },
      { key: "apiToken", label: "API token", required: true, secret: true },
      { key: "projectName", label: "Worker name", hint: "Must be unique in your account. Leave empty for a generated name." },
    ],
  },
  {
    id: "vercel",
    name: "Vercel",
    summary: "An edge function on Vercel. The free plan covers 100 GB a month and 500,000 calls. Deployment takes about a minute.",
    tokenUrl: "https://vercel.com/account/tokens",
    tokenSteps: ["Open Account Settings, then Tokens.", "Create a token and copy it."],
    defaults: { vercelToken: "", projectName: "vercel-relay" },
    fields: [
      { key: "vercelToken", label: "API token", required: true, secret: true },
      { key: "projectName", label: "Project name", hint: "Must be unique in your account. Leave empty for a generated name." },
    ],
  },
  {
    id: "deno",
    name: "Deno Deploy",
    summary: "An app on Deno Deploy. The free plan covers 1 million requests and 100 GiB out a month, with no CPU limit per request.",
    tokenUrl: "https://console.deno.com",
    tokenSteps: [
      "Open your organization, then Settings, then Organization Tokens.",
      "Create an organization token. It starts with ddo_.",
    ],
    defaults: { denoToken: "", orgDomain: "", projectName: "" },
    fields: [
      { key: "denoToken", label: "Organization token", required: true, secret: true, placeholder: "ddo_..." },
      { key: "orgDomain", label: "Organization domain", required: true, placeholder: "your-org.deno.net", hint: "The relay is published under this domain." },
      { key: "projectName", label: "App name", placeholder: "deno-relay", hint: "Must be unique. Leave empty for a generated name." },
    ],
  },
  {
    id: "netlify",
    name: "Netlify",
    summary: "A function on Netlify. The free plan covers 125,000 calls and 100 GB a month, with 60 seconds per call. Deployment takes about a minute.",
    tokenUrl: "https://app.netlify.com/user/applications#personal-access-tokens",
    tokenSteps: [
      "Open User Settings, then Applications, then Personal access tokens.",
      "Create a new access token and copy it. Netlify shows it only once.",
    ],
    defaults: { netlifyToken: "", projectName: "netlify-relay" },
    fields: [
      { key: "netlifyToken", label: "Access token", required: true, secret: true, placeholder: "nfp_..." },
      { key: "projectName", label: "Site name", hint: "Lowercase letters, numbers and hyphens." },
    ],
  },
];

export function poolKind(type) {
  const relay = RELAYS.find((item) => item.id === type);
  return relay ? `${relay.name} relay` : "Proxy";
}
