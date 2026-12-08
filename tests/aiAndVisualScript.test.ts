import { describe, expect, it } from 'vitest';
import {
  bakeNavMeshFromScene,
  compileVisualGraphToTs,
  createDefaultVisualGraph,
  findNavMeshPath,
} from '../src/core/navMeshAndVisualScript';
import { buildTemplateScene } from '../src/core/projectFs';
import { compileUserScript } from '../src/core/scriptRuntime';

describe('navMeshAndVisualScript', () => {
  it('bakes NavMesh blocking obstacle cells and finds an A* detour path', () => {
    const doc = buildTemplateScene('first-person', 'NavTest');
    const nav = bakeNavMeshFromScene(doc.nodes, 24, 1.0, 0.5);
    expect(nav.blockedCount).toBeGreaterThan(0);
    expect(nav.walkableCount).toBeGreaterThan(100);

    const path = findNavMeshPath(nav, [-8, -8], [8, 8]);
    expect(path.length).toBeGreaterThan(5);
  });

  it('compiles a Visual Scripting Event Graph into a valid executable LuminaEngine Component', () => {
    const graph = createDefaultVisualGraph();
    const tsCode = compileVisualGraphToTs(graph);
    expect(tsCode).toContain('export class PatrolEventGraph extends Component');

    const compiled = compileUserScript(tsCode, 'Scripts/PatrolEventGraph.ts');
    expect(compiled.error).toBeNull();
    expect(compiled.ComponentClass).not.toBeNull();
  });
});
