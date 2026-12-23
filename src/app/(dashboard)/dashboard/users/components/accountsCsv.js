// A leading =, +, - or @ makes spreadsheets run the cell as a formula, and usernames
// and emails are chosen by the people who register.
function csvCell(value) {
  const text = String(value ?? "");
  const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function accountsToCsv(users, windowLabel) {
  const header = ["username", "email", "role", "status", "balance_usd", "api_keys", `requests (${windowLabel})`, `spend_usd (${windowLabel})`, `tokens (${windowLabel})`, "top_model", "last_request", "joined"];
  const rows = users.map((user) => [
    user.username,
    user.email,
    user.role,
    user.isActive ? "active" : "suspended",
    ((user.creditCents || 0) / 100).toFixed(2),
    user.apiKeyCount || 0,
    user.requestsInPeriod || 0,
    (user.costInPeriod || 0).toFixed(4),
    user.tokensInPeriod || 0,
    user.topModel || "",
    user.lastUsedAt || "",
    user.createdAt || "",
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
}

export function downloadAccountsCsv(users, windowLabel) {
  const url = URL.createObjectURL(new Blob([accountsToCsv(users, windowLabel)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `accounts-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
