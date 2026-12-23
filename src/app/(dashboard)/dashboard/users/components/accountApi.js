/** Every write to an account goes through here, so failures always carry the server's reason. */
async function send(path, options, fallback) {
  const response = await fetch(path, {
    ...options,
    ...(options.body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(options.body) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || fallback);
  return data;
}

export const patchAccount = (id, change) =>
  send(`/api/users/${id}`, { method: "PATCH", body: change }, "The account was not changed").then((data) => data.user);

export const removeAccount = (id) => send(`/api/users/${id}`, { method: "DELETE" }, "The account was not removed");

export const createAccount = (account) =>
  send("/api/users", { method: "POST", body: account }, "The account was not created").then((data) => data.user);

export const resetPassword = (id, password) =>
  send(`/api/users/${id}/password`, { method: "POST", body: password ? { password } : {} }, "The password was not reset");
