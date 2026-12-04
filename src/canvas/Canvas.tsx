import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ConnectionMode,
  ReactFlow,
  SelectionMode,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
  type OnConnectEnd,
  type OnEdgesChange,
  type OnNodesChange,
} from '@xyflow/react';
import '@xyflow/react/base.css';
import { GRID, narrow, useStudio } from '../model/store';
import { canConnect, isFixed } from '../model/validate';
import { isBay } from '../model/patchbay';
import type { Device } from '../model/types';
import { DeviceNode } from './DeviceNode';
import { PatchBayNode } from './PatchBayNode';
import { CableEdge, CableInHand } from './CableEdge';

const nodeTypes = { device: DeviceNode, bay: PatchBayNode };
const edgeTypes = { cable: CableEdge };
// A finger pans the canvas; a mouse draws a selection box and pans with the middle or right button.
const touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
const typeOf = (d: Device) => (isBay(d) ? 'bay' : 'device');

export function Canvas() {
  const devices = useStudio((s) => s.devices);
  const cables = useStudio((s) => s.cables);
  const layers = useStudio((s) => s.layers);
  const tracing = useStudio((s) => !!s.trace);
  const flyTo = useStudio((s) => s.flyTo);
  const loaded = useStudio((s) => s.loaded);
  const card = useStudio((s) => s.card);
  const flow = useReactFlow();

  // React Flow owns what only it knows (a block's measured size, what is selected, where a drag is right now);
  // the store owns the studio. Positions are written back when a drag ends.
  const [nodes, setNodes] = useState<Node[]>([]);
  const [selectedEdges, setSelectedEdges] = useState<Set<string>>(new Set());
  const [free, setFree] = useState(false);

  useEffect(() => {
    setNodes((prev) => {
      const old = new Map(prev.map((n) => [n.id, n]));
      return devices.map((d) => {
        const n = old.get(d.id);
        const type = typeOf(d);
        if (n && n.type === type && n.position.x === d.x && n.position.y === d.y) return n;
        return { ...(n ?? {}), id: d.id, type, position: { x: d.x, y: d.y }, data: {} };
      });
    });
  }, [devices]);

  const edges = useMemo<Edge[]>(
    () =>
      cables
        .filter((c) => layers[c.kind] && (layers.fixed || !isFixed(c)))
        .map((c) => ({
          id: c.id,
          type: 'cable',
          source: c.from.device,
          sourceHandle: c.from.port,
          target: c.to.device,
          targetHandle: c.to.port,
          selected: selectedEdges.has(c.id),
          // Patch cables lie over fixed wiring.
          zIndex: isFixed(c) ? 0 : 1,
        })),
    [cables, layers, selectedEdges],
  );

  const onNodesChange = useCallback<OnNodesChange>((changes) => setNodes((ns) => changes.applyTo(ns)), []);
  const onEdgesChange = useCallback<OnEdgesChange>((changes) => {
    const picks = changes.getByType('select');
    if (!picks.length) return;
    setSelectedEdges((prev) => {
      const next = new Set(prev);
      for (const p of picks) p.selected ? next.add(p.id) : next.delete(p.id);
      return next;
    });
  }, []);

  const onConnect = useCallback((c: Connection) => {
    if (!c.sourceHandle || !c.targetHandle) return;
    useStudio.getState().connect({ device: c.source, port: c.sourceHandle }, { device: c.target, port: c.targetHandle });
  }, []);
  const isValidConnection = useCallback((c: Connection | Edge) => {
    if (!c.sourceHandle || !c.targetHandle) return false;
    return canConnect(useStudio.getState(), { device: c.source, port: c.sourceHandle }, { device: c.target, port: c.targetHandle }).ok;
  }, []);

  // A drop on a jack that will not take the cable says why.
  const onConnectEnd = useCallback<OnConnectEnd>((_e, state) => {
    if (state.isValid || !state.fromHandle?.id || !state.toHandle?.id || !state.fromNode || !state.toNode) return;
    const s = useStudio.getState();
    const verdict = canConnect(s, { device: state.fromNode.id, port: state.fromHandle.id }, { device: state.toNode.id, port: state.toHandle.id });
    if (!verdict.ok) s.say(verdict.why);
  }, []);

  const onNodeDragStop = useCallback((_e: unknown, _node: Node, dragged: Node[]) => {
    useStudio.getState().moveDevices(dragged.map((n) => ({ id: n.id, x: n.position.x, y: n.position.y })));
  }, []);

  const onDelete = useCallback(({ nodes, edges }: { nodes: Node[]; edges: Edge[] }) => {
    const s = useStudio.getState();
    // Removing a device takes its cables with it, in one step.
    if (nodes.length) s.removeDevices(nodes.map((n) => n.id));
    else s.removeCables(edges.map((e) => e.id));
  }, []);

  const onSelectionChange = useCallback(({ nodes, edges }: { nodes: Node[]; edges: Edge[] }) => {
    const s = useStudio.getState();
    if (nodes.length === 1 && edges.length === 0) s.select({ type: 'device', id: nodes[0].id });
    else if (edges.length === 1 && nodes.length === 0) s.select({ type: 'cable', id: edges[0].id });
    else s.select(null);
  }, []);

  // Asked for from the panel: select the block and bring it to the middle of what the panel leaves.
  useEffect(() => {
    if (!flyTo) return;
    const run = () => {
      const n = flow.getInternalNode(flyTo);
      const d = useStudio.getState().devices.find((x) => x.id === flyTo);
      if (!d) return useStudio.getState().fly(null);
      setSelectedEdges(new Set());
      setNodes((ns) => ns.map((x) => (x.selected === (x.id === flyTo) ? x : { ...x, selected: x.id === flyTo })));
      const w = n?.measured?.width ?? 240;
      const h = n?.measured?.height ?? 160;
      const zoom = Math.max(flow.getZoom(), 0.6);
      const { right, bottom } = sheetInset();
      flow.setCenter(d.x + w / 2 + right / 2 / zoom, d.y + h / 2 + bottom / 2 / zoom, { zoom, duration: 320 });
      useStudio.getState().fly(null);
    };
    // A block just added has not been measured yet.
    const t = setTimeout(run, 30);
    return () => clearTimeout(t);
  }, [flyTo, flow]);

  // Alt places freely, off the grid.
  useEffect(() => {
    const on = (e: KeyboardEvent) => setFree(e.altKey);
    const off = () => setFree(false);
    window.addEventListener('keydown', on);
    window.addEventListener('keyup', on);
    window.addEventListener('blur', off);
    return () => {
      window.removeEventListener('keydown', on);
      window.removeEventListener('keyup', on);
      window.removeEventListener('blur', off);
    };
  }, []);

  // Once, when the studio arrives: show all of it.
  const [fitted, setFitted] = useState(false);
  useEffect(() => {
    if (!loaded || fitted || nodes.length !== devices.length) return;
    setFitted(true);
    if (devices.length) setTimeout(() => fitStudio(flow), 60);
  }, [loaded, fitted, nodes.length, devices.length, flow]);

  return (
    <div
      className={`canvas ${tracing ? 'tracing' : ''} ${card.caps ? '' : 'as-typed'}`}
      style={{ '--card-name': `${card.name}px`, '--card-text': `${card.text}px`, '--card-w': `${card.width}px`, '--card-r': `${card.radius}px`, '--card-row': `${card.row}px`, '--card-jack': `${card.jack}px` } as React.CSSProperties}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        isValidConnection={isValidConnection}
        onConnectEnd={onConnectEnd}
        onNodeDragStop={onNodeDragStop}
        onDelete={onDelete}
        onSelectionChange={onSelectionChange}
        connectionMode={ConnectionMode.Loose}
        connectionLineComponent={CableInHand}
        connectionRadius={touch ? 30 : 18}
        snapToGrid={!free}
        snapGrid={[GRID, GRID]}
        selectionOnDrag={!touch}
        selectionMode={SelectionMode.Partial}
        panOnDrag={touch ? true : [1, 2]}
        panOnScroll
        zoomOnDoubleClick={false}
        minZoom={0.15}
        maxZoom={2.5}
        deleteKeyCode={['Backspace', 'Delete']}
        multiSelectionKeyCode={['Shift', 'Meta', 'Control']}
        elevateNodesOnSelect={false}
        proOptions={{ hideAttribution: true }}
      />
    </div>
  );
}

/** Fit everything into what the panel leaves of the window. */
export function fitStudio(flow: ReturnType<typeof useReactFlow>) {
  const { right, bottom } = sheetInset();
  flow.fitView({ duration: 320, maxZoom: 1, padding: { top: '70px', left: '24px', bottom: `${bottom + 30}px`, right: `${right + 24}px` } });
}

/** How much of the window the panel covers: its right edge on a wide screen, its bottom on a phone. */
export function sheetInset(): { right: number; bottom: number } {
  const el = document.querySelector('.sheet');
  if (!el) return { right: 0, bottom: 0 };
  const r = el.getBoundingClientRect();
  return narrow() ? { right: 0, bottom: window.innerHeight - r.top } : { right: window.innerWidth - r.left, bottom: 0 };
}
