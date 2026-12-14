import { useEffect, useMemo, useRef, useState } from "react";
import cytoscape, { Core } from "cytoscape";
import { Maximize2, Network } from "lucide-react";
import { GraphNode, SubgraphResponse } from "../lib/api";

interface MuleGraphProps {
  subgraph: SubgraphResponse | null;
}

export default function MuleGraph({ subgraph }: MuleGraphProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<Core | null>(null);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);

  // Stable signature so 2.5s auto-polling never destroys/re-renders an unchanged graph
  const graphSignature = useMemo(() => {
    if (!subgraph) return "";
    const nodeSig = subgraph.nodes
      .map((n) => `${n.id}:${n.role}:${n.risk_score}:${n.is_target ? 1 : 0}`)
      .join(",");
    const edgeSig = subgraph.edges
      .map((e) => `${e.source}->${e.target}:${e.amount_egp}`)
      .join(",");
    return `${subgraph.center_account}|${subgraph.gnn_score}|${nodeSig}|${edgeSig}`;
  }, [subgraph]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !subgraph || !graphSignature) return;

    if (cyRef.current) {
      cyRef.current.destroy();
      cyRef.current = null;
    }

    // Deduplicate nodes and ensure all edge endpoints exist
    const seenNodeIds = new Set<string>();
    const uniqueNodes = subgraph.nodes.filter((n) => {
      if (seenNodeIds.has(n.id)) return false;
      seenNodeIds.add(n.id);
      return true;
    });

    const validEdges = subgraph.edges.filter(
      (e) => seenNodeIds.has(e.source) && seenNodeIds.has(e.target)
    );

    const elements = [
      ...uniqueNodes.map((node) => ({
        data: {
          id: node.id,
          label:
            node.role === "mule_hub"
              ? `${node.id}\n(MULE HUB · ${node.risk_score})`
              : node.role === "mule_feeder"
              ? `${node.id}\n(${node.risk_score}%)`
              : node.id === "EG-USER-1001"
              ? "Mohamed\n(Sender)"
              : `${node.id}\n(${node.risk_score}%)`,
          role: node.role,
          isFlagged: node.is_flagged ? "yes" : "no",
          isTarget: node.is_target ? "yes" : "no",
          riskScore: node.risk_score,
          degreeWeight: node.role === "mule_hub" ? 100 : node.in_degree + node.out_degree + 1,
          raw: node,
        },
      })),
      ...validEdges.map((edge, idx) => ({
        data: {
          id: `${edge.id || "e"}-${idx}`,
          source: edge.source,
          target: edge.target,
          label:
            edge.amount_egp > 0
              ? edge.amount_egp >= 1_000_000
                ? `${(edge.amount_egp / 1_000_000).toFixed(1)}M`
                : edge.amount_egp >= 1000
                ? `${(edge.amount_egp / 1000).toFixed(1)}k`
                : `${edge.amount_egp.toFixed(0)}`
              : "Pending",
          isSuspicious: edge.is_suspicious ? "yes" : "no",
        },
      })),
    ];

    const cy = cytoscape({
      container,
      elements,
      minZoom: 0.25,
      maxZoom: 2.5,
      style: [
        {
          selector: "node",
          style: {
            "background-color": "#0ea5e9",
            label: "data(label)",
            color: "#f1f5f9",
            "font-size": "10px",
            "font-weight": 600,
            "text-wrap": "wrap",
            "text-valign": "bottom",
            "text-margin-y": 6,
            width: 34,
            height: 34,
            "border-width": 2,
            "border-color": "#38bdf8",
          },
        },
        {
          selector: 'node[role = "normal"]',
          style: {
            "background-color": "#10b981",
            "border-color": "#34d399",
          },
        },
        {
          selector: 'node[role = "sender"]',
          style: {
            "background-color": "#06b6d4",
            "border-color": "#67e8f9",
            width: 40,
            height: 40,
          },
        },
        {
          selector: 'node[role = "unknown"]',
          style: {
            "background-color": "#f59e0b",
            "border-color": "#fcd34d",
          },
        },
        {
          selector: 'node[isFlagged = "yes"]',
          style: {
            "background-color": "#ef4444",
            "border-color": "#fca5a5",
            "border-width": 2.5,
            width: 36,
            height: 36,
          },
        },
        {
          selector: 'node[role = "mule_hub"]',
          style: {
            "background-color": "#dc2626",
            "border-color": "#fef08a",
            "border-width": 4,
            width: 52,
            height: 52,
            "font-size": "11px",
            color: "#fef08a",
          },
        },
        {
          selector: 'node[isTarget = "yes"]',
          style: {
            "overlay-color": "#38bdf8",
            "overlay-opacity": 0.18,
            "overlay-padding": 8,
          },
        },
        {
          selector: "edge",
          style: {
            width: 2,
            "line-color": "#64748b",
            "target-arrow-color": "#64748b",
            "target-arrow-shape": "triangle",
            "curve-style": "bezier",
            label: "data(label)",
            "font-size": "8px",
            color: "#cbd5e1",
            "text-background-color": "#0f172a",
            "text-background-opacity": 0.85,
            "text-background-padding": "2px",
          },
        },
        {
          selector: 'edge[isSuspicious = "yes"]',
          style: {
            width: 2.5,
            "line-color": "#ef4444",
            "target-arrow-color": "#ef4444",
            "line-style": "dashed",
            color: "#fca5a5",
          },
        },
      ],
    });

    const fitGraph = () => {
      if (!cyRef.current || cyRef.current.destroyed()) return;
      cyRef.current.resize();
      cyRef.current.fit(cyRef.current.elements(), 40);
    };

    const runLayout = () => {
      const hasMuleHub = uniqueNodes.some((n) => n.role === "mule_hub");
      const layoutOptions =
        hasMuleHub && uniqueNodes.length >= 10
          ? {
              name: "concentric" as const,
              fit: true,
              padding: 40,
              animate: false,
              avoidOverlap: true,
              minNodeSpacing: 36,
              concentric: (node: cytoscape.NodeSingular) =>
                Number(node.data("degreeWeight") || 1),
              levelWidth: () => 2,
            }
          : {
              name: "cose" as const,
              fit: true,
              padding: 40,
              animate: false,
              randomize: false,
              nodeRepulsion: () => 4500,
              idealEdgeLength: () => 90,
              gravity: 0.4,
            };

      const layout = cy.layout(layoutOptions);
      layout.run();

      // Verify every node has finite coordinates; fallback to circle if anything is non-finite
      const nodes = cy.nodes().toArray();
      const allFinite = nodes.every((n) => {
        const p = n.position();
        return Number.isFinite(p.x) && Number.isFinite(p.y);
      });
      if (!allFinite && nodes.length > 0) {
        cy.layout({ name: "circle", fit: true, padding: 40, animate: false }).run();
      }
      fitGraph();
    };

    cyRef.current = cy;
    runLayout();

    // Ensure fit runs after browser paint & on container resize
    const rafId = window.requestAnimationFrame(fitGraph);
    const timerId = window.setTimeout(fitGraph, 120);
    const resizeObserver = new ResizeObserver(() => fitGraph());
    resizeObserver.observe(container);

    cy.on("tap", "node", (evt) => {
      const nodeData = evt.target.data("raw") as GraphNode;
      setSelectedNode(nodeData);
    });

    cy.on("tap", (evt) => {
      if (evt.target === cy) {
        setSelectedNode(null);
      }
    });

    const targetNode = uniqueNodes.find((n) => n.is_target) ?? uniqueNodes[0] ?? null;
    setSelectedNode(targetNode);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      resizeObserver.disconnect();
      cy.destroy();
      cyRef.current = null;
    };
  }, [graphSignature]);

  if (!subgraph) {
    return (
      <div className="flex h-[380px] flex-col items-center justify-center rounded-xl border border-slate-800 bg-slate-950/60 text-slate-400">
        <Network className="mb-2 h-8 w-8 text-slate-600" />
        <p className="text-sm">Select a transfer to inspect the recipient&apos;s GNN network.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Recipient Ego-Graph:
            </span>
            <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs font-bold text-cyan-300">
              {subgraph.center_account}
            </span>
            <span className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-300">
              {subgraph.nodes.length} nodes · {subgraph.edges.length} edges
            </span>
            <span className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-300">
              {subgraph.engine_mode}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-300">{subgraph.summary}</p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!cyRef.current) return;
            cyRef.current.resize();
            cyRef.current.fit(cyRef.current.elements(), 40);
          }}
          className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-white"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          Reset View
        </button>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-red-600 ring-2 ring-yellow-200" />
          Mule Hub
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
          Mule Feeder (Flagged)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
          Normal Account
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-cyan-500" />
          Sender (Mohamed)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 border-t-2 border-dashed border-red-500" />
          Suspicious Mule Flow
        </span>
      </div>

      {/* Cytoscape Canvas */}
      <div className="relative h-[380px] min-h-[380px] w-full overflow-hidden rounded-xl border border-slate-800 bg-slate-950/90">
        <div ref={containerRef} className="h-full w-full" />
      </div>

      {/* Selected Node Inspector */}
      {selectedNode && (
        <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-xs sm:grid-cols-5">
          <div>
            <div className="text-[10px] uppercase text-slate-400">Account</div>
            <div className="font-mono font-semibold text-white">{selectedNode.id}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-400">GNN Risk</div>
            <div
              className={`font-bold ${
                selectedNode.is_flagged ? "text-red-400" : "text-emerald-400"
              }`}
            >
              {selectedNode.risk_score}/100 ({selectedNode.role.replace("_", " ")})
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-400">Account Age</div>
            <div className="font-medium text-slate-200">{selectedNode.account_age_days} days</div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-400">In / Out Links</div>
            <div className="font-medium text-slate-200">
              {selectedNode.in_degree} in · {selectedNode.out_degree} out
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-400">Total Inflow</div>
            <div className="font-medium text-slate-200">
              {selectedNode.total_inflow_egp.toLocaleString()} EGP
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
