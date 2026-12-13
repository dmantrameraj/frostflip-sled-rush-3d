import * as THREE from 'three';
import {
  BIOME_VISUALS,
  LEVELS,
  SKINS,
  SLEDS,
  TRACK_HALF_WIDTH,
  WEATHER_PROFILES,
} from './config';
import { sound } from './audio';
import { analytics } from './analytics';
import {
  loadGhostRun,
  sampleGhostPosition,
  saveGhostRunIfBest,
} from './ghost';
import { triggerHaptic } from './haptics';
import {
  buildCanyonMesa,
  buildCityTower,
  buildFinishArch,
  buildGhostMesh,
  buildObstacleMesh,
  buildRiderRig,
  buildSceneryAnimal,
  cachedMat,
  stdMat,
  type RiderRig,
  type SceneryAnimalKind,
} from './meshes';
import { generateTrackChunk, getEndlessBiomeForChunk } from './trackGenerator';
import {
  computePropellerDelta,
  computeTargetRpm,
  getSlingshotSweetSpotMin,
  smoothRpm,
  stepWeatherIntensity,
  wrapLocalCoord,
} from './weatherRpm';
import type {
  BiomeId,
  BiomeSegment,
  CalloutEvent,
  GameMode,
  GamePhase,
  GhostSample,
  RunTelemetry,
  SaveData,
  SceneryId,
  SkinId,
  SledId,
  TrackItem,
  WeatherId,
} from '../types/game';

const SLOPE_GRADE = 0.22;
const SLOPE_ANGLE = Math.atan(SLOPE_GRADE);
const SLOPE_COS = Math.cos(SLOPE_ANGLE);

interface ActiveMeshEntry {
  item: TrackItem;
  mesh: THREE.Group;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export interface EngineCallbacks {
  onPhaseChange: (phase: GamePhase) => void;
  onTelemetry: (t: RunTelemetry) => void;
  onCallout: (c: CalloutEvent) => void;
  onFinishRun: (finishedLevel: boolean) => void;
}

export class SledRushEngine {
  private container: HTMLElement;
  private canvas: HTMLCanvasElement;
  private speedLinesEl: HTMLElement;
  private callbacks: EngineCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;

  private trackFloorGroup = new THREE.Group();
  private obstaclesGroup = new THREE.Group();
  private slingshotGroup = new THREE.Group();
  private particleGroup = new THREE.Group();
  private finishArch: THREE.Group | null = null;
  private avalancheMesh: THREE.Group | null = null;
  private landingRing!: THREE.Mesh;
  private shockwaveRing!: THREE.Mesh;
  private shockwaveLife = 0;
  private ghostMesh!: THREE.Group;
  private snowPoints!: THREE.Points;
  private snowPositions!: Float32Array;
  private garageShowcase = false;
  private resizeObserver: ResizeObserver | null = null;
  private currentWeather: WeatherId = 'crisp_snow';
  private weatherIntensity = 0.35;
  private lightningCooldown = 3.8;
  private lightningFlash = 0;

  private ropeLeft!: THREE.Mesh;
  private ropeRight!: THREE.Mesh;
  private rider!: RiderRig;
  private particles: Particle[] = [];

  private ghostPlaybackSamples: GhostSample[] | null = null;
  private ghostRecordSamples: GhostSample[] = [];
  private runTimeSeconds = 0;
  private lastGhostSampleTime = -1;
  private grindTickTimer = 0;

  private activeEntries: ActiveMeshEntry[] = [];
  private segments: BiomeSegment[] = [];
  private floorChunks: {
    endZ: number;
    group: THREE.Group;
    animals: { mesh: THREE.Group; baseY: number; phase: number }[];
    ripples: { mesh: THREE.Mesh; baseZ: number; minZ: number; maxZ: number }[];
  }[] = [];
  private animatedAnimals: { mesh: THREE.Group; baseY: number; phase: number }[] = [];
  private riverRipples: { mesh: THREE.Mesh; baseZ: number; minZ: number; maxZ: number }[] = [];
  private nextGenZ = 0;
  private nextItemId = 1;
  private endlessChunkIndex = 0;

  private phase: GamePhase = 'menu';
  private save!: SaveData;
  private telemetry!: RunTelemetry;

  // Physics state
  private riderX = 0;
  private riderTargetX = 0;
  private riderY = 0;
  private riderZ = 0;
  private velX = 0;
  private velY = 0;
  private speedZ = 0;
  private flipAngle = 0;
  private flipsInCurrentJump = 0;
  private wasAirborne = false;
  private boostTimer = 0;
  private invincibleTimer = 0;
  private comboTimer = 0;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private jumpHoldActive = false;
  private cameraShake = 0;
  private avalancheZ = -28;
  private elapsedTime = 0;

  // Slingshot state
  private slingshotHolding = false;
  private slingshotDir = 1;
  private slingshotDragStartY: number | null = null;
  private slingshotDragged = false;
  private slingshotTargetPower = 0;

  // Input state
  private pointerDown = false;
  private pointerDownX = 0;
  private pointerDownAtMs = 0;
  private lastPointerX = 0;
  private keysDown = new Set<string>();

  private rafId = 0;
  private lastFrameMs = 0;
  private disposed = false;

  constructor(
    canvas: HTMLCanvasElement,
    container: HTMLElement,
    speedLinesEl: HTMLElement,
    save: SaveData,
    callbacks: EngineCallbacks,
  ) {
    this.canvas = canvas;
    this.container = container;
    this.speedLinesEl = speedLinesEl;
    this.save = save;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcbeafe);
    this.scene.fog = new THREE.Fog(0xcbeafe, 45, 145);

    this.camera = new THREE.PerspectiveCamera(62, 9 / 16, 0.3, 220);
    this.camera.position.set(0, 5.2, -10.5);

    const hemi = new THREE.HemisphereLight(0xffffff, 0x93c5fd, 0.95);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.25);
    this.sunLight.position.set(18, 32, -12);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 110;
    const d = 26;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.scene.add(
      this.trackFloorGroup,
      this.obstaclesGroup,
      this.slingshotGroup,
      this.particleGroup,
    );

    this.buildSlingshotPosts();
    this.buildAvalancheMesh();
    this.buildLandingAndGhost();
    this.buildSnowfall();
    this.rebuildRider();
    this.initParticlePool();
    this.resetTelemetry('level', 1);
    this.applyBiomeVisuals('alpine');

    this.handleResize();
    this.bindInputs();
    this.lastFrameMs = performance.now();
    this.loop(this.lastFrameMs);
  }

  public updateSave(save: SaveData): void {
    this.save = save;
    const targetSled = this.previewSledId ?? save.equippedSled;
    const targetSkin = this.previewSkinId ?? save.equippedSkin;
    if (targetSled !== this.renderedSledId || targetSkin !== this.renderedSkinId) {
      this.rebuildRider();
    }
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  public getTelemetry(): RunTelemetry {
    return { ...this.telemetry };
  }

  private previewSledId: SledId | null = null;
  private previewSkinId: SkinId | null = null;
  private renderedSledId: SledId | null = null;
  private renderedSkinId: SkinId | null = null;

  private rebuildRider(): void {
    if (this.rider) {
      this.scene.remove(this.rider.root);
    }
    const activeSledId = this.previewSledId ?? this.save.equippedSled;
    const activeSkinId = this.previewSkinId ?? this.save.equippedSkin;
    const sled = SLEDS.find((s) => s.id === activeSledId) ?? SLEDS[0];
    const skin = SKINS.find((s) => s.id === activeSkinId) ?? SKINS[0];
    this.renderedSledId = sled.id;
    this.renderedSkinId = skin.id;
    this.rider = buildRiderRig(sled, skin);
    this.rider.root.position.set(this.riderX, this.riderY, this.riderZ);
    if (this.garageShowcase) {
      this.rider.root.rotation.set(0.08, this.elapsedTime * 1.15, 0);
    } else {
      this.rider.root.rotation.set(SLOPE_ANGLE, 0, 0);
    }
    this.scene.add(this.rider.root);
  }

  public previewSled(sledId: SledId | null): void {
    if (this.previewSledId === sledId) return;
    this.previewSledId = sledId;
    this.rebuildRider();
  }

  public previewSkin(skinId: SkinId | null): void {
    if (this.previewSkinId === skinId) return;
    this.previewSkinId = skinId;
    this.rebuildRider();
  }

  private buildSlingshotPosts(): void {
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x78350f,
      roughness: 0.8,
      flatShading: true,
    });
    const postBaseY = -1.5 * SLOPE_GRADE;
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.34, 3.2, 8),
        postMat,
      );
      post.position.set(side * 3.1, postBaseY + 1.5, 1.5);
      post.castShadow = true;
      this.slingshotGroup.add(post);

      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.34, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, flatShading: true }),
      );
      cap.position.set(side * 3.1, postBaseY + 3.1, 1.5);
      this.slingshotGroup.add(cap);
    }

    const ropeMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const ropeGeo = new THREE.CylinderGeometry(0.08, 0.08, 1, 6);
    ropeGeo.rotateX(Math.PI / 2);

    this.ropeLeft = new THREE.Mesh(ropeGeo, ropeMat);
    this.ropeRight = new THREE.Mesh(ropeGeo, ropeMat);
    this.slingshotGroup.add(this.ropeLeft, this.ropeRight);
  }

  private buildLandingAndGhost(): void {
    const ringGeo = new THREE.RingGeometry(0.55, 0.9, 18);
    ringGeo.rotateX(-Math.PI / 2 + SLOPE_ANGLE);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
    });
    this.landingRing = new THREE.Mesh(ringGeo, ringMat);
    this.landingRing.visible = false;
    this.scene.add(this.landingRing);

    this.ghostMesh = buildGhostMesh();
    this.ghostMesh.visible = false;
    this.scene.add(this.ghostMesh);

    const pulseGeo = new THREE.RingGeometry(0.9, 1.35, 24);
    pulseGeo.rotateX(-Math.PI / 2 + SLOPE_ANGLE);
    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    this.shockwaveRing = new THREE.Mesh(pulseGeo, pulseMat);
    this.shockwaveRing.visible = false;
    this.scene.add(this.shockwaveRing);
  }

  private makeWeatherSpriteTexture(): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const size = 32;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    const g = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  private buildSnowfall(): void {
    const count = 210;
    this.snowPositions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 32;
      this.snowPositions[i * 3 + 1] = -3 + Math.random() * 18;
      this.snowPositions[i * 3 + 2] = -8 + Math.random() * 44;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    const spriteTex = this.makeWeatherSpriteTexture();
    const mat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.24,
      map: spriteTex ?? undefined,
      alphaTest: 0.04,
      depthWrite: false,
      transparent: true,
      opacity: 0.35,
    });
    this.snowPoints = new THREE.Points(geo, mat);
    this.snowPoints.frustumCulled = false;
    this.scene.add(this.snowPoints);
  }

  private triggerShockwave(colorHex: number): void {
    this.shockwaveLife = 0.42;
    this.shockwaveRing.visible = true;
    this.shockwaveRing.position.set(this.riderX, this.riderY + 0.15, this.riderZ);
    this.shockwaveRing.scale.setScalar(0.7);
    const mat = this.shockwaveRing.material as THREE.MeshBasicMaterial;
    mat.color.setHex(colorHex);
    mat.opacity = 0.85;
  }

  public setGarageShowcase(active: boolean): void {
    this.garageShowcase = active;
    if (!active) {
      if (this.previewSledId !== null || this.previewSkinId !== null) {
        this.previewSledId = null;
        this.previewSkinId = null;
        this.rebuildRider();
      }
      if (this.phase === 'menu') {
        this.rider.root.rotation.set(SLOPE_ANGLE, 0, 0);
      }
    }
  }

  private buildAvalancheMesh(): void {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.9,
      flatShading: true,
    });
    for (let i = -3; i <= 3; i++) {
      const ball = new THREE.Mesh(
        new THREE.DodecahedronGeometry(3.1 + (Math.abs(i) % 2) * 0.7, 1),
        mat,
      );
      ball.position.set(i * 2.5, 2.2 + (Math.abs(i) % 2) * 0.6, (Math.abs(i) % 2) * -0.8);
      g.add(ball);
    }
    g.visible = false;
    this.avalancheMesh = g;
    this.scene.add(g);
  }

  private initParticlePool(): void {
    const geo = new THREE.BoxGeometry(0.26, 0.26, 0.26);
    for (let i = 0; i < 65; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.particleGroup.add(mesh);
      this.particles.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
      });
    }
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    color: number,
    spread = 3.5,
  ): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.life > 0) continue;
      p.mesh.visible = true;
      p.mesh.position.set(x, y, z);
      (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
      p.vx = (Math.random() - 0.5) * spread;
      p.vy = Math.random() * spread * 0.9 + 1.2;
      p.vz = (Math.random() - 0.5) * spread - 1.5;
      p.maxLife = 0.35 + Math.random() * 0.3;
      p.life = p.maxLife;
      spawned++;
      if (spawned >= count) break;
    }
  }

  private applyBiomeVisuals(biome: BiomeId, weather?: WeatherId): void {
    const resolvedWeather: WeatherId =
      weather ??
      (biome === 'city'
        ? 'thunderstorm'
        : biome === 'halfpipe'
          ? 'aurora_night'
          : biome === 'canyon'
            ? 'dust_squall'
            : 'crisp_snow');
    this.currentWeather = resolvedWeather;
    const wp = WEATHER_PROFILES[resolvedWeather];
    this.scene.background = new THREE.Color(wp.fogColor);
    this.scene.fog = new THREE.Fog(wp.fogColor, wp.fogNear, wp.fogFar);
    this.container.style.background = `linear-gradient(180deg, ${wp.skyTop} 0%, ${wp.skyBottom} 65%)`;
    if (this.snowPoints) {
      const mat = this.snowPoints.material as THREE.PointsMaterial;
      mat.color.setHex(wp.particleColor);
      mat.size = wp.particleSize;
    }
    this.weatherIntensity = this.phase === 'menu' ? 0.55 : 0.18;
    this.lightningCooldown = 3.2 + Math.random() * 2.5;
    this.lightningFlash = 0;
  }

  public previewStageEnvironment(
    biome: BiomeId,
    weather: WeatherId,
    scenery?: SceneryId,
  ): void {
    if (this.phase !== 'menu') return;
    this.applyBiomeVisuals(biome, weather);
    while (this.trackFloorGroup.children.length > 0) {
      this.trackFloorGroup.remove(this.trackFloorGroup.children[0]);
    }
    this.animatedAnimals = [];
    this.riverRipples = [];
    this.addFloorSegmentVisual(-10, 140, biome, scenery);
  }

  private clearWorld(): void {
    for (const entry of this.activeEntries) {
      this.obstaclesGroup.remove(entry.mesh);
    }
    this.activeEntries = [];
    this.floorChunks = [];
    this.animatedAnimals = [];
    this.riverRipples = [];
    while (this.trackFloorGroup.children.length > 0) {
      const child = this.trackFloorGroup.children[0];
      this.trackFloorGroup.remove(child);
    }
    if (this.finishArch) {
      this.scene.remove(this.finishArch);
      this.finishArch = null;
    }
    this.segments = [];
    this.nextGenZ = 0;
    this.nextItemId = 1;
    this.endlessChunkIndex = 0;
  }

  private resolveScenery(biome: BiomeId, scenery?: SceneryId): SceneryId {
    if (scenery) return scenery;
    if (biome === 'city') return 'city_skyline';
    if (biome === 'canyon') return 'canyon_river';
    if (biome === 'halfpipe') return 'riverside_forest';
    return 'forest_animals';
  }

  private addFloorSegmentVisual(
    startZ: number,
    endZ: number,
    biome: BiomeId,
    scenery?: SceneryId,
  ): void {
    const vis = BIOME_VISUALS[biome];
    const resolvedScenery = this.resolveScenery(biome, scenery);
    const length = (endZ - startZ) / SLOPE_COS + 0.8;
    const centerZ = (startZ + endZ) * 0.5;
    const centerY = -centerZ * SLOPE_GRADE;

    const group = new THREE.Group();
    group.position.set(0, centerY, centerZ);
    group.rotation.x = SLOPE_ANGLE;

    const snowMat = stdMat(vis.snowColor, 0.85, 0.02);
    const sideMat = stdMat(vis.sideColor, 0.9, 0.02);
    const chunkAnimals: { mesh: THREE.Group; baseY: number; phase: number }[] = [];
    const chunkRipples: { mesh: THREE.Mesh; baseZ: number; minZ: number; maxZ: number }[] = [];

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(TRACK_HALF_WIDTH * 2, 0.8, length),
      snowMat,
    );
    floor.position.set(0, -0.4, 0);
    floor.receiveShadow = true;
    group.add(floor);

    const hasRiver =
      resolvedScenery === 'riverside_forest' || resolvedScenery === 'canyon_river';

    // Track side banks / riverbanks / guardrails
    for (const side of [-1, 1] as const) {
      if (hasRiver && side === 1) {
        // Snowy/rocky riverbank ledge + flowing shimmering river!
        const bankRim = new THREE.Mesh(
          new THREE.BoxGeometry(2.6, 0.85, length),
          sideMat,
        );
        bankRim.position.set(TRACK_HALF_WIDTH + 1.3, 0.05, 0);
        bankRim.receiveShadow = true;
        group.add(bankRim);

        const waterMat = stdMat(
          resolvedScenery === 'canyon_river' ? 0x06b6d4 : 0x0284c7,
          0.18,
          0.25,
        );
        const riverMesh = new THREE.Mesh(
          new THREE.BoxGeometry(10.5, 0.42, length),
          waterMat,
        );
        riverMesh.position.set(TRACK_HALF_WIDTH + 7.6, -0.35, 0);
        group.add(riverMesh);

        const rippleMat = cachedMat(
          'river_ripple',
          () =>
            new THREE.MeshBasicMaterial({
              color: 0xe0f2fe,
              transparent: true,
              opacity: 0.62,
            }),
        );
        const halfLen = length * 0.5;
        for (let rz = -halfLen + 10; rz < halfLen - 10; rz += 22) {
          const ripple = new THREE.Mesh(
            new THREE.BoxGeometry(2.2, 0.06, 4.8),
            rippleMat,
          );
          ripple.position.set(
            TRACK_HALF_WIDTH + 5.8 + (Math.abs(Math.round(rz)) % 3) * 1.6,
            -0.11,
            rz,
          );
          group.add(ripple);
          const rObj = {
            mesh: ripple,
            baseZ: rz,
            minZ: -halfLen + 4,
            maxZ: halfLen - 4,
          };
          chunkRipples.push(rObj);
          this.riverRipples.push(rObj);
        }

        const farShore = new THREE.Mesh(
          new THREE.BoxGeometry(5.5, 1.5, length),
          sideMat,
        );
        farShore.position.set(TRACK_HALF_WIDTH + 15.2, 0.25, 0);
        group.add(farShore);
      } else {
        const bank = new THREE.Mesh(
          new THREE.BoxGeometry(12, biome === 'halfpipe' ? 3.2 : 1.4, length),
          sideMat,
        );
        bank.position.set(
          side * (TRACK_HALF_WIDTH + 6),
          biome === 'halfpipe' ? 1.1 : 0.25,
          0,
        );
        if (biome === 'halfpipe') {
          bank.rotation.z = side * 0.32;
        }
        bank.receiveShadow = true;
        group.add(bank);
      }

      // Decorative lane border strips
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.45, length),
        stdMat(vis.accentColor, 0.6, 0.05),
      );
      rail.position.set(side * (TRACK_HALF_WIDTH + 0.15), 0.2, 0);
      group.add(rail);
    }

    // Rich roadside forest, wildlife animals, riversides, city towers, or canyon cliffs
    const halfLen = length * 0.5;
    const getBankTopY = (outFromTrack: number): number =>
      biome === 'halfpipe'
        ? 1.1 + 1.6 * Math.cos(0.32) + (outFromTrack - 6) * Math.sin(0.32) - 0.1
        : 0.95;
    const animalCycle: SceneryAnimalKind[] = ['deer', 'fox', 'rabbit', 'penguin'];
    let propIdx = 0;

    for (let lz = -halfLen + 14; lz < halfLen - 14; lz += 22) {
      propIdx++;
      for (const side of [-1, 1] as const) {
        const xJitter = ((propIdx * 17 + (side > 0 ? 5 : 11)) % 7) * 0.45;

        if (resolvedScenery === 'forest_animals' || resolvedScenery === 'riverside_forest') {
          if (hasRiver && side === 1) {
            // Place riverside rocks or spectator animals right on the riverbank edge (shadow-free for high mobile FPS)
            const rock = buildObstacleMesh('rock', false);
            rock.scale.setScalar(0.8 + (propIdx % 3) * 0.25);
            rock.position.set(TRACK_HALF_WIDTH + 1.65, 0.48, lz);
            rock.rotation.x = -SLOPE_ANGLE;
            group.add(rock);

            if (propIdx % 2 === 0) {
              const kind = animalCycle[(propIdx + 2) % animalCycle.length];
              const animal = buildSceneryAnimal(kind);
              animal.position.set(TRACK_HALF_WIDTH + 1.45, 0.48, lz + 7);
              animal.rotation.set(-SLOPE_ANGLE, -Math.PI * 0.45, 0);
              group.add(animal);
              const aObj = { mesh: animal, baseY: 0.48, phase: propIdx * 0.9 };
              chunkAnimals.push(aObj);
              this.animatedAnimals.push(aObj);
            }
          } else {
            const pineOut = 3.2 + xJitter;
            const pine = buildObstacleMesh('pine', false);
            const scale = 1.05 + ((propIdx + (side > 0 ? 1 : 0)) % 3) * 0.28;
            pine.scale.setScalar(scale);
            pine.position.set(side * (TRACK_HALF_WIDTH + pineOut), getBankTopY(pineOut), lz);
            pine.rotation.x = -SLOPE_ANGLE;
            group.add(pine);

            // Second background forest row for lush woodland depth
            const backOut = 7.2 + xJitter * 0.7;
            const backPine = buildObstacleMesh('pine', false);
            backPine.scale.setScalar(1.25 + (propIdx % 2) * 0.3);
            backPine.position.set(
              side * (TRACK_HALF_WIDTH + backOut),
              getBankTopY(backOut),
              lz + 9,
            );
            backPine.rotation.x = -SLOPE_ANGLE;
            group.add(backPine);

            // Place wildlife animals beside the forest edge facing the trail!
            if (propIdx % 2 === 1 || lz < -halfLen + 45) {
              const kind = animalCycle[(propIdx + (side > 0 ? 1 : 0)) % animalCycle.length];
              const animal = buildSceneryAnimal(kind);
              const animalOut = 2.0 + (propIdx % 3) * 0.4;
              const ay = getBankTopY(animalOut);
              animal.position.set(side * (TRACK_HALF_WIDTH + animalOut), ay, lz + 5);
              animal.rotation.set(-SLOPE_ANGLE, side > 0 ? -Math.PI * 0.45 : Math.PI * 0.45, 0);
              group.add(animal);
              const aObj = { mesh: animal, baseY: ay, phase: propIdx * 1.1 + side };
              chunkAnimals.push(aObj);
              this.animatedAnimals.push(aObj);
            } else if (propIdx % 6 === 0 && side === -1) {
              const cabinOut = 6.4;
              const cabin = buildObstacleMesh('cabin', false);
              cabin.scale.setScalar(0.85);
              cabin.position.set(-(TRACK_HALF_WIDTH + cabinOut), getBankTopY(cabinOut), lz + 4);
              cabin.rotation.x = -SLOPE_ANGLE;
              group.add(cabin);
            }
          }
        } else if (resolvedScenery === 'city_skyline') {
          const towerColors = [0x334155, 0x1e293b, 0x475569, 0x3b82f6];
          const height = 6 + ((propIdx * 3 + (side > 0 ? 2 : 0)) % 5) * 2.1;
          const towerOut = 5.2 + xJitter * 0.6;
          const tower = buildCityTower(height, towerColors[propIdx % towerColors.length]);
          tower.position.set(side * (TRACK_HALF_WIDTH + towerOut), getBankTopY(towerOut), lz);
          tower.rotation.x = -SLOPE_ANGLE;
          group.add(tower);

          if (propIdx % 2 === 0) {
            const parkTree = buildObstacleMesh('pine', false);
            parkTree.scale.setScalar(0.85);
            parkTree.position.set(side * (TRACK_HALF_WIDTH + 2.1), getBankTopY(2.1), lz + 10);
            parkTree.rotation.x = -SLOPE_ANGLE;
            group.add(parkTree);
          }
        } else if (resolvedScenery === 'canyon_river') {
          if (side === 1) {
            // Canyon river shoreline cacti
            const cactus = buildObstacleMesh('cactus', false);
            cactus.position.set(TRACK_HALF_WIDTH + 1.45, 0.48, lz + 3);
            cactus.rotation.x = -SLOPE_ANGLE;
            group.add(cactus);
          } else {
            const mesaOut = 6.2 + xJitter * 0.5;
            const mesa = buildCanyonMesa(5 + (propIdx % 4) * 2.2);
            mesa.position.set(-(TRACK_HALF_WIDTH + mesaOut), getBankTopY(mesaOut), lz);
            mesa.rotation.x = -SLOPE_ANGLE;
            group.add(mesa);

            if (propIdx % 2 === 1) {
              const kind: SceneryAnimalKind = propIdx % 3 === 0 ? 'rabbit' : 'fox';
              const animal = buildSceneryAnimal(kind);
              const ay = getBankTopY(2.2);
              animal.position.set(-(TRACK_HALF_WIDTH + 2.2), ay, lz + 8);
              animal.rotation.set(-SLOPE_ANGLE, Math.PI * 0.45, 0);
              group.add(animal);
              const aObj = { mesh: animal, baseY: ay, phase: propIdx * 0.8 };
              chunkAnimals.push(aObj);
              this.animatedAnimals.push(aObj);
            }
          }
        }
      }
    }

    this.trackFloorGroup.add(group);
    this.floorChunks.push({ endZ, group, animals: chunkAnimals, ripples: chunkRipples });
  }

  private spawnChunk(
    startZ: number,
    endZ: number,
    biome: BiomeId,
    density: number,
    seed: number,
    scenery?: SceneryId,
  ): void {
    this.addFloorSegmentVisual(startZ, endZ, biome, scenery);
    const chunk = generateTrackChunk({
      startZ,
      endZ,
      startId: this.nextItemId,
      biome,
      density,
      seed,
    });
    this.nextItemId = chunk.nextId;
    this.nextGenZ = chunk.nextZ;
    this.segments.push(...chunk.segments);

    for (const item of chunk.items) {
      const mesh = buildObstacleMesh(item.kind);
      const gy = this.getGroundY(item.z, item.x);
      mesh.position.set(item.x, gy + item.y, item.z);
      if (
        item.kind === 'ramp' ||
        item.kind === 'boost_pad' ||
        item.kind === 'car' ||
        item.kind === 'train' ||
        item.kind === 'rail'
      ) {
        mesh.rotation.x = SLOPE_ANGLE;
      }
      this.obstaclesGroup.add(mesh);
      this.activeEntries.push({ item, mesh });
    }
  }

  private getGroundY(z: number, x: number): number {
    const slopeY = -z * SLOPE_GRADE;
    for (const seg of this.segments) {
      if (z >= seg.startZ && z <= seg.endZ && seg.isHalfPipe) {
        const norm = Math.min(1.1, Math.abs(x) / TRACK_HALF_WIDTH);
        return slopeY + norm * norm * 2.1;
      }
    }
    return slopeY;
  }

  private getBiomeAt(z: number): BiomeId {
    for (const seg of this.segments) {
      if (z >= seg.startZ && z <= seg.endZ) {
        return seg.biome;
      }
    }
    return this.telemetry.biome;
  }

  private resetTelemetry(mode: GameMode, levelId: number): void {
    const levelDef = LEVELS.find((l) => l.id === levelId) ?? LEVELS[0];
    this.telemetry = {
      mode,
      levelId,
      biome: mode === 'level' ? levelDef.biome : 'alpine',
      distanceMeters: 0,
      targetMeters: mode === 'level' ? levelDef.lengthMeters : 0,
      progressPct: 0,
      speedKmh: 0,
      rpm: 0,
      coinsCollected: 0,
      score: 0,
      flipsLanded: 0,
      airTimeTotal: 0,
      currentAirTime: 0,
      nearMisses: 0,
      snowmenSmashed: 0,
      comboMultiplier: 1,
      boostCharge: 35,
      isBoosting: false,
      slingshotPower: 0,
      isSweetSpotLaunch: false,
      reviveUsed: false,
      avalancheGapMeters: 30,
    };
  }

  public startRun(mode: GameMode, levelId = 1): void {
    this.clearWorld();
    this.clearHeldInputs();
    this.resetTelemetry(mode, levelId);

    this.riderX = 0;
    this.riderTargetX = 0;
    this.riderZ = -2.0;
    this.riderY = this.getGroundY(this.riderZ, 0);
    this.velX = 0;
    this.velY = 0;
    this.speedZ = 0;
    this.flipAngle = 0;
    this.flipsInCurrentJump = 0;
    this.wasAirborne = false;
    this.boostTimer = 0;
    this.invincibleTimer = 0;
    this.comboTimer = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.jumpHoldActive = false;
    this.cameraShake = 0;
    this.avalancheZ = -34;
    this.slingshotHolding = false;
    this.slingshotDir = 1;
    this.slingshotDragStartY = null;
    this.slingshotDragged = false;
    this.slingshotTargetPower = 0;

    this.rider.root.position.set(0, this.riderY, this.riderZ);
    this.rider.root.rotation.set(SLOPE_ANGLE, 0, 0);
    this.rider.flipPivot.rotation.set(0, 0, 0);

    if (mode === 'level') {
      const levelDef = LEVELS.find((l) => l.id === levelId) ?? LEVELS[0];
      this.applyBiomeVisuals(levelDef.biome, levelDef.weather);
      this.spawnChunk(
        -10,
        levelDef.lengthMeters + 40,
        levelDef.biome,
        levelDef.hazardDensity,
        1000 + levelId * 7919,
        levelDef.scenery,
      );
      this.finishArch = buildFinishArch(TRACK_HALF_WIDTH);
      this.finishArch.position.set(0, this.getGroundY(levelDef.lengthMeters, 0), levelDef.lengthMeters);
      this.scene.add(this.finishArch);
      if (this.avalancheMesh) this.avalancheMesh.visible = false;
    } else {
      this.applyBiomeVisuals('alpine');
      for (let i = 0; i < 3; i++) {
        this.spawnEndlessChunk();
      }
      if (this.avalancheMesh) {
        this.avalancheMesh.visible = true;
        this.avalancheMesh.position.set(0, this.getGroundY(this.avalancheZ, 0), this.avalancheZ);
      }
    }

    this.slingshotGroup.visible = true;
    this.updateSlingshotRopes();
    this.ghostRecordSamples = [];
    this.runTimeSeconds = 0;
    this.lastGhostSampleTime = -1;
    this.grindTickTimer = 0;
    this.ghostPlaybackSamples = loadGhostRun(mode, levelId);
    this.ghostMesh.visible = false;
    this.landingRing.visible = false;
    this.setPhase('slingshot');
  }

  private spawnEndlessChunk(): void {
    const idx = this.endlessChunkIndex++;
    const biome = getEndlessBiomeForChunk(idx);
    const startZ = idx === 0 ? -10 : this.nextGenZ;
    const endZ = idx === 0 ? 220 : startZ + 220;
    const density = Math.min(1.42, 0.72 + idx * 0.08);
    this.spawnChunk(startZ, endZ, biome, density, 4000 + idx * 3571 + Math.floor(Math.random() * 500));
  }

  public showMenuPreview(levelId = 1): void {
    this.clearWorld();
    this.clearHeldInputs();
    const previewStage = LEVELS.find((l) => l.id === levelId) ?? LEVELS[0];
    this.resetTelemetry('level', previewStage.id);
    this.applyBiomeVisuals(previewStage.biome, previewStage.weather);
    this.addFloorSegmentVisual(-10, 140, previewStage.biome, previewStage.scenery);
    this.riderX = 0;
    this.riderTargetX = 0;
    this.riderZ = -1.5;
    this.riderY = this.getGroundY(this.riderZ, 0);
    this.rider.root.position.set(0, this.riderY, this.riderZ);
    this.rider.root.rotation.set(SLOPE_ANGLE, 0, 0);
    this.rider.flipPivot.rotation.set(0, 0, 0);
    this.slingshotGroup.visible = true;
    this.updateSlingshotRopes();
    if (this.avalancheMesh) this.avalancheMesh.visible = false;
    if (this.ghostMesh) this.ghostMesh.visible = false;
    if (this.landingRing) this.landingRing.visible = false;
    this.setPhase('menu');
  }

  private clearHeldInputs(): void {
    this.pointerDown = false;
    this.jumpHoldActive = false;
    this.slingshotHolding = false;
    this.slingshotDragStartY = null;
    this.slingshotDragged = false;
    this.keysDown.clear();
  }

  public pauseRun(): void {
    if (this.phase === 'playing') {
      this.clearHeldInputs();
      sound.suspendIfRunning();
      this.setPhase('paused');
    }
  }

  public resumeRun(): void {
    if (this.phase === 'paused') {
      this.clearHeldInputs();
      this.lastFrameMs = performance.now();
      this.setPhase('playing');
    }
  }

  public triggerJump(held = true): void {
    if (this.phase !== 'playing') return;
    this.jumpBufferTimer = 0.13;
    this.jumpHoldActive = held;
  }

  public releaseJumpHold(): void {
    this.jumpHoldActive = false;
  }

  public triggerBoost(): void {
    if (this.phase !== 'playing') return;
    if (this.boostTimer > 0 || this.telemetry.boostCharge < 35) return;
    const sled = SLEDS.find((s) => s.id === this.save.equippedSled) ?? SLEDS[0];
    const boostLvl = this.save.upgrades.boost;
    this.boostTimer = (1.6 + boostLvl * 0.16) * (1 + sled.boostBonus);
    this.telemetry.boostCharge = 0;
    this.telemetry.isBoosting = true;
    this.cameraShake = 0.35;
    sound.playBoost();
    triggerHaptic([35, 25, 60]);
    this.callbacks.onCallout({
      text: 'ROCKET BOOST!',
      subtext: 'INVINCIBLE SPEED SURGE',
      tone: 'cyan',
    });
  }

  public reviveFromCrash(): void {
    if (this.phase !== 'crashed' || this.telemetry.reviveUsed) return;
    this.telemetry.reviveUsed = true;
    analytics.trackRevive();
    this.invincibleTimer = 2.6;
    this.boostTimer = 1.2;
    this.riderY = this.getGroundY(this.riderZ, this.riderX) + 0.6;
    this.velY = -this.speedZ * SLOPE_GRADE + 3.0;
    this.flipAngle = 0;
    this.rider.flipPivot.rotation.set(0, 0, 0);
    this.avalancheZ = Math.min(this.avalancheZ, this.riderZ - 26);
    sound.playBoost();
    triggerHaptic(50);
    this.setPhase('playing');
    this.callbacks.onCallout({
      text: 'SECOND WIND!',
      subtext: 'KEEP SURFING!',
      tone: 'green',
    });
  }

  private setPhase(next: GamePhase): void {
    this.phase = next;
    this.speedLinesEl.classList.toggle('active', next === 'playing' && (this.boostTimer > 0 || this.speedZ > 45));
    this.callbacks.onPhaseChange(next);
    this.callbacks.onTelemetry({ ...this.telemetry });
  }

  private releaseSlingshot(): void {
    if (this.phase !== 'slingshot') return;
    const power = Math.max(25, this.telemetry.slingshotPower);
    const slingshotLvl = this.save.upgrades.slingshot;
    const sweetSpotMin = getSlingshotSweetSpotMin(slingshotLvl);
    const isSweet = power >= sweetSpotMin;

    this.telemetry.isSweetSpotLaunch = isSweet;
    const baseLaunch = 28 + (power / 100) * 18 + slingshotLvl * 1.4;
    this.speedZ = isSweet ? baseLaunch * 1.25 : baseLaunch;
    this.velY = -this.speedZ * SLOPE_GRADE + (isSweet ? 5.2 : 2.8);
    if (isSweet) {
      this.boostTimer = 1.1;
      this.telemetry.boostCharge = Math.min(100, this.telemetry.boostCharge + 30);
    }

    analytics.trackRunStart();
    sound.playLaunch(power);
    triggerHaptic(isSweet ? [25, 20, 45] : 25);
    this.spawnParticles(this.riderX, 0.5, this.riderZ, 18, 0x22d3ee, 5);
    this.setPhase('playing');

    this.callbacks.onCallout(
      isSweet
        ? { text: 'SUPER LAUNCH!', subtext: `${Math.round(power)}% SWEET SPOT`, tone: 'gold' }
        : { text: 'GO!', subtext: `${Math.round(power)}% LAUNCH`, tone: 'cyan' },
    );
  }

  private updateSlingshotRopes(): void {
    const power = this.telemetry.slingshotPower;
    const pullZ = this.phase === 'slingshot' ? -1.5 - (power / 100) * 3.6 : -1.5;
    const pullGroundY = -pullZ * SLOPE_GRADE;
    if (this.phase === 'slingshot') {
      this.riderZ = pullZ;
      this.riderY = pullGroundY;
      this.rider.root.position.set(0, pullGroundY, pullZ);
      const sweetColor = power >= 78 ? 0x4ade80 : 0x22d3ee;
      (this.ropeLeft.material as THREE.MeshBasicMaterial).color.setHex(sweetColor);
      (this.ropeRight.material as THREE.MeshBasicMaterial).color.setHex(sweetColor);
    }

    const targets: [THREE.Mesh, number][] = [
      [this.ropeLeft, -3.1],
      [this.ropeRight, 3.1],
    ];
    const postBaseY = -1.5 * SLOPE_GRADE;
    const sledPos = new THREE.Vector3(0, pullGroundY + 0.4, pullZ - 0.5);
    for (const [rope, postX] of targets) {
      const postPos = new THREE.Vector3(postX, postBaseY + 1.5, 1.5);
      const mid = postPos.clone().add(sledPos).multiplyScalar(0.5);
      const len = postPos.distanceTo(sledPos);
      rope.position.copy(mid);
      rope.scale.set(1, 1, len);
      rope.lookAt(sledPos);
    }
  }

  private loop = (nowMs: number): void => {
    if (this.disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;
    if (this.phase !== 'paused') {
      this.elapsedTime += dt;
      this.step(dt);
    }
    this.renderer.render(this.scene, this.camera);
    this.rafId = requestAnimationFrame(this.loop);
  };

  private step(dt: number): void {
    // Animate coins, windmills, propeller
    for (const entry of this.activeEntries) {
      if (entry.item.kind === 'coin' && !entry.item.collected) {
        entry.mesh.rotation.y += dt * 3.5;
      } else if (entry.item.kind === 'windmill') {
        const blades = entry.mesh.getObjectByName('windmill-blades');
        if (blades) blades.rotation.z += dt * 2.2;
      }
      if (
        entry.item.movingSpeedX &&
        entry.item.movingRangeX &&
        this.phase === 'playing'
      ) {
        const phase = this.elapsedTime * (entry.item.movingSpeedX * 0.45) + (entry.item.phaseOffset ?? 0);
        entry.item.x = Math.sin(phase) * entry.item.movingRangeX;
        entry.mesh.position.x = entry.item.x;
      }
    }

    const targetRpm = computeTargetRpm(
      this.phase,
      this.speedZ,
      this.boostTimer > 0,
      this.telemetry.slingshotPower,
    );
    this.telemetry.rpm = smoothRpm(this.telemetry.rpm, targetRpm, dt);

    if (this.rider.propeller) {
      this.rider.propeller.rotation.z += computePropellerDelta(this.telemetry.rpm, dt);
    }

    for (const animal of this.animatedAnimals) {
      animal.mesh.position.y =
        animal.baseY + Math.abs(Math.sin(this.elapsedTime * 2.6 + animal.phase)) * 0.14;
    }

    for (const ripple of this.riverRipples) {
      ripple.mesh.position.z = wrapLocalCoord(
        ripple.baseZ + this.elapsedTime * 11,
        ripple.minZ,
        ripple.maxZ,
      );
    }

    this.stepParticles(dt);
    this.stepSnowAndShockwave(dt);

    if (this.phase === 'menu') {
      if (this.garageShowcase) {
        this.slingshotGroup.visible = false;
        this.rider.root.rotation.set(0.08, this.elapsedTime * 1.15, 0);
        this.camera.position.lerp(
          new THREE.Vector3(0, this.riderY + 2.45, this.riderZ - 4.8),
          dt * 7,
        );
        this.camera.lookAt(0, this.riderY - 0.55, this.riderZ + 0.3);
      } else {
        this.slingshotGroup.visible = true;
        this.rider.root.rotation.set(SLOPE_ANGLE, 0, 0);
        this.camera.position.set(
          Math.sin(this.elapsedTime * 0.6) * 1.4,
          this.riderY + 5.9,
          -9.2,
        );
        this.camera.lookAt(0, this.getGroundY(14, 0) + 0.5, 14);
      }
      return;
    }

    if (this.phase === 'slingshot') {
      if (this.slingshotHolding) {
        if (!this.slingshotDragged) {
          this.slingshotTargetPower += this.slingshotDir * dt * 68;
          if (this.slingshotTargetPower >= 100) {
            this.slingshotTargetPower = 100;
            this.slingshotDir = -1;
          } else if (this.slingshotTargetPower <= 15) {
            this.slingshotTargetPower = 15;
            this.slingshotDir = 1;
          }
        }
        this.telemetry.slingshotPower +=
          (this.slingshotTargetPower - this.telemetry.slingshotPower) * Math.min(1, dt * 16);
      }
      this.updateSlingshotRopes();
      this.camera.position.lerp(
        new THREE.Vector3(0, this.riderY + 5.8, this.riderZ - 8.0),
        dt * 6,
      );
      this.camera.lookAt(0, this.getGroundY(16, 0) + 0.5, 16);
      this.callbacks.onTelemetry({ ...this.telemetry });
      return;
    }

    if (this.phase !== 'playing') {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 2.2);
      this.camera.position.x += (Math.random() - 0.5) * this.cameraShake * 0.6;
      return;
    }

    // --- ACTIVE PLAYING STEP ---
    if (this.riderZ > 18) {
      this.slingshotGroup.visible = false;
    }

    const sled = SLEDS.find((s) => s.id === this.save.equippedSled) ?? SLEDS[0];
    const speedUpgrade = (this.save.upgrades.speed - 1) * 1.6;
    const levelDef = LEVELS.find((l) => l.id === this.telemetry.levelId) ?? LEVELS[0];
    const baseCruise =
      (this.telemetry.mode === 'level' ? levelDef.baseSpeed : 32 + Math.min(18, this.riderZ * 0.008)) +
      sled.speedBonus +
      speedUpgrade;
    const maxCruise =
      (this.telemetry.mode === 'level' ? levelDef.maxSpeed : 68) + sled.speedBonus + speedUpgrade;

    if (this.boostTimer > 0) {
      this.boostTimer = Math.max(0, this.boostTimer - dt);
      this.telemetry.isBoosting = this.boostTimer > 0;
    } else {
      this.telemetry.isBoosting = false;
    }

    if (this.invincibleTimer > 0) {
      this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.telemetry.comboMultiplier = 1;
      }
    }

    // Rocket flame visuals
    const showFlames = this.boostTimer > 0 || this.speedZ > 48;
    for (const flame of this.rider.flames) {
      flame.visible = showFlames;
      if (showFlames) {
        const pulse = 0.85 + Math.random() * 0.45;
        flame.scale.set(1, pulse, 1);
      }
    }

    const targetSpeed = this.boostTimer > 0 ? maxCruise + 18 : Math.min(maxCruise, baseCruise + this.riderZ * 0.012);
    this.speedZ += (targetSpeed - this.speedZ) * Math.min(1, dt * 2.8);

    // Tighter, zero-float lateral steering
    let keyAxis = 0;
    if (this.keysDown.has('ArrowLeft') || this.keysDown.has('KeyA')) keyAxis += 1;
    if (this.keysDown.has('ArrowRight') || this.keysDown.has('KeyD')) keyAxis -= 1;

    const maxLatX = TRACK_HALF_WIDTH - 0.65;
    const weatherProfile = WEATHER_PROFILES[this.currentWeather];
    if (weatherProfile.crosswindStrength > 0) {
      this.riderTargetX +=
        Math.sin(this.elapsedTime * 1.4) * weatherProfile.crosswindStrength * dt * 0.7;
    }
    if (keyAxis !== 0) {
      const keySteerSpeed = 21 + sled.steerBonus * 1.6 + (this.save.upgrades.speed - 1) * 0.9;
      this.riderTargetX += keyAxis * keySteerSpeed * dt;
    }
    this.riderTargetX = Math.max(-maxLatX, Math.min(maxLatX, this.riderTargetX));

    const prevX = this.riderX;
    this.riderX += (this.riderTargetX - this.riderX) * Math.min(1, dt * 25);
    if (this.riderX > maxLatX) {
      this.riderX = maxLatX;
      this.riderTargetX = maxLatX;
    } else if (this.riderX < -maxLatX) {
      this.riderX = -maxLatX;
      this.riderTargetX = -maxLatX;
    }
    this.velX = (this.riderX - prevX) / dt;

    this.riderZ += this.speedZ * dt;

    // Vertical gravity & sloped / half-pipe ground elevation + Mario jump buffer
    const groundY = this.getGroundY(this.riderZ, this.riderX);
    const slopeVelY = -this.speedZ * SLOPE_GRADE;
    let airborne = this.riderY > groundY + 0.14 || this.velY > slopeVelY + 0.5;

    if (!airborne) {
      this.coyoteTimer = 0.12;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      if (this.coyoteTimer > 0) {
        this.velY = slopeVelY + 11.4;
        this.riderY += 0.18;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        airborne = true;
        sound.playJump();
        triggerHaptic(14);
        this.spawnParticles(this.riderX, this.riderY, this.riderZ, 8, 0xffffff, 2.6);
      }
    }

    if (airborne) {
      const holdingJump =
        this.jumpHoldActive ||
        this.keysDown.has('Space') ||
        this.keysDown.has('ArrowUp') ||
        this.keysDown.has('KeyW');
      const gravity = this.velY > slopeVelY && !holdingJump ? 38 : 24;
      this.velY -= gravity * dt;
      this.riderY += this.velY * dt;
      this.telemetry.airTimeTotal += dt;
      this.telemetry.currentAirTime += dt;

      // Tuck & Flip only when sufficiently high above the slope so low Mario hops stay upright!
      const wantFlip =
        this.riderY - groundY > 1.35 &&
        (this.pointerDown || holdingJump);

      if (wantFlip) {
        const flipSpeed = 9.2;
        this.flipAngle += flipSpeed * dt;
        const completed = Math.floor(this.flipAngle / (Math.PI * 2));
        if (completed > this.flipsInCurrentJump) {
          this.flipsInCurrentJump = completed;
          sound.playFlip();
          this.callbacks.onCallout({
            text: completed === 1 ? 'FRONT FLIP!' : `${completed}x FLIP!`,
            tone: 'gold',
          });
        }
      } else {
        // Gentle auto-stabilize toward nearest upright multiple
        const nearest = Math.round(this.flipAngle / (Math.PI * 2)) * (Math.PI * 2);
        this.flipAngle += (nearest - this.flipAngle) * Math.min(1, dt * 7);
      }

      if (this.riderY <= groundY) {
        this.riderY = groundY;
        this.velY = slopeVelY;

        const twoPi = Math.PI * 2;
        const remainder = Math.abs(((this.flipAngle % twoPi) + twoPi) % twoPi);
        const distFromUpright = Math.min(remainder, twoPi - remainder);

        if (this.flipsInCurrentJump > 0 && distFromUpright < 1.05) {
          // Clean landing reward!
          const bonusPts = 120 * this.flipsInCurrentJump * this.telemetry.comboMultiplier;
          this.telemetry.flipsLanded += this.flipsInCurrentJump;
          this.telemetry.score += bonusPts;
          this.telemetry.comboMultiplier = Math.min(5, this.telemetry.comboMultiplier + 1);
          this.comboTimer = 4.5;
          this.telemetry.boostCharge = Math.min(
            100,
            this.telemetry.boostCharge + 22 * this.flipsInCurrentJump,
          );
          this.speedZ += 8;
          sound.playPerfectLanding();
          this.triggerShockwave(0x4ade80);
          this.spawnParticles(this.riderX, this.riderY + 0.2, this.riderZ, 16, 0xfacc15, 4.5);
          this.callbacks.onCallout({
            text: `PERFECT LANDING! +${bonusPts}`,
            subtext: `${this.telemetry.comboMultiplier}x COMBO`,
            tone: 'green',
          });
        } else if (distFromUpright > 2.35 && this.invincibleTimer <= 0 && this.boostTimer <= 0) {
          // Completely upside down wipeout!
          this.triggerCrash('WIPEOUT! LAND UPRIGHT');
          return;
        }

        this.flipAngle = 0;
        this.flipsInCurrentJump = 0;
        this.telemetry.currentAirTime = 0;
        this.wasAirborne = false;
      } else {
        this.wasAirborne = true;
      }
    } else {
      this.riderY = groundY;
      this.velY = slopeVelY;
      this.flipAngle = 0;
      this.flipsInCurrentJump = 0;
      this.telemetry.currentAirTime = 0;
      this.wasAirborne = false;

      // Snow trail spray while carving
      if (Math.random() < 0.75) {
        this.spawnParticles(
          this.riderX + (Math.random() - 0.5) * 0.5,
          this.riderY + 0.15,
          this.riderZ - 0.9,
          1,
          this.boostTimer > 0 ? 0xf97316 : 0xffffff,
          1.4,
        );
      }
    }

    // Apply transform, slope pitch & crisp banking tilt
    this.rider.root.position.set(this.riderX, this.riderY, this.riderZ);
    const bankZ = Math.max(-0.46, Math.min(0.46, -this.velX * 0.024));
    const pitchX = this.wasAirborne ? SLOPE_ANGLE * 0.45 : SLOPE_ANGLE;
    this.rider.root.rotation.set(pitchX, 0, bankZ);
    this.rider.flipPivot.rotation.set(this.flipAngle, 0, 0);

    // Ground landing shadow marker while airborne
    const heightAboveGround = Math.max(0, this.riderY - groundY);
    if (heightAboveGround > 0.25) {
      this.landingRing.visible = true;
      this.landingRing.position.set(this.riderX, groundY + 0.07, this.riderZ);
      const ringScale = Math.max(0.45, 1.1 - heightAboveGround * 0.08);
      this.landingRing.scale.setScalar(ringScale);
    } else {
      this.landingRing.visible = false;
    }

    // Ghost racer recording & playback
    this.runTimeSeconds += dt;
    if (this.runTimeSeconds - this.lastGhostSampleTime >= 0.2) {
      this.lastGhostSampleTime = this.runTimeSeconds;
      this.ghostRecordSamples.push({
        t: Number(this.runTimeSeconds.toFixed(2)),
        x: Number(this.riderX.toFixed(2)),
        y: Number(this.riderY.toFixed(2)),
        z: Number(this.riderZ.toFixed(2)),
      });
    }
    if (this.ghostPlaybackSamples) {
      const gPos = sampleGhostPosition(this.ghostPlaybackSamples, this.runTimeSeconds);
      if (gPos) {
        this.ghostMesh.visible = true;
        this.ghostMesh.position.set(gPos.x, gPos.y, gPos.z);
        this.ghostMesh.rotation.set(SLOPE_ANGLE, 0, 0);
      } else {
        this.ghostMesh.visible = false;
      }
    }

    // Check collisions, coins, ramps, rings, rails, near-misses
    if (!this.checkInteractions(dt)) {
      return;
    }

    // Endless chunk streaming & biome transition
    if (this.telemetry.mode === 'endless') {
      if (this.riderZ + 210 > this.nextGenZ) {
        this.spawnEndlessChunk();
      }
      const curBiome = this.getBiomeAt(this.riderZ);
      if (curBiome !== this.telemetry.biome) {
        this.telemetry.biome = curBiome;
        this.applyBiomeVisuals(curBiome);
        this.callbacks.onCallout({
          text: BIOME_VISUALS[curBiome].label.toUpperCase(),
          subtext: 'NEW ZONE!',
          tone: 'cyan',
        });
      }

      // Avalanche chaser
      const avalancheSpeed = Math.max(24, baseCruise - 3.5 + this.riderZ * 0.004);
      this.avalancheZ += avalancheSpeed * dt;
      if (this.avalancheZ > this.riderZ - 2.2 && this.invincibleTimer <= 0 && this.boostTimer <= 0) {
        this.triggerCrash('CAUGHT BY THE AVALANCHE!');
        return;
      }
      this.telemetry.avalancheGapMeters = Math.max(0, Math.round(this.riderZ - this.avalancheZ));
      if (this.avalancheMesh) {
        this.avalancheMesh.position.set(0, this.getGroundY(this.avalancheZ, 0), this.avalancheZ);
        this.avalancheMesh.rotation.x += dt * 2.5;
      }
    }

    // Cleanup far-behind entries & endless floor chunks to maintain flat memory/FPS
    const cullZ = this.riderZ - 26;
    if (this.activeEntries.length > 0 && this.activeEntries[0].item.z < cullZ) {
      this.activeEntries = this.activeEntries.filter((entry) => {
        if (entry.item.z < cullZ) {
          this.obstaclesGroup.remove(entry.mesh);
          return false;
        }
        return true;
      });
    }

    if (this.telemetry.mode === 'endless' && this.floorChunks.length > 3) {
      const floorCullZ = this.riderZ - 90;
      while (this.floorChunks.length > 2 && this.floorChunks[0].endZ < floorCullZ) {
        const old = this.floorChunks.shift()!;
        this.trackFloorGroup.remove(old.group);
        if (old.animals.length > 0) {
          const removeSet = new Set(old.animals);
          this.animatedAnimals = this.animatedAnimals.filter((a) => !removeSet.has(a));
        }
        if (old.ripples.length > 0) {
          const removeSet = new Set(old.ripples);
          this.riverRipples = this.riverRipples.filter((r) => !removeSet.has(r));
        }
        this.segments = this.segments.filter((seg) => seg.endZ >= floorCullZ);
      }
    }

    // Update telemetry
    this.telemetry.distanceMeters = Math.max(0, Math.round(this.riderZ));
    this.telemetry.speedKmh = Math.round(this.speedZ * 2.4);
    this.telemetry.score += Math.round(this.speedZ * dt * 0.45 * this.telemetry.comboMultiplier);

    if (this.telemetry.mode === 'level') {
      const pct = Math.min(100, Math.round((this.riderZ / this.telemetry.targetMeters) * 100));
      this.telemetry.progressPct = pct;
      if (this.riderZ >= this.telemetry.targetMeters) {
        sound.playWin();
        triggerHaptic([35, 40, 80]);
        saveGhostRunIfBest(this.telemetry.mode, this.telemetry.levelId, this.ghostRecordSamples);
        analytics.trackRunEnd(this.telemetry.distanceMeters, true);
        this.setPhase('finished');
        this.callbacks.onFinishRun(true);
        return;
      }
    }

    // Camera follow + steeper downhill framing & FOV kick
    const targetFov = this.boostTimer > 0 ? 77 : 64 + Math.min(10, (this.speedZ - 26) * 0.28);
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
    this.camera.updateProjectionMatrix();

    this.speedLinesEl.classList.toggle(
      'active',
      this.boostTimer > 0 || this.speedZ > 47,
    );

    const aheadZ = this.riderZ + 16;
    const aheadGroundY = this.getGroundY(aheadZ, this.riderX * 0.45);
    const camTargetPos = new THREE.Vector3(
      this.riderX * 0.64,
      this.riderY + 6.3 + (this.wasAirborne ? 1.0 : 0),
      this.riderZ - 8.4,
    );
    this.camera.position.lerp(camTargetPos, Math.min(1, dt * 10));
    this.camera.lookAt(this.riderX * 0.45, aheadGroundY + 0.65, aheadZ);

    // Move sun shadow frustum with rider
    this.sunLight.position.set(this.riderX + 18, this.riderY + 32, this.riderZ - 10);
    this.sunLight.target.position.set(this.riderX, this.riderY, this.riderZ + 14);

    this.callbacks.onTelemetry({ ...this.telemetry });
  }

  private checkInteractions(dt: number): boolean {
    const magnetRadius = 1.45 + (this.save.upgrades.magnet - 1) * 0.45;
    const coinValue = 1 + Math.floor((this.save.upgrades.magnet - 1) / 3);
    this.grindTickTimer = Math.max(0, this.grindTickTimer - dt);

    for (const entry of this.activeEntries) {
      const item = entry.item;
      if (item.collected || item.smashed) continue;

      const dz = Math.abs(item.z - this.riderZ);
      const dx = Math.abs(item.x - this.riderX);

      if (item.kind === 'coin') {
        const coinWorldY = this.getGroundY(item.z, item.x) + item.y;
        const dy = Math.abs(coinWorldY - (this.riderY + 0.7));
        if (dz < magnetRadius && dx < magnetRadius && dy < 2.2) {
          item.collected = true;
          entry.mesh.visible = false;
          this.telemetry.coinsCollected += coinValue * this.telemetry.comboMultiplier;
          this.telemetry.score += 15 * this.telemetry.comboMultiplier;
          this.telemetry.boostCharge = Math.min(100, this.telemetry.boostCharge + 3.5);
          sound.playCoin(this.telemetry.comboMultiplier);
          this.spawnParticles(item.x, coinWorldY + 0.4, item.z, 6, 0xfacc15, 2.5);
        }
        continue;
      }

      if (item.kind === 'ring') {
        const ringWorldY = this.getGroundY(item.z, item.x) + item.y;
        const dy = Math.abs(ringWorldY - (this.riderY + 0.7));
        if (dz < 1.8 && dx < 1.8 && dy < 2.0) {
          item.collected = true;
          entry.mesh.visible = false;
          this.telemetry.comboMultiplier = Math.min(5, this.telemetry.comboMultiplier + 1);
          this.comboTimer = 4.5;
          const pts = 110 * this.telemetry.comboMultiplier;
          this.telemetry.score += pts;
          this.telemetry.boostCharge = Math.min(100, this.telemetry.boostCharge + 18);
          this.speedZ += 7;
          sound.playPerfectLanding();
          triggerHaptic(22);
          this.triggerShockwave(0xfacc15);
          this.spawnParticles(item.x, ringWorldY, item.z, 14, 0xfacc15, 4.2);
          this.callbacks.onCallout({
            text: `SPEED RING! +${pts}`,
            subtext: `${this.telemetry.comboMultiplier}x COMBO`,
            tone: 'gold',
          });
        }
        continue;
      }

      if (item.kind === 'rail') {
        const groundHere = this.getGroundY(this.riderZ, this.riderX);
        const riderAbove = this.riderY - groundHere;
        if (dz < item.depth * 0.5 && dx < 0.9 && riderAbove <= 1.75) {
          this.riderY = groundHere + 0.95;
          this.velY = -this.speedZ * SLOPE_GRADE;
          this.speedZ += 4 * dt;
          if (this.grindTickTimer <= 0) {
            this.grindTickTimer = 0.16;
            this.telemetry.score += 25 * this.telemetry.comboMultiplier;
            this.telemetry.boostCharge = Math.min(100, this.telemetry.boostCharge + 4);
            sound.playCoin(this.telemetry.comboMultiplier + 1);
            this.spawnParticles(this.riderX, this.riderY, this.riderZ, 4, 0x22d3ee, 2.2);
            if (!item.nearMissed) {
              item.nearMissed = true;
              this.callbacks.onCallout({ text: 'ICE RAIL GRIND!', tone: 'cyan' });
            }
          }
        }
        continue;
      }

      if (item.kind === 'ramp') {
        const groundHere = this.getGroundY(this.riderZ, this.riderX);
        const slopeVelY = -this.speedZ * SLOPE_GRADE;
        if (
          dz < 2.1 &&
          dx < item.width * 0.62 &&
          this.riderY <= groundHere + 1.15 &&
          this.velY <= slopeVelY + 1.5
        ) {
          this.velY = slopeVelY + 12.6 + Math.min(3.0, this.speedZ * 0.05);
          this.speedZ += 4.5;
          sound.playRamp();
          triggerHaptic(20);
          this.spawnParticles(this.riderX, this.riderY + 0.3, this.riderZ, 10, 0xfacc15, 3.2);
          this.callbacks.onCallout({
            text: 'HOLD TO FLIP!',
            tone: 'cyan',
          });
        }
        continue;
      }

      if (item.kind === 'boost_pad') {
        const groundHere = this.getGroundY(this.riderZ, this.riderX);
        if (dz < 2.0 && dx < item.width * 0.65 && this.riderY - groundHere < 1.3) {
          this.speedZ += 12;
          this.telemetry.boostCharge = Math.min(100, this.telemetry.boostCharge + 24);
          this.boostTimer = Math.max(this.boostTimer, 0.9);
          sound.playBoost();
          this.callbacks.onCallout({ text: 'TURBO PAD!', tone: 'cyan' });
          item.collected = true;
        }
        continue;
      }

      // Solid / Smashable Obstacles
      const hitZ = item.depth * 0.45 + 0.65;
      const hitX = item.width * 0.44 + 0.55;
      const hitY = item.height + 0.2;
      const obsGroundY = this.getGroundY(item.z, item.x);
      const riderAboveObs = this.riderY - obsGroundY;

      if (dz < hitZ && dx < hitX && riderAboveObs < hitY) {
        if (item.smashable || this.boostTimer > 0 || this.invincibleTimer > 0) {
          item.smashed = true;
          entry.mesh.visible = false;
          this.telemetry.snowmenSmashed += 1;
          const pts = 80 * this.telemetry.comboMultiplier;
          this.telemetry.score += pts;
          this.telemetry.coinsCollected += 5;
          this.telemetry.boostCharge = Math.min(100, this.telemetry.boostCharge + 10);
          sound.playSmash();
          this.spawnParticles(
            item.x,
            obsGroundY + 1.0,
            item.z,
            14,
            item.kind === 'snowman' ? 0xffffff : 0xf97316,
            5.0,
          );
          if (item.kind === 'snowman') {
            this.callbacks.onCallout({
              text: `SNOWMAN SMASH! +${pts}`,
              tone: 'gold',
            });
          }
          continue;
        }

        // Real crash!
        this.triggerCrash('CRASHED!');
        return false;
      }

      // Near-miss check when passing beside obstacle
      if (
        !item.nearMissed &&
        item.z < this.riderZ - 0.5 &&
        item.z > this.riderZ - 3.0 &&
        dx >= hitX &&
        dx < hitX + 1.15 &&
        riderAboveObs < hitY + 0.8
      ) {
        item.nearMissed = true;
        this.telemetry.nearMisses += 1;
        this.telemetry.comboMultiplier = Math.min(5, this.telemetry.comboMultiplier + 1);
        this.comboTimer = 4.2;
        const pts = 60 * this.telemetry.comboMultiplier;
        this.telemetry.score += pts;
        this.telemetry.boostCharge = Math.min(100, this.telemetry.boostCharge + 16);
        sound.playNearMiss();
        this.callbacks.onCallout({
          text: `NEAR MISS! +${pts}`,
          subtext: `${this.telemetry.comboMultiplier}x COMBO`,
          tone: 'gold',
        });
      }
    }

    return true;
  }

  private triggerCrash(reason: string): void {
    this.speedZ = 0;
    this.telemetry.speedKmh = 0;
    this.telemetry.rpm = 0;
    sound.playCrash();
    triggerHaptic([60, 30, 90]);
    this.cameraShake = 0.75;
    this.landingRing.visible = false;
    this.spawnParticles(this.riderX, this.riderY + 0.6, this.riderZ, 24, 0xffffff, 6.2);
    if (this.telemetry.mode === 'endless') {
      saveGhostRunIfBest(this.telemetry.mode, this.telemetry.levelId, this.ghostRecordSamples);
    }
    analytics.trackRunEnd(this.telemetry.distanceMeters, false, reason);
    this.setPhase('crashed');
    this.callbacks.onCallout({
      text: reason,
      tone: 'danger',
    });
    if (this.telemetry.reviveUsed) {
      this.callbacks.onFinishRun(false);
    }
  }

  private stepParticles(dt: number): void {
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 12 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const s = p.life / p.maxLife;
      p.mesh.scale.setScalar(s);
    }
  }

  private stepSnowAndShockwave(dt: number): void {
    const wp = WEATHER_PROFILES[this.currentWeather];
    const targetIntensity = this.phase === 'playing' ? 1.0 : 0.55;
    this.weatherIntensity = stepWeatherIntensity(this.weatherIntensity, targetIntensity, dt, 0.16);

    if (this.snowPoints) {
      // Keep weather volume anchored to rider so drops fall gradually instead of teleporting across world Z
      this.snowPoints.position.set(this.riderX, this.riderY, this.riderZ);
      const posAttr = this.snowPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const mat = this.snowPoints.material as THREE.PointsMaterial;
      mat.opacity = 0.24 + 0.56 * this.weatherIntensity;

      const arr = this.snowPositions;
      const count = arr.length / 3;
      const fallRate = wp.fallSpeed * (0.42 + 0.58 * this.weatherIntensity);
      const windRate = wp.windX * (0.35 + 0.65 * this.weatherIntensity);
      const swayAmp = wp.hasLightning ? 0.12 : 0.65;

      for (let i = 0; i < count; i++) {
        // Gentle per-drop speed variation (0.85..1.15) with steady downward wrap
        const dropFactor = 0.85 + (i % 7) * 0.05;
        const y = arr[i * 3 + 1] - dt * fallRate * dropFactor;
        const x =
          arr[i * 3] +
          windRate * dt +
          Math.sin(this.elapsedTime * 1.4 + i) * dt * swayAmp;
        arr[i * 3] = wrapLocalCoord(x, -16, 16);
        arr[i * 3 + 1] = wrapLocalCoord(y, -3, 15);
      }
      posAttr.needsUpdate = true;
    }

    if (wp.hasLightning && (this.phase === 'playing' || this.phase === 'menu')) {
      this.lightningCooldown -= dt;
      if (this.lightningCooldown <= 0) {
        this.lightningCooldown = 3.6 + Math.random() * 4.4;
        this.lightningFlash = 1.0;
        if (this.phase === 'playing') {
          this.cameraShake = Math.max(this.cameraShake, 0.24);
          this.triggerShockwave(0x38bdf8);
          sound.playThunder();
        }
      }
    }

    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 4.5);
      const baseColor = new THREE.Color(wp.fogColor);
      const flashColor = new THREE.Color(0xe0f2fe);
      this.scene.background = baseColor.clone().lerp(flashColor, this.lightningFlash * 0.78);
      this.sunLight.intensity = 1.25 + this.lightningFlash * 2.2;
    } else if (this.sunLight.intensity !== 1.25) {
      this.sunLight.intensity = 1.25;
      this.scene.background = new THREE.Color(wp.fogColor);
    }

    if (this.shockwaveLife > 0) {
      this.shockwaveLife -= dt;
      const progress = 1 - Math.max(0, this.shockwaveLife) / 0.42;
      this.shockwaveRing.position.set(this.riderX, this.riderY + 0.15, this.riderZ);
      this.shockwaveRing.scale.setScalar(0.7 + progress * 3.6);
      const mat = this.shockwaveRing.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, (1 - progress) * 0.85);
      if (this.shockwaveLife <= 0) {
        this.shockwaveRing.visible = false;
      }
    }
  }

  private bindInputs(): void {
    window.addEventListener('resize', this.handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('blur', this.handleWindowBlur);
  }

  private handleVisibilityChange = (): void => {
    if (document.hidden && this.phase === 'playing') {
      this.pauseRun();
    }
  };

  private handleWindowBlur = (): void => {
    if (this.phase === 'playing') {
      this.pauseRun();
    }
  };

  private handleResize = (): void => {
    const w = this.container.clientWidth || 390;
    const h = this.container.clientHeight || 740;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.keysDown.add(e.code);
    if (this.phase === 'slingshot' && (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'KeyS')) {
      e.preventDefault();
      this.slingshotHolding = true;
    } else if (
      this.phase === 'playing' &&
      (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') &&
      !e.repeat
    ) {
      e.preventDefault();
      this.triggerJump(true);
    } else if (this.phase === 'playing' && (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyE')) {
      this.triggerBoost();
    } else if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.phase === 'playing') this.pauseRun();
      else if (this.phase === 'paused') this.resumeRun();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
    if (this.phase === 'slingshot' && (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'KeyS')) {
      this.slingshotHolding = false;
      this.releaseSlingshot();
    } else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      this.releaseJumpHold();
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDown = true;
    this.pointerDownX = e.clientX;
    this.pointerDownAtMs = performance.now();
    this.lastPointerX = e.clientX;
    if (this.phase === 'slingshot') {
      this.slingshotHolding = true;
      this.slingshotDragStartY = e.clientY;
      this.slingshotDragged = false;
      this.slingshotTargetPower = 18;
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.pointerDown) return;
    if (this.phase === 'slingshot' && this.slingshotDragStartY !== null) {
      const dragDown = Math.max(0, e.clientY - this.slingshotDragStartY);
      if (dragDown > 5 || this.slingshotDragged) {
        this.slingshotDragged = true;
        this.slingshotTargetPower = Math.min(100, (dragDown / 175) * 100);
      }
      return;
    }
    if (this.phase === 'playing') {
      const dx = e.clientX - this.lastPointerX;
      this.lastPointerX = e.clientX;
      const viewWidth = this.container.clientWidth || 390;
      const trackSpan = (TRACK_HALF_WIDTH - 0.65) * 2;
      // Moving right on screen shifts toward -X because camera looks down +Z
      this.riderTargetX -= (dx / viewWidth) * trackSpan * 1.5;
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.pointerDown) return;
    this.pointerDown = false;
    if (this.phase === 'slingshot' && this.slingshotHolding) {
      this.slingshotHolding = false;
      this.slingshotDragStartY = null;
      this.slingshotDragged = false;
      this.releaseSlingshot();
    } else if (this.phase === 'playing') {
      const elapsed = performance.now() - this.pointerDownAtMs;
      const movedX = Math.abs(e.clientX - this.pointerDownX);
      if (elapsed < 220 && movedX < 14) {
        this.triggerJump(false);
      }
      this.releaseJumpHold();
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('blur', this.handleWindowBlur);
    this.renderer.dispose();
  }
}
