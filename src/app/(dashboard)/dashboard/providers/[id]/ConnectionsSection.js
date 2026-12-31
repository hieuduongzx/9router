"use client";

import { useRef, useState } from "react";
import PropTypes from "prop-types";
import { FlaskConical, Network, X } from "lucide-react";
import { ConfirmModal, EditConnectionModal, EmptyState } from "@/shared/components";
import SelectionBar from "@/shared/components/SelectionBar";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Checkbox } from "@/shared/components/ui/checkbox";
import { getScheduleSlotLabels } from "@/shared/services/quotaPingSchedule";
import { hasLocks } from "../connectionHealth";
import { AUTO_PING_SETTINGS_KEYS } from "../providerInfo";
import useNow from "../useNow";
import { useTraffic } from "../useProviderTraffic";
import AutoPingScheduleModal from "./AutoPingScheduleModal";
import BulkProxyModal from "./BulkProxyModal";
import ConnectionRow from "./ConnectionRow";
import useConnectionTests from "./useConnectionTests";

function TestSummary({ run, onStop, onDismiss }) {
  if (!run) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t bg-muted/50 px-4 py-2.5 text-sm sm:px-5">
      <span className="font-medium">{run.running ? "Testing connections" : run.stopped ? "Test stopped" : "Test finished"}</span>
      <span className="tabular-nums text-muted-foreground">{`${run.done} of ${run.total} done`}</span>
      <span className="tabular-nums text-muted-foreground">{`${run.passed} passed`}</span>
      <span className={run.failed > 0 ? "tabular-nums text-destructive" : "tabular-nums text-muted-foreground"}>{`${run.failed} failed`}</span>
      {run.running ? (
        <Button type="button" size="sm" variant="outline" className="ml-auto" onClick={onStop} disabled={run.stopping}>
          {run.stopping ? "Stopping…" : "Stop"}
        </Button>
      ) : (
        <Button type="button" size="icon-sm" variant="ghost" className="ml-auto" onClick={onDismiss} aria-label="Hide test results"><X /></Button>
      )}
    </div>
  );
}

TestSummary.propTypes = { run: PropTypes.object, onStop: PropTypes.func.isRequired, onDismiss: PropTypes.func.isRequired };

/** The connections of one provider, in the order the gateway tries them. */
export default function ConnectionsSection({ provider, isOAuth, addActions, emptyText, onReconnect, children }) {
  const { providerId, connections, proxyPools, settings, loadError } = provider;
  const [selection, setSelection] = useState([]);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [assigningProxy, setAssigningProxy] = useState(false);
  const [pinging, setPinging] = useState(null);
  const listRef = useRef(null);
  const tests = useConnectionTests({ onFinished: provider.reload });
  const now = useNow(connections.some(hasLocks));
  const traffic = useTraffic();

  const count = connections.length;
  const selected = connections.filter((connection) => selection.includes(connection.id));
  const canSelect = count > 1;
  const selectedOn = selected.filter((connection) => connection.isActive !== false).map(({ id }) => id);
  const selectedOff = selected.filter((connection) => connection.isActive === false).map(({ id }) => id);
  const { autoPing } = settings;

  const toggleSelected = (id) =>
    setSelection((previous) => (previous.includes(id) ? previous.filter((entry) => entry !== id) : [...previous, id]));

  const autoPingFor = (connection) => {
    if (!AUTO_PING_SETTINGS_KEYS[providerId] || connection.authType !== "oauth") return null;
    const schedule = autoPing.schedules[connection.id];
    const modes = [];
    if (autoPing.connections[connection.id] === true) modes.push("on reset");
    if (schedule?.enabled === true) modes.push(getScheduleSlotLabels(schedule).join(", ") || "scheduled");
    return { summary: modes.join(" and "), onConfigure: setPinging };
  };

  const confirmDelete = async () => {
    const ids = deleting;
    setDeleting(null);
    setSelection((previous) => previous.filter((id) => !ids.includes(id)));
    await provider.remove(ids);
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
    <section ref={listRef} aria-labelledby={`connections-${providerId}`} className="rounded-lg border bg-card">
      <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-5">
        <div className="min-w-0">
          <h2 id={`connections-${providerId}`} className="text-base font-semibold">Connections</h2>
          {count > 1 ? <p className="mt-0.5 text-sm text-muted-foreground">Tried from the top; the next one takes over when one fails.</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">{addActions}</div>
      </div>

      {loadError ? (
        <Alert variant="destructive" className="mx-4 mb-4 w-auto sm:mx-5">
          <AlertDescription>
            <p>{loadError}</p>
            <Button type="button" size="sm" variant="outline" onClick={provider.reload}>Try again</Button>
          </AlertDescription>
        </Alert>
      ) : null}

      <TestSummary run={tests.run} onStop={tests.stop} onDismiss={tests.dismiss} />

      {count === 0 ? (
        loadError ? null : <EmptyState compact className="border-t" title="No connections yet" description={emptyText} />
      ) : (
        <>
          {canSelect ? (
            <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-2 border-t px-4 py-2 sm:px-5">
              <label className="flex cursor-pointer items-center gap-3 text-sm text-muted-foreground">
                <Checkbox
                  data-select-all
                  checked={selected.length === count ? true : selected.length > 0 ? "indeterminate" : false}
                  onCheckedChange={() => setSelection(selected.length === count ? [] : connections.map((connection) => connection.id))}
                />
                <span>Select all</span>
              </label>
              {selected.length === 0 ? (
                <div className="ml-auto flex flex-wrap items-center gap-2">
                  {proxyPools.length > 0 ? (
                    <Button type="button" size="sm" variant="ghost" onClick={() => setAssigningProxy(true)}><Network />Assign proxy</Button>
                  ) : null}
                  <Button type="button" size="sm" variant="ghost" onClick={() => tests.start(connections)} disabled={tests.run?.running}>
                    <FlaskConical />Test all
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}
          <ul className="divide-y border-t">
            {connections.map((connection, index) => (
              <ConnectionRow
                key={connection.id}
                connection={connection}
                index={index}
                count={count}
                now={now}
                isOAuth={isOAuth}
                proxyPools={proxyPools}
                selected={selection.includes(connection.id)}
                used={traffic ? traffic.byConnection[connection.id] || { requests: 0, cost: 0 } : null}
                testResult={tests.results[connection.id]}
                testsBusy={tests.run?.running}
                autoPing={autoPingFor(connection)}
                onSelect={canSelect ? toggleSelected : undefined}
                onMove={provider.move}
                onToggle={provider.setActive}
                onTest={tests.test}
                onEdit={setEditing}
                onDelete={setDeleting}
                onAssignProxy={(connectionId, proxyPoolId) => provider.assignProxies([{ connectionId, proxyPoolId }])}
                onClearCooldown={provider.clearCooldown}
              />
            ))}
          </ul>
        </>
      )}
      {children ? <div className="border-t px-4 py-4 sm:px-5">{children}</div> : null}

      <EditConnectionModal
        isOpen={Boolean(editing)}
        connection={editing}
        proxyPools={proxyPools}
        onSave={async (changes) => {
          await provider.update(editing.id, changes);
          setEditing(null);
        }}
        onReconnect={onReconnect ? (connection) => { setEditing(null); onReconnect(connection); } : undefined}
        onClose={() => setEditing(null)}
      />
      {pinging ? (
        <AutoPingScheduleModal
          isOpen
          connection={pinging}
          reactive={autoPing.connections[pinging.id] === true}
          schedule={autoPing.schedules[pinging.id] || null}
          onSave={(result) => provider.saveAutoPing(pinging.id, result)}
          onClose={() => setPinging(null)}
        />
      ) : null}
      {assigningProxy ? (
        <BulkProxyModal
          targets={selected.length > 0 ? selected : connections}
          isSelection={selected.length > 0}
          proxyPools={proxyPools}
          onApply={provider.assignProxies}
          onClose={() => setAssigningProxy(false)}
        />
      ) : null}
      <ConfirmModal
        isOpen={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        title={deleting?.length > 1 ? `Delete ${deleting.length} connections?` : "Delete this connection?"}
        message="Requests stop using it right away. You can't undo this."
        confirmText="Delete"
      />
    </section>
    {selected.length > 0 ? (
      <SelectionBar count={selected.length} label="Selected connections" listRef={listRef} onClear={() => setSelection([])}>
        <Button type="button" variant="outline" disabled={tests.run?.running} onClick={() => tests.start(selected)}>Test</Button>
        {selectedOff.length > 0 ? <Button type="button" variant="outline" onClick={() => provider.setManyActive(selectedOff, true)}>Turn on</Button> : null}
        {selectedOn.length > 0 ? <Button type="button" variant="outline" onClick={() => provider.setManyActive(selectedOn, false)}>Turn off</Button> : null}
        {proxyPools.length > 0 ? <Button type="button" variant="outline" onClick={() => setAssigningProxy(true)}>Assign proxy</Button> : null}
        <Button type="button" variant="outline" className="text-destructive" onClick={() => setDeleting(selected.map(({ id }) => id))}>Delete</Button>
      </SelectionBar>
    ) : null}
    </div>
  );
}

ConnectionsSection.propTypes = {
  /** Result of useProviderConnections */
  provider: PropTypes.object.isRequired,
  isOAuth: PropTypes.bool,
  addActions: PropTypes.node,
  emptyText: PropTypes.string,
  onReconnect: PropTypes.func,
  children: PropTypes.node,
};
