import type { CompiledScriptRecord } from './scriptRuntime';
import type { LunitySceneDocument } from './types';
import type { GameUiCanvasDoc } from './uiCanvasSystem';

export type BuildTargetId = 'web-html5' | 'web-pwa' | 'desktop-tauri' | 'mobile-pwa';
export type BuildProfile = 'development' | 'release';

export interface BuildConfig {
  target: BuildTargetId;
  profile: BuildProfile;
  appTitle: string;
  appVersion: string;
  companyName: string;
  includeTouchControls: boolean;
  includeDebugOverlay: boolean;
  scenes: string[];
}

export interface BuildArtifactBundle {
  outputDir: string;
  files: Array<{ name: string; content: string }>;
  totalBytes: number;
}

export function createDefaultBuildConfig(projectName = 'LunityGame'): BuildConfig {
  return {
    target: 'web-html5',
    profile: 'release',
    appTitle: projectName,
    appVersion: '0.1.0',
    companyName: 'LuminaEngineOrg',
    includeTouchControls: false,
    includeDebugOverlay: false,
    scenes: ['Scenes/Main.luscene'],
  };
}

export function generatePwaManifest(config: BuildConfig): string {
  return JSON.stringify(
    {
      name: config.appTitle,
      short_name: config.appTitle.slice(0, 12),
      version: config.appVersion,
      display: 'fullscreen',
      orientation: config.target === 'mobile-pwa' ? 'landscape' : 'any',
      background_color: '#0d1016',
      theme_color: '#4f8cff',
      start_url: './index.html',
    },
    null,
    2
  );
}

export function generateDesktopTauriConfig(config: BuildConfig): string {
  const safeId = config.appTitle.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'lunitygame';
  return JSON.stringify(
    {
      $schema: 'https://schema.tauri.app/config/2',
      productName: config.appTitle,
      version: config.appVersion,
      identifier: `org.luminaengine.game.${safeId}`,
      build: { frontendDist: './dist' },
      app: {
        windows: [
          {
            title: config.appTitle,
            width: 1280,
            height: 720,
            resizable: true,
            center: true,
          },
        ],
      },
      bundle: {
        active: true,
        targets: ['msi', 'nsis', 'appimage', 'dmg'],
      },
    },
    null,
    2
  );
}

/**
 * Generates an autonomous, immediately playable HTML5 game bundle running Three.js + scene data.
 */
export function generateStandaloneHtmlGame(
  config: BuildConfig,
  sceneDoc: LunitySceneDocument,
  uiCanvas: GameUiCanvasDoc,
  compiledScripts: Record<string, CompiledScriptRecord>
): string {
  const safeTitle = config.appTitle.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const embeddedScene = JSON.stringify(sceneDoc).replace(/<\/script>/gi, '<\\/script>');
  const embeddedUi = JSON.stringify(uiCanvas).replace(/<\/script>/gi, '<\\/script>');
  const embeddedScripts = JSON.stringify(
    Object.values(compiledScripts)
      .filter((s) => !s.error)
      .map((s) => ({ className: s.className, jsCode: s.jsCode }))
  ).replace(/<\/script>/gi, '<\\/script>');

  const showDebug = config.profile === 'development' || config.includeDebugOverlay;
  const showTouch = config.target === 'mobile-pwa' || config.includeTouchControls;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no" />
  <title>${safeTitle} v${config.appVersion} — Built with Lunity & LuminaEngine</title>
  <script type="importmap">
  {
    "imports": {
      "three": "https://unpkg.com/three@0.170.0/build/three.module.js"
    }
  }
  </script>
  <style>
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #0b101b; font-family: system-ui, sans-serif; color: #e6ebf5; }
    canvas { display: block; width: 100vw; height: 100vh; }
    #splash { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; background: #0d1016; z-index: 30; transition: opacity 0.4s; }
    #debug { position: fixed; top: 10px; right: 10px; padding: 8px 10px; background: rgba(13,16,22,0.82); border: 1px solid #3c4558; border-radius: 6px; font-family: monospace; font-size: 11px; z-index: 20; display: ${showDebug ? 'block' : 'none'}; }
    #touch { position: fixed; left: 20px; bottom: 20px; width: 96px; height: 96px; border-radius: 50%; border: 2px solid rgba(79,140,255,0.65); background: rgba(79,140,255,0.14); display: ${showTouch ? 'flex' : 'none'}; align-items: center; justify-content: center; font-size: 10px; z-index: 20; }
  </style>
</head>
<body>
  <div id="splash">
    <h2 style="margin:0 0 6px;color:#4f8cff">${safeTitle}</h2>
    <div style="font-size:12px;color:#8b95aa">Powered by LuminaEngine · Built with Lunity (${config.profile})</div>
  </div>
  <div id="debug">FPS: --</div>
  <div id="touch">TOUCH PAD</div>
  <canvas id="game"></canvas>
  <script type="module">
    import * as THREE from 'three';
    const SCENE_DATA = ${embeddedScene};
    const UI_DATA = ${embeddedUi};
    const USER_SCRIPTS = ${embeddedScripts};

    const canvas = document.getElementById('game');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(SCENE_DATA.environment?.fogColor || '#141923');
    scene.add(new THREE.HemisphereLight('#d6e4ff', '#1e2432', 0.65));

    const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
    const camNode = SCENE_DATA.nodes.find((n) => n.camera?.isMain) || SCENE_DATA.nodes.find((n) => n.camera);
    if (camNode) {
      camera.position.set(...camNode.transform.position);
      camera.rotation.set(
        camNode.transform.rotation[0] * Math.PI / 180,
        camNode.transform.rotation[1] * Math.PI / 180,
        camNode.transform.rotation[2] * Math.PI / 180
      );
    } else {
      camera.position.set(0, 4, 9);
      camera.lookAt(0, 0.5, 0);
    }

    for (const node of SCENE_DATA.nodes) {
      if (!node.active || !node.visible) continue;
      if (node.light) {
        const l = new THREE.DirectionalLight(node.light.color || '#ffffff', node.light.intensity ?? 1.8);
        l.position.set(...node.transform.position);
        scene.add(l);
      }
      if (node.primitive || node.luAsset?.meshData?.positions?.length) {
        let geo;
        if (node.luAsset?.meshData?.positions?.length) {
          geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.Float32BufferAttribute(node.luAsset.meshData.positions, 3));
          if (node.luAsset.meshData.indices?.length) geo.setIndex(node.luAsset.meshData.indices);
          geo.computeVertexNormals();
        } else if (node.primitive === 'sphere') geo = new THREE.SphereGeometry(0.5, 24, 16);
        else if (node.primitive === 'capsule') geo = new THREE.CapsuleGeometry(0.35, 0.9, 8, 16);
        else if (node.primitive === 'cone') geo = new THREE.ConeGeometry(0.5, 1, 20);
        else geo = new THREE.BoxGeometry(1, 1, 1);

        const m = node.material || {};
        const mat = new THREE.MeshStandardMaterial({
          color: m.color || '#4f8cff',
          roughness: m.roughness ?? 0.45,
          metalness: m.metalness ?? 0.2,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(...node.transform.position);
        mesh.rotation.set(
          node.transform.rotation[0] * Math.PI / 180,
          node.transform.rotation[1] * Math.PI / 180,
          node.transform.rotation[2] * Math.PI / 180
        );
        mesh.scale.set(...node.transform.scale);
        scene.add(mesh);
      }
    }

    const splash = document.getElementById('splash');
    setTimeout(() => { splash.style.opacity = '0'; setTimeout(() => splash.remove(), 420); }, 350);

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    let last = performance.now();
    const dbg = document.getElementById('debug');
    function frame(now) {
      requestAnimationFrame(frame);
      const dt = Math.max(0.001, (now - last) / 1000);
      last = now;
      renderer.render(scene, camera);
      if (dbg && dbg.style.display !== 'none') {
        dbg.textContent = 'FPS: ' + Math.round(1 / dt) + ' · Scripts: ' + USER_SCRIPTS.length + ' · HUD: ' + (UI_DATA.widgets?.length || 0);
      }
    }
    requestAnimationFrame(frame);
  </script>
</body>
</html>`;
}

export function buildProjectBundle(
  config: BuildConfig,
  sceneDoc: LunitySceneDocument,
  uiCanvas: GameUiCanvasDoc,
  compiledScripts: Record<string, CompiledScriptRecord>
): BuildArtifactBundle {
  const html = generateStandaloneHtmlGame(config, sceneDoc, uiCanvas, compiledScripts);
  const files: Array<{ name: string; content: string }> = [
    { name: 'index.html', content: html },
    {
      name: 'build-manifest.json',
      content: JSON.stringify(
        {
          builtWith: 'Lunity',
          target: config.target,
          profile: config.profile,
          appTitle: config.appTitle,
          appVersion: config.appVersion,
          builtAt: new Date().toISOString(),
          scenes: config.scenes,
        },
        null,
        2
      ),
    },
  ];

  if (config.target === 'web-pwa' || config.target === 'mobile-pwa') {
    files.push({ name: 'manifest.webmanifest', content: generatePwaManifest(config) });
  }
  if (config.target === 'desktop-tauri') {
    files.push({ name: 'tauri.conf.json', content: generateDesktopTauriConfig(config) });
  }

  const totalBytes = files.reduce((acc, f) => acc + f.content.length, 0);
  return {
    outputDir: `Builds/${config.target}`,
    files,
    totalBytes,
  };
}
