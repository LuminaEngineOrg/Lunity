import type { SceneNodeData } from './types';

export interface NavMeshGrid {
  boundsSize: number;
  cellSize: number;
  cols: number;
  walkable: boolean[]; // cols * cols
  agentRadius: number;
  stepHeight: number;
  walkableCount: number;
  blockedCount: number;
}

export function bakeNavMeshFromScene(
  nodes: SceneNodeData[],
  boundsSize = 24,
  cellSize = 1.0,
  agentRadius = 0.45,
  stepHeight = 0.4
): NavMeshGrid {
  const cols = Math.max(4, Math.floor(boundsSize / Math.max(0.25, cellSize)));
  const walkable = new Array<boolean>(cols * cols).fill(true);
  const half = boundsSize / 2;

  const obstacles = nodes.filter(
    (n) =>
      n.active &&
      n.tag !== 'Ground' &&
      !n.camera &&
      !n.light &&
      (n.primitive !== null || n.components.some((c) => c.type === 'NavMeshObstacle')) &&
      n.transform.position[1] < 3.0 &&
      n.transform.position[1] > -0.5
  );

  for (let gz = 0; gz < cols; gz++) {
    for (let gx = 0; gx < cols; gx++) {
      const wx = -half + (gx + 0.5) * cellSize;
      const wz = -half + (gz + 0.5) * cellSize;
      for (const obs of obstacles) {
        const hx = Math.abs(obs.transform.scale[0]) * 0.5 + agentRadius;
        const hz = Math.abs(obs.transform.scale[2]) * 0.5 + agentRadius;
        if (
          Math.abs(wx - obs.transform.position[0]) <= hx &&
          Math.abs(wz - obs.transform.position[2]) <= hz
        ) {
          walkable[gz * cols + gx] = false;
          break;
        }
      }
    }
  }

  let walkableCount = 0;
  let blockedCount = 0;
  for (const w of walkable) {
    if (w) walkableCount += 1;
    else blockedCount += 1;
  }

  return {
    boundsSize,
    cellSize,
    cols,
    walkable,
    agentRadius,
    stepHeight,
    walkableCount,
    blockedCount,
  };
}

export function findNavMeshPath(
  mesh: NavMeshGrid,
  startXZ: [number, number],
  goalXZ: [number, number]
): Array<[number, number]> {
  const half = mesh.boundsSize / 2;
  const toCell = (v: number) =>
    Math.max(0, Math.min(mesh.cols - 1, Math.floor((v + half) / mesh.cellSize)));
  const toWorld = (c: number) => -half + (c + 0.5) * mesh.cellSize;

  const sx = toCell(startXZ[0]);
  const sz = toCell(startXZ[1]);
  const gx = toCell(goalXZ[0]);
  const gz = toCell(goalXZ[1]);

  const key = (x: number, z: number) => z * mesh.cols + x;
  const startKey = key(sx, sz);
  const goalKey = key(gx, gz);
  if (!mesh.walkable[goalKey]) return [];

  const open = new Set<number>([startKey]);
  const cameFrom = new Map<number, number>();
  const gScore = new Map<number, number>([[startKey, 0]]);
  const fScore = new Map<number, number>([[startKey, Math.hypot(gx - sx, gz - sz)]]);

  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.414],
    [-1, 1, 1.414],
    [1, -1, 1.414],
    [-1, -1, 1.414],
  ];

  while (open.size > 0) {
    let current = -1;
    let bestF = Infinity;
    for (const candidate of open) {
      const f = fScore.get(candidate) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        current = candidate;
      }
    }
    if (current === goalKey) {
      const path: Array<[number, number]> = [];
      let cur: number | undefined = current;
      while (cur !== undefined) {
        const cx = cur % mesh.cols;
        const cz = Math.floor(cur / mesh.cols);
        path.unshift([Math.round(toWorld(cx) * 100) / 100, Math.round(toWorld(cz) * 100) / 100]);
        cur = cameFrom.get(cur);
      }
      return path;
    }

    open.delete(current);
    const cx = current % mesh.cols;
    const cz = Math.floor(current / mesh.cols);

    for (const [dx, dz, cost] of dirs) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= mesh.cols || nz >= mesh.cols) continue;
      const nk = key(nx, nz);
      if (!mesh.walkable[nk]) continue;
      const tentativeG = (gScore.get(current) ?? Infinity) + cost;
      if (tentativeG < (gScore.get(nk) ?? Infinity)) {
        cameFrom.set(nk, current);
        gScore.set(nk, tentativeG);
        fScore.set(nk, tentativeG + Math.hypot(gx - nx, gz - nz));
        open.add(nk);
      }
    }
  }

  return [];
}

// --- Visual Scripting Event Graph ---

export type VisualNodeKind =
  | 'event-start'
  | 'event-update'
  | 'event-trigger'
  | 'action-rotate'
  | 'action-emit'
  | 'action-log';

export interface VisualGraphNode {
  id: string;
  kind: VisualNodeKind;
  title: string;
  x: number;
  y: number;
  params: Record<string, string | number>;
}

export interface VisualGraphEdge {
  id: string;
  fromNodeId: string;
  toNodeId: string;
}

export interface VisualGraphDoc {
  name: string;
  nodes: VisualGraphNode[];
  edges: VisualGraphEdge[];
}

export function createDefaultVisualGraph(): VisualGraphDoc {
  return {
    name: 'PatrolEventGraph',
    nodes: [
      { id: 'vn-1', kind: 'event-start', title: 'OnStart', x: 30, y: 40, params: {} },
      {
        id: 'vn-2',
        kind: 'action-emit',
        title: 'EventBus.emit',
        x: 220,
        y: 40,
        params: { eventName: 'ai:patrolStarted' },
      },
      { id: 'vn-3', kind: 'event-update', title: 'OnUpdate(dt)', x: 30, y: 145, params: {} },
      {
        id: 'vn-4',
        kind: 'action-rotate',
        title: 'Rotate Y',
        x: 220,
        y: 145,
        params: { speed: 1.5 },
      },
    ],
    edges: [
      { id: 've-1', fromNodeId: 'vn-1', toNodeId: 'vn-2' },
      { id: 've-2', fromNodeId: 'vn-3', toNodeId: 'vn-4' },
    ],
  };
}

export function compileVisualGraphToTs(graph: VisualGraphDoc): string {
  const className = graph.name.replace(/[^a-zA-Z0-9_]/g, '') || 'VisualScriptComponent';
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));

  const collectChain = (startKind: VisualNodeKind): VisualGraphNode[] => {
    const starts = graph.nodes.filter((n) => n.kind === startKind);
    const actions: VisualGraphNode[] = [];
    for (const st of starts) {
      const queue = graph.edges.filter((e) => e.fromNodeId === st.id).map((e) => e.toNodeId);
      const seen = new Set<string>();
      while (queue.length > 0) {
        const nid = queue.shift()!;
        if (seen.has(nid)) continue;
        seen.add(nid);
        const node = nodeById.get(nid);
        if (node) {
          actions.push(node);
          for (const nextEdge of graph.edges.filter((e) => e.fromNodeId === nid)) {
            queue.push(nextEdge.toNodeId);
          }
        }
      }
    }
    return actions;
  };

  const renderStmt = (n: VisualGraphNode): string => {
    if (n.kind === 'action-emit') {
      const ev = String(n.params.eventName ?? 'visual:signal');
      return `    this.gameObject?.emit('${ev}');`;
    }
    if (n.kind === 'action-rotate') {
      const spd = Number(n.params.speed ?? 1.2);
      return `    if (this.gameObject) this.gameObject.transform.rotation.y += ${spd} * dt;`;
    }
    if (n.kind === 'action-log') {
      const msg = String(n.params.message ?? 'Visual node fired');
      return `    console.log('${msg.replace(/'/g, "\\'")}');`;
    }
    return '';
  };

  const startLines = collectChain('event-start').map(renderStmt).filter(Boolean).join('\n');
  const updateLines = collectChain('event-update').map(renderStmt).filter(Boolean).join('\n');

  return `import { Component } from '@lumina-engine/core';

// Auto-generated by Lunity Visual Scripting Event Graph (${graph.name})
export class ${className} extends Component {
  static properties = {
    activeGraph: { type: 'boolean', default: true }
  };

  activeGraph: boolean = true;

  onStart(): void {
${startLines || '    // Connected OnStart nodes execute here'}
  }

  onUpdate(dt: number): void {
    if (!this.activeGraph) return;
${updateLines || '    void dt;'}
  }
}
`;
}
