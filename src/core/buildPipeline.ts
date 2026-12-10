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
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #0b101b; }
    canvas#game { display: block; width: 100vw; height: 100vh; cursor: none; }
  </style>
</head>
<body>
  <canvas id="game"></canvas>
  <script type="module">
    import * as THREE from 'three';
    const SCENE_DATA = ${embeddedScene};
    const UI_DATA = ${embeddedUi};
    const USER_SCRIPTS = ${embeddedScripts};
    const APP_TITLE = ${JSON.stringify(config.appTitle)};
    const BUILD_PROFILE = ${JSON.stringify(config.profile)};
    const SHOW_DEBUG = ${showDebug ? 'true' : 'false'};
    const SHOW_TOUCH = ${showTouch ? 'true' : 'false'};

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

    // Pure Canvas UI + Software Cursor WebGL overlay pass (zero HTML UI nodes)
    const uiCanvas = document.createElement('canvas');
    const uiCtx = uiCanvas.getContext('2d');
    const uiTex = new THREE.CanvasTexture(uiCanvas);
    uiTex.colorSpace = THREE.SRGBColorSpace;
    uiTex.minFilter = THREE.LinearFilter;
    uiTex.magFilter = THREE.LinearFilter;
    uiTex.generateMipmaps = false;

    const uiScene = new THREE.Scene();
    const uiCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const uiQuad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.MeshBasicMaterial({ map: uiTex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })
    );
    uiScene.add(uiQuad);

    const cursor = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5, visible: true, locked: false };
    let splashAlpha = 1;
    let fpsDisplay = 60;

    function resizeUi() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      uiCanvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      uiCanvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    }
    resizeUi();

    function computeRect(w, vw, vh) {
      const ox = w.offsetX || 0, oy = w.offsetY || 0, ww = w.width || 120, wh = w.height || 32;
      switch (w.anchor) {
        case 'top-left': return { x: ox, y: oy, width: ww, height: wh };
        case 'top-center': return { x: (vw - ww) * 0.5 + ox, y: oy, width: ww, height: wh };
        case 'top-right': return { x: vw - ww - ox, y: oy, width: ww, height: wh };
        case 'bottom-left': return { x: ox, y: vh - wh - oy, width: ww, height: wh };
        case 'bottom-center': return { x: (vw - ww) * 0.5 + ox, y: vh - wh - oy, width: ww, height: wh };
        case 'bottom-right': return { x: vw - ww - ox, y: vh - wh - oy, width: ww, height: wh };
        default: return { x: (vw - ww) * 0.5 + ox, y: (vh - wh) * 0.5 + oy, width: ww, height: wh };
      }
    }

    function drawCursor(ctx, x, y) {
      ctx.save();
      ctx.translate(x, y);
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(0, 17); ctx.lineTo(4.5, 13); ctx.lineTo(8, 19.5);
      ctx.lineTo(10.5, 18); ctx.lineTo(7.2, 11.8); ctx.lineTo(13, 11.8); ctx.closePath();
      ctx.fillStyle = '#f8fafc';
      ctx.fill();
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }

    function renderUiFrame() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vw = window.innerWidth, vh = window.innerHeight;
      uiCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      uiCtx.clearRect(0, 0, vw, vh);

      if (UI_DATA.showInGameView !== false && Array.isArray(UI_DATA.widgets)) {
        for (const w of UI_DATA.widgets) {
          if (w.visible === false) continue;
          const r = computeRect(w, vw, vh);
          uiCtx.save();
          uiCtx.fillStyle = w.kind === 'progressbar' ? 'rgba(15,23,42,0.85)' : (w.bgColor || 'rgba(15,23,42,0.8)');
          uiCtx.beginPath();
          uiCtx.roundRect(r.x, r.y, r.width, r.height, 6);
          uiCtx.fill();
          if (w.kind === 'progressbar') {
            const pct = Math.max(0, Math.min(1, (w.value || 0) / 100));
            uiCtx.fillStyle = w.bgColor || '#16a34a';
            uiCtx.fillRect(r.x, r.y, r.width * pct, r.height);
          }
          uiCtx.strokeStyle = 'rgba(255,255,255,0.22)';
          uiCtx.stroke();
          uiCtx.fillStyle = w.textColor || '#f8fafc';
          uiCtx.textAlign = 'center';
          uiCtx.textBaseline = 'middle';
          uiCtx.font = '700 11px system-ui, sans-serif';
          uiCtx.fillText(w.kind === 'speedometer' ? String(w.value || 0) + ' ' + (w.text || 'KM/H') : (w.text || w.name || ''), r.x + r.width * 0.5, r.y + r.height * 0.5);
          uiCtx.restore();
        }
      }

      if (SHOW_DEBUG) {
        const text = 'FPS: ' + fpsDisplay + ' · Scripts: ' + USER_SCRIPTS.length + ' · HUD: ' + (UI_DATA.widgets?.length || 0);
        uiCtx.font = '600 11px ui-monospace, monospace';
        const tw = uiCtx.measureText(text).width + 20;
        uiCtx.fillStyle = 'rgba(13,16,22,0.82)';
        uiCtx.beginPath();
        uiCtx.roundRect(vw - tw - 12, 12, tw, 26, 6);
        uiCtx.fill();
        uiCtx.strokeStyle = '#3c4558';
        uiCtx.stroke();
        uiCtx.fillStyle = '#e6ebf5';
        uiCtx.textAlign = 'right';
        uiCtx.textBaseline = 'middle';
        uiCtx.fillText(text, vw - 22, 25);
      }

      if (SHOW_TOUCH) {
        uiCtx.beginPath();
        uiCtx.arc(68, vh - 68, 48, 0, Math.PI * 2);
        uiCtx.fillStyle = 'rgba(79,140,255,0.14)';
        uiCtx.fill();
        uiCtx.strokeStyle = 'rgba(79,140,255,0.65)';
        uiCtx.lineWidth = 2;
        uiCtx.stroke();
      }

      if (splashAlpha > 0.01) {
        uiCtx.save();
        uiCtx.globalAlpha = splashAlpha;
        uiCtx.fillStyle = '#0d1016';
        uiCtx.fillRect(0, 0, vw, vh);
        uiCtx.textAlign = 'center';
        uiCtx.textBaseline = 'middle';
        uiCtx.font = '800 24px system-ui, sans-serif';
        uiCtx.fillStyle = '#4f8cff';
        uiCtx.fillText(APP_TITLE, vw * 0.5, vh * 0.5 - 12);
        uiCtx.font = '500 12px system-ui, sans-serif';
        uiCtx.fillStyle = '#8b95aa';
        uiCtx.fillText('Powered by LuminaEngine · Built with Lunity (' + BUILD_PROFILE + ')', vw * 0.5, vh * 0.5 + 14);
        uiCtx.restore();
      }

      if (cursor.visible && !cursor.locked) {
        drawCursor(uiCtx, cursor.x, cursor.y);
      }
      uiTex.needsUpdate = true;
    }

    canvas.addEventListener('mousemove', (e) => {
      cursor.x = e.clientX;
      cursor.y = e.clientY;
    });
    canvas.addEventListener('mouseleave', () => { cursor.visible = false; });
    canvas.addEventListener('mouseenter', () => { cursor.visible = true; });
    canvas.addEventListener('click', () => {
      if (!cursor.locked && canvas.requestPointerLock) {
        try {
          const p = canvas.requestPointerLock();
          if (p && p.catch) p.catch(() => {});
        } catch {}
      }
    });
    document.addEventListener('pointerlockchange', () => {
      cursor.locked = document.pointerLockElement === canvas;
      cursor.visible = !cursor.locked;
    });

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      resizeUi();
    });

    let last = performance.now();
    let elapsed = 0;
    function frame(now) {
      requestAnimationFrame(frame);
      const dt = Math.max(0.001, (now - last) / 1000);
      last = now;
      elapsed += dt;
      fpsDisplay = Math.round(1 / dt);
      if (elapsed > 0.35 && splashAlpha > 0) {
        splashAlpha = Math.max(0, splashAlpha - dt * 2.5);
      }
      renderer.render(scene, camera);
      renderUiFrame();
      const prev = renderer.autoClear;
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(uiScene, uiCamera);
      renderer.autoClear = prev;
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
