"use client";

import { useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  BookOpen,
  Download,
  Maximize2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { MindMapData, MindMapNode } from "@/lib/types";

interface MindMapViewerProps {
  data: MindMapData;
  onAskAboutTopic?: (topic: string) => void;
}

interface PositionedNode {
  node: MindMapNode;
  x: number;
  y: number;
  depth: number;
  branchIndex: number;
  hasChildren: boolean;
  collapsed: boolean;
}

interface Edge {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  branchIndex: number;
}

// Clear Daylight Pastel Whiteboard Palette (high contrast ink)
const BRANCH_STYLES = [
  { stroke: "#2563eb", fill: "#eff6ff", border: "#93c5fd", text: "#1e3a8a" },
  { stroke: "#059669", fill: "#ecfdf5", border: "#6ee7b7", text: "#064e3b" },
  { stroke: "#7c3aed", fill: "#f5f3ff", border: "#c4b5fd", text: "#4c1d95" },
  { stroke: "#d97706", fill: "#fffbeb", border: "#fcd34d", text: "#78350f" },
  { stroke: "#e11d48", fill: "#fff1f2", border: "#fda4af", text: "#881337" },
  { stroke: "#0284c7", fill: "#f0f9ff", border: "#7dd3fc", text: "#0c4a6e" },
];

export function MindMapViewer({ data, onAskAboutTopic }: MindMapViewerProps) {
  const root = data?.root;
  const [selectedNode, setSelectedNode] = useState<MindMapNode | null>(
    root || null
  );
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [zoom, setZoom] = useState(0.95);
  const [pan, setPan] = useState({ x: 30, y: 20 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const svgRef = useRef<SVGSVGElement | null>(null);

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const { nodes, edges, width, height } = useMemo(() => {
    if (!root) return { nodes: [], edges: [], width: 900, height: 500 };

    const positioned: PositionedNode[] = [];
    const links: Edge[] = [];
    const LEVEL_X = 275;
    const LEAF_GAP_Y = 74;

    let leafCursor = 0;

    function layout(
      node: MindMapNode,
      depth: number,
      branchIdx: number
    ): { x: number; y: number } {
      const children = node.children || [];
      const isCollapsed = collapsedIds.has(node.id);
      const visibleChildren = isCollapsed ? [] : children;

      const x = 115 + depth * LEVEL_X;
      let y = 0;

      if (visibleChildren.length === 0) {
        y = 65 + leafCursor * LEAF_GAP_Y;
        leafCursor++;
      } else {
        const childCoords = visibleChildren.map((child, idx) =>
          layout(child, depth + 1, depth === 0 ? idx : branchIdx)
        );
        y = (childCoords[0].y + childCoords[childCoords.length - 1].y) / 2;

        childCoords.forEach((cc, idx) => {
          links.push({
            fromX: x + 98,
            fromY: y,
            toX: cc.x - 98,
            toY: cc.y,
            branchIndex: depth === 0 ? idx : branchIdx,
          });
        });
      }

      positioned.push({
        node,
        x,
        y,
        depth,
        branchIndex: branchIdx,
        hasChildren: children.length > 0,
        collapsed: isCollapsed,
      });

      return { x, y };
    }

    layout(root, 0, 0);

    const maxX = Math.max(...positioned.map((n) => n.x)) + 210;
    const maxY = Math.max(...positioned.map((n) => n.y)) + 90;

    return {
      nodes: positioned,
      edges: links,
      width: Math.max(920, maxX),
      height: Math.max(450, maxY),
    };
  }, [root, collapsedIds]);

  const handleDownloadSvg = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgRef.current);
    const blob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(data.title || "mindmap").replace(/[^a-z0-9-_]+/gi, "_")}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!root) {
    return (
      <div className="p-10 text-center text-sm text-slate-500">
        No mind map structure found.
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full gap-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-slate-500">
          Drag canvas to pan · Click any node to read summary · Click + / − to
          fold branches
        </span>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() =>
              setZoom((z) => Math.max(0.45, Number((z - 0.12).toFixed(2))))
            }
            className="cursor-pointer p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            title="Zoom out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="px-2 text-slate-600 font-mono text-[11px]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() =>
              setZoom((z) => Math.min(1.8, Number((z + 0.12).toFixed(2))))
            }
            className="cursor-pointer p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            title="Zoom in"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => {
              setZoom(0.95);
              setPan({ x: 30, y: 20 });
            }}
            className="cursor-pointer p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            title="Reset view"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={handleDownloadSvg}
            className="cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50 transition"
          >
            <Download className="h-3.5 w-3.5" /> Export SVG
          </button>
        </div>
      </div>

      {/* Whiteboard Canvas */}
      <div
        className="relative flex-1 min-h-[380px] rounded-2xl border border-slate-200 dot-grid-light overflow-hidden cursor-grab active:cursor-grabbing"
        onMouseDown={(e) => {
          setDragging(true);
          dragStart.current = {
            x: e.clientX,
            y: e.clientY,
            panX: pan.x,
            panY: pan.y,
          };
        }}
        onMouseMove={(e) => {
          if (!dragging) return;
          setPan({
            x: dragStart.current.panX + (e.clientX - dragStart.current.x),
            y: dragStart.current.panY + (e.clientY - dragStart.current.y),
          });
        }}
        onMouseUp={() => setDragging(false)}
        onMouseLeave={() => setDragging(false)}
      >
        <svg
          ref={svgRef}
          width="100%"
          height="100%"
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-full"
        >
          <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
            {edges.map((edge, idx) => {
              const color =
                BRANCH_STYLES[edge.branchIndex % BRANCH_STYLES.length].stroke;
              const midX = (edge.fromX + edge.toX) / 2;
              const pathD = `M ${edge.fromX} ${edge.fromY} C ${midX} ${edge.fromY}, ${midX} ${edge.toY}, ${edge.toX} ${edge.toY}`;
              return (
                <path
                  key={idx}
                  d={pathD}
                  fill="none"
                  stroke={color}
                  strokeOpacity={0.45}
                  strokeWidth={2}
                />
              );
            })}

            {nodes.map((n) => {
              const isRoot = n.depth === 0;
              const palette =
                BRANCH_STYLES[n.branchIndex % BRANCH_STYLES.length];
              const isSelected = selectedNode?.id === n.node.id;
              const boxW = isRoot ? 204 : 196;
              const boxH = isRoot ? 54 : 46;
              const label =
                n.node.label.length > 26
                  ? n.node.label.slice(0, 24) + "…"
                  : n.node.label;

              return (
                <g
                  key={n.node.id}
                  transform={`translate(${n.x - boxW / 2}, ${n.y - boxH / 2})`}
                  className="cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedNode(n.node);
                  }}
                >
                  <rect
                    width={boxW}
                    height={boxH}
                    rx={12}
                    fill={isRoot ? "#1e293b" : palette.fill}
                    stroke={
                      isSelected
                        ? "#2563eb"
                        : isRoot
                          ? "#0f172a"
                          : palette.border
                    }
                    strokeWidth={isSelected ? 2.5 : 1.5}
                  />
                  <text
                    x={boxW / 2}
                    y={boxH / 2 + 4}
                    textAnchor="middle"
                    fill={isRoot ? "#ffffff" : palette.text}
                    fontSize={isRoot ? 13 : 12}
                    fontWeight={600}
                  >
                    {label}
                  </text>

                  {n.hasChildren && !isRoot && (
                    <g
                      transform={`translate(${boxW - 2}, ${boxH / 2})`}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleCollapse(n.node.id);
                      }}
                    >
                      <circle
                        r={10}
                        fill="#ffffff"
                        stroke={palette.border}
                        strokeWidth={1.5}
                      />
                      <text
                        y={3.5}
                        textAnchor="middle"
                        fill={palette.text}
                        fontSize={12}
                        fontWeight={700}
                      >
                        {n.collapsed ? "+" : "−"}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* Node Detail Bar */}
      {selectedNode && (
        <motion.div
          key={selectedNode.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="sheet-card rounded-xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-sm font-semibold text-slate-900">
                {selectedNode.label}
              </span>
              {selectedNode.sourceTitle && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                  <BookOpen className="h-3 w-3" /> {selectedNode.sourceTitle}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {selectedNode.summary ||
                "Ask the study tutor to explain this concept with examples from your notes."}
            </p>
          </div>

          {onAskAboutTopic && (
            <button
              onClick={() =>
                onAskAboutTopic(
                  `Explain "${selectedNode.label}" in detail with examples from my sources.`
                )
              }
              className="cursor-pointer shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition shadow-sm"
            >
              Ask tutor <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </motion.div>
      )}
    </div>
  );
}
