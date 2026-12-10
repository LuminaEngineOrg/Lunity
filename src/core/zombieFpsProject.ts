import type { LunityPrefabFile } from './prefabSystem';
import type { LunitySceneDocument, SceneNodeData } from './types';
import type { GameUiCanvasDoc } from './uiCanvasSystem';

export const ZOMBIE_FPS_PLAYER_SCRIPT = `import { Component } from '@lumina-engine/core';

export class ZombieFpsPlayer extends Component {
  static properties = {
    moveSpeed: { type: 'number', default: 6.2, min: 1, max: 20, step: 0.2 },
    sprintSpeed: { type: 'number', default: 9.0, min: 2, max: 25, step: 0.2 },
    mouseSensitivity: { type: 'number', default: 0.0024, min: 0.0005, max: 0.01, step: 0.0002 },
    magSize: { type: 'number', default: 12, min: 4, max: 30, step: 1 },
    pistolDamage: { type: 'number', default: 38, min: 10, max: 120, step: 2 },
    headshotMultiplier: { type: 'number', default: 2.5, min: 1, max: 5, step: 0.1 },
    playerMaxHp: { type: 'number', default: 100, min: 20, max: 300, step: 5 },
  };

  moveSpeed: number = 6.2;
  sprintSpeed: number = 9.0;
  mouseSensitivity: number = 0.0024;
  magSize: number = 12;
  pistolDamage: number = 38;
  headshotMultiplier: number = 2.5;
  playerMaxHp: number = 100;

  onStart(): void {
    const rt = this.runtime;
    if (!rt) return;

    this._keys = {};
    this._yaw = this.gameObject.transform.rotation.y || 0;
    this._pitch = this.gameObject.transform.rotation.x || 0;
    this._velY = 0;
    this._grounded = true;
    this._eyeHeight = 1.7;
    this._hp = this.playerMaxHp;
    this._ammo = this.magSize;
    this._reloading = false;
    this._reloadTimer = 0;
    this._fireCooldown = 0;
    this._recoilZ = 0;
    this._recoilPitch = 0;
    this._slideOffset = 0;
    this._flashTimer = 0;
    this._bobTime = 0;
    this._hitTimer = 0;
    this._hitKind = 'none';
    this._damageFlash = 0;
    this._toast = '';
    this._toastTimer = 0;
    this._kills = 0;
    this._score = 0;
    this._wave = 1;
    this._dead = false;
    this._draggingLook = false;
    this._lastMouseX = 0;
    this._lastMouseY = 0;
    this._fx = [];
    this._raycaster = new THREE.Raycaster();
    this._audioCtx = null;

    this._pistolRig = rt.nodeByName.get('Pistol_Rig') || null;
    this._pistolSlide = rt.nodeByName.get('Pistol_Slide') || null;
    this._muzzleFlash = rt.nodeByName.get('Pistol_MuzzleFlash') || null;
    if (this._muzzleFlash) {
      this._muzzleFlash.transform.visible = false;
    }

    const self = this;
    rt.shared.fps = {
      getPlayerPosition() {
        return self.gameObject.transform.position;
      },
      isAlive() {
        return !self._dead;
      },
      getWave() {
        return self._wave;
      },
      damagePlayer(amount) {
        if (self._dead || !rt.isPlaying()) return;
        self._hp = Math.max(0, self._hp - amount);
        self._damageFlash = 0.85;
        self._playBeep(140, 58, 0.18, 'sawtooth', 0.28);
        if (self._hp <= 0) {
          self._dead = true;
          self._syncHud();
          rt.releaseCursor({ showGameCursor: true });
        }
      },
      onZombieKilled(points, isHeadshot) {
        self._kills += 1;
        self._score += points;
        const nextWave = 1 + Math.floor(self._kills / 6);
        if (nextWave > self._wave) {
          self._wave = nextWave;
          self._showToast('WAVE ' + self._wave + ' — Zombies faster!');
          self._playBeep(320, 520, 0.3, 'triangle', 0.2);
        } else if (isHeadshot) {
          self._showToast('HEADSHOT! +' + points);
        }
      },
    };

    this._onKeyDown = (e) => {
      if (!rt.isPlaying()) return;
      if (e.ctrlKey && e.altKey) return;
      if (e.code === 'Space') e.preventDefault();
      if (e.code === 'Escape' && !this._dead) {
        e.preventDefault();
        if (rt.isCursorCaptured()) {
          rt.releaseCursor({ showGameCursor: true });
        } else {
          rt.captureCursor();
        }
        return;
      }
      this._keys[e.code] = true;
      if (e.code === 'KeyR') this._startReload();
      if (e.code === 'Space' && this._grounded) {
        this._velY = 6.2;
        this._grounded = false;
      }
    };
    this._onKeyUp = (e) => {
      this._keys[e.code] = false;
    };
    this._onMouseDown = (e) => {
      if (!rt.isPlaying() || this._dead) return;
      if (e.target !== rt.canvas) return;
      if (e.button === 0) {
        if (!rt.isCursorCaptured()) {
          // Do not capture or fire if user clicked an interactive Canvas UI widget
          const pos = rt.input.getCursorPosition();
          if (rt.ui && rt.ui.hitTest(pos.x, pos.y, true)) {
            return;
          }
          rt.captureCursor();
          return;
        }
        this._shoot();
      } else if (e.button === 2) {
        this._draggingLook = true;
        this._lastMouseX = e.clientX;
        this._lastMouseY = e.clientY;
      }
    };
    this._onMouseUp = (e) => {
      if (e.button === 2) this._draggingLook = false;
    };
    this._onMouseMove = (e) => {
      if (!rt.isPlaying() || this._dead) return;
      if (!rt.isCursorCaptured() && this._draggingLook) {
        const dx = e.clientX - this._lastMouseX;
        const dy = e.clientY - this._lastMouseY;
        this._lastMouseX = e.clientX;
        this._lastMouseY = e.clientY;
        this._yaw -= dx * this.mouseSensitivity * 1.4;
        this._pitch = Math.max(-1.35, Math.min(1.35, this._pitch - dy * this.mouseSensitivity * 1.4));
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this._onKeyDown);
      window.addEventListener('keyup', this._onKeyUp);
      window.addEventListener('mousedown', this._onMouseDown);
      window.addEventListener('mouseup', this._onMouseUp);
      window.addEventListener('mousemove', this._onMouseMove);
    }

    this._syncHud();
  }

  _playBeep(f0: number, f1: number, dur: number, type: string, gainVal: number): void {
    try {
      if (typeof window === 'undefined') return;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!this._audioCtx) this._audioCtx = new Ctx();
      const ctx = this._audioCtx;
      if (ctx.state === 'suspended') ctx.resume();
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), ctx.currentTime + dur);
      g.gain.setValueAtTime(gainVal, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch {}
  }

  _showToast(msg: string): void {
    this._toast = msg;
    this._toastTimer = 2.0;
  }

  _startReload(): void {
    if (this._reloading || this._ammo >= this.magSize) return;
    this._reloading = true;
    this._reloadTimer = 1.15;
    this._playBeep(420, 260, 0.12, 'triangle', 0.18);
    this._showToast('Reloading pistol...');
  }

  _spawnTracer(start: any, end: any, colorHex: string): void {
    const rt = this.runtime;
    if (!rt || !rt.scene) return;
    const dist = start.distanceTo(end);
    const geo = new THREE.CylinderGeometry(0.012, 0.012, Math.max(0.1, dist), 5);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.lookAt(end);
    rt.scene.add(mesh);
    this._fx.push({ mesh, life: 0.06, maxLife: 0.06 });
  }

  _spawnSparks(point: any, colorHex: string, count: number): void {
    const rt = this.runtime;
    if (!rt || !rt.scene) return;
    const geo = new THREE.BoxGeometry(0.075, 0.075, 0.075);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(point);
      rt.scene.add(mesh);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 4.5,
        1.2 + Math.random() * 2.8,
        (Math.random() - 0.5) * 4.5
      );
      this._fx.push({ mesh, vel, life: 0.35, maxLife: 0.35 });
    }
  }

  _shoot(): void {
    const rt = this.runtime;
    if (!rt || this._reloading || this._fireCooldown > 0) return;
    if (this._ammo <= 0) {
      this._playBeep(880, 620, 0.04, 'square', 0.14);
      this._startReload();
      return;
    }

    this._ammo -= 1;
    this._fireCooldown = 0.2;
    this._recoilZ = 0.075;
    this._recoilPitch = 0.22;
    this._slideOffset = 0.065;
    this._flashTimer = 0.055;
    this._pitch = Math.min(1.35, this._pitch + 0.018);

    if (this._muzzleFlash) {
      this._muzzleFlash.transform.visible = true;
      this._muzzleFlash.transform.rotation.z = Math.random() * Math.PI * 2;
    }

    this._playBeep(260, 52, 0.12, 'sawtooth', 0.28);

    // Raycast from camera center against scene meshes
    const cam = rt.camera;
    if (cam && rt.scene) {
      this.gameObject.transform.updateWorldMatrix(true, true);
      cam.updateMatrixWorld(true);
      this._raycaster.setFromCamera(new THREE.Vector2(0, 0), cam);
      this._raycaster.far = 85;

      const hits = this._raycaster.intersectObjects(rt.scene.children, true);
      let hitTarget = null;
      for (let i = 0; i < hits.length; i++) {
        const h = hits[i];
        const obj = h.object;
        if (!obj || !obj.visible) continue;
        const nName = obj.userData && obj.userData.lunityName ? String(obj.userData.lunityName) : '';
        if (nName.indexOf('Pistol_') === 0) continue;
        if (obj.type !== 'Mesh') continue;
        hitTarget = h;
        break;
      }

      const muzzleStart = new THREE.Vector3();
      if (this._muzzleFlash) {
        this._muzzleFlash.transform.getWorldPosition(muzzleStart);
      } else {
        cam.getWorldPosition(muzzleStart);
      }

      const endPos = hitTarget
        ? hitTarget.point.clone()
        : this._raycaster.ray.origin.clone().addScaledVector(this._raycaster.ray.direction, 55);

      this._spawnTracer(muzzleStart, endPos, '#fde047');

      if (hitTarget) {
        const obj = hitTarget.object;
        const zAi = obj.userData ? obj.userData.zombieAI : null;
        if (zAi && zAi.alive) {
          const isHead = obj.userData.lunityTag === 'ZombieHead';
          const dmg = isHead ? this.pistolDamage * this.headshotMultiplier : this.pistolDamage;
          zAi.takeDamage(dmg, isHead, this._raycaster.ray.direction);
          this._hitKind = isHead ? 'head' : 'body';
          this._hitTimer = 0.16;
          this._spawnSparks(hitTarget.point, isHead ? '#facc15' : '#ef4444', isHead ? 12 : 7);
          this._playBeep(isHead ? 1240 : 210, isHead ? 1680 : 110, 0.1, isHead ? 'sine' : 'triangle', 0.24);
        } else {
          this._spawnSparks(hitTarget.point, '#fde68a', 4);
        }
      }
    }

    if (this._ammo <= 0) {
      this._startReload();
    }
  }

  _syncHud(): void {
    const rt = this.runtime;
    if (!rt) return;
    rt.setHud({
      active: true,
      hp: this._hp,
      maxHp: this.playerMaxHp,
      ammo: this._ammo,
      magSize: this.magSize,
      reloading: this._reloading,
      wave: this._wave,
      kills: this._kills,
      score: this._score,
      showCrosshair: !this._dead && rt.isCursorCaptured(),
      hitmarker: this._hitTimer > 0 ? this._hitKind : 'none',
      damageFlash: this._damageFlash,
      toast: this._toastTimer > 0 ? this._toast : '',
      gameOver: this._dead,
      hint: rt.isCursorCaptured()
        ? 'WASD Move · Shift Sprint · Space Jump · LMB Shoot · R Reload · Esc Cursor · Ctrl+Alt Exit'
        : 'Click Game View to Capture Cursor · Esc Toggle Cursor · Ctrl+Alt Exit',
    });
  }

  onUpdate(dt: number): void {
    const rt = this.runtime;
    if (!rt || this._dead) return;

    if (this._fireCooldown > 0) this._fireCooldown = Math.max(0, this._fireCooldown - dt);
    if (this._hitTimer > 0) this._hitTimer = Math.max(0, this._hitTimer - dt);
    if (this._damageFlash > 0) this._damageFlash = Math.max(0, this._damageFlash - dt * 2.2);
    if (this._toastTimer > 0) this._toastTimer = Math.max(0, this._toastTimer - dt);

    // Read native cursor deltas from LuminaEngine InputManager
    if (rt.isCursorCaptured() && rt.input) {
      const delta = rt.input.getMouseDelta();
      if (delta.x !== 0 || delta.y !== 0) {
        this._yaw -= delta.x * this.mouseSensitivity;
        this._pitch = Math.max(-1.35, Math.min(1.35, this._pitch - delta.y * this.mouseSensitivity));
      }
    }

    if (this._reloading) {
      this._reloadTimer -= dt;
      if (this._reloadTimer <= 0) {
        this._reloading = false;
        this._ammo = this.magSize;
        this._slideOffset = 0.04;
        this._playBeep(560, 920, 0.11, 'triangle', 0.22);
      }
    }

    // WASD Movement
    let fwd = 0;
    let right = 0;
    if (this._keys['KeyW'] || this._keys['ArrowUp']) fwd += 1;
    if (this._keys['KeyS'] || this._keys['ArrowDown']) fwd -= 1;
    if (this._keys['KeyD'] || this._keys['ArrowRight']) right += 1;
    if (this._keys['KeyA'] || this._keys['ArrowLeft']) right -= 1;

    const sprinting = (this._keys['ShiftLeft'] || this._keys['ShiftRight']) && fwd > 0;
    const speed = sprinting ? this.sprintSpeed : this.moveSpeed;
    let moving = 0;

    const pos = this.gameObject.transform.position;
    if (fwd !== 0 || right !== 0) {
      const len = Math.hypot(fwd, right);
      fwd /= len;
      right /= len;
      const sinY = Math.sin(this._yaw);
      const cosY = Math.cos(this._yaw);
      pos.x += (-sinY * fwd + cosY * right) * speed * dt;
      pos.z += (-cosY * fwd - sinY * right) * speed * dt;
      pos.x = Math.max(-21.2, Math.min(21.2, pos.x));
      pos.z = Math.max(-21.2, Math.min(21.2, pos.z));
      moving = sprinting ? 1.35 : 1.0;
    }

    // Gravity & Jump
    this._velY -= 17.5 * dt;
    pos.y += this._velY * dt;
    if (pos.y <= this._eyeHeight) {
      pos.y = this._eyeHeight;
      this._velY = 0;
      this._grounded = true;
    }

    this.gameObject.transform.rotation.set(this._pitch, this._yaw, 0, 'YXZ');

    // Animate 3D Pistol Rig children
    this._recoilZ = THREE.MathUtils.lerp(this._recoilZ, 0, Math.min(1, dt * 15));
    this._recoilPitch = THREE.MathUtils.lerp(this._recoilPitch, 0, Math.min(1, dt * 15));
    this._slideOffset = THREE.MathUtils.lerp(this._slideOffset, 0, Math.min(1, dt * 20));
    this._bobTime += dt * (moving > 0 ? 8.5 : 1.6);
    const bob = moving > 0 ? Math.sin(this._bobTime) * 0.012 : Math.sin(this._bobTime) * 0.002;
    const reloadCurve = this._reloading ? Math.sin((1 - this._reloadTimer / 1.15) * Math.PI) : 0;

    if (this._pistolRig) {
      this._pistolRig.transform.position.set(
        0.24,
        -0.21 + bob - reloadCurve * 0.12,
        -0.44 + this._recoilZ
      );
      this._pistolRig.transform.rotation.set(
        this._recoilPitch - reloadCurve * 0.4,
        0,
        reloadCurve * 0.6
      );
    }
    if (this._pistolSlide) {
      this._pistolSlide.transform.position.z = -0.02 + this._slideOffset;
    }
    if (this._flashTimer > 0) {
      this._flashTimer -= dt;
      if (this._flashTimer <= 0 && this._muzzleFlash) {
        this._muzzleFlash.transform.visible = false;
      }
    }

    // Update temporary tracers & impact sparks
    for (let i = this._fx.length - 1; i >= 0; i--) {
      const item = this._fx[i];
      item.life -= dt;
      if (item.vel) {
        item.vel.y -= 11 * dt;
        item.mesh.position.addScaledVector(item.vel, dt);
      }
      if (item.mesh.material) {
        item.mesh.material.opacity = Math.max(0, item.life / item.maxLife);
      }
      if (item.life <= 0) {
        if (rt.scene) rt.scene.remove(item.mesh);
        item.mesh.geometry.dispose();
        item.mesh.material.dispose();
        this._fx.splice(i, 1);
      }
    }

    this._syncHud();
  }

  onDestroy(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this._onKeyDown);
      window.removeEventListener('keyup', this._onKeyUp);
      window.removeEventListener('mousedown', this._onMouseDown);
      window.removeEventListener('mouseup', this._onMouseUp);
      window.removeEventListener('mousemove', this._onMouseMove);
    }
    const rt = this.runtime;
    if (rt) {
      rt.releaseCursor({ showGameCursor: false });
    }
    if (rt && rt.scene && this._fx) {
      for (let i = 0; i < this._fx.length; i++) {
        rt.scene.remove(this._fx[i].mesh);
      }
    }
  }
}
`;

export const ZOMBIE_AI_SCRIPT = `import { Component } from '@lumina-engine/core';

export class ZombieAI extends Component {
  static properties = {
    moveSpeed: { type: 'number', default: 2.8, min: 0.5, max: 12, step: 0.1 },
    maxHp: { type: 'number', default: 80, min: 20, max: 500, step: 5 },
    attackDamage: { type: 'number', default: 14, min: 2, max: 80, step: 1 },
    attackRange: { type: 'number', default: 1.9, min: 0.8, max: 5, step: 0.1 },
    scoreValue: { type: 'number', default: 100, min: 10, max: 1000, step: 10 },
    respawnOnDeath: { type: 'boolean', default: true },
  };

  moveSpeed: number = 2.8;
  maxHp: number = 80;
  attackDamage: number = 14;
  attackRange: number = 1.9;
  scoreValue: number = 100;
  respawnOnDeath: boolean = true;

  onStart(): void {
    this.hp = this.maxHp;
    this.alive = true;
    this._walkPhase = Math.random() * 6.28;
    this._attackCooldown = 0;
    this._flashTimer = 0;
    this._deadTimer = 0;
    this._armL = null;
    this._armR = null;
    this._legL = null;
    this._legR = null;
    this._meshes = [];

    const self = this;
    this.gameObject.transform.traverse((child) => {
      if (child.isMesh) {
        child.userData.zombieAI = self;
        self._meshes.push(child);
      }
      if (child.name === 'Arm_L') self._armL = child;
      if (child.name === 'Arm_R') self._armR = child;
      if (child.name === 'Leg_L') self._legL = child;
      if (child.name === 'Leg_R') self._legR = child;
    });
  }

  takeDamage(amount: number, isHeadshot: boolean, dir: any): void {
    if (!this.alive) return;
    this.hp -= amount;
    this._flashTimer = 0.12;
    for (let i = 0; i < this._meshes.length; i++) {
      const mat = this._meshes[i].material;
      if (mat && mat.emissive && this._meshes[i].userData.lunityTag !== 'ZombieEye') {
        mat.emissive.set('#ef4444');
        mat.emissiveIntensity = 0.85;
      }
    }

    if (dir) {
      this.gameObject.transform.position.x += dir.x * 0.35;
      this.gameObject.transform.position.z += dir.z * 0.35;
    }

    if (this.hp <= 0) {
      this.alive = false;
      this._deadTimer = 0;
      const fps = this.runtime && this.runtime.shared ? this.runtime.shared.fps : null;
      if (fps && fps.onZombieKilled) {
        const pts = isHeadshot ? Math.round(this.scoreValue * 1.5) : this.scoreValue;
        fps.onZombieKilled(pts, isHeadshot);
      }
    }
  }

  _respawnAtEdge(): void {
    const fps = this.runtime && this.runtime.shared ? this.runtime.shared.fps : null;
    const wave = fps && fps.getWave ? fps.getWave() : 1;
    const angle = Math.random() * Math.PI * 2;
    const dist = 17 + Math.random() * 4;
    this.gameObject.transform.position.set(
      Math.max(-20.5, Math.min(20.5, Math.cos(angle) * dist)),
      0,
      Math.max(-20.5, Math.min(20.5, Math.sin(angle) * dist))
    );
    this.gameObject.transform.rotation.set(0, 0, 0);
    this.hp = Math.round(this.maxHp * (1 + (wave - 1) * 0.15));
    this.alive = true;
    this._deadTimer = 0;
  }

  onUpdate(dt: number): void {
    const rt = this.runtime;
    if (!rt) return;

    if (this._flashTimer > 0) {
      this._flashTimer -= dt;
      if (this._flashTimer <= 0) {
        for (let i = 0; i < this._meshes.length; i++) {
          const mat = this._meshes[i].material;
          if (mat && mat.emissive && this._meshes[i].userData.lunityTag !== 'ZombieEye') {
            mat.emissive.set('#000000');
            mat.emissiveIntensity = 0;
          }
        }
      }
    }

    if (!this.alive) {
      this._deadTimer += dt;
      const fall = Math.min(1, this._deadTimer / 0.4);
      this.gameObject.transform.rotation.x = -fall * 1.52;
      if (this._deadTimer > 1.5) {
        this.gameObject.transform.position.y -= dt * 1.2;
      }
      if (this._deadTimer > 2.4 && this.respawnOnDeath) {
        this._respawnAtEdge();
      }
      return;
    }

    const fps = rt.shared ? rt.shared.fps : null;
    if (fps && fps.isAlive && !fps.isAlive()) return;

    const camGo = rt.nodeByName.get('Main Camera');
    if (!camGo) return;

    const targetPos = camGo.transform.position;
    const pos = this.gameObject.transform.position;
    const dx = targetPos.x - pos.x;
    const dz = targetPos.z - pos.z;
    const dist = Math.hypot(dx, dz);

    const wave = fps && fps.getWave ? fps.getWave() : 1;
    const speed = this.moveSpeed * (1 + (wave - 1) * 0.08);

    // Face player
    if (dist > 0.01) {
      this.gameObject.transform.rotation.y = Math.atan2(dx, dz);
    }

    if (dist > this.attackRange * 0.85) {
      pos.x += (dx / dist) * speed * dt;
      pos.z += (dz / dist) * speed * dt;
      pos.x = Math.max(-21, Math.min(21, pos.x));
      pos.z = Math.max(-21, Math.min(21, pos.z));

      this._walkPhase += dt * speed * 2.6;
      const swing = Math.sin(this._walkPhase) * 0.52;
      if (this._legL) this._legL.rotation.x = swing;
      if (this._legR) this._legR.rotation.x = -swing;
      if (this._armL) this._armL.rotation.x = Math.sin(this._walkPhase) * 0.14;
      if (this._armR) this._armR.rotation.x = -Math.sin(this._walkPhase) * 0.14;
    }

    if (this._attackCooldown > 0) this._attackCooldown -= dt;
    if (dist <= this.attackRange && this._attackCooldown <= 0) {
      this._attackCooldown = 1.05;
      if (fps && fps.damagePlayer) {
        fps.damagePlayer(this.attackDamage);
      }
    }
  }
}
`;

function makeNode(partial: Partial<SceneNodeData> & { id: string; name: string }): SceneNodeData {
  return {
    parentId: null,
    active: true,
    visible: true,
    locked: false,
    tag: 'Untagged',
    layer: 0,
    staticFlags: { batching: false, lod: false, navigation: false, occlusion: false },
    transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
    components: [],
    ...partial,
  };
}

function buildZombieNodes(opts: {
  idPrefix: string;
  name: string;
  position: [number, number, number];
  rotationY?: number;
  scale?: number;
  skinColor: string;
  shirtColor: string;
  eyeColor: string;
  moveSpeed: number;
  maxHp: number;
  attackDamage: number;
  scoreValue: number;
}): SceneNodeData[] {
  const s = opts.scale ?? 1;
  const rootId = `${opts.idPrefix}-root`;
  return [
    makeNode({
      id: rootId,
      name: opts.name,
      tag: 'Zombie',
      transform: {
        position: opts.position,
        rotation: [0, opts.rotationY ?? 0, 0],
        scale: [s, s, s],
      },
      components: [
        {
          id: `${opts.idPrefix}-ai`,
          type: 'ZombieAI',
          enabled: true,
          props: {
            moveSpeed: opts.moveSpeed,
            maxHp: opts.maxHp,
            attackDamage: opts.attackDamage,
            attackRange: 1.9 * s,
            scoreValue: opts.scoreValue,
            respawnOnDeath: true,
          },
        },
      ],
    }),
    makeNode({
      id: `${opts.idPrefix}-torso`,
      name: 'Torso',
      parentId: rootId,
      tag: 'Zombie',
      transform: { position: [0, 1.18, 0], rotation: [0, 0, 0], scale: [0.58, 0.72, 0.3] },
      primitive: 'box',
      material: {
        color: opts.shirtColor,
        roughness: 0.9,
        metalness: 0.04,
        emissive: '#000000',
        emissiveIntensity: 0,
        wireframe: false,
      },
    }),
    makeNode({
      id: `${opts.idPrefix}-head`,
      name: 'Head',
      parentId: rootId,
      tag: 'ZombieHead',
      transform: { position: [0, 1.74, 0.02], rotation: [0, 0, 0], scale: [0.42, 0.42, 0.42] },
      primitive: 'box',
      material: {
        color: opts.skinColor,
        roughness: 0.82,
        metalness: 0.05,
        emissive: '#000000',
        emissiveIntensity: 0,
        wireframe: false,
      },
    }),
    makeNode({
      id: `${opts.idPrefix}-eye-l`,
      name: 'Eye_L',
      parentId: `${opts.idPrefix}-head`,
      tag: 'ZombieEye',
      transform: { position: [-0.22, 0.1, 0.52], rotation: [0, 0, 0], scale: [0.2, 0.12, 0.08] },
      primitive: 'box',
      material: {
        color: opts.eyeColor,
        roughness: 0.2,
        metalness: 0,
        emissive: opts.eyeColor,
        emissiveIntensity: 2.2,
        wireframe: false,
      },
    }),
    makeNode({
      id: `${opts.idPrefix}-eye-r`,
      name: 'Eye_R',
      parentId: `${opts.idPrefix}-head`,
      tag: 'ZombieEye',
      transform: { position: [0.22, 0.1, 0.52], rotation: [0, 0, 0], scale: [0.2, 0.12, 0.08] },
      primitive: 'box',
      material: {
        color: opts.eyeColor,
        roughness: 0.2,
        metalness: 0,
        emissive: opts.eyeColor,
        emissiveIntensity: 2.2,
        wireframe: false,
      },
    }),
    makeNode({
      id: `${opts.idPrefix}-arm-l`,
      name: 'Arm_L',
      parentId: rootId,
      tag: 'Zombie',
      transform: { position: [-0.39, 1.42, 0.3], rotation: [0, 0, 0], scale: [0.18, 0.18, 0.72] },
      primitive: 'box',
      material: {
        color: opts.skinColor,
        roughness: 0.84,
        metalness: 0.04,
        emissive: '#000000',
        emissiveIntensity: 0,
        wireframe: false,
      },
    }),
    makeNode({
      id: `${opts.idPrefix}-arm-r`,
      name: 'Arm_R',
      parentId: rootId,
      tag: 'Zombie',
      transform: { position: [0.39, 1.42, 0.3], rotation: [0, 0, 0], scale: [0.18, 0.18, 0.72] },
      primitive: 'box',
      material: {
        color: opts.skinColor,
        roughness: 0.84,
        metalness: 0.04,
        emissive: '#000000',
        emissiveIntensity: 0,
        wireframe: false,
      },
    }),
    makeNode({
      id: `${opts.idPrefix}-leg-l`,
      name: 'Leg_L',
      parentId: rootId,
      tag: 'Zombie',
      transform: { position: [-0.16, 0.42, 0], rotation: [0, 0, 0], scale: [0.22, 0.84, 0.24] },
      primitive: 'box',
      material: {
        color: '#1f2937',
        roughness: 0.92,
        metalness: 0.04,
        emissive: '#000000',
        emissiveIntensity: 0,
        wireframe: false,
      },
    }),
    makeNode({
      id: `${opts.idPrefix}-leg-r`,
      name: 'Leg_R',
      parentId: rootId,
      tag: 'Zombie',
      transform: { position: [0.16, 0.42, 0], rotation: [0, 0, 0], scale: [0.22, 0.84, 0.24] },
      primitive: 'box',
      material: {
        color: '#1f2937',
        roughness: 0.92,
        metalness: 0.04,
        emissive: '#000000',
        emissiveIntensity: 0,
        wireframe: false,
      },
    }),
  ];
}

export function buildZombieFpsScene(sceneName = 'ZombieFPS_Arena'): LunitySceneDocument {
  const nodes: SceneNodeData[] = [
    // 1. Player First-Person Camera + ZombieFpsPlayer Script
    makeNode({
      id: 'node-main-camera',
      name: 'Main Camera',
      tag: 'MainCamera',
      layer: 1,
      transform: { position: [0, 1.7, 9], rotation: [0, 0, 0], scale: [1, 1, 1] },
      camera: { fov: 72, near: 0.05, far: 300, isMain: true, clearColor: '#0b101d' },
      components: [
        {
          id: 'cmp-fps-cam',
          type: 'CameraComponent',
          enabled: true,
          props: { fov: 72, near: 0.05, far: 300, isMain: true },
        },
        {
          id: 'cmp-fps-player',
          type: 'ZombieFpsPlayer',
          enabled: true,
          props: {
            moveSpeed: 6.2,
            sprintSpeed: 9.0,
            mouseSensitivity: 0.0024,
            magSize: 12,
            pistolDamage: 38,
            headshotMultiplier: 2.5,
            playerMaxHp: 100,
          },
        },
      ],
    }),

    // 2. First-Person 3D Pistol Rig (child of Main Camera — fully inspectable!)
    makeNode({
      id: 'node-pistol-rig',
      name: 'Pistol_Rig',
      parentId: 'node-main-camera',
      tag: 'Weapon',
      transform: { position: [0.24, -0.21, -0.44], rotation: [0, 0, 0], scale: [1, 1, 1] },
    }),
    makeNode({
      id: 'node-player-flashlight',
      name: 'Player_Flashlight',
      parentId: 'node-main-camera',
      tag: 'Weapon',
      transform: { position: [0.15, -0.08, -0.2], rotation: [0, 0, 0], scale: [1, 1, 1] },
      light: { kind: 'point', color: '#e0f2fe', intensity: 4.5, range: 18, castShadow: false },
    }),
    makeNode({
      id: 'node-pistol-frame',
      name: 'Pistol_Frame',
      parentId: 'node-pistol-rig',
      tag: 'Weapon',
      transform: { position: [0, 0.01, -0.02], rotation: [0, 0, 0], scale: [0.056, 0.045, 0.25] },
      primitive: 'box',
      material: {
        color: '#273244',
        roughness: 0.32,
        metalness: 0.72,
        emissive: '#000000',
        emissiveIntensity: 0,
        wireframe: false,
      },
    }),
    makeNode({
      id: 'node-pistol-slide',
      name: 'Pistol_Slide',
      parentId: 'node-pistol-rig',
      tag: 'Weapon',
      transform: { position: [0, 0.052, -0.02], rotation: [0, 0, 0], scale: [0.06, 0.048, 0.27] },
      primitive: 'box',
      material: {
        color: '#94a3b8',
        roughness: 0.24,
        metalness: 0.78,
        emissive: '#1e293b',
        emissiveIntensity: 0.15,
        wireframe: false,
      },
    }),
    makeNode({
      id: 'node-pistol-barrel',
      name: 'Pistol_Barrel',
      parentId: 'node-pistol-rig',
      tag: 'Weapon',
      transform: { position: [0, 0.046, -0.155], rotation: [90, 0, 0], scale: [0.024, 0.08, 0.024] },
      primitive: 'cylinder',
      material: {
        color: '#0f172a',
        roughness: 0.25,
        metalness: 0.9,
        emissive: '#000000',
        emissiveIntensity: 0,
        wireframe: false,
      },
    }),
    makeNode({
      id: 'node-pistol-grip',
      name: 'Pistol_Grip',
      parentId: 'node-pistol-rig',
      tag: 'Weapon',
      transform: { position: [0, -0.06, 0.06], rotation: [15, 0, 0], scale: [0.046, 0.145, 0.068] },
      primitive: 'box',
      material: {
        color: '#18181b',
        roughness: 0.88,
        metalness: 0.12,
        emissive: '#000000',
        emissiveIntensity: 0,
        wireframe: false,
      },
    }),
    makeNode({
      id: 'node-pistol-sight',
      name: 'Pistol_Sight_Front',
      parentId: 'node-pistol-rig',
      tag: 'Weapon',
      transform: { position: [0, 0.078, -0.14], rotation: [0, 0, 0], scale: [0.01, 0.012, 0.012] },
      primitive: 'box',
      material: {
        color: '#22c55e',
        roughness: 0.2,
        metalness: 0,
        emissive: '#22c55e',
        emissiveIntensity: 2.2,
        wireframe: false,
      },
    }),
    makeNode({
      id: 'node-pistol-flash',
      name: 'Pistol_MuzzleFlash',
      parentId: 'node-pistol-rig',
      tag: 'Weapon',
      transform: { position: [0, 0.048, -0.22], rotation: [0, 0, 0], scale: [0.09, 0.09, 0.14] },
      primitive: 'cone',
      material: {
        color: '#fde047',
        roughness: 0.1,
        metalness: 0,
        emissive: '#f59e0b',
        emissiveIntensity: 3.0,
        wireframe: false,
      },
    }),

    // 3. Lighting (Moonlight + 4 Warm Courtyard Lamps)
    makeNode({
      id: 'node-moon-light',
      name: 'Moon Directional Light',
      transform: { position: [12, 20, 10], rotation: [-50, 32, 0], scale: [1, 1, 1] },
      light: { kind: 'directional', color: '#dbeafe', intensity: 2.3, castShadow: true },
    }),
    ...([
      ['lamp-1', 'Courtyard_Lamp_NW', [-10, 6.5, -10]],
      ['lamp-2', 'Courtyard_Lamp_NE', [10, 6.5, -10]],
      ['lamp-3', 'Courtyard_Lamp_SW', [-10, 6.5, 10]],
      ['lamp-4', 'Courtyard_Lamp_SE', [10, 6.5, 10]],
    ] as Array<[string, string, [number, number, number]]>).map(([id, name, pos]) =>
      makeNode({
        id: `node-${id}`,
        name,
        tag: 'Environment',
        transform: { position: pos, rotation: [0, 0, 0], scale: [0.45, 0.45, 0.45] },
        primitive: 'sphere',
        material: {
          color: '#fef08a',
          roughness: 0.1,
          metalness: 0,
          emissive: '#f59e0b',
          emissiveIntensity: 2.4,
          wireframe: false,
        },
        light: { kind: 'point', color: '#fde68a', intensity: 28, range: 32, castShadow: false },
      })
    ),

    // 4. Arena Floor & Perimeter Walls
    makeNode({
      id: 'node-arena-floor',
      name: 'Arena_Floor',
      tag: 'Ground',
      staticFlags: { batching: true, lod: false, navigation: true, occlusion: true },
      transform: { position: [0, -0.25, 0], rotation: [0, 0, 0], scale: [46, 0.5, 46] },
      primitive: 'box',
      material: {
        color: '#334155',
        roughness: 0.85,
        metalness: 0.08,
        emissive: '#000000',
        emissiveIntensity: 0,
        wireframe: false,
      },
      components: [
        { id: 'cmp-floor-col', type: 'BoxCollider', enabled: true, props: { size: [46, 0.5, 46] } },
      ],
    }),
    ...([
      ['wall-n', 'Wall_North', [0, 2.2, -23], [46, 4.4, 1.2]],
      ['wall-s', 'Wall_South', [0, 2.2, 23], [46, 4.4, 1.2]],
      ['wall-w', 'Wall_West', [-23, 2.2, 0], [1.2, 4.4, 46]],
      ['wall-e', 'Wall_East', [23, 2.2, 0], [1.2, 4.4, 46]],
    ] as Array<[string, string, [number, number, number], [number, number, number]]>).map(
      ([id, name, pos, scale]) =>
        makeNode({
          id: `node-${id}`,
          name,
          tag: 'Environment',
          staticFlags: { batching: true, lod: false, navigation: true, occlusion: true },
          transform: { position: pos, rotation: [0, 0, 0], scale },
          primitive: 'box',
          material: {
            color: '#475569',
            roughness: 0.84,
            metalness: 0.1,
            emissive: '#000000',
            emissiveIntensity: 0,
            wireframe: false,
          },
          components: [{ id: `cmp-${id}`, type: 'BoxCollider', enabled: true, props: { size: scale } }],
        })
    ),

    // 5. Tactical Cover Pillars, Crates & Red Barrels
    ...([
      ['pillar-nw', 'Pillar_NW', [-10, 2.2, -10], [2.4, 4.4, 2.4], '#3f4756'],
      ['pillar-ne', 'Pillar_NE', [10, 2.2, -10], [2.4, 4.4, 2.4], '#3f4756'],
      ['pillar-sw', 'Pillar_SW', [-10, 2.2, 10], [2.4, 4.4, 2.4], '#3f4756'],
      ['pillar-se', 'Pillar_SE', [10, 2.2, 10], [2.4, 4.4, 2.4], '#3f4756'],
      ['crate-1', 'Cover_Crate_Left', [-5.5, 0.75, 1.5], [1.5, 1.5, 2.6], '#92400e'],
      ['crate-2', 'Cover_Crate_Right', [5.5, 0.75, 1.5], [1.5, 1.5, 2.6], '#92400e'],
      ['crate-3', 'Cover_Crate_North', [0, 0.85, -13], [3.6, 1.7, 1.8], '#78350f'],
      ['crate-4', 'Cover_Crate_South', [0, 0.85, 15], [3.6, 1.7, 1.8], '#78350f'],
    ] as Array<[string, string, [number, number, number], [number, number, number], string]>).map(
      ([id, name, pos, scale, color]) =>
        makeNode({
          id: `node-${id}`,
          name,
          tag: 'Prop',
          staticFlags: { batching: true, lod: false, navigation: true, occlusion: true },
          transform: { position: pos, rotation: [0, 0, 0], scale },
          primitive: 'box',
          material: {
            color,
            roughness: 0.76,
            metalness: 0.12,
            emissive: '#000000',
            emissiveIntensity: 0,
            wireframe: false,
          },
          components: [{ id: `cmp-${id}`, type: 'BoxCollider', enabled: true, props: { size: scale } }],
        })
    ),
    ...([
      ['barrel-1', 'Red_Barrel_1', [-4.2, 0.65, -2.5]],
      ['barrel-2', 'Red_Barrel_2', [4.2, 0.65, -2.5]],
    ] as Array<[string, string, [number, number, number]]>).map(([id, name, pos]) =>
      makeNode({
        id: `node-${id}`,
        name,
        tag: 'Prop',
        transform: { position: pos, rotation: [0, 0, 0], scale: [0.8, 1.3, 0.8] },
        primitive: 'cylinder',
        material: {
          color: '#b91c1c',
          roughness: 0.42,
          metalness: 0.55,
          emissive: '#000000',
          emissiveIntensity: 0,
          wireframe: false,
        },
      })
    ),

    // 6. Approaching Zombies (editable in Hierarchy & Inspector!)
    ...buildZombieNodes({
      idPrefix: 'z1',
      name: 'Zombie_Walker_1',
      position: [0, 0, -6.5],
      skinColor: '#5c7c52',
      shirtColor: '#374151',
      eyeColor: '#ef4444',
      moveSpeed: 2.6,
      maxHp: 75,
      attackDamage: 14,
      scoreValue: 100,
    }),
    ...buildZombieNodes({
      idPrefix: 'z2',
      name: 'Zombie_Walker_2',
      position: [-6.5, 0, -9.5],
      skinColor: '#638457',
      shirtColor: '#334155',
      eyeColor: '#ef4444',
      moveSpeed: 2.8,
      maxHp: 75,
      attackDamage: 14,
      scoreValue: 100,
    }),
    ...buildZombieNodes({
      idPrefix: 'z3',
      name: 'Zombie_Walker_3',
      position: [6.8, 0, -9.5],
      skinColor: '#58754e',
      shirtColor: '#3f3f46',
      eyeColor: '#ef4444',
      moveSpeed: 2.7,
      maxHp: 75,
      attackDamage: 14,
      scoreValue: 100,
    }),
    ...buildZombieNodes({
      idPrefix: 'z4',
      name: 'Zombie_Runner_1',
      position: [-12, 0, -4],
      scale: 0.92,
      skinColor: '#6f8e56',
      shirtColor: '#7f1d1d',
      eyeColor: '#facc15',
      moveSpeed: 4.3,
      maxHp: 55,
      attackDamage: 11,
      scoreValue: 150,
    }),
    ...buildZombieNodes({
      idPrefix: 'z5',
      name: 'Zombie_Brute_1',
      position: [11, 0, -15],
      scale: 1.32,
      skinColor: '#486044',
      shirtColor: '#27272a',
      eyeColor: '#f97316',
      moveSpeed: 2.1,
      maxHp: 180,
      attackDamage: 24,
      scoreValue: 260,
    }),
  ];

  return {
    format: 'luscene',
    version: 1,
    name: sceneName,
    environment: {
      preset: 'night',
      ambientColor: '#94a3b8',
      ambientIntensity: 1.15,
      fogEnabled: true,
      fogColor: '#131c2e',
      fogNear: 18,
      fogFar: 75,
    },
    nodes,
  };
}

export function buildZombieWalkerPrefab(): LunityPrefabFile {
  const nodes = buildZombieNodes({
    idPrefix: 'prefab-zombie',
    name: 'Zombie_Walker',
    position: [0, 0, 0],
    skinColor: '#5c7c52',
    shirtColor: '#374151',
    eyeColor: '#ef4444',
    moveSpeed: 2.8,
    maxHp: 75,
    attackDamage: 14,
    scoreValue: 100,
  });
  return {
    format: 'luprefab',
    version: 1,
    name: 'Zombie_Walker',
    rootNodeId: nodes[0].id,
    nodes,
  };
}

export function buildZombieFpsHud(): GameUiCanvasDoc {
  return {
    format: 'luui',
    version: 1,
    name: 'ZombieFPS_HUD',
    renderMode: 'screen-overlay',
    showInGameView: false, // Driven live by ZombieFpsPlayer runtime HUD during Play Mode
    widgets: [
      {
        id: 'hud-hp',
        name: 'Player HP Bar',
        kind: 'progressbar',
        anchor: 'bottom-left',
        offsetX: 16,
        offsetY: -16,
        width: 180,
        height: 26,
        text: 'HP 100 / 100',
        value: 100,
        bgColor: '#22c55e',
        textColor: '#ffffff',
        eventBinding: 'player:hpChanged',
        visible: true,
      },
      {
        id: 'hud-ammo',
        name: 'Pistol Ammo',
        kind: 'panel',
        anchor: 'bottom-right',
        offsetX: -16,
        offsetY: -16,
        width: 150,
        height: 36,
        text: '9mm PISTOL: 12 / ∞',
        value: 12,
        bgColor: 'rgba(15,23,42,0.85)',
        textColor: '#38bdf8',
        eventBinding: 'weapon:ammoChanged',
        visible: true,
      },
      {
        id: 'hud-wave',
        name: 'Wave & Kills',
        kind: 'text',
        anchor: 'top-left',
        offsetX: 16,
        offsetY: 44,
        width: 190,
        height: 28,
        text: 'WAVE 1 · KILLS 0',
        value: 1,
        bgColor: 'rgba(15,23,42,0.8)',
        textColor: '#facc15',
        eventBinding: 'wave:changed',
        visible: true,
      },
    ],
  };
}

export function buildZombieFpsInitialFiles(): Array<[string, string]> {
  const sceneDoc = buildZombieFpsScene('Main');
  const prefab = buildZombieWalkerPrefab();
  const hud = buildZombieFpsHud();

  return [
    ['Scenes/Main.luscene', JSON.stringify(sceneDoc, null, 2)],
    ['Scripts/ZombieFpsPlayer.ts', ZOMBIE_FPS_PLAYER_SCRIPT],
    ['Scripts/ZombieAI.ts', ZOMBIE_AI_SCRIPT],
    ['Prefabs/Zombie_Walker.luprefab.json', JSON.stringify(prefab, null, 2)],
    ['UI/GameHUD.luui.json', JSON.stringify(hud, null, 2)],
    [
      'ProjectSettings/Layers.json',
      JSON.stringify(
        {
          layers: ['Default', 'Player', 'Zombie', 'Environment', 'UI', 'Weapon'],
          tags: [
            'Untagged',
            'MainCamera',
            'Player',
            'Weapon',
            'Zombie',
            'ZombieHead',
            'ZombieEye',
            'Ground',
            'Prop',
            'Environment',
          ],
        },
        null,
        2
      ),
    ],
  ];
}
