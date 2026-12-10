import * as THREE from 'three';
import * as LuminaCore from '@lumina-engine/core';
import type { ComponentFieldSchema, ComponentSchema } from './componentRegistry';

export interface CompiledScriptRecord {
  relPath: string;
  className: string;
  source: string;
  jsCode: string;
  schema: ComponentSchema;
  ComponentClass: (new (gameObject: LuminaCore.GameObject, ...args: unknown[]) => LuminaCore.Component) | null;
  error: string | null;
  compiledAt: number;
}

export function generateComponentTemplate(className: string): string {
  const clean = className.replace(/[^a-zA-Z0-9_]/g, '') || 'NewBehavior';
  return `import { Component } from '@lumina-engine/core';

export class ${clean} extends Component {
  static properties = {
    speed: { type: 'number', default: 2.0, min: -20, max: 20, step: 0.1 },
    enabledMotion: { type: 'boolean', default: true },
    tint: { type: 'color', default: '#4f8cff' },
  };

  speed: number = 2.0;
  enabledMotion: boolean = true;

  onStart(): void {
    // Called once when Play Mode starts
  }

  onUpdate(dt: number): void {
    if (!this.enabledMotion || !this.gameObject) return;
    this.gameObject.transform.rotation.y += this.speed * dt;
  }

  fixedUpdate(fixedDt: number): void {
    void fixedDt;
  }

  onDestroy(): void {
    // Cleanup listeners/resources
  }
}
`;
}

/**
 * Extract Component class name and serialized property descriptors from TypeScript/JS source.
 * Supports both `static properties = { ... }` and `@serialize(...)` property annotations.
 */
export function extractScriptMetadata(source: string, relPath: string): {
  className: string;
  fields: ComponentFieldSchema[];
} {
  const classMatch = source.match(/export\s+class\s+([A-Za-z_][A-Za-z0-9_]*)\s+extends\s+Component/);
  const fallbackName =
    relPath
      .split('/')
      .pop()
      ?.replace(/\.(ts|js|mjs)$/i, '')
      .replace(/[^a-zA-Z0-9_]/g, '') || 'CustomScript';
  const className = classMatch ? classMatch[1] : fallbackName;

  const fields: ComponentFieldSchema[] = [];
  const seen = new Set<string>();

  // 1. Parse `static properties = { ... }`
  const staticBlockMatch = source.match(/static\s+properties\s*=\s*\{([\s\S]*?)\};/);
  if (staticBlockMatch) {
    const body = staticBlockMatch[1];
    const propRegex = /([A-Za-z_][A-Za-z0-9_]*)\s*:\s*\{([^}]*)\}/g;
    let m: RegExpExecArray | null;
    while ((m = propRegex.exec(body)) !== null) {
      const key = m[1];
      const spec = m[2];
      const typeMatch = spec.match(/type\s*:\s*['"]([a-z0-9]+)['"]/i);
      const kindRaw = (typeMatch?.[1] ?? 'number').toLowerCase();
      const kind: ComponentFieldSchema['kind'] =
        kindRaw === 'boolean' || kindRaw === 'string' || kindRaw === 'color' || kindRaw === 'vec3' || kindRaw === 'enum'
          ? kindRaw
          : 'number';

      const defMatch = spec.match(/default\s*:\s*([^,}]+)/);
      let defaultValue: unknown =
        kind === 'boolean' ? false : kind === 'string' ? '' : kind === 'color' ? '#ffffff' : kind === 'vec3' ? [0, 0, 0] : 0;
      if (defMatch) {
        const raw = defMatch[1].trim();
        if (raw === 'true') defaultValue = true;
        else if (raw === 'false') defaultValue = false;
        else if (/^['"].*['"]$/.test(raw)) defaultValue = raw.slice(1, -1);
        else if (/^-?\d+(\.\d+)?$/.test(raw)) defaultValue = Number(raw);
      }

      const minMatch = spec.match(/min\s*:\s*(-?\d+(?:\.\d+)?)/);
      const maxMatch = spec.match(/max\s*:\s*(-?\d+(?:\.\d+)?)/);
      const stepMatch = spec.match(/step\s*:\s*(-?\d+(?:\.\d+)?)/);

      seen.add(key);
      fields.push({
        key,
        label: key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()),
        kind,
        defaultValue,
        min: minMatch ? Number(minMatch[1]) : undefined,
        max: maxMatch ? Number(maxMatch[1]) : undefined,
        step: stepMatch ? Number(stepMatch[1]) : undefined,
      });
    }
  }

  // 2. Parse `@serialize` decorator annotations on class fields
  const decRegex = /@serialize(?:\([^)]*\))?\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?::\s*([A-Za-z0-9_\[\]]+))?\s*(?:=\s*([^;\n]+))?/g;
  let dm: RegExpExecArray | null;
  while ((dm = decRegex.exec(source)) !== null) {
    const key = dm[1];
    if (seen.has(key)) continue;
    const tsType = (dm[2] ?? '').toLowerCase();
    const init = (dm[3] ?? '').trim();
    let kind: ComponentFieldSchema['kind'] = 'number';
    let defaultValue: unknown = 0;

    if (tsType === 'boolean' || init === 'true' || init === 'false') {
      kind = 'boolean';
      defaultValue = init === 'true';
    } else if (tsType === 'string' || /^['"]/.test(init)) {
      kind = /^['"]#[0-9a-f]{3,6}['"]$/i.test(init) ? 'color' : 'string';
      defaultValue = /^['"].*['"]$/.test(init) ? init.slice(1, -1) : '';
    } else {
      kind = 'number';
      defaultValue = /^-?\d+(\.\d+)?$/.test(init) ? Number(init) : 0;
    }

    seen.add(key);
    fields.push({
      key,
      label: key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()),
      kind,
      defaultValue,
    });
  }

  return { className, fields };
}

/**
 * Lightweight zero-dependency TypeScript-to-ES2022 transpiler for Lunity user scripts.
 * Strips TS imports, parameter/return/property type annotations, decorators, and `as` casts.
 */
export function transpileUserScript(source: string): string {
  let code = source;

  // Remove import lines (LuminaCore & THREE are injected into the execution scope)
  code = code.replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '');

  // Strip @serialize(...) decorators
  code = code.replace(/@serialize(?:\([^)]*\))?\s*/g, '');

  // Remove `export default` / `export` keywords
  code = code.replace(/\bexport\s+default\s+/g, '');
  code = code.replace(/\bexport\s+(?=(class|function|const|let|var)\b)/g, '');

  // Strip TypeScript interface / type blocks
  code = code.replace(/^\s*(?:export\s+)?interface\s+[A-Za-z_]\w*\s*\{[\s\S]*?\}\s*$/gm, '');
  code = code.replace(/^\s*(?:export\s+)?type\s+[A-Za-z_]\w*\s*=\s*[^;]+;\s*$/gm, '');

  // Strip method/function parameter type annotations only inside `(...)` before `{` or `=>` or `): Ret {`
  code = code.replace(
    /\(([^()]*)\)(\s*(?::\s*[A-Za-z0-9_<>\[\]|\s.]+)?\s*(?:\{|=>))/g,
    (_full, params: string, tail: string) => {
      const cleanParams = params.replace(
        /([A-Za-z_][A-Za-z0-9_]*)\??\s*:\s*[A-Za-z0-9_<>\[\]|\s.'"]+(?=\s*(?:,|=|$))/g,
        '$1'
      );
      const cleanTail = tail.replace(/^\s*:\s*[A-Za-z0-9_<>\[\]|\s.]+(?=\s*(?:\{|=>))/, '');
      return `(${cleanParams})${cleanTail}`;
    }
  );

  // Strip class field type annotations: `speed: number = 2.0;` -> `speed = 2.0;`
  code = code.replace(
    /^(\s*(?:public|private|protected|readonly)?\s*[A-Za-z_][A-Za-z0-9_]*)\??\s*:\s*[A-Za-z0-9_<>\[\]|\s.'"]+(\s*=\s*[^;]+;)/gm,
    '$1$2'
  );
  // Strip uninitialized typed class fields: `speed: number;` -> `speed;`
  code = code.replace(
    /^(\s*)(?:public|private|protected|readonly)?\s*([A-Za-z_][A-Za-z0-9_]*)\??\s*:\s*[A-Za-z0-9_<>\[\]|\s.'"]+\s*;/gm,
    '$1$2;'
  );

  // Strip `public / private / protected / readonly` modifiers
  code = code.replace(/\b(public|private|protected|readonly)\s+/g, '');

  // Strip `as Type` expressions
  code = code.replace(/\s+as\s+[A-Za-z_][A-Za-z0-9_<>\[\].]*/g, '');

  return code;
}

/**
 * Compile a user TS/JS Component script into a live LuminaEngine Component class + Inspector schema.
 */
export function compileUserScript(source: string, relPath: string): CompiledScriptRecord {
  const { className, fields } = extractScriptMetadata(source, relPath);
  const jsCode = transpileUserScript(source);

  const schema: ComponentSchema = {
    type: className,
    category: 'Scripting',
    description: `User Script (${relPath})`,
    fields,
  };

  try {
    const factory = new Function(
      'LuminaCore',
      'THREE',
      `const { Component, GameObject, Scene, RigidBody, BoxCollider, SphereCollider, CapsuleCollider, EventBus, TimeManager, InputManager, AudioEngine, ParticleSystem, UICanvas, computeWidgetRect, drawGameCursor } = LuminaCore;\n${jsCode}\nreturn typeof ${className} !== 'undefined' ? ${className} : null;`
    );

    const Cls = factory(LuminaCore, THREE) as CompiledScriptRecord['ComponentClass'];
    if (typeof Cls !== 'function') {
      return {
        relPath,
        className,
        source,
        jsCode,
        schema,
        ComponentClass: null,
        error: `Script does not define class "${className}" extending Component.`,
        compiledAt: Date.now(),
      };
    }

    return {
      relPath,
      className,
      source,
      jsCode,
      schema,
      ComponentClass: Cls,
      error: null,
      compiledAt: Date.now(),
    };
  } catch (err) {
    return {
      relPath,
      className,
      source,
      jsCode,
      schema,
      ComponentClass: null,
      error: err instanceof Error ? err.message : String(err),
      compiledAt: Date.now(),
    };
  }
}

export const LUMINA_AUTOCOMPLETE_ITEMS = [
  { label: 'onStart()', detail: 'Lifecycle: called once when Play Mode starts' },
  { label: 'onUpdate(dt: number)', detail: 'Lifecycle: called every rendered frame' },
  { label: 'fixedUpdate(fixedDt: number)', detail: 'Lifecycle: called on fixed physics step (60Hz)' },
  { label: 'onDestroy()', detail: 'Lifecycle: called when GameObject is destroyed' },
  { label: 'this.gameObject.transform.position', detail: 'THREE.Vector3 position' },
  { label: 'this.gameObject.transform.rotation', detail: 'THREE.Euler rotation (radians)' },
  { label: 'this.gameObject.getComponent(RigidBody)', detail: 'Get attached LuminaEngine component' },
  { label: 'this.gameObject.emit(event, payload)', detail: 'Emit signal via EventBus' },
  { label: 'this.runtime.ui', detail: 'Canvas UI renderer (UICanvas) — addWidget, setHudState, cursor' },
  { label: 'this.runtime.captureCursor()', detail: 'Capture & hide OS cursor natively for 3D camera look' },
  { label: 'this.runtime.releaseCursor()', detail: 'Release capture natively and show in-game Canvas cursor' },
  { label: 'this.runtime.setCursorMode(mode)', detail: "Switch cursor mode: 'locked' | 'ui' | 'system'" },
  { label: '@serialize', detail: 'Expose property in Lunity Inspector' },
  { label: 'static properties = {}', detail: 'Define typed Inspector fields with min/max/step' },
];
