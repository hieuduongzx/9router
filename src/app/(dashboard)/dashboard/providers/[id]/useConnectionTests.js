import { useRef, useState } from "react";

const PAUSE_MS = 1000;

/** Tests connections one after another, with a pause so a provider doesn't rate-limit the check. */
export default function useConnectionTests({ onFinished }) {
  const [results, setResults] = useState({});
  const [run, setRun] = useState(null);
  const stopRef = useRef(false);

  const testOne = async (id) => {
    setResults((previous) => ({ ...previous, [id]: { state: "testing" } }));
    let outcome;
    try {
      const response = await fetch(`/api/providers/${id}/test`, { method: "POST" });
      const data = await response.json();
      outcome = data.valid ? { state: "passed" } : { state: "failed", error: data.error || "Test failed" };
    } catch (error) {
      outcome = { state: "failed", error: error.message || "Test failed" };
    }
    setResults((previous) => ({ ...previous, [id]: outcome }));
    return outcome.state === "passed";
  };

  const start = async (connections) => {
    if (run?.running || connections.length === 0) return;
    stopRef.current = false;
    const summary = { total: connections.length, done: 0, passed: 0, failed: 0 };
    setResults(Object.fromEntries(connections.map(({ id }) => [id, { state: "queued" }])));
    setRun({ ...summary, running: true });

    for (const [index, { id }] of connections.entries()) {
      if (stopRef.current) break;
      const passed = await testOne(id);
      summary.done += 1;
      summary[passed ? "passed" : "failed"] += 1;
      setRun({ ...summary, running: true, stopping: stopRef.current });
      if (index < connections.length - 1 && !stopRef.current) {
        await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
      }
    }

    setResults((previous) =>
      Object.fromEntries(Object.entries(previous).filter(([, result]) => result.state !== "queued")));
    setRun({ ...summary, running: false, stopped: summary.done < summary.total });
    onFinished?.();
  };

  const stop = () => {
    stopRef.current = true;
    setRun((previous) => previous && { ...previous, stopping: true });
  };

  return {
    results,
    run,
    start,
    stop,
    dismiss: () => { setRun(null); setResults({}); },
    test: async (id) => { await testOne(id); onFinished?.(); },
  };
}
