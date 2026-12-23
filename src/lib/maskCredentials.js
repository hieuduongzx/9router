const MASK = "[hidden]";
const SECRET_NAME = /auth|key|token|cookie|secret|password|credential|signature/i;
// Shorter values would match ordinary text.
const MIN_SECRET_LENGTH = 8;

function collectSecrets(value, name, out) {
  if (typeof value === "string") {
    if (SECRET_NAME.test(name) && value.length >= MIN_SECRET_LENGTH) out.add(value);
  } else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) collectSecrets(child, key, out);
  }
}

function maskLiterals(text, secrets) {
  let out = text;
  for (const secret of secrets) {
    out = out.replaceAll(secret, MASK).replaceAll(encodeURIComponent(secret), MASK);
  }
  return out;
}

/**
 * Hide credentials in a provider request that is only going to be looked at.
 * Masks by name (Authorization, x-api-key, ?key=) and by value, so a key sent
 * under an unusual name is caught too. An auth scheme such as "Bearer" is kept.
 */
export function maskProviderRequest({ url, headers }, credentials) {
  const found = new Set();
  collectSecrets(credentials, "", found);
  const secrets = [...found].sort((a, b) => b.length - a.length);

  const maskedHeaders = Object.fromEntries(Object.entries(headers || {}).map(([name, value]) => {
    const text = String(value ?? "");
    if (!SECRET_NAME.test(name)) return [name, maskLiterals(text, secrets)];
    const scheme = text.match(/^(Bearer|Basic|Token)\s/i)?.[1];
    return [name, scheme ? `${scheme} ${MASK}` : MASK];
  }));

  const maskedUrl = maskLiterals(String(url ?? ""), secrets)
    .replace(/([?&])([^=&#]+)=([^&#]*)/g, (all, sep, name) => (SECRET_NAME.test(name) ? `${sep}${name}=${MASK}` : all))
    .replace(/^(https?:\/\/)[^/@?#]+@/i, `$1${MASK}@`);

  return { url: maskedUrl, headers: maskedHeaders };
}
