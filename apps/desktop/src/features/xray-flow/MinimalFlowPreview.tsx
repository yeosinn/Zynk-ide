import { useEffect, useMemo } from 'react';
import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
  useEdgesState,
  useNodesState,
  addEdge,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { GitBranch, PlayCircle, Sparkles } from 'lucide-react';
import { useZynkStore } from '../../core/store';

interface ZynkFlowData extends Record<string, unknown> {
  label: string;
  kind: 'input' | 'branch' | 'action';
}

function ZynkFlowNode({ data }: NodeProps<Node<ZynkFlowData>>) {
  const isBranch = data.kind === 'branch';
  return (
    <div
      className="flex min-w-[205px] items-center gap-2 rounded-md border px-2.5 py-2 text-[11px]"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        borderColor: isBranch ? 'rgba(99, 102, 241, 0.5)' : 'var(--border-hairline)',
        color: 'var(--text-primary)',
      }}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!h-1.5 !w-1.5 !border-0 !bg-indigo-400"
      />
      {isBranch ? (
        <GitBranch className="h-3.5 w-3.5 shrink-0 text-indigo-400" strokeWidth={1.6} />
      ) : (
        <PlayCircle className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={1.6} />
      )}
      <span className="font-mono leading-snug">{data.label}</span>
      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-1.5 !w-1.5 !border-0 !bg-indigo-400"
      />
    </div>
  );
}

const nodeTypes = { zynkNode: ZynkFlowNode };

export function MinimalFlowPreview() {
  const mission = useZynkStore((s) => s.getActiveMission());
  const theme = useZynkStore((s) => s.getActiveTheme());
  const applyGeneratedFlowCode = useZynkStore((s) => s.applyGeneratedFlowCode);

  const initialNodes: Node<ZynkFlowData>[] = useMemo(
    () =>
      mission.flowNodes.map((n) => ({
        id: n.id,
        type: 'zynkNode',
        position: { x: n.x, y: n.y },
        data: { label: n.label, kind: n.kind },
      })),
    [mission]
  );

  const initialEdges: Edge[] = useMemo(
    () =>
      mission.flowEdges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        animated: true,
        style: { stroke: '#6366f1', strokeWidth: 1.4 },
      })),
    [mission]
  );

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  useEffect(() => {
    setNodes(initialNodes);
    setEdges(initialEdges);
  }, [initialNodes, initialEdges, setNodes, setEdges]);

  const onConnect = (params: Connection) => {
    setEdges((eds) =>
      addEdge({ ...params, animated: true, style: { stroke: '#6366f1', strokeWidth: 1.4 } }, eds)
    );
  };

  return (
    <div className="flex h-full flex-col">
      <div
        className="flex items-center justify-between border-b px-3 py-2"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <span className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Flujo Rayos X
        </span>
        {mission.generatedFlowCode && (
          <button
            onClick={applyGeneratedFlowCode}
            className="flex items-center gap-1 rounded border border-indigo-500/35 bg-indigo-500/10 px-2 py-0.5 text-[10.5px] text-indigo-400 transition hover:bg-indigo-500/20"
          >
            <Sparkles className="h-3 w-3" />
            Generar código
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          nodeTypes={nodeTypes}
          fitView
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={18} size={1} color={theme.isDark ? '#1f2330' : '#e5e7eb'} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
    </div>
  );
}
