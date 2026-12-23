/** JSON request that throws the server's own message, so every caller can show why it failed. */
export async function requestJson(url, { method = "GET", body } = {}, fallback = "Request failed") {
  const response = await fetch(url, {
    method,
    cache: "no-store",
    ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error || fallback);
  return data;
}
