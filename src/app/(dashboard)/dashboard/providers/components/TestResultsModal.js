"use client";

import PropTypes from "prop-types";
import { CircleCheck, CircleX } from "lucide-react";
import { Button, EmptyState, Modal } from "@/shared/components";

/** What a batch test found, failures first. */
export default function TestResultsModal({ results, providerName, onClose }) {
  if (!results) return null;
  const items = [...(results.results || [])].sort((a, b) => Number(a.valid) - Number(b.valid));
  const { summary } = results;

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Test results"
      description={summary?.total > 0 ? `${summary.passed} of ${summary.total} connections working.` : undefined}
      size="lg"
      footer={<Button onClick={onClose}>Done</Button>}
    >
      {items.length === 0 ? (
        <EmptyState compact title="Nothing to test" description="No connection of this kind is on." />
      ) : (
        <ul className="divide-y rounded-lg border">
          {items.map((item, index) => {
            const Mark = item.valid ? CircleCheck : CircleX;
            const reason = item.error || item.diagnosis?.message;
            return (
              <li key={item.connectionId || index} className="flex items-start gap-3 px-4 py-3 text-sm">
                <Mark role="img" aria-label={item.valid ? "Working" : "Failed"} className={item.valid ? "mt-0.5 size-4 shrink-0 text-success" : "mt-0.5 size-4 shrink-0 text-destructive"} />
                <div className="min-w-0 flex-1">
                  <p className="break-words">
                    <span className="font-medium">{item.connectionName}</span>{" "}
                    <span className="text-muted-foreground">{providerName(item.provider)}</span>
                  </p>
                  {!item.valid && reason ? <p className="text-[13px] break-words text-destructive">{reason}</p> : null}
                </div>
                {item.latencyMs !== undefined ? <span className="shrink-0 tabular-nums text-muted-foreground">{`${item.latencyMs} ms`}</span> : null}
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}

TestResultsModal.propTypes = {
  results: PropTypes.object,
  providerName: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
