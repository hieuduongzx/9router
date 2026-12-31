/** Every write to an account goes through here, so failures always carry the server's reason. */
async function send(path, options, fallback) {
  const response = await fetch(path, {
    ...options,
    ...(options.body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(options.body) } : {}),
  }).catch(() => {
    // The request may have been carried out even though its answer was lost.
    throw new Error("The server did not answer. Refresh to see whether the change was made.");
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || fallback), { status: response.status });
  return data;
}

export const patchAccount = (id, change) =>
  send(`/api/users/${id}`, { method: "PATCH", body: change }, "The account was not changed").then((data) => data.user);

/**
 * Adds or (below zero) deducts credit. A retry has to send the same `idempotencyKey`: the
 * server then makes the change once, and answers a repeat with `alreadyAppliedCents`.
 */
export const adjustCredit = (id, { cents, note, idempotencyKey }) =>
  send(`/api/users/${id}`, { method: "PATCH", body: { creditAdjustmentCents: cents, idempotencyKey, ...(note ? { note } : {}) } }, "The balance was not changed");

export const removeAccount = (id) => send(`/api/users/${id}`, { method: "DELETE" }, "The account was not removed");

export const createAccount = (account) =>
  send("/api/users", { method: "POST", body: account }, "The account was not created").then((data) => data.user);

export const resetPassword = (id, password) =>
  send(`/api/users/${id}/password`, { method: "POST", body: password ? { password } : {} }, "The password was not reset");

export const setAccountKeyActive = (id, keyId, isActive) =>
  send(`/api/users/${id}/keys/${keyId}`, { method: "PATCH", body: { isActive } }, "The key was not changed").then((data) => data.key);

export const deleteAccountKey = (id, keyId) => send(`/api/users/${id}/keys/${keyId}`, { method: "DELETE" }, "The key was not deleted");
