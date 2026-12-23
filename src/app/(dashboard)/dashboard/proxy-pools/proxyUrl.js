/** Hide the password of a proxy address. It is still editable in the pool's own dialog. */
export function maskProxyUrl(value) {
  return String(value || "").replace(/([a-z][a-z0-9+.-]*:\/\/[^:@/\s]*):[^@/\s]*@/gi, "$1:••••@");
}

/** One pasted line: a full address, or `host:port:user:pass`. Throws when it is neither. */
export function parseProxyLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return null;

  if (trimmed.includes("://")) {
    const parsed = new URL(trimmed);
    const hostLabel = parsed.port ? `${parsed.hostname}:${parsed.port}` : parsed.hostname;
    return { proxyUrl: parsed.toString(), name: `Imported ${hostLabel}` };
  }

  const parts = trimmed.split(":");
  if (parts.length !== 4 || parts.some((part) => !part)) throw new Error("Unsupported format");
  const [host, port, username, password] = parts;
  const parsed = new URL(`http://${encodeURIComponent(username)}:${encodeURIComponent(password)}@${host}:${port}`);
  return { proxyUrl: parsed.toString(), name: `Imported ${host}:${port}` };
}

/** Split a pasted list into usable entries and the line numbers that could not be read. */
export function parseProxyList(text) {
  const entries = [];
  const invalid = [];
  text.split(/\r?\n/).forEach((line, index) => {
    if (!line.trim()) return;
    try {
      entries.push(parseProxyLine(line));
    } catch {
      invalid.push(index + 1);
    }
  });
  return { entries, invalid };
}
