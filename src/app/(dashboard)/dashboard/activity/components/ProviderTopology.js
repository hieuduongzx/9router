"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PropTypes from "prop-types";
import {
  BaseEdge,
  Controls,
  getBezierPath,
  Handle,
  Position,
  ReactFlow,
  useStore,
  useUpdateNodeInternals,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import ProviderIcon from "@/shared/components/ProviderIcon";
import { providerLabel } from "@/shared/utils/providerLabel";
import { cn } from "@/shared/utils/cn";

const FIT_VIEW_OPTIONS = { padding: 0.12, duration: 200, maxZoom: 1.1 };
/** Grace period before re-measuring nodes React Flow lost track of. */
const REMEASURE_DELAY_MS = 250;
const NODE_WIDTH = 176;
const NODE_HEIGHT = 48;
const NODE_GAP = 28;
const ROUTER_WIDTH = 132;
const HIDDEN_HANDLE = "!size-0 !min-h-0 !min-w-0 !border-0 !bg-transparent";
const SIDES = [
  ["top", Position.Top],
  ["bottom", Position.Bottom],
  ["left", Position.Left],
  ["right", Position.Right],
];

const STATES = {
  active: { label: "Active", dot: "bg-success", border: "border-foreground" },
  error: { label: "Failing", dot: "bg-destructive", border: "border-destructive" },
  idle: { label: "Idle", dot: "bg-input", border: "border-border" },
};

function Handles({ type }) {
  return SIDES.map(([id, position]) => <Handle key={id} type={type} id={id} position={position} className={HIDDEN_HANDLE} />);
}

function ProviderNode({ data }) {
  const state = STATES[data.state];
  return (
    <div
      className={cn("flex items-center gap-2.5 rounded-lg border bg-card px-3 transition-colors duration-200", state.border)}
      style={{ width: NODE_WIDTH, height: NODE_HEIGHT }}
    >
      <Handles type="target" />
      <ProviderIcon providerId={data.providerId} alt="" size={24} className="size-6 shrink-0 rounded-sm object-contain" fallbackText={data.label.slice(0, 2).toUpperCase()} />
      <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{data.label}</span>
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full", state.dot)} />
    </div>
  );
}

ProviderNode.propTypes = { data: PropTypes.object.isRequired };

function RouterNode({ data }) {
  return (
    <div
      className="flex items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground"
      style={{ width: ROUTER_WIDTH, height: NODE_HEIGHT }}
    >
      <Handles type="source" />
      Router2k
      {data.activeCount > 0 ? <span className="rounded-full bg-primary-foreground px-1.5 text-xs text-primary">{data.activeCount}</span> : null}
    </div>
  );
}

RouterNode.propTypes = { data: PropTypes.object.isRequired };

const EDGE_STYLE = {
  active: { stroke: "var(--foreground)", strokeWidth: 2 },
  error: { stroke: "var(--destructive)", strokeWidth: 2 },
  idle: { stroke: "var(--input)", strokeWidth: 1 },
};

function TopologyEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }) {
  const [path] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition });
  return <BaseEdge id={id} path={path} style={EDGE_STYLE[data?.state] || EDGE_STYLE.idle} />;
}

TopologyEdge.propTypes = {
  id: PropTypes.string,
  sourceX: PropTypes.number,
  sourceY: PropTypes.number,
  targetX: PropTypes.number,
  targetY: PropTypes.number,
  sourcePosition: PropTypes.string,
  targetPosition: PropTypes.string,
  data: PropTypes.object,
};

const nodeTypes = { provider: ProviderNode, router: RouterNode };
const edgeTypes = { topology: TopologyEdge };

const unmeasuredNodeIds = (store) => {
  const ids = [];
  store.nodeLookup.forEach((node) => {
    if (!node.hidden && !node.internals.handleBounds) ids.push(node.id);
  });
  return ids.join(",");
};

/**
 * React Flow re-measures a node only when its ResizeObserver reports a new
 * size. If it drops a measurement right after that, nothing fires again: the
 * node stays invisible and its edges are never drawn. Measure such nodes from
 * the DOM instead of waiting for a resize that will not come.
 */
function MeasurementGuard() {
  const missing = useStore(unmeasuredNodeIds);
  const updateNodeInternals = useUpdateNodeInternals();
  useEffect(() => {
    if (!missing) return undefined;
    const id = setTimeout(() => updateNodeInternals(missing.split(",")), REMEASURE_DELAY_MS);
    return () => clearTimeout(id);
  }, [missing, updateNodeInternals]);
  return null;
}

/** Router in the middle, providers evenly spaced on an ellipse, starting at the top. */
function buildLayout(items) {
  const rx = Math.max(330, ((NODE_WIDTH + NODE_GAP) * items.length) / (2 * Math.PI));
  const ry = Math.max(150, rx * 0.5);
  const nodes = [{
    id: "router",
    type: "router",
    position: { x: -ROUTER_WIDTH / 2, y: -NODE_HEIGHT / 2 },
    data: { activeCount: items.filter((item) => item.state === "active").length },
    draggable: false,
  }];
  const edges = [];

  items.forEach((item, index) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * index) / items.length;
    const x = rx * Math.cos(angle);
    const y = ry * Math.sin(angle);
    let sides;
    if (Math.abs(x) < NODE_WIDTH / 2) sides = y < 0 ? ["top", "bottom"] : ["bottom", "top"];
    else sides = x > 0 ? ["right", "left"] : ["left", "right"];
    nodes.push({
      id: item.id,
      type: "provider",
      position: { x: x - NODE_WIDTH / 2, y: y - NODE_HEIGHT / 2 },
      data: item,
      draggable: false,
    });
    edges.push({
      id: `edge-${item.id}`,
      type: "topology",
      source: "router",
      sourceHandle: sides[0],
      target: item.id,
      targetHandle: sides[1],
      animated: item.state === "active",
      data: { state: item.state },
    });
  });
  return { nodes, edges };
}

/**
 * Which providers the router can reach and which one is working right now.
 * Phones get the same information as a list; the map is unreadable at that width.
 */
export default function ProviderTopology({ providers = [], activeProviders = [], failingProviders = [] }) {
  const items = useMemo(() => {
    const active = new Set(activeProviders.map((id) => id.toLowerCase()));
    const failing = new Set(failingProviders.map((id) => id.toLowerCase()));
    return providers.map((entry) => {
      const id = String(entry.provider || "").toLowerCase();
      return {
        id: `provider-${entry.provider}`,
        providerId: entry.provider,
        label: entry.name || providerLabel(entry.provider),
        state: active.has(id) ? "active" : failing.has(id) ? "error" : "idle",
      };
    });
  }, [providers, activeProviders, failingProviders]);
  const layout = useMemo(() => buildLayout(items), [items]);

  // A new layout object without `measured` makes React Flow hide every node until
  // it is measured again, so sizes are carried across live updates.
  const [measuredById, setMeasuredById] = useState({});
  const onNodesChange = useCallback((changes) => {
    const sized = changes.filter((change) => change.type === "dimensions" && change.dimensions?.width > 0 && change.dimensions?.height > 0);
    if (!sized.length) return;
    setMeasuredById((current) => {
      const changed = sized.some(({ id, dimensions }) => current[id]?.width !== dimensions.width || current[id]?.height !== dimensions.height);
      if (!changed) return current;
      return { ...current, ...Object.fromEntries(sized.map(({ id, dimensions }) => [id, { width: dimensions.width, height: dimensions.height }])) };
    });
  }, []);
  const nodes = useMemo(
    () => layout.nodes.map((node) => (measuredById[node.id] ? { ...node, measured: measuredById[node.id] } : node)),
    [layout.nodes, measuredById],
  );

  const flow = useRef(null);
  const container = useRef(null);
  const onInit = useCallback((instance) => {
    flow.current = instance;
    setTimeout(() => instance.fitView(FIT_VIEW_OPTIONS), 50);
  }, []);
  useEffect(() => {
    const element = container.current;
    if (!element) return undefined;
    let timer;
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => flow.current?.fitView(FIT_VIEW_OPTIONS), 120);
    });
    observer.observe(element);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, []);

  // Remount only when the provider list itself changes.
  const providersKey = useMemo(() => providers.map((entry) => entry.provider).sort().join(","), [providers]);

  return (
    <>
      <ul className="divide-y divide-border sm:sr-only">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-3 px-5 py-3 text-sm">
            <ProviderIcon providerId={item.providerId} alt="" size={24} className="size-6 shrink-0 rounded-sm object-contain" fallbackText={item.label.slice(0, 2).toUpperCase()} />
            <span className="min-w-0 flex-1 truncate font-medium">{item.label}</span>
            <span className="inline-flex items-center gap-2 text-[13px] text-muted-foreground">
              <span aria-hidden className={cn("size-2 rounded-full", STATES[item.state].dot)} />
              {STATES[item.state].label}
            </span>
          </li>
        ))}
      </ul>
      <div ref={container} aria-hidden="true" className="h-[400px] w-full min-w-0 max-sm:hidden">
        <ReactFlow
          key={providersKey}
          nodes={nodes}
          edges={layout.edges}
          onNodesChange={onNodesChange}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          fitView
          fitViewOptions={FIT_VIEW_OPTIONS}
          minZoom={0.2}
          maxZoom={1.6}
          onInit={onInit}
          proOptions={{ hideAttribution: true }}
          panOnDrag
          zoomOnScroll={false}
          zoomOnDoubleClick={false}
          preventScrolling={false}
          nodesDraggable={false}
          nodesConnectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          elementsSelectable={false}
        >
          <Controls showInteractive={false} className="react-flow-controls-custom" />
          <MeasurementGuard />
        </ReactFlow>
      </div>
      <div aria-hidden className="flex flex-wrap gap-5 px-5 pb-4 text-[13px] text-muted-foreground max-sm:hidden sm:px-6">
        {Object.values(STATES).map((state) => (
          <span key={state.label} className="inline-flex items-center gap-2">
            <span className={cn("size-2 rounded-full", state.dot)} />
            {state.label}
          </span>
        ))}
      </div>
    </>
  );
}

ProviderTopology.propTypes = {
  providers: PropTypes.arrayOf(PropTypes.shape({ provider: PropTypes.string, name: PropTypes.string })),
  activeProviders: PropTypes.arrayOf(PropTypes.string),
  failingProviders: PropTypes.arrayOf(PropTypes.string),
};
