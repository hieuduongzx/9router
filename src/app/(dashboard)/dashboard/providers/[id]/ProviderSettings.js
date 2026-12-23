"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { Button, ConfirmModal, Select } from "@/shared/components";
import { useNotificationStore } from "@/store/notificationStore";
import CompatibleEndpointModal from "../components/CompatibleEndpointModal";
import { endpointDialect } from "../providerInfo";
import CustomHeaders from "./CustomHeaders";
import RoutingSettings, { SettingRow } from "./RoutingSettings";

function Section({ title, description, children }) {
  return (
    <section className="grid gap-4 border-t py-6 first:border-t-0 first:pt-0 last:pb-0 lg:grid-cols-[16rem_1fr] lg:gap-10">
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        {description ? <p className="mt-1 text-[13px] text-muted-foreground">{description}</p> : null}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

Section.propTypes = { title: PropTypes.string.isRequired, description: PropTypes.string, children: PropTypes.node };

const levelLabel = (level) => (level === "auto" ? "Not set" : level.charAt(0).toUpperCase() + level.slice(1));

function EndpointSettings({ provider, traits, onDeleted }) {
  const { node, updateNode, deleteNode } = provider;
  const [dialog, setDialog] = useState(null); // edit | delete
  const [deleting, setDeleting] = useState(false);
  const notify = useNotificationStore();
  const { label, path } = endpointDialect(traits.info);

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await deleteNode();
      notify.success("Provider deleted");
      onDeleted();
    } catch (error) {
      notify.error(error.message);
      setDeleting(false);
      setDialog(null);
    }
  };

  return (
    <>
      <div className="divide-y">
        <SettingRow
          title={label}
          description={<code className="font-mono break-all">{`${(node.baseUrl || "").replace(/\/$/, "")}/${path}`}</code>}
        >
          <Button size="sm" variant="outline" onClick={() => setDialog("edit")}>Edit</Button>
        </SettingRow>
        <SettingRow title="Delete this provider" description="Removes the endpoint and its connections.">
          <Button size="sm" variant="outline" className="text-destructive" onClick={() => setDialog("delete")}>Delete</Button>
        </SettingRow>
      </div>
      {dialog === "edit" ? (
        <CompatibleEndpointModal
          dialect={traits.isAnthropic ? "anthropic" : "openai"}
          node={node}
          onSubmit={async (data) => { await updateNode(data); setDialog(null); }}
          onClose={() => setDialog(null)}
        />
      ) : null}
      <ConfirmModal
        isOpen={dialog === "delete"}
        onClose={() => setDialog(null)}
        onConfirm={confirmDelete}
        loading={deleting}
        title={`Delete ${traits.info.name}?`}
        message="Model routes that use it stop working. You can't undo this."
        confirmText="Delete"
      />
    </>
  );
}

EndpointSettings.propTypes = {
  provider: PropTypes.object.isRequired,
  traits: PropTypes.object.isRequired,
  onDeleted: PropTypes.func.isRequired,
};

/** Settings for one provider as a whole, not for a single connection. */
export default function ProviderSettings({ provider, traits, thinkingLevels, headers, onDeleted }) {
  const { settings, saveThinkingMode } = provider;
  // A saved level can outlive the models that offered it; keep it selectable so it shows.
  const levels = [...new Set(["auto", ...thinkingLevels, settings.thinkingMode])];

  return (
    <div className="rounded-xl border bg-card p-4 sm:p-6">
      {traits.isNoAuth ? null : (
        <Section title="Connections" description="Which connection takes the next request.">
          <RoutingSettings provider={provider} />
        </Section>
      )}
      {levels.length > 1 ? (
        <Section title="Thinking" description="For models with thinking levels.">
          <SettingRow title="Default level" description="Used when a request doesn't ask for one, and added to the model names you copy here.">
            <Select
              className="w-36"
              aria-label="Default thinking level"
              value={settings.thinkingMode}
              onChange={(event) => saveThinkingMode(event.target.value)}
              options={levels.map((level) => ({ value: level, label: levelLabel(level) }))}
            />
          </SettingRow>
        </Section>
      ) : null}
      {headers ? (
        <Section title="Request headers" description="Sent with every request to this provider.">
          <CustomHeaders providerId={provider.providerId} headers={headers} />
        </Section>
      ) : null}
      {traits.isCompatible && provider.node ? (
        <Section title="Endpoint" description="Where requests are sent.">
          <EndpointSettings provider={provider} traits={traits} onDeleted={onDeleted} />
        </Section>
      ) : null}
    </div>
  );
}

ProviderSettings.propTypes = {
  /** Result of useProviderConnections */
  provider: PropTypes.object.isRequired,
  /** Result of getProviderTraits */
  traits: PropTypes.object.isRequired,
  thinkingLevels: PropTypes.arrayOf(PropTypes.string).isRequired,
  headers: PropTypes.object,
  onDeleted: PropTypes.func.isRequired,
};
