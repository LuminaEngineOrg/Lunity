export type ComponentFieldKind = 'number' | 'boolean' | 'string' | 'color' | 'vec3' | 'enum';

export interface ComponentFieldSchema {
  key: string;
  label: string;
  kind: ComponentFieldKind;
  defaultValue: unknown;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
}

export interface ComponentSchema {
  type: string;
  category: 'Physics' | 'Rendering' | 'Audio' | 'Effects' | 'Animation' | 'Optimization' | 'Scripting';
  description: string;
  fields: ComponentFieldSchema[];
}

export const BUILTIN_COMPONENT_SCHEMAS: ComponentSchema[] = [
  {
    type: 'RigidBody',
    category: 'Physics',
    description: 'LuminaEngine dynamic or kinematic rigid body simulation.',
    fields: [
      { key: 'mass', label: 'Mass', kind: 'number', defaultValue: 1, min: 0.001, step: 0.1 },
      { key: 'useGravity', label: 'Use Gravity', kind: 'boolean', defaultValue: true },
      { key: 'isKinematic', label: 'Is Kinematic', kind: 'boolean', defaultValue: false },
      { key: 'linearDrag', label: 'Linear Drag', kind: 'number', defaultValue: 0.05, min: 0, max: 10, step: 0.01 },
      { key: 'restitution', label: 'Bounciness', kind: 'number', defaultValue: 0.2, min: 0, max: 1, step: 0.05 },
    ],
  },
  {
    type: 'BoxCollider',
    category: 'Physics',
    description: 'Axis-aligned or oriented box physics collider.',
    fields: [
      { key: 'size', label: 'Size', kind: 'vec3', defaultValue: [1, 1, 1], step: 0.1 },
      { key: 'offset', label: 'Offset', kind: 'vec3', defaultValue: [0, 0, 0], step: 0.1 },
      { key: 'isTrigger', label: 'Is Trigger', kind: 'boolean', defaultValue: false },
    ],
  },
  {
    type: 'SphereCollider',
    category: 'Physics',
    description: 'Spherical physics collider.',
    fields: [
      { key: 'radius', label: 'Radius', kind: 'number', defaultValue: 0.5, min: 0.05, step: 0.05 },
      { key: 'offset', label: 'Offset', kind: 'vec3', defaultValue: [0, 0, 0], step: 0.1 },
      { key: 'isTrigger', label: 'Is Trigger', kind: 'boolean', defaultValue: false },
    ],
  },
  {
    type: 'CapsuleCollider',
    category: 'Physics',
    description: 'Character capsule collider with step climbing.',
    fields: [
      { key: 'radius', label: 'Radius', kind: 'number', defaultValue: 0.4, min: 0.05, step: 0.05 },
      { key: 'height', label: 'Height', kind: 'number', defaultValue: 1.8, min: 0.2, step: 0.05 },
      { key: 'stepHeight', label: 'Step Height', kind: 'number', defaultValue: 0.35, min: 0, max: 1.5, step: 0.05 },
      { key: 'isTrigger', label: 'Is Trigger', kind: 'boolean', defaultValue: false },
    ],
  },
  {
    type: 'MeshCollider',
    category: 'Physics',
    description: 'Static TriangleBVH collider generated from mesh geometry.',
    fields: [
      { key: 'convex', label: 'Convex Hull', kind: 'boolean', defaultValue: false },
      { key: 'isTrigger', label: 'Is Trigger', kind: 'boolean', defaultValue: false },
    ],
  },
  {
    type: 'Joint',
    category: 'Physics',
    description: 'Mechanical constraint (weld, hinge, wheel, lever, slider, spring).',
    fields: [
      {
        key: 'jointType',
        label: 'Joint Type',
        kind: 'enum',
        defaultValue: 'hinge',
        options: ['weld', 'hinge', 'wheel', 'lever', 'slider', 'spring'],
      },
      { key: 'axis', label: 'Axis', kind: 'vec3', defaultValue: [0, 1, 0], step: 0.1 },
      { key: 'anchor', label: 'Anchor', kind: 'vec3', defaultValue: [0, 0, 0], step: 0.1 },
      { key: 'stiffness', label: 'Stiffness', kind: 'number', defaultValue: 120, min: 0, step: 5 },
      { key: 'damping', label: 'Damping', kind: 'number', defaultValue: 12, min: 0, step: 1 },
    ],
  },
  {
    type: 'CameraComponent',
    category: 'Rendering',
    description: 'Active scene camera with FOV, clipping planes, and priority.',
    fields: [
      { key: 'fov', label: 'Field of View', kind: 'number', defaultValue: 60, min: 15, max: 140, step: 1 },
      { key: 'near', label: 'Near Clip', kind: 'number', defaultValue: 0.1, min: 0.01, step: 0.05 },
      { key: 'far', label: 'Far Clip', kind: 'number', defaultValue: 1000, min: 10, step: 10 },
      { key: 'isMain', label: 'Main Camera', kind: 'boolean', defaultValue: false },
      { key: 'priority', label: 'Priority', kind: 'number', defaultValue: 0, step: 1 },
    ],
  },
  {
    type: 'OrbitCamera',
    category: 'Rendering',
    description: 'LuminaEngine orbital camera controller around a target.',
    fields: [
      { key: 'targetName', label: 'Target Object', kind: 'string', defaultValue: 'Hero Cube' },
      { key: 'distance', label: 'Distance', kind: 'number', defaultValue: 8, min: 1, max: 120, step: 0.5 },
      { key: 'damping', label: 'Damping', kind: 'number', defaultValue: 0.08, min: 0.01, max: 1, step: 0.01 },
    ],
  },
  {
    type: 'FirstPersonCamera',
    category: 'Rendering',
    description: 'LuminaEngine first-person look & pitch clamp camera rig.',
    fields: [
      { key: 'sensitivity', label: 'Sensitivity', kind: 'number', defaultValue: 0.002, min: 0.0005, max: 0.02, step: 0.0005 },
      { key: 'eyeHeight', label: 'Eye Height', kind: 'number', defaultValue: 1.65, min: 0.2, max: 4, step: 0.05 },
      { key: 'headBob', label: 'Head Bob', kind: 'boolean', defaultValue: true },
    ],
  },
  {
    type: 'FollowCamera',
    category: 'Rendering',
    description: 'Smooth third-person / vehicle chase camera with damping & shake.',
    fields: [
      { key: 'targetName', label: 'Target Object', kind: 'string', defaultValue: 'Vehicle Chassis' },
      { key: 'offset', label: 'Follow Offset', kind: 'vec3', defaultValue: [0, 3.2, 7.5], step: 0.2 },
      { key: 'smoothSpeed', label: 'Smooth Speed', kind: 'number', defaultValue: 6.0, min: 0.5, max: 30, step: 0.5 },
      { key: 'shakeIntensity', label: 'Shake Intensity', kind: 'number', defaultValue: 0, min: 0, max: 2, step: 0.05 },
    ],
  },
  {
    type: 'AudioSourceComponent',
    category: 'Audio',
    description: '2D or 3D positional audio emitter routed into AudioEngine.',
    fields: [
      { key: 'clip', label: 'Audio Clip', kind: 'string', defaultValue: '' },
      { key: 'bus', label: 'Mixer Bus', kind: 'enum', defaultValue: 'sfx', options: ['master', 'music', 'sfx', 'ui'] },
      { key: 'volume', label: 'Volume', kind: 'number', defaultValue: 1.0, min: 0, max: 2, step: 0.05 },
      { key: 'loop', label: 'Loop', kind: 'boolean', defaultValue: false },
      { key: 'spatial', label: '3D Spatial', kind: 'boolean', defaultValue: true },
      { key: 'minDistance', label: 'Min Distance', kind: 'number', defaultValue: 2, min: 0.1, step: 0.5 },
      { key: 'maxDistance', label: 'Max Distance', kind: 'number', defaultValue: 40, min: 1, step: 1 },
    ],
  },
  {
    type: 'ParticleSystem',
    category: 'Effects',
    description: 'GPU-instanced particle emitter (1 draw call per system).',
    fields: [
      {
        key: 'preset',
        label: 'Preset',
        kind: 'enum',
        defaultValue: 'fire',
        options: ['fire', 'smoke', 'sparks', 'trail', 'magic'],
      },
      {
        key: 'shape',
        label: 'Emitter Shape',
        kind: 'enum',
        defaultValue: 'cone',
        options: ['point', 'sphere', 'cone', 'box'],
      },
      { key: 'maxParticles', label: 'Max Particles', kind: 'number', defaultValue: 120, min: 1, max: 5000, step: 10 },
      { key: 'rate', label: 'Emit Rate', kind: 'number', defaultValue: 25, min: 0, max: 1000, step: 1 },
      { key: 'colorStart', label: 'Start Color', kind: 'color', defaultValue: '#ff9a3c' },
      { key: 'colorEnd', label: 'End Color', kind: 'color', defaultValue: '#ff2e63' },
    ],
  },
  {
    type: 'AnimationComponent',
    category: 'Animation',
    description: 'glTF AnimationMixer controller with state blending.',
    fields: [
      { key: 'defaultState', label: 'Default State', kind: 'string', defaultValue: 'Idle' },
      { key: 'speed', label: 'Playback Speed', kind: 'number', defaultValue: 1.0, min: 0, max: 5, step: 0.05 },
      { key: 'autoPlay', label: 'Auto Play', kind: 'boolean', defaultValue: true },
    ],
  },
  {
    type: 'LODComponent',
    category: 'Optimization',
    description: 'Level-of-Detail mesh switcher with hysteresis & cull distance.',
    fields: [
      { key: 'lod1Distance', label: 'LOD1 Distance', kind: 'number', defaultValue: 20, min: 1, step: 1 },
      { key: 'lod2Distance', label: 'LOD2 Distance', kind: 'number', defaultValue: 55, min: 2, step: 1 },
      { key: 'cullDistance', label: 'Cull Distance', kind: 'number', defaultValue: 140, min: 5, step: 5 },
    ],
  },
  {
    type: 'CullHintComponent',
    category: 'Optimization',
    description: 'Frustum, distance, and screen-size culling hints.',
    fields: [
      { key: 'maxDistance', label: 'Max Distance', kind: 'number', defaultValue: 160, min: 1, step: 5 },
      { key: 'minScreenSize', label: 'Min Screen Size', kind: 'number', defaultValue: 0.01, min: 0, max: 1, step: 0.005 },
    ],
  },
  {
    type: 'NavMeshAgent',
    category: 'Scripting',
    description: 'Autonomous AI agent following baked NavMesh A* paths.',
    fields: [
      { key: 'speed', label: 'Move Speed', kind: 'number', defaultValue: 4.5, min: 0.5, max: 30, step: 0.2 },
      { key: 'radius', label: 'Agent Radius', kind: 'number', defaultValue: 0.45, min: 0.1, max: 3, step: 0.05 },
      { key: 'stoppingDistance', label: 'Stopping Dist', kind: 'number', defaultValue: 0.4, min: 0.05, step: 0.1 },
    ],
  },
  {
    type: 'NavMeshObstacle',
    category: 'Scripting',
    description: 'Dynamic or static obstacle carved out of NavMesh walkability.',
    fields: [
      { key: 'carve', label: 'Carve NavMesh', kind: 'boolean', defaultValue: true },
    ],
  },
];

export const DEFAULT_TAGS = [
  'Untagged',
  'MainCamera',
  'Player',
  'Vehicle',
  'Enemy',
  'Ground',
  'Prop',
  'Environment',
  'Trigger',
];

export const DEFAULT_LAYERS = [
  'Default',
  'Player',
  'Vehicle',
  'Environment',
  'UI',
  'Triggers',
  'Water',
  'PostProcessing',
];

export function getComponentSchema(type: string): ComponentSchema | undefined {
  return BUILTIN_COMPONENT_SCHEMAS.find((s) => s.type === type);
}

export function createDefaultComponentProps(type: string): Record<string, unknown> {
  const schema = getComponentSchema(type);
  if (!schema) return {};
  const out: Record<string, unknown> = {};
  for (const field of schema.fields) {
    out[field.key] = Array.isArray(field.defaultValue)
      ? [...field.defaultValue]
      : field.defaultValue;
  }
  return out;
}

export function searchComponentSchemas(query: string): ComponentSchema[] {
  const q = query.trim().toLowerCase();
  if (!q) return BUILTIN_COMPONENT_SCHEMAS;
  return BUILTIN_COMPONENT_SCHEMAS.filter(
    (s) =>
      s.type.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q)
  );
}

