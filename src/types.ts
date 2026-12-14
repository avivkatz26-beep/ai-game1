export interface Resources {
  wood: number;
  stone: number;
  food: number;
  water: number;
  crystal: number;
  obsidian: number;
  fish: number;
  rawMeat: number;
  cookedMeat: number;
  fur: number;
}

export interface Stats {
  health: number;
  energy: number;
  hunger: number;
  thirst: number;
  temp: number;
}

export interface PlacedStructure {
  id: number;
  type: 'shelter' | 'campfire' | 'purifier' | 'chest';
  x: number;
  y: number;
  lit?: boolean;
  storage?: Partial<Resources>;
}

export interface Tools {
  axeLevel: number;
  pickLevel: number;
  hasTorch: boolean;
  hasSpear: boolean;
  hasFurCoat: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export type BiomeType =
  | 'ocean'
  | 'shallow'
  | 'beach'
  | 'forest'
  | 'autumn'
  | 'swamp'
  | 'desert'
  | 'volcanic'
  | 'highlands'
  | 'tundra';

export interface WorldNode {
  id: number;
  type: 'tree' | 'rock' | 'water' | 'food' | 'chest';
  x: number;
  y: number;
  variant: number;
  subShape: number;
  scale: number;
  flip: boolean;
  cooldown: number;
}

export interface EnterableBuilding {
  id: number;
  kind: 'cabin' | 'watchtower' | 'shrine' | 'shipwreck' | 'manor';
  x: number;
  y: number;
  w: number;
  h: number;
  doorHalfW: number;
  floors: number;
  looted: boolean;
  roofAlpha: number;
}

export interface MountainTunnel {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  orientation: 'horizontal' | 'vertical';
}

export interface AbandonedMine {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  looted: boolean;
  roofAlpha: number;
}

export interface Animal {
  id: number;
  kind: 'rabbit' | 'fox' | 'crab' | 'wolf';
  x: number;
  y: number;
  vx: number;
  vy: number;
  dir: 'left' | 'right';
  timer: number;
  hp: number;
  maxHp: number;
  flashTimer: number;
}

export interface AmbientCritter {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  phase: number;
}

export interface AnimState {
  x: number;
  y: number;
  dir: 'left' | 'right';
  isMoving: boolean;
  isChopping: boolean;
  isAttacking: boolean;
  isFishing: boolean;
  placedStructures: PlacedStructure[];
  tools: Tools;
  timeOfDay: number;
  weather: 'clear' | 'rain';
  currentBiome: BiomeType;
  nearestNodeId: number | null;
  nearestBuildingLootId: number | null;
  nearestMineLootId: number | null;
  nearestStructureId: number | null;
  placingType: 'shelter' | 'campfire' | 'purifier' | 'chest' | null;
  mouseWorldX: number;
  mouseWorldY: number;
}

export type DifficultyLevel = 'easy' | 'normal' | 'hard';
export type SkyTimePreset = 'day' | 'sunset' | 'night';

export interface GameSettings {
  difficulty: DifficultyLevel;
  sfxMuted: boolean;
  bgmMuted: boolean;
  cameraShake: boolean;
  showMinimap: boolean;
  startingTime: SkyTimePreset;
}

export const DEFAULT_SETTINGS: GameSettings = {
  difficulty: 'normal',
  sfxMuted: false,
  bgmMuted: false,
  cameraShake: true,
  showMinimap: true,
  startingTime: 'day',
};

export const WORLD_WIDTH = 44000;
export const WORLD_HEIGHT = 34000;
export const TILE_SIZE = 160;
export const SUB_TILE = 20;
export const PIXEL_UNIT = 4;
export const INTERACT_RANGE = 145;
export const CLIFF_HEIGHT = 36;
export const MOUNTAIN_HEIGHT = 76;

export const PIXEL_CLIP_LG =
  'polygon(0 8px, 4px 8px, 4px 4px, 8px 4px, 8px 0, calc(100% - 8px) 0, calc(100% - 8px) 4px, calc(100% - 4px) 4px, calc(100% - 4px) 8px, 100% 8px, 100% calc(100% - 8px), calc(100% - 4px) calc(100% - 8px), calc(100% - 4px) calc(100% - 4px), calc(100% - 8px) calc(100% - 4px), calc(100% - 8px) 100%, 8px 100%, 8px calc(100% - 4px), 4px calc(100% - 4px), 4px calc(100% - 8px), 0 calc(100% - 8px))';

export const PIXEL_CLIP_SM =
  'polygon(0 4px, 4px 4px, 4px 0, calc(100% - 4px) 0, calc(100% - 4px) 4px, 100% 4px, 100% calc(100% - 4px), calc(100% - 4px) calc(100% - 4px), calc(100% - 4px) 100%, 4px 100%, 4px calc(100% - 4px), 0 calc(100% - 4px))';

export const snap = (v: number) => Math.round(v / PIXEL_UNIT) * PIXEL_UNIT;

export const pRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => {
  ctx.fillRect(snap(x), snap(y), Math.max(PIXEL_UNIT, snap(w)), Math.max(PIXEL_UNIT, snap(h)));
};

export const hash2D = (x: number, y: number) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};

export const BIOME_LABELS: Record<BiomeType, string> = {
  ocean: 'DEEP OCEAN',
  shallow: 'SHALLOW REEF',
  beach: 'TROPICAL BEACH',
  forest: 'LUSH FOREST',
  autumn: 'AUTUMN WOODS',
  swamp: 'MYSTIC SWAMP',
  desert: 'ARID SAVANNA',
  volcanic: 'VOLCANIC ASHLANDS',
  highlands: 'ROCKY HIGHLANDS',
  tundra: 'SNOWY TUNDRA',
};

export const BIOME_PALETTES: Record<
  Exclude<BiomeType, 'ocean' | 'shallow'>,
  {
    base: string;
    alt1: string;
    alt2: string;
    accent: string;
    cliff: string;
    cliffDark: string;
    highlight: string;
    stepLight: string;
    stepMid: string;
    stepShadow: string;
  }
> = {
  beach: {
    base: '#fde047',
    alt1: '#facc15',
    alt2: '#fef08a',
    accent: '#eab308',
    cliff: '#ca8a04',
    cliffDark: '#854d0e',
    highlight: '#fef9c3',
    stepLight: '#fef08a',
    stepMid: '#eab308',
    stepShadow: '#a16207',
  },
  forest: {
    base: '#22c55e',
    alt1: '#16a34a',
    alt2: '#4ade80',
    accent: '#15803d',
    cliff: '#57534e',
    cliffDark: '#292524',
    highlight: '#86efac',
    stepLight: '#4ade80',
    stepMid: '#16a34a',
    stepShadow: '#14532d',
  },
  autumn: {
    base: '#ca8a04',
    alt1: '#d97706',
    alt2: '#eab308',
    accent: '#b45309',
    cliff: '#78350f',
    cliffDark: '#451a03',
    highlight: '#fde047',
    stepLight: '#facc15',
    stepMid: '#b45309',
    stepShadow: '#78350f',
  },
  swamp: {
    base: '#14532d',
    alt1: '#052e16',
    alt2: '#166534',
    accent: '#064e3b',
    cliff: '#1e293b',
    cliffDark: '#0f172a',
    highlight: '#22c55e',
    stepLight: '#22c55e',
    stepMid: '#14532d',
    stepShadow: '#052e16',
  },
  desert: {
    base: '#f59e0b',
    alt1: '#d97706',
    alt2: '#fbbf24',
    accent: '#b45309',
    cliff: '#9a3412',
    cliffDark: '#7c2d12',
    highlight: '#fde68a',
    stepLight: '#fcd34d',
    stepMid: '#d97706',
    stepShadow: '#92400e',
  },
  volcanic: {
    base: '#1e293b',
    alt1: '#0f172a',
    alt2: '#334155',
    accent: '#020617',
    cliff: '#09090b',
    cliffDark: '#000000',
    highlight: '#475569',
    stepLight: '#475569',
    stepMid: '#1e293b',
    stepShadow: '#020617',
  },
  highlands: {
    base: '#4d7c0f',
    alt1: '#3f6212',
    alt2: '#65a30d',
    accent: '#57534e',
    cliff: '#475569',
    cliffDark: '#1e293b',
    highlight: '#a3e635',
    stepLight: '#84cc16',
    stepMid: '#3f6212',
    stepShadow: '#1a2e05',
  },
  tundra: {
    base: '#f1f5f9',
    alt1: '#e2e8f0',
    alt2: '#ffffff',
    accent: '#cbd5e1',
    cliff: '#64748b',
    cliffDark: '#334155',
    highlight: '#ffffff',
    stepLight: '#ffffff',
    stepMid: '#cbd5e1',
    stepShadow: '#64748b',
  },
};