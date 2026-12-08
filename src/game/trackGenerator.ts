import { TRACK_HALF_WIDTH } from './config';
import type { BiomeId, BiomeSegment, ObstacleKind, TrackItem } from '../types/game';

export class SeededRng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0 || 1;
  }

  public next(): number {
    // Mulberry32
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  public range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  public pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)];
  }
}

const BIOME_ROTATION: BiomeId[] = ['alpine', 'city', 'halfpipe', 'canyon'];

const HAZARD_DIMENSIONS: Record<
  ObstacleKind,
  { width: number; height: number; depth: number; smashable?: boolean }
> = {
  pine: { width: 1.8, height: 4.5, depth: 1.8 },
  rock: { width: 2.1, height: 1.5, depth: 2.0 },
  snowman: { width: 1.5, height: 2.2, depth: 1.5, smashable: true },
  cabin: { width: 3.4, height: 3.2, depth: 3.2 },
  hydrant: { width: 0.9, height: 1.3, depth: 0.9 },
  car: { width: 2.0, height: 1.5, depth: 3.8 },
  train: { width: 6.4, height: 2.6, depth: 2.6 },
  cactus: { width: 1.2, height: 2.8, depth: 1.2 },
  windmill: { width: 2.8, height: 5.5, depth: 2.8 },
  teepee: { width: 2.8, height: 3.3, depth: 2.8 },
  sign_frogs: { width: 1.6, height: 2.2, depth: 0.5 },
  ramp: { width: 3.2, height: 1.15, depth: 4.6 },
  boost_pad: { width: 2.4, height: 0.25, depth: 3.6 },
  ring: { width: 3.2, height: 3.2, depth: 0.6 },
  rail: { width: 0.9, height: 0.95, depth: 11.5 },
  coin: { width: 0.9, height: 0.9, depth: 0.9 },
};

function getBiomeHazards(biome: BiomeId): ObstacleKind[] {
  switch (biome) {
    case 'alpine':
      return ['pine', 'pine', 'rock', 'snowman', 'cabin'];
    case 'city':
      return ['car', 'hydrant', 'train', 'snowman', 'pine'];
    case 'halfpipe':
      return ['rock', 'pine', 'snowman', 'boost_pad'];
    case 'canyon':
      return ['cactus', 'rock', 'teepee', 'windmill', 'sign_frogs', 'car'];
  }
}

export interface GeneratedChunk {
  items: TrackItem[];
  segments: BiomeSegment[];
  nextZ: number;
  nextId: number;
}

export function generateTrackChunk(params: {
  startZ: number;
  endZ: number;
  startId: number;
  biome: BiomeId;
  density: number;
  seed: number;
}): GeneratedChunk {
  const rng = new SeededRng(params.seed);
  const items: TrackItem[] = [];
  let nextId = params.startId;

  const segments: BiomeSegment[] = [
    {
      startZ: params.startZ,
      endZ: params.endZ,
      biome: params.biome,
      isHalfPipe: params.biome === 'halfpipe',
    },
  ];

  // Keep initial launch zone (0..45m) clean and welcoming with starter coins + a ramp!
  let z = Math.max(params.startZ, 26);

  if (params.startZ < 10) {
    // Starter coin trail leading into an easy first ramp
    for (let i = 0; i < 5; i++) {
      items.push({
        id: nextId++,
        kind: 'coin',
        z: 22 + i * 3.5,
        x: 0,
        y: 0.85,
        ...HAZARD_DIMENSIONS.coin,
      });
    }
    items.push({
      id: nextId++,
      kind: 'ramp',
      z: 44,
      x: 0,
      y: 0,
      ...HAZARD_DIMENSIONS.ramp,
    });
    for (let i = 0; i < 4; i++) {
      items.push({
        id: nextId++,
        kind: 'coin',
        z: 49 + i * 3.2,
        x: 0,
        y: 2.3 + Math.sin((i / 3) * Math.PI) * 1.4,
        ...HAZARD_DIMENSIONS.coin,
      });
    }
    z = 66;
  }

  const safeMaxX = TRACK_HALF_WIDTH - 1.3;
  const hazards = getBiomeHazards(params.biome);

  const isHardTier = params.density >= 1.45;
  while (z < params.endZ - 20) {
    const step = rng.range(13, 21) / Math.max(0.65, Math.min(1.85, params.density));
    const roll = rng.next();

    if (roll < 0.22) {
      // Ramp + aerial coin arc!
      const rx = rng.range(-safeMaxX * 0.65, safeMaxX * 0.65);
      items.push({
        id: nextId++,
        kind: 'ramp',
        z,
        x: rx,
        y: 0,
        ...HAZARD_DIMENSIONS.ramp,
      });
      for (let i = 0; i < 5; i++) {
        items.push({
          id: nextId++,
          kind: 'coin',
          z: z + 4.5 + i * 3.1,
          x: rx,
          y: 2.2 + Math.sin((i / 4) * Math.PI) * 1.7,
          ...HAZARD_DIMENSIONS.coin,
        });
      }
      // Optional flanking hazard far away from ramp landing
      const sideSign = rx > 0 ? -1 : 1;
      const flankKind = rng.pick(hazards);
      if (flankKind !== 'train') {
        items.push({
          id: nextId++,
          kind: flankKind,
          z: z + 2,
          x: sideSign * rng.range(3.2, safeMaxX),
          y: 0,
          ...HAZARD_DIMENSIONS[flankKind],
        });
      }
      z += step + 8;
      continue;
    }

    if (roll < 0.34) {
      // Speed boost pad + speed ring + curving coin line
      const bx = rng.range(-safeMaxX * 0.7, safeMaxX * 0.7);
      items.push({
        id: nextId++,
        kind: 'boost_pad',
        z,
        x: bx,
        y: 0.05,
        ...HAZARD_DIMENSIONS.boost_pad,
      });
      items.push({
        id: nextId++,
        kind: 'ring',
        z: z + 7.5,
        x: bx,
        y: 1.85,
        ...HAZARD_DIMENSIONS.ring,
      });
      for (let i = 0; i < 4; i++) {
        items.push({
          id: nextId++,
          kind: 'coin',
          z: z + 4 + i * 3.0,
          x: bx,
          y: 0.85,
          ...HAZARD_DIMENSIONS.coin,
        });
      }
      z += step;
      continue;
    }

    if (roll < 0.44) {
      // Ice grind rail + coins along the rail!
      const rx = rng.range(-safeMaxX * 0.65, safeMaxX * 0.65);
      items.push({
        id: nextId++,
        kind: 'rail',
        z: z + 4,
        x: rx,
        y: 0,
        ...HAZARD_DIMENSIONS.rail,
      });
      for (let i = 0; i < 4; i++) {
        items.push({
          id: nextId++,
          kind: 'coin',
          z: z + i * 2.8,
          x: rx,
          y: 1.45,
          ...HAZARD_DIMENSIONS.coin,
        });
      }
      z += step + 5;
      continue;
    }

    // Standard hazard row: always leave at least a 3.4m wide clear lane!
    const kind = rng.pick(hazards);
    const dims = HAZARD_DIMENSIONS[kind];

    if (kind === 'train') {
      // Moving train sweeps horizontally across track with predictable clear window
      items.push({
        id: nextId++,
        kind: 'train',
        z,
        x: 0,
        y: 0,
        ...dims,
        movingSpeedX: isHardTier ? rng.range(5.5, 7.6) : rng.range(4.2, 6.2),
        movingRangeX: TRACK_HALF_WIDTH - 1.5,
        phaseOffset: rng.range(0, Math.PI * 2),
      });
    } else {
      const openLaneX = rng.range(-safeMaxX + 1.5, safeMaxX - 1.5);
      // Place 1 to 3 obstacles outside the guaranteed open lane (3 on hard phases 9-12)
      const count = isHardTier
        ? rng.next() < 0.55
          ? 3
          : 2
        : rng.next() < 0.55 * params.density
          ? 2
          : 1;
      for (let i = 0; i < count; i++) {
        let ox = rng.range(-safeMaxX, safeMaxX);
        if (Math.abs(ox - openLaneX) < 3.2) {
          ox = openLaneX > 0 ? Math.max(-safeMaxX, openLaneX - 4.0) : Math.min(safeMaxX, openLaneX + 4.0);
        }
        const chosenKind = i === 1 && rng.next() < 0.45 ? 'snowman' : kind;
        const chosenDims = HAZARD_DIMENSIONS[chosenKind];
        const isMovingCar =
          chosenKind === 'car' && rng.next() < (isHardTier ? 0.72 : 0.45);
        items.push({
          id: nextId++,
          kind: chosenKind,
          z: z + i * 2.2,
          x: ox,
          y: 0,
          ...chosenDims,
          movingSpeedX: isMovingCar
            ? isHardTier
              ? rng.range(3.2, 4.8)
              : rng.range(2.2, 3.6)
            : undefined,
          movingRangeX: isMovingCar ? 2.6 : undefined,
          phaseOffset: isMovingCar ? rng.range(0, Math.PI * 2) : undefined,
        });
      }

      // Coin reward through the clear lane!
      if (rng.next() < 0.72) {
        for (let c = 0; c < 3; c++) {
          items.push({
            id: nextId++,
            kind: 'coin',
            z: z - 1.5 + c * 2.8,
            x: openLaneX,
            y: 0.85,
            ...HAZARD_DIMENSIONS.coin,
          });
        }
      }
    }

    z += step;
  }

  return { items, segments, nextZ: params.endZ, nextId };
}

export function getEndlessBiomeForChunk(chunkIndex: number): BiomeId {
  return BIOME_ROTATION[chunkIndex % BIOME_ROTATION.length];
}
