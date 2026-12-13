import * as THREE from 'three';
import type { ObstacleKind, SkinDef, SledDef } from '../types/game';

const sharedMatCache = new Map<string, THREE.Material>();
const sharedGeoCache = new Map<string, THREE.BufferGeometry>();

export function cachedMat(key: string, factory: () => THREE.Material): THREE.Material {
  const existing = sharedMatCache.get(key);
  if (existing) return existing;
  const created = factory();
  sharedMatCache.set(key, created);
  return created;
}

export function cachedGeo<T extends THREE.BufferGeometry>(key: string, factory: () => T): T {
  const existing = sharedGeoCache.get(key);
  if (existing) return existing as T;
  const created = factory();
  sharedGeoCache.set(key, created);
  return created;
}

export function stdMat(color: number, roughness = 0.65, metalness = 0.05): THREE.MeshStandardMaterial {
  const key = `std_${color}_${roughness}_${metalness}`;
  return cachedMat(
    key,
    () =>
      new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        flatShading: true,
      }),
  ) as THREE.MeshStandardMaterial;
}

export interface RiderRig {
  root: THREE.Group;
  flipPivot: THREE.Group;
  propeller?: THREE.Object3D;
  flames: THREE.Mesh[];
}

export function buildRiderRig(sled: SledDef, skin: SkinDef): RiderRig {
  const root = new THREE.Group();
  const flipPivot = new THREE.Group();
  root.add(flipPivot);

  const flames: THREE.Mesh[] = [];
  let propeller: THREE.Object3D | undefined;

  // Sled base
  if (!sled.hasWings) {
    // Classic saucer disc
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.72, 0.24, 14),
      stdMat(sled.primaryColor, 0.35, 0.2),
    );
    disc.position.y = 0.14;
    disc.castShadow = true;
    flipPivot.add(disc);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.88, 0.08, 8, 16),
      stdMat(sled.accentColor, 0.3, 0.3),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.24;
    flipPivot.add(rim);
  } else {
    // Winged performance sled
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.26, 1.95),
      stdMat(sled.primaryColor, 0.3, 0.25),
    );
    hull.position.y = 0.16;
    hull.castShadow = true;
    flipPivot.add(hull);

    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.62, 0.85, 6),
      stdMat(sled.accentColor, 0.35, 0.25),
    );
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0.18, 1.25);
    flipPivot.add(nose);

    const wingGeo = new THREE.BoxGeometry(2.3, 0.1, 0.68);
    const wings = new THREE.Mesh(wingGeo, stdMat(sled.primaryColor, 0.35, 0.25));
    wings.position.set(0, 0.18, -0.2);
    wings.castShadow = true;
    flipPivot.add(wings);
  }

  // Side rockets
  if (sled.hasRockets) {
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.21, 0.9, 10),
        stdMat(0xef4444, 0.35, 0.3),
      );
      pod.rotation.x = Math.PI / 2;
      pod.position.set(side * 0.82, 0.32, -0.35);
      flipPivot.add(pod);

      const flameMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.75, 8), flameMat);
      flame.rotation.x = -Math.PI / 2;
      flame.position.set(side * 0.82, 0.32, -1.05);
      flame.visible = false;
      flipPivot.add(flame);
      flames.push(flame);
    }
  }

  // Rear propeller
  if (sled.hasPropeller) {
    const hub = new THREE.Group();
    hub.position.set(0, 0.45, -1.05);
    const blade1 = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.14, 0.05),
      stdMat(0xfacc15, 0.3, 0.5),
    );
    const blade2 = blade1.clone();
    blade2.rotation.z = Math.PI / 2;
    hub.add(blade1, blade2);
    flipPivot.add(hub);
    propeller = hub;
  }

  // Character rider body (Penguin, Arctic Fox, Polar Bear, or Cyber-Bot)
  const riderMesh = new THREE.Group();
  riderMesh.position.set(0, 0.32, 0.08);
  flipPivot.add(riderMesh);

  if (skin.species === 'fox') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), stdMat(skin.bodyColor, 0.6));
    body.scale.set(0.95, 1.18, 0.92);
    body.position.y = 0.52;
    body.castShadow = true;
    riderMesh.add(body);

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), stdMat(0xfefce8, 0.7));
    chest.scale.set(0.9, 1.05, 0.48);
    chest.position.set(0, 0.5, 0.28);
    riderMesh.add(chest);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), stdMat(skin.bodyColor, 0.6));
    head.position.set(0, 1.12, 0.06);
    head.castShadow = true;
    riderMesh.add(head);

    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 6), stdMat(0xfefce8, 0.6));
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 1.06, 0.44);
    riderMesh.add(snout);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.72, 8), stdMat(skin.bodyColor, 0.7));
    tail.rotation.x = -Math.PI / 2.6;
    tail.position.set(0, 0.46, -0.56);
    riderMesh.add(tail);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 4), stdMat(skin.bodyColor, 0.6));
      ear.position.set(side * 0.22, 1.5, 0.04);
      ear.rotation.z = -side * 0.18;
      riderMesh.add(ear);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), stdMat(0x0f172a, 0.2));
      eye.position.set(side * 0.14, 1.18, 0.35);
      riderMesh.add(eye);
    }
  } else if (skin.species === 'bear') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.54, 12, 10), stdMat(skin.bodyColor, 0.75));
    body.scale.set(1.06, 1.18, 0.95);
    body.position.y = 0.56;
    body.castShadow = true;
    riderMesh.add(body);

    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.09, 8, 16), stdMat(skin.hatColor, 0.55));
    scarf.rotation.x = Math.PI / 2;
    scarf.position.set(0, 0.96, 0.04);
    riderMesh.add(scarf);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.39, 12, 10), stdMat(skin.bodyColor, 0.75));
    head.position.set(0, 1.24, 0.05);
    head.castShadow = true;
    riderMesh.add(head);

    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), stdMat(0xe2e8f0, 0.7));
    muzzle.position.set(0, 1.17, 0.39);
    riderMesh.add(muzzle);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), stdMat(skin.bodyColor, 0.75));
      ear.position.set(side * 0.28, 1.56, 0.03);
      riderMesh.add(ear);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), stdMat(0x0f172a, 0.2));
      eye.position.set(side * 0.14, 1.28, 0.38);
      riderMesh.add(eye);
    }
  } else if (skin.species === 'bot') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.9, 0.68), stdMat(skin.bodyColor, 0.3, 0.55));
    body.position.y = 0.52;
    body.castShadow = true;
    riderMesh.add(body);

    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 10), stdMat(skin.hatColor, 0.2, 0.4));
    core.rotation.x = Math.PI / 2;
    core.position.set(0, 0.55, 0.34);
    riderMesh.add(core);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.52, 0.56), stdMat(skin.bodyColor, 0.3, 0.55));
    head.position.set(0, 1.24, 0.04);
    head.castShadow = true;
    riderMesh.add(head);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.1), stdMat(skin.hatColor, 0.15, 0.3));
    visor.position.set(0, 1.26, 0.3);
    riderMesh.add(visor);

    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.36, 6), stdMat(0xfacc15, 0.3, 0.5));
    antenna.position.set(0, 1.66, 0.04);
    riderMesh.add(antenna);
  } else if (skin.species === 'dragon') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.49, 10, 8), stdMat(skin.bodyColor, 0.55));
    body.scale.set(1.0, 1.24, 0.95);
    body.position.y = 0.56;
    body.castShadow = true;
    riderMesh.add(body);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 8), stdMat(skin.hatColor, 0.65));
    belly.scale.set(0.88, 1.1, 0.45);
    belly.position.set(0, 0.52, 0.3);
    riderMesh.add(belly);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.5, 0.62), stdMat(skin.bodyColor, 0.55));
    head.position.set(0, 1.24, 0.08);
    head.castShadow = true;
    riderMesh.add(head);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.95, 6), stdMat(skin.bodyColor, 0.55));
    tail.rotation.x = -Math.PI / 2.4;
    tail.position.set(0, 0.44, -0.68);
    riderMesh.add(tail);

    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.44, 5), stdMat(skin.hatColor, 0.35));
      horn.position.set(side * 0.2, 1.62, -0.02);
      horn.rotation.x = -0.35;
      horn.rotation.z = -side * 0.22;
      riderMesh.add(horn);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), stdMat(0xfef08a, 0.2));
      eye.position.set(side * 0.16, 1.28, 0.39);
      riderMesh.add(eye);
    }

    for (let s = 0; s < 3; s++) {
      const spine = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 4), stdMat(skin.hatColor, 0.45));
      spine.position.set(0, 1.0 - s * 0.22, -0.42 - s * 0.04);
      spine.rotation.x = -1.1;
      riderMesh.add(spine);
    }
  } else {
    const torso = new THREE.Mesh(
      new THREE.SphereGeometry(0.5, 12, 10),
      stdMat(skin.bodyColor, 0.6),
    );
    torso.scale.set(1, 1.25, 0.92);
    torso.position.y = 0.56;
    torso.castShadow = true;
    riderMesh.add(torso);

    const belly = new THREE.Mesh(
      new THREE.SphereGeometry(0.39, 10, 8),
      stdMat(0xf8fafc, 0.7),
    );
    belly.scale.set(0.92, 1.12, 0.5);
    belly.position.set(0, 0.52, 0.3);
    riderMesh.add(belly);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 12, 10),
      stdMat(skin.bodyColor, 0.6),
    );
    head.position.set(0, 1.18, 0.04);
    head.castShadow = true;
    riderMesh.add(head);

    const beak = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.24, 6),
      stdMat(0xf97316, 0.5),
    );
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 1.14, 0.42);
    riderMesh.add(beak);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 6, 6),
        stdMat(0xffffff, 0.2),
      );
      eye.position.set(side * 0.14, 1.24, 0.32);
      riderMesh.add(eye);

      const wing = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.48, 0.26),
        stdMat(skin.bodyColor, 0.6),
      );
      wing.position.set(side * 0.52, 0.62, 0);
      wing.rotation.z = side * 0.35;
      riderMesh.add(wing);
    }

    if (skin.id === 'crown') {
      const crown = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.2, 0.22, 6),
        stdMat(skin.hatColor, 0.25, 0.6),
      );
      crown.position.set(0, 1.56, 0.04);
      riderMesh.add(crown);
    } else {
      const hat = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 0.46, 8),
        stdMat(skin.hatColor, 0.55),
      );
      hat.position.set(0, 1.62, 0.02);
      hat.rotation.x = -0.18;
      riderMesh.add(hat);

      const pom = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 8, 8),
        stdMat(0xffffff, 0.8),
      );
      pom.position.set(0, 1.85, -0.04);
      riderMesh.add(pom);
    }
  }

  return { root, flipPivot, propeller, flames };
}

export function buildObstacleMesh(kind: ObstacleKind, castShadow = true): THREE.Group {
  const g = new THREE.Group();

  switch (kind) {
    case 'pine': {
      const trunk = new THREE.Mesh(
        cachedGeo('pine_trunk', () => new THREE.CylinderGeometry(0.22, 0.28, 1.0, 6)),
        stdMat(0x78350f, 0.8),
      );
      trunk.position.y = 0.5;
      g.add(trunk);

      const foliage1 = new THREE.Mesh(
        cachedGeo('pine_f1', () => new THREE.ConeGeometry(1.15, 2.0, 7)),
        stdMat(0x15803d, 0.75),
      );
      foliage1.position.y = 1.75;
      foliage1.castShadow = castShadow;
      g.add(foliage1);

      const foliage2 = new THREE.Mesh(
        cachedGeo('pine_f2', () => new THREE.ConeGeometry(0.85, 1.7, 7)),
        stdMat(0x16a34a, 0.75),
      );
      foliage2.position.y = 2.85;
      foliage2.castShadow = castShadow;
      g.add(foliage2);

      const snowCap = new THREE.Mesh(
        cachedGeo('pine_cap', () => new THREE.ConeGeometry(0.55, 0.9, 7)),
        stdMat(0xf8fafc, 0.9),
      );
      snowCap.position.y = 3.55;
      g.add(snowCap);
      break;
    }

    case 'rock': {
      const rock = new THREE.Mesh(
        cachedGeo('rock_base', () => new THREE.DodecahedronGeometry(1.05, 0)),
        stdMat(0x64748b, 0.85),
      );
      rock.scale.set(1.1, 0.78, 1.0);
      rock.position.y = 0.65;
      rock.castShadow = castShadow;
      g.add(rock);

      const snowTop = new THREE.Mesh(
        cachedGeo('rock_top', () => new THREE.DodecahedronGeometry(0.75, 0)),
        stdMat(0xf1f5f9, 0.9),
      );
      snowTop.scale.set(1.0, 0.35, 0.9);
      snowTop.position.y = 1.18;
      g.add(snowTop);
      break;
    }

    case 'snowman': {
      const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.68, 10, 8), stdMat(0xffffff, 0.8));
      b1.position.y = 0.62;
      const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 8), stdMat(0xffffff, 0.8));
      b2.position.y = 1.5;
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.3, 6), stdMat(0xf97316, 0.5));
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 1.52, -0.5);
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.38, 8), stdMat(0xef4444, 0.5));
      hat.position.y = 2.02;
      b1.castShadow = true;
      b2.castShadow = true;
      g.add(b1, b2, nose, hat);
      break;
    }

    case 'cabin': {
      const body = new THREE.Mesh(new THREE.BoxGeometry(3.1, 2.0, 2.8), stdMat(0x92400e, 0.8));
      body.position.y = 1.0;
      body.castShadow = true;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.5, 1.4, 4), stdMat(0xf8fafc, 0.9));
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 2.65;
      g.add(body, roof);
      break;
    }

    case 'hydrant': {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 1.1, 8), stdMat(0xef4444, 0.4));
      body.position.y = 0.55;
      body.castShadow = true;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.33, 8, 8), stdMat(0xdc2626, 0.4));
      cap.position.y = 1.12;
      g.add(body, cap);
      break;
    }

    case 'car': {
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.8, 3.6), stdMat(0x3b82f6, 0.35, 0.2));
      chassis.position.y = 0.55;
      chassis.castShadow = true;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.7, 1.8), stdMat(0xe0f2fe, 0.25, 0.1));
      cab.position.set(0, 1.25, -0.15);
      g.add(chassis, cab);
      break;
    }

    case 'train': {
      const carBody = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.2, 2.3), stdMat(0x0ea5e9, 0.35, 0.3));
      carBody.position.y = 1.25;
      carBody.castShadow = true;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(6.24, 0.35, 2.34), stdMat(0xfacc15, 0.3));
      stripe.position.y = 1.1;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.3, 2.0), stdMat(0xf8fafc, 0.5));
      roof.position.y = 2.45;
      g.add(carBody, stripe, roof);
      break;
    }

    case 'cactus': {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 2.4, 8), stdMat(0x65a30d, 0.7));
      stem.position.y = 1.2;
      stem.castShadow = true;
      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.35, 0.35), stdMat(0x65a30d, 0.7));
      armL.position.set(-0.5, 1.4, 0);
      const armR = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.35, 0.35), stdMat(0x4d7c0f, 0.7));
      armR.position.set(0.45, 1.7, 0);
      g.add(stem, armL, armR);
      break;
    }

    case 'windmill': {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.1, 4.4, 6), stdMat(0xb45309, 0.8));
      tower.position.y = 2.2;
      tower.castShadow = true;
      const blades = new THREE.Group();
      blades.name = 'windmill-blades';
      blades.position.set(0, 4.1, -0.75);
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.28, 0.08), stdMat(0xfef3c7, 0.6));
      const b2 = b1.clone();
      b2.rotation.z = Math.PI / 2;
      blades.add(b1, b2);
      g.add(tower, blades);
      break;
    }

    case 'teepee': {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.55, 3.2, 7), stdMat(0xfef3c7, 0.85));
      cone.position.y = 1.6;
      cone.castShadow = true;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.18, 0.55, 7), stdMat(0xd97706, 0.75));
      band.position.y = 1.1;
      g.add(cone, band);
      break;
    }

    case 'sign_frogs': {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.8, 6), stdMat(0x78350f, 0.8));
      post.position.y = 0.9;
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.1, 0.16), stdMat(0xfacc15, 0.45));
      board.position.y = 1.65;
      const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 12), stdMat(0x16a34a, 0.5));
      badge.rotation.x = Math.PI / 2;
      badge.position.set(0, 1.65, 0);
      g.add(post, board, badge);
      break;
    }

    case 'ramp': {
      // Wedge ramp facing incoming player (-Z approaches +Z)
      const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.4, 4.6), stdMat(0xfacc15, 0.35));
      rampMesh.rotation.x = -0.26;
      rampMesh.position.y = 0.55;
      rampMesh.castShadow = true;

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.44, 4.55), stdMat(0xf97316, 0.35));
      stripe.rotation.x = -0.26;
      stripe.position.y = 0.57;
      g.add(rampMesh, stripe);
      break;
    }

    case 'boost_pad': {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.14, 3.5), stdMat(0x06b6d4, 0.25));
      pad.position.y = 0.08;
      const chevron = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 1.4), stdMat(0x22d3ee, 0.2));
      chevron.position.y = 0.1;
      g.add(pad, chevron);
      break;
    }

    case 'ring': {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.55, 0.18, 10, 24),
        stdMat(0xfacc15, 0.2, 0.5),
      );
      g.add(ring);
      break;
    }

    case 'rail': {
      const bar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 11.5, 8),
        stdMat(0x22d3ee, 0.2, 0.4),
      );
      bar.rotation.x = Math.PI / 2;
      bar.position.y = 0.9;
      g.add(bar);
      for (const lz of [-4.5, 0, 4.5]) {
        const leg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.1, 0.12, 0.9, 6),
          stdMat(0x0284c7, 0.5),
        );
        leg.position.set(0, 0.45, lz);
        g.add(leg);
      }
      break;
    }

    case 'coin': {
      const coin = new THREE.Mesh(
        cachedGeo('coin_disc', () => new THREE.CylinderGeometry(0.45, 0.45, 0.14, 12)),
        stdMat(0xfacc15, 0.2, 0.65),
      );
      coin.rotation.x = Math.PI / 2;
      g.add(coin);
      break;
    }
  }

  return g;
}

export function buildGhostMesh(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.45,
    wireframe: false,
  });
  const sled = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.65, 0.22, 12), mat);
  sled.position.y = 0.14;
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 8), mat);
  body.scale.set(1, 1.3, 0.9);
  body.position.y = 0.72;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), mat);
  head.position.y = 1.32;
  g.add(sled, body, head);
  return g;
}

export function buildFinishArch(width: number): THREE.Group {
  const arch = new THREE.Group();
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.36, 5.2, 8),
      stdMat(0xef4444, 0.45),
    );
    pillar.position.set(side * (width * 0.85), 2.6, 0);
    arch.add(pillar);
  }
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(width * 1.85, 1.2, 0.4),
    stdMat(0x0f172a, 0.4),
  );
  banner.position.set(0, 4.9, 0);
  arch.add(banner);

  // Checkered tiles across banner
  for (let i = -5; i <= 5; i++) {
    const tile = new THREE.Mesh(
      new THREE.BoxGeometry(1.0, 0.52, 0.44),
      stdMat(i % 2 === 0 ? 0xffffff : 0x1e293b, 0.4),
    );
    tile.position.set(i * 1.1, 5.15, 0);
    arch.add(tile);
  }
  return arch;
}

export type SceneryAnimalKind = 'deer' | 'fox' | 'rabbit' | 'penguin';

/** Build a cute low-poly wildlife animal to populate forest and riverside banks. */
export function buildSceneryAnimal(kind: SceneryAnimalKind): THREE.Group {
  const g = new THREE.Group();

  if (kind === 'deer') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.52, 1.15), stdMat(0x92400e, 0.7));
    body.position.set(0, 0.72, 0);
    body.castShadow = true;
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.55, 0.3), stdMat(0x78350f, 0.7));
    neck.position.set(0, 1.12, 0.4);
    neck.rotation.x = 0.25;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.44), stdMat(0x92400e, 0.65));
    head.position.set(0, 1.38, 0.56);
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), stdMat(0xf8fafc, 0.8));
    tail.position.set(0, 0.85, -0.6);
    g.add(body, neck, head, tail);
    for (const sx of [-0.2, 0.2]) {
      for (const sz of [-0.38, 0.38]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 0.12), stdMat(0x78350f, 0.75));
        leg.position.set(sx, 0.26, sz);
        g.add(leg);
      }
      const antler = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.42, 4), stdMat(0xfde68a, 0.5));
      antler.position.set(sx * 0.6, 1.68, 0.48);
      antler.rotation.z = -sx * 0.9;
      g.add(antler);
    }
  } else if (kind === 'fox') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.38, 0.82), stdMat(0xf97316, 0.65));
    body.position.set(0, 0.42, 0);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), stdMat(0xfefce8, 0.7));
    chest.position.set(0, 0.44, 0.36);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.44, 6), stdMat(0xf97316, 0.6));
    head.rotation.x = Math.PI / 2;
    head.position.set(0, 0.66, 0.48);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.58, 6), stdMat(0xea580c, 0.7));
    tail.rotation.x = -Math.PI / 2.6;
    tail.position.set(0, 0.48, -0.58);
    g.add(body, chest, head, tail);
    for (const sx of [-0.12, 0.12]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.2, 4), stdMat(0x0f172a, 0.6));
      ear.position.set(sx, 0.88, 0.38);
      g.add(ear);
    }
  } else if (kind === 'rabbit') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), stdMat(0xf8fafc, 0.75));
    body.scale.set(0.95, 1.05, 1.2);
    body.position.set(0, 0.32, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), stdMat(0xffffff, 0.75));
    head.position.set(0, 0.62, 0.24);
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), stdMat(0xffffff, 0.8));
    tail.position.set(0, 0.3, -0.36);
    g.add(body, head, tail);
    for (const sx of [-0.09, 0.09]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.06), stdMat(0xf8fafc, 0.7));
      ear.position.set(sx, 0.92, 0.2);
      ear.rotation.z = -sx * 1.4;
      const inner = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.07), stdMat(0xfb7185, 0.6));
      inner.position.set(sx, 0.91, 0.21);
      g.add(ear, inner);
    }
  } else {
    // Spectator penguin cheering by the slopes/riverbank
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), stdMat(0x1e293b, 0.6));
    body.scale.set(1, 1.25, 0.92);
    body.position.set(0, 0.48, 0);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), stdMat(0xf8fafc, 0.7));
    belly.scale.set(0.9, 1.08, 0.5);
    belly.position.set(0, 0.46, 0.22);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), stdMat(0x1e293b, 0.6));
    head.position.set(0, 0.96, 0.04);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.2, 6), stdMat(0xf97316, 0.5));
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.94, 0.32);
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 6, 12), stdMat(0x38bdf8, 0.5));
    scarf.rotation.x = Math.PI / 2;
    scarf.position.set(0, 0.76, 0.04);
    g.add(body, belly, head, beak, scarf);
  }

  return g;
}

/** Build a stylized skyscraper tower for city skyline banks. */
export function buildCityTower(height: number, bodyColor: number): THREE.Group {
  const g = new THREE.Group();
  const unitBox = cachedGeo('unit_box', () => new THREE.BoxGeometry(1, 1, 1));
  const tower = new THREE.Mesh(unitBox, stdMat(bodyColor, 0.65));
  tower.scale.set(3.4, height, 3.4);
  tower.position.y = height * 0.5;
  const snowRoof = new THREE.Mesh(unitBox, stdMat(0xf8fafc, 0.8));
  snowRoof.scale.set(3.6, 0.38, 3.6);
  snowRoof.position.y = height + 0.19;
  g.add(tower, snowRoof);

  const floors = Math.max(2, Math.floor(height / 2.2));
  for (let f = 1; f < floors; f++) {
    const win = new THREE.Mesh(unitBox, stdMat(f % 2 === 0 ? 0xfef08a : 0x38bdf8, 0.25));
    win.scale.set(3.48, 0.36, 2.2);
    win.position.y = f * 2.0;
    g.add(win);
  }
  return g;
}

/** Build layered sandstone cliffs/mesas for canyon riversides. */
export function buildCanyonMesa(height: number): THREE.Group {
  const g = new THREE.Group();
  const baseGeo = cachedGeo('mesa_base', () => new THREE.CylinderGeometry(2.0, 3.1, 1, 6));
  const capGeo = cachedGeo('mesa_cap', () => new THREE.CylinderGeometry(1.75, 2.05, 1, 6));
  const snowGeo = cachedGeo('mesa_snow', () => new THREE.CylinderGeometry(1.5, 1.75, 0.35, 6));
  const base = new THREE.Mesh(baseGeo, stdMat(0xc2410c, 0.85));
  base.scale.set(1, height, 1);
  base.position.y = height * 0.5;
  const cap = new THREE.Mesh(capGeo, stdMat(0xea580c, 0.8));
  cap.scale.set(1, height * 0.28, 1);
  cap.position.y = height + height * 0.14;
  const snowCap = new THREE.Mesh(snowGeo, stdMat(0xfefce8, 0.85));
  snowCap.position.y = height + height * 0.28 + 0.15;
  g.add(base, cap, snowCap);
  return g;
}
