import { describe, expect, it } from 'vitest';
import { mountLuminaRuntime } from '../src/core/playModeRuntime';
import { buildTemplateScene } from '../src/core/projectFs';
import {
  compileUserScript,
  extractScriptMetadata,
  generateComponentTemplate,
} from '../src/core/scriptRuntime';

describe('scriptRuntime', () => {
  it('extracts both static properties and @serialize fields for Inspector', () => {
    const src = `
      import { Component } from '@lumina-engine/core';
      export class HoverCraft extends Component {
        static properties = {
          hoverHeight: { type: 'number', default: 1.5, min: 0.2, max: 10 },
          glowColor: { type: 'color', default: '#38bdf8' }
        };
        @serialize turboEnabled: boolean = true;
        @serialize label: string = 'MK-II';
      }
    `;
    const meta = extractScriptMetadata(src, 'Scripts/HoverCraft.ts');
    expect(meta.className).toBe('HoverCraft');
    expect(meta.fields.map((f) => f.key)).toEqual([
      'hoverHeight',
      'glowColor',
      'turboEnabled',
      'label',
    ]);
    expect(meta.fields.find((f) => f.key === 'turboEnabled')?.kind).toBe('boolean');
    expect(meta.fields.find((f) => f.key === 'hoverHeight')?.defaultValue).toBe(1.5);
  });

  it('transpiles TypeScript Component and executes onUpdate live inside headless LuminaEngine', () => {
    const src = generateComponentTemplate('SpinBehavior');
    const compiled = compileUserScript(src, 'Scripts/SpinBehavior.ts');
    expect(compiled.error).toBeNull();
    expect(compiled.ComponentClass).not.toBeNull();

    const doc = buildTemplateScene('empty-3d', 'ScriptRunTest');
    const cube = doc.nodes.find((n) => n.name === 'Hero Cube')!;
    cube.components.push({
      id: 'cmp-spin-1',
      type: 'SpinBehavior',
      enabled: true,
      props: { speed: 3.0, enabledMotion: true },
    });

    const session = mountLuminaRuntime(doc, null, {
      headless: true,
      scriptRegistry: { SpinBehavior: compiled },
    });

    const go = session.nodeMap.get(cube.id)!;
    const startRotY = go.transform.rotation.y;
    for (let i = 0; i < 10; i++) {
      session.stepFixed(1 / 60);
    }
    expect(go.transform.rotation.y).toBeGreaterThan(startRotY + 0.3);
    session.dispose();
  });
});

