import { requestJson } from "./request";

function putPriority(id, priority) {
  return requestJson(`/api/providers/${id}`, { method: "PUT", body: { priority } }, "Could not change the order");
}

/** `connections` with the item at `from` swapped with its neighbour at `to`. */
export function swapped(connections, from, to) {
  const next = [...connections];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

/**
 * Save a swap of two neighbours.
 *
 * Every priority write makes the server renumber the provider's connections 1..N, newest first
 * on a tie. So writing both sides races with that renumbering and can undo itself. Giving the
 * item that moves up its neighbour's priority is enough: it wins the tie. Connections that
 * already share a priority have no order to build on, so those are rewritten back to front.
 */
export async function saveSwap(connections, from, to) {
  const upper = Math.min(from, to);
  const lower = Math.max(from, to);
  const distinct = connections.every((connection, index) =>
    index === 0 || Number(connection.priority) > Number(connections[index - 1].priority));

  if (distinct) {
    await putPriority(connections[lower].id, connections[upper].priority);
    return;
  }
  for (const connection of swapped(connections, from, to).reverse()) {
    await putPriority(connection.id, 0);
  }
}
