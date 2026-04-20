"use client";

import { useCallback, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useWorkspaceStore } from "@/lib/pipeline-workspace/workspace-store";
import { CanvasNodeComponent } from "./canvas-node";
import type { NodeType } from "@/lib/pipeline-workspace/types";

export function PipelineCanvas() {
  const {
    nodes, connections, canvasOffset, canvasZoom,
    panCanvas, zoomCanvas, resetView,
    deselectAll, addNode,
    showMinimap, setShowMinimap,
    connectingFrom, endConnecting,
  } = useWorkspaceStore();

  const canvasRef = useRef<HTMLDivElement>(null);
  const panRef = useRef<{ startX: number; startY: number } | null>(null);
  const [dragOverCanvas, setDragOverCanvas] = useState(false);
  const [mousePos, setMousePos] = useState<{ x: number; y: number } | null>(null);

  // Pan handling
  const handleCanvasMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.target !== canvasRef.current && !(e.target as HTMLElement).classList.contains("canvas-inner")) return;
    deselectAll();
    panRef.current = { startX: e.clientX, startY: e.clientY };

    const handleMove = (ev: MouseEvent) => {
      if (!panRef.current) return;
      const dx = ev.clientX - panRef.current.startX;
      const dy = ev.clientY - panRef.current.startY;
      panRef.current = { startX: ev.clientX, startY: ev.clientY };
      panCanvas(dx, dy);
    };

    const handleUp = () => {
      panRef.current = null;
      if (connectingFrom) endConnecting();
      setMousePos(null);
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
    };

    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);
  }, [deselectAll, panCanvas, connectingFrom, endConnecting]);

  // Zoom handling
  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.05 : 0.05;
    zoomCanvas(delta);
  }, [zoomCanvas]);

  // Toolbar drag-to-canvas
  const handleToolbarDragStart = useCallback((e: React.DragEvent, type: NodeType, defaultLabel: string) => {
    e.dataTransfer.setData("node-type", type);
    e.dataTransfer.setData("node-label", defaultLabel);
    e.dataTransfer.effectAllowed = "copy";
  }, []);

  const handleCanvasDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOverCanvas(false);
    const type = e.dataTransfer.getData("node-type") as NodeType;
    const label = e.dataTransfer.getData("node-label");
    if (!type) return;

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const x = (e.clientX - rect.left - canvasOffset.x) / canvasZoom;
    const y = (e.clientY - rect.top - canvasOffset.y) / canvasZoom;

    addNode(type, { x: Math.max(0, x), y: Math.max(0, y) }, label);
  }, [addNode, canvasOffset, canvasZoom]);

  // Build node lookup for edge drawing
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  // Track mouse position for connection preview line
  const handleCanvasMouseMove = useCallback((e: React.MouseEvent) => {
    if (!connectingFrom) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    setMousePos({
      x: (e.clientX - rect.left - canvasOffset.x) / canvasZoom,
      y: (e.clientY - rect.top - canvasOffset.y) / canvasZoom,
    });
  }, [connectingFrom, canvasOffset, canvasZoom]);

  // Compute the connecting preview line
  let connectPreview: { x1: number; y1: number; x2: number; y2: number } | null = null;
  if (connectingFrom && mousePos) {
    const srcNode = nodeMap.get(connectingFrom.nodeId);
    if (srcNode) {
      if (connectingFrom.side === "right") {
        connectPreview = {
          x1: srcNode.position.x + srcNode.width,
          y1: srcNode.position.y + srcNode.height / 2,
          x2: mousePos.x,
          y2: mousePos.y,
        };
      } else {
        connectPreview = {
          x1: srcNode.position.x,
          y1: srcNode.position.y + srcNode.height / 2,
          x2: mousePos.x,
          y2: mousePos.y,
        };
      }
    }
  }

  // Minimap bounds — center nodes with margin
  const allX = nodes.map((n) => n.position.x);
  const allY = nodes.map((n) => n.position.y);
  const nodeMinX = nodes.length > 0 ? Math.min(...allX) : 0;
  const nodeMaxX = nodes.length > 0 ? Math.max(...allX.map((x) => x + 220)) : 800;
  const nodeMinY = nodes.length > 0 ? Math.min(...allY) : 0;
  const nodeMaxY = nodes.length > 0 ? Math.max(...allY.map((y) => y + 60)) : 400;
  const nodeW = nodeMaxX - nodeMinX;
  const nodeH = nodeMaxY - nodeMinY;
  // World = 4x the node extent so viewport rect is proportionally small
  const margin = Math.max(nodeW, nodeH, 600);
  const minX = nodeMinX - margin;
  const maxX = nodeMaxX + margin;
  const minY = nodeMinY - margin * 0.6;
  const maxY = nodeMaxY + margin * 0.6;

  return (
    <div className="flex-1 flex flex-col overflow-hidden relative">
      {/* Canvas controls (bottom-left) */}
      <div className="absolute bottom-3 left-3 z-30 flex gap-1 bg-surface-container-lowest/90 border border-outline-variant shadow-brutalist backdrop-blur-sm">
        <button type="button" onClick={() => zoomCanvas(0.1)} className="p-1.5 hover:bg-surface-container-high transition-colors" aria-label="Zoom in">
          <Icon name="add" size={16} />
        </button>
        <button type="button" onClick={resetView} className="px-2 py-1.5 font-label text-[length:var(--text-label-sm)] text-on-surface-variant hover:text-on-surface transition-colors">
          {Math.round(canvasZoom * 100)}%
        </button>
        <button type="button" onClick={() => zoomCanvas(-0.1)} className="p-1.5 hover:bg-surface-container-high transition-colors" aria-label="Zoom out">
          <Icon name="remove" size={16} />
        </button>
        <div className="w-px bg-outline-variant" />
        <button type="button" onClick={() => setShowMinimap(!showMinimap)} className={`p-1.5 transition-colors ${showMinimap ? "text-primary" : "text-on-surface-variant hover:text-on-surface"}`} aria-label="Toggle minimap">
          <Icon name="map" size={16} />
        </button>
      </div>

      {/* Minimap */}
      {showMinimap && (() => {
        const padding = 40;
        const worldW = maxX - minX + padding * 2;
        const worldH = maxY - minY + padding * 2;
        const vbX = minX - padding;
        const vbY = minY - padding;

        // Use fixed fallback dimensions to avoid flicker on first render
        const cw = canvasRef.current?.clientWidth ?? 1200;
        const ch = canvasRef.current?.clientHeight ?? 600;
        const vpW = cw / canvasZoom;
        const vpH = ch / canvasZoom;
        const vpX = -canvasOffset.x / canvasZoom;
        const vpY = -canvasOffset.y / canvasZoom;

        const mapW = 192;
        const mapH = 128;
        const scaleX = mapW / worldW;
        const scaleY = mapH / worldH;
        const mapScale = Math.min(scaleX, scaleY);

        // Convert minimap pixel coords to world coords
        const minimapToWorld = (clientX: number, clientY: number, svgEl: SVGSVGElement) => {
          const rect = svgEl.getBoundingClientRect();
          const wx = (clientX - rect.left) / mapScale + vbX;
          const wy = (clientY - rect.top) / mapScale + vbY;
          return { wx, wy };
        };

        const handleMinimapMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
          e.preventDefault();
          e.stopPropagation();
          const svgEl = e.currentTarget;
          const { wx, wy } = minimapToWorld(e.clientX, e.clientY, svgEl);

          // Center viewport on click point
          const setOffset = (worldX: number, worldY: number) => {
            useWorkspaceStore.setState({
              canvasOffset: {
                x: -(worldX - vpW / 2) * canvasZoom,
                y: -(worldY - vpH / 2) * canvasZoom,
              },
            });
          };
          setOffset(wx, wy);

          // Enable drag
          const handleMove = (ev: MouseEvent) => {
            const { wx: mwx, wy: mwy } = minimapToWorld(ev.clientX, ev.clientY, svgEl);
            setOffset(mwx, mwy);
          };
          const handleUp = () => {
            window.removeEventListener("mousemove", handleMove);
            window.removeEventListener("mouseup", handleUp);
          };
          window.addEventListener("mousemove", handleMove);
          window.addEventListener("mouseup", handleUp);
        };

        return (
          <div className="absolute bottom-3 right-3 z-30 w-48 h-32 bg-surface-container-lowest/90 border border-outline-variant shadow-brutalist backdrop-blur-sm overflow-hidden">
            <svg
              width={mapW}
              height={mapH}
              viewBox={`${vbX} ${vbY} ${worldW} ${worldH}`}
              preserveAspectRatio="xMidYMid meet"
              className="cursor-pointer"
              onMouseDown={handleMinimapMouseDown}
            >
              {/* Connections */}
              {connections.map((conn) => {
                const src = nodeMap.get(conn.sourceNodeId);
                const tgt = nodeMap.get(conn.targetNodeId);
                if (!src || !tgt) return null;
                return (
                  <line
                    key={conn.id}
                    x1={src.position.x + src.width}
                    y1={src.position.y + src.height / 2}
                    x2={tgt.position.x}
                    y2={tgt.position.y + tgt.height / 2}
                    stroke="var(--color-outline-variant)"
                    strokeWidth={4}
                  />
                );
              })}
              {/* Nodes */}
              {nodes.map((n) => (
                <rect
                  key={n.id}
                  x={n.position.x}
                  y={n.position.y}
                  width={n.width}
                  height={n.height}
                  fill={n.selected ? "var(--color-primary)" : "var(--color-surface-container-high)"}
                  stroke="var(--color-outline-variant)"
                  strokeWidth={3}
                />
              ))}
              {/* Viewport indicator */}
              <rect
                x={vpX}
                y={vpY}
                width={vpW}
                height={vpH}
                fill="var(--color-primary)"
                fillOpacity="0.06"
                stroke="var(--color-primary)"
                strokeWidth={Math.max(worldW, worldH) * 0.003}
                strokeOpacity="0.7"
                rx={Math.max(worldW, worldH) * 0.003}
              />
            </svg>
          </div>
        );
      })()}

      {/* Main canvas area */}
      <div
        ref={canvasRef}
        className={`flex-1 canvas-dot-grid overflow-hidden cursor-grab active:cursor-grabbing ${dragOverCanvas ? "ring-2 ring-primary ring-inset" : ""}`}
        onMouseDown={handleCanvasMouseDown}
        onMouseMove={handleCanvasMouseMove}
        onWheel={handleWheel}
        onDragOver={(e) => { e.preventDefault(); setDragOverCanvas(true); }}
        onDragLeave={() => setDragOverCanvas(false)}
        onDrop={handleCanvasDrop}
        role="application"
        aria-label="Pipeline canvas"
      >
        <div
          className="canvas-inner relative"
          style={{
            transform: `translate(${canvasOffset.x}px, ${canvasOffset.y}px) scale(${canvasZoom})`,
            transformOrigin: "0 0",
            minWidth: 3000,
            minHeight: 2000,
          }}
        >
          {/* SVG connections */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
            <defs>
              <marker id="ws-arrow" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
                <polygon points="0 0, 8 3, 0 6" fill="var(--color-outline-variant)" />
              </marker>
              <marker id="ws-arrow-active" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
                <polygon points="0 0, 8 3, 0 6" fill="var(--color-primary)" />
              </marker>
            </defs>
            {connections.map((conn) => {
              const src = nodeMap.get(conn.sourceNodeId);
              const tgt = nodeMap.get(conn.targetNodeId);
              if (!src || !tgt) return null;

              const x1 = src.position.x + src.width;
              const y1 = src.position.y + src.height / 2;
              const x2 = tgt.position.x;
              const y2 = tgt.position.y + tgt.height / 2;
              const midX = (x1 + x2) / 2;

              const isHighlighted = src.selected || tgt.selected;

              return (
                <g key={conn.id}>
                  {/* Wider invisible hit area */}
                  <path
                    d={`M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`}
                    fill="none"
                    stroke="transparent"
                    strokeWidth="12"
                    className="pointer-events-auto cursor-pointer"
                    onClick={() => useWorkspaceStore.getState().removeConnection(conn.id)}
                  />
                  <path
                    d={`M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`}
                    fill="none"
                    stroke={isHighlighted ? "var(--color-primary)" : "var(--color-outline-variant)"}
                    strokeWidth={isHighlighted ? "2.5" : "2"}
                    markerEnd={isHighlighted ? "url(#ws-arrow-active)" : "url(#ws-arrow)"}
                    className="transition-colors"
                  />
                </g>
              );
            })}

            {/* Connection preview line while dragging */}
            {connectPreview && (
              <path
                d={`M ${connectPreview.x1} ${connectPreview.y1} C ${(connectPreview.x1 + connectPreview.x2) / 2} ${connectPreview.y1}, ${(connectPreview.x1 + connectPreview.x2) / 2} ${connectPreview.y2}, ${connectPreview.x2} ${connectPreview.y2}`}
                fill="none"
                stroke="var(--color-primary)"
                strokeWidth="2"
                strokeDasharray="6 3"
                markerEnd="url(#ws-arrow-active)"
                className="pointer-events-none"
              />
            )}
          </svg>

          {/* Nodes */}
          {nodes.map((node) => (
            <CanvasNodeComponent key={node.id} node={node} zoom={canvasZoom} />
          ))}
        </div>
      </div>
    </div>
  );
}
