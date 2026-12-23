"use client";

import { useState, useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { MITM_TOOLS } from "@/shared/constants/cliTools";
import { getModelsByProviderId } from "@/shared/constants/models";
import { isOpenAICompatibleProvider, isAnthropicCompatibleProvider } from "@/shared/constants/providers";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import MitmServerPanel from "./MitmServerPanel";
import MitmToolPanel from "./MitmToolPanel";

export default function MitmPageClient() {
  const [connections, setConnections] = useState([]);
  const [apiKeys, setApiKeys] = useState([]);
  const [modelAliases, setModelAliases] = useState({});
  const [cloudEnabled, setCloudEnabled] = useState(false);
  const [expandedTool, setExpandedTool] = useState(null);
  const [mitmStatus, setMitmStatus] = useState({ running: false, certExists: false, dnsStatus: {}, hasCachedPassword: false });

  useEffect(() => {
    fetchConnections();
    fetchApiKeys();
    fetchAliases();
    fetchCloudSettings();
  }, []);

  const fetchConnections = async () => {
    try {
      const res = await fetch("/api/providers");
      if (res.ok) {
        const data = await res.json();
        setConnections(data.connections || []);
      }
    } catch { /* ignore */ }
  };

  const fetchApiKeys = async () => {
    try {
      const res = await fetch("/api/keys");
      if (res.ok) {
        const data = await res.json();
        setApiKeys(data.keys || []);
      }
    } catch { /* ignore */ }
  };

  const fetchAliases = async () => {
    try {
      const res = await fetch("/api/models/alias");
      if (res.ok) {
        const data = await res.json();
        setModelAliases(data.aliases || {});
      }
    } catch { /* ignore */ }
  };

  const fetchCloudSettings = async () => {
    try {
      const res = await fetch("/api/settings");
      if (res.ok) {
        const data = await res.json();
        setCloudEnabled(data.cloudEnabled || false);
      }
    } catch { /* ignore */ }
  };

  const getActiveProviders = () => connections.filter(c => c.isActive !== false);

  const hasActiveProviders = () => {
    const active = getActiveProviders();
    return active.some(conn =>
      getModelsByProviderId(conn.provider).length > 0 ||
      isOpenAICompatibleProvider(conn.provider) ||
      isAnthropicCompatibleProvider(conn.provider)
    );
  };

  const mitmTools = Object.entries(MITM_TOOLS);

  return (
    <div className="grid min-w-0 gap-8">
      <Alert variant="warning" role="note">
        <TriangleAlert aria-hidden />
        <AlertTitle className="line-clamp-none">This changes how the whole machine handles HTTPS</AlertTitle>
        <AlertDescription>
          <p className="max-w-[75ch]">
            Interception installs a root certificate and edits DNS on the machine Router2k runs on, then reads the traffic of Antigravity, GitHub Copilot or Kiro. It may break the terms of those services and can get your account banned. Use it at your own risk, and only on a machine you control.
          </p>
        </AlertDescription>
      </Alert>

      <MitmServerPanel apiKeys={apiKeys} cloudEnabled={cloudEnabled} onStatusChange={setMitmStatus} />

      <section aria-labelledby="mitm-apps-title">
        <h2 id="mitm-apps-title" className="mb-4 text-lg font-semibold">Apps</h2>
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {mitmTools.map(([toolId, tool]) => (
            <MitmToolPanel
              key={toolId}
              tool={tool}
              isExpanded={expandedTool === toolId}
              onToggle={() => setExpandedTool(expandedTool === toolId ? null : toolId)}
              serverRunning={mitmStatus.running}
              dnsActive={mitmStatus.dnsStatus?.[toolId] || false}
              hasCachedPassword={mitmStatus.hasCachedPassword || false}
              needsSudoPassword={mitmStatus.needsSudoPassword !== false}
              isWin={mitmStatus.isWin === true}
              activeProviders={getActiveProviders()}
              hasActiveProviders={hasActiveProviders()}
              modelAliases={modelAliases}
              onDnsChange={(data) => setMitmStatus((prev) => ({ ...prev, dnsStatus: data.dnsStatus ?? prev.dnsStatus }))}
            />
          ))}
        </ul>
      </section>
    </div>
  );
}
