/** Scheme and host only: proxy URLs can carry a username and password. */
function maskProxyUrl(url) {
  if (!url) return "";
  try {
    const { protocol, hostname, port } = new URL(url);
    return `${protocol}//${hostname}${port ? `:${port}` : ""}`;
  } catch {
    return "";
  }
}

/** The proxy a connection goes through, or null for a direct connection. */
export function describeProxy(connection, proxyPools) {
  const data = connection.providerSpecificData || {};
  if (data.proxyPoolId) {
    const pool = proxyPools.find((entry) => entry.id === data.proxyPoolId);
    return {
      poolId: data.proxyPoolId,
      label: pool?.name || "Pool missing or inactive",
      host: maskProxyUrl(pool?.proxyUrl),
      noProxy: pool?.noProxy || data.connectionNoProxy || "",
      healthy: pool?.isActive === true,
    };
  }
  if (data.connectionProxyEnabled === true && data.connectionProxyUrl) {
    return {
      poolId: null,
      label: "Set on this connection",
      host: maskProxyUrl(data.connectionProxyUrl),
      noProxy: data.connectionNoProxy || "",
      healthy: true,
    };
  }
  return null;
}
