import React, { useState, useEffect, useRef } from 'react';

interface Resources {
  wood: number;
  stone: number;
  food: number;
  water: number;
  crystal: number;
  obsidian: number;
  fish: number;
}

interface Stats {
  health: number;
  energy: number;
  hunger: number;
  thirst: number;
}

interface Buildings {
  shelter: boolean;
  campfire: boolean;
  purifier: boolean;
}

interface Tools {
  axeLevel: number; // 0: Hands, 1: Stone Axe, 2: Crystal Axe
  pickLevel: number; // 0: Hands, 1: Stone Pick, 2: Obsidian Pick
  hasTorch: boolean;
  hasSpear: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

type BiomeType =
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

interface WorldNode {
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

interface Animal {
  id: number;
  kind: 'rabbit' | 'fox' | 'crab' | 'wolf';
  x: number;
  y: number;
  vx: number;
  vy: number;
  dir: 'left' | 'right';
  timer: number;
  hp: number;
}

const WORLD_WIDTH = 44000;
const WORLD_HEIGHT = 34000;
const TILE_SIZE = 160;
const SUB_TILE = 40;
const INTERACT_RANGE = 135;

// מנוע סאונד 16-Bit מובנה (ללא קבצים חיצוניים)
const playRetroSound = (
  type: 'chop' | 'mine' | 'pickup' | 'build' | 'fish' | 'chest' | 'hurt' | 'wolf',
  muted: boolean
) => {
  if (muted) return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    if (type === 'chop') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.12);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === 'mine') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.14);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.14);
    } else if (type === 'pickup' || type === 'fish') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(660, now + 0.08);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.18);
    } else if (type === 'chest' || type === 'build') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(330, now);
      osc.frequency.setValueAtTime(440, now + 0.09);
      osc.frequency.setValueAtTime(660, now + 0.18);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.3);
    } else if (type === 'hurt' || type === 'wolf') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.linearRampToValueAtTime(60, now + 0.25);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.25);
    }
  } catch {
    // התעלמות אם הדפדפן חוסם אודיו לפני אינטראקציה
  }
};

const hash2D = (x: number, y: number) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};

const getTerrainValue = (x: number, y: number) => {
  const nx = (x / WORLD_WIDTH) * 2 - 1;
  const ny = (y / WORLD_HEIGHT) * 2 - 1;
  const dist = Math.sqrt(nx * nx + ny * ny);

  const angle = Math.atan2(ny, nx);
  const noise =
    Math.sin(angle * 4 + 0.5) * 0.13 +
    Math.cos(angle * 7 - 0.8) * 0.08 +
    Math.sin(angle * 13 + 2.1) * 0.04;

  return 0.84 + noise - dist;
};

const getBiome = (x: number, y: number): BiomeType => {
  const elevation = getTerrainValue(x, y);
  if (elevation <= -0.07) return 'ocean';
  if (elevation <= 0) return 'shallow';
  if (elevation <= 0.08) return 'beach';

  const nx = (x / WORLD_WIDTH) * 2 - 1;
  const ny = (y / WORLD_HEIGHT) * 2 - 1;

  if (Math.hypot(nx, ny) < 0.14) return 'forest';

  const tempNoise = Math.sin(nx * 2.8 + ny * 2.1) * 0.18 + Math.cos(nx * 1.9 - ny * 2.6) * 0.14;
  const moistureNoise = Math.cos(nx * 3.1 + ny * 1.7) * 0.2 + Math.sin(nx * 2.4 - ny * 2.9) * 0.15;

  const temperature = ny + tempNoise;
  const moisture = -nx * 0.7 + moistureNoise;

  if (temperature < -0.36) return 'tundra';
  if (temperature < -0.14) {
    return moisture < -0.15 ? 'volcanic' : 'highlands';
  }

  if (temperature > 0.22) {
    if (moisture < -0.18) return 'volcanic';
    if (moisture < 0.18) return 'desert';
    return 'swamp';
  }

  if (moisture > 0.24) return 'swamp';
  if (moisture < -0.22) return 'autumn';

  return 'forest';
};

const isTileWalkable = (x: number, y: number) => {
  const tileX = Math.floor(x / TILE_SIZE) * TILE_SIZE + TILE_SIZE / 2;
  const tileY = Math.floor(y / TILE_SIZE) * TILE_SIZE + TILE_SIZE / 2;
  return getTerrainValue(tileX, tileY) > 0;
};

const canPlayerMoveTo = (x: number, y: number) => {
  const r = 14;
  return (
    isTileWalkable(x - r, y - r) &&
    isTileWalkable(x + r, y - r) &&
    isTileWalkable(x - r, y + r) &&
    isTileWalkable(x + r, y + r)
  );
};

// בדיקה אם השחקן נמצא ליד חוף או מקור מים לצורך דיג
const isNearWaterForFishing = (x: number, y: number, nodes: WorldNode[]) => {
  // בדיקת קרבה לאוקיינוס / מים רדודים
  for (let dx = -180; dx <= 180; dx += 90) {
    for (let dy = -180; dy <= 180; dy += 90) {
      if (getTerrainValue(x + dx, y + dy) <= 0.02) return true;
    }
  }
  // בדיקת קרבה לבריכת מים
  for (const n of nodes) {
    if (n.type === 'water' && Math.hypot(x - n.x, y - n.y) < 165) return true;
  }
  return false;
};

const drawOrganicGroundTile = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  biome: BiomeType,
  tick: number
) => {
  if (biome === 'ocean') return;

  if (biome === 'shallow') {
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
    for (let sx = 0; sx < TILE_SIZE; sx += SUB_TILE) {
      for (let sy = 0; sy < TILE_SIZE; sy += SUB_TILE) {
        const n = hash2D(x + sx, y + sy);
        if (n > 0.45) {
          ctx.fillStyle = '#0ea5e9';
          ctx.fillRect(x + sx, y + sy, SUB_TILE, SUB_TILE);
        } else if (n > 0.25) {
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(x + sx + 4, y + sy + 4, SUB_TILE - 8, SUB_TILE - 8);
        }
      }
    }
    ctx.fillStyle = '#e0f2fe';
    const foamOffset = Math.floor(Math.sin(tick * 0.08 + x * 0.02) * 8);
    ctx.fillRect(x + 20, y + 24 + foamOffset, 44, 5);
    ctx.fillRect(x + 88, y + 104 - foamOffset, 38, 4);
    return;
  }

  const palettes: Record<
    Exclude<BiomeType, 'ocean' | 'shallow'>,
    { base: string; alt1: string; alt2: string; accent: string }
  > = {
    beach: { base: '#fde047', alt1: '#facc15', alt2: '#fef08a', accent: '#eab308' },
    forest: { base: '#22c55e', alt1: '#16a34a', alt2: '#4ade80', accent: '#15803d' },
    autumn: { base: '#ca8a04', alt1: '#d97706', alt2: '#eab308', accent: '#b45309' },
    swamp: { base: '#14532d', alt1: '#052e16', alt2: '#166534', accent: '#064e3b' },
    desert: { base: '#f59e0b', alt1: '#d97706', alt2: '#fbbf24', accent: '#b45309' },
    volcanic: { base: '#1e293b', alt1: '#0f172a', alt2: '#334155', accent: '#020617' },
    highlands: { base: '#4d7c0f', alt1: '#3f6212', alt2: '#65a30d', accent: '#57534e' },
    tundra: { base: '#f1f5f9', alt1: '#e2e8f0', alt2: '#ffffff', accent: '#cbd5e1' },
  };

  const pal = palettes[biome];
  ctx.fillStyle = pal.base;
  ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

  for (let sx = 0; sx < TILE_SIZE; sx += SUB_TILE) {
    for (let sy = 0; sy < TILE_SIZE; sy += SUB_TILE) {
      const wx = x + sx;
      const wy = y + sy;
      const h = hash2D(wx, wy);
      const wave = Math.sin(wx * 0.008 + wy * 0.006) * 0.25;
      const val = h + wave;

      if (val > 0.72) {
        ctx.fillStyle = pal.alt1;
        ctx.fillRect(wx, wy, SUB_TILE, SUB_TILE);
      } else if (val < 0.28) {
        ctx.fillStyle = pal.alt2;
        ctx.fillRect(wx, wy, SUB_TILE, SUB_TILE);
      } else if (h > 0.85) {
        ctx.fillStyle = pal.accent;
        ctx.fillRect(wx + 6, wy + 6, SUB_TILE - 12, SUB_TILE - 12);
      }
    }
  }

  const rightBiome = getBiome(x + TILE_SIZE + 80, y + 80);
  const bottomBiome = getBiome(x + 80, y + TILE_SIZE + 80);

  if (rightBiome !== biome && rightBiome !== 'ocean' && rightBiome !== 'shallow') {
    ctx.fillStyle = palettes[rightBiome].base;
    for (let py = 0; py < TILE_SIZE; py += 20) {
      if (hash2D(x + TILE_SIZE, y + py) > 0.35) {
        const w = 14 + Math.floor(hash2D(x, y + py) * 18);
        ctx.fillRect(x + TILE_SIZE - w, y + py, w, 20);
      }
    }
  }

  if (bottomBiome !== biome && bottomBiome !== 'ocean' && bottomBiome !== 'shallow') {
    ctx.fillStyle = palettes[bottomBiome].base;
    for (let px = 0; px < TILE_SIZE; px += 20) {
      if (hash2D(x + px, y + TILE_SIZE) > 0.35) {
        const h = 14 + Math.floor(hash2D(x + px, y) * 18);
        ctx.fillRect(x + px, y + TILE_SIZE - h, 20, h);
      }
    }
  }

  const tileHash = hash2D(x, y);

  if (biome === 'beach') {
    ctx.fillStyle = '#eab308';
    ctx.fillRect(x + 24, y + 36, 36, 4);
    ctx.fillRect(x + 92, y + 118, 40, 4);
    if (tileHash > 0.45) {
      ctx.fillStyle = '#fffbeb';
      ctx.fillRect(x + 56, y + 72, 10, 8);
      ctx.fillStyle = '#f472b6';
      ctx.fillRect(x + 58, y + 74, 4, 4);
    }
  } else if (biome === 'forest') {
    ctx.fillStyle = '#15803d';
    ctx.fillRect(x + 28, y + 40, 4, 10);
    ctx.fillRect(x + 110, y + 108, 4, 10);
    if (tileHash > 0.35) {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(x + 48, y + 60, 6, 6);
    }
    if (tileHash < 0.4) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + 122, y + 42, 6, 6);
    }
  } else if (biome === 'autumn') {
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(x + 32, y + 48, 10, 6);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(x + 72, y + 84, 8, 6);
  } else if (biome === 'swamp') {
    ctx.fillStyle = '#052e16';
    ctx.fillRect(x + 30, y + 34, 4, 14);
    if (tileHash > 0.45) {
      ctx.fillStyle = '#0f766e';
      ctx.fillRect(x + 64, y + 76, 52, 32);
    }
  } else if (biome === 'desert') {
    ctx.fillStyle = '#b45309';
    ctx.fillRect(x + 20, y + 48, 48, 4);
    ctx.fillRect(x + 84, y + 112, 52, 4);
  } else if (biome === 'volcanic') {
    ctx.fillStyle = '#020617';
    ctx.fillRect(x + 24, y + 32, 16, 12);
    if (tileHash > 0.55) {
      const glow = Math.floor(tick / 12) % 2;
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(x + 52, y + 76, 42, 6);
      ctx.fillStyle = glow === 0 ? '#f97316' : '#facc15';
      ctx.fillRect(x + 60, y + 78, 24, 2);
    }
  } else if (biome === 'highlands') {
    ctx.fillStyle = '#64748b';
    ctx.fillRect(x + 36, y + 44, 28, 18);
  } else if (biome === 'tundra') {
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(x + 32, y + 52, 32, 6);
  }
};

const generateWorldNodes = (): WorldNode[] => {
  const nodes: WorldNode[] = [];
  let idCounter = 1;

  const isValidSpawn = (x: number, y: number, minVal: number, minSpacing = 120) => {
    if (getTerrainValue(x, y) <= minVal) return false;
    if (Math.hypot(x - WORLD_WIDTH / 2, y - WORLD_HEIGHT / 2) < 380) return false;
    for (const n of nodes) {
      if (Math.hypot(x - n.x, y - n.y) < minSpacing) return false;
    }
    return true;
  };

  const spawnCluster = (
    type: WorldNode['type'],
    clusterCount: number,
    minPerCluster: number,
    maxPerCluster: number,
    spreadRadius: number,
    minElevation: number
  ) => {
    let attempts = 0;
    let createdClusters = 0;

    while (createdClusters < clusterCount && attempts < clusterCount * 25) {
      attempts++;
      const cx = Math.floor(3000 + Math.random() * (WORLD_WIDTH - 6000));
      const cy = Math.floor(3000 + Math.random() * (WORLD_HEIGHT - 6000));

      if (!isValidSpawn(cx, cy, minElevation, 220)) continue;

      const biome = getBiome(cx, cy);
      let variant = 0;

      if (type === 'tree') {
        if (biome === 'beach') variant = 1;
        else if (biome === 'highlands') variant = 2;
        else if (biome === 'desert') variant = 3;
        else if (biome === 'autumn') variant = 4;
        else if (biome === 'swamp') variant = 5;
        else if (biome === 'tundra') variant = 6;
        else if (biome === 'volcanic') variant = 7;
      } else if (type === 'rock') {
        if (biome === 'highlands') variant = 1;
        else if (biome === 'desert' || biome === 'autumn') variant = 2;
        else if (biome === 'volcanic') variant = 3;
        else if (biome === 'tundra') variant = 4;
      } else if (type === 'food') {
        if (biome === 'desert') variant = 1;
        else if (biome === 'swamp' || biome === 'volcanic') variant = 2;
        else if (biome === 'autumn') variant = 3;
      } else if (type === 'water') {
        if (biome === 'desert') variant = 1;
        else if (biome === 'swamp') variant = 2;
        else if (biome === 'tundra') variant = 3;
      }

      const countInCluster = minPerCluster + Math.floor(Math.random() * (maxPerCluster - minPerCluster + 1));
      let placed = 0;

      for (let i = 0; i < countInCluster * 4 && placed < countInCluster; i++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = i === 0 ? 0 : 95 + Math.random() * spreadRadius;
        const nx = Math.floor(cx + Math.cos(angle) * dist);
        const ny = Math.floor(cy + Math.sin(angle) * dist);

        if (isValidSpawn(nx, ny, minElevation, 115)) {
          nodes.push({
            id: idCounter++,
            type,
            x: nx,
            y: ny,
            variant,
            subShape: Math.floor(Math.random() * 3),
            scale: 0.8 + Math.random() * 0.48,
            flip: Math.random() > 0.5,
            cooldown: 0,
          });
          placed++;
        }
      }

      if (placed > 0) createdClusters++;
    }
  };

  spawnCluster('tree', 120, 4, 8, 280, 0.03);
  spawnCluster('rock', 80, 3, 6, 220, 0.06);
  spawnCluster('food', 65, 3, 6, 200, 0.08);
  spawnCluster('water', 45, 2, 4, 240, 0.1);

  // תיבות אוצר נסתרות ברחבי האי
  let chestAttempts = 0;
  let chestsPlaced = 0;
  while (chestsPlaced < 45 && chestAttempts < 3000) {
    chestAttempts++;
    const rx = Math.floor(3000 + Math.random() * (WORLD_WIDTH - 6000));
    const ry = Math.floor(3000 + Math.random() * (WORLD_HEIGHT - 6000));
    if (isValidSpawn(rx, ry, 0.03, 250)) {
      nodes.push({
        id: idCounter++,
        type: 'chest',
        x: rx,
        y: ry,
        variant: 0,
        subShape: 0,
        scale: 1,
        flip: false,
        cooldown: 0,
      });
      chestsPlaced++;
    }
  }

  return nodes;
};

const generateAnimals = (): Animal[] => {
  const list: Animal[] = [];
  let id = 1;
  let attempts = 0;

  while (list.length < 95 && attempts < 4000) {
    attempts++;
    const rx = Math.floor(3000 + Math.random() * (WORLD_WIDTH - 6000));
    const ry = Math.floor(3000 + Math.random() * (WORLD_HEIGHT - 6000));
    if (getTerrainValue(rx, ry) <= 0.04) continue;
    if (Math.hypot(rx - WORLD_WIDTH / 2, ry - WORLD_HEIGHT / 2) < 500) continue;

    const biome = getBiome(rx, ry);
    let kind: Animal['kind'] = 'rabbit';
    if (biome === 'beach') kind = 'crab';
    else if (biome === 'tundra' || biome === 'highlands') kind = 'fox';
    else if (biome === 'volcanic' || biome === 'swamp') kind = 'wolf';
    else if (Math.random() < 0.22) kind = 'wolf';

    list.push({
      id: id++,
      kind,
      x: rx,
      y: ry,
      vx: 0,
      vy: 0,
      dir: Math.random() > 0.5 ? 'right' : 'left',
      timer: Math.floor(Math.random() * 100),
      hp: 30,
    });
  }
  return list;
};

export default function App() {
  const [resources, setResources] = useState<Resources>({
    wood: 10,
    stone: 5,
    food: 8,
    water: 8,
    crystal: 0,
    obsidian: 0,
    fish: 0,
  });
  const [stats, setStats] = useState<Stats>({ health: 100, energy: 100, hunger: 100, thirst: 100 });
  const [buildings, setBuildings] = useState<Buildings>({ shelter: false, campfire: false, purifier: false });
  const [tools, setTools] = useState<Tools>({ axeLevel: 0, pickLevel: 0, hasTorch: false, hasSpear: false });

  const [day, setDay] = useState<number>(1);
  const [timeOfDay, setTimeOfDay] = useState<number>(0);
  const [weather, setWeather] = useState<'clear' | 'rain'>('clear');
  const [currentBiome, setCurrentBiome] = useState<BiomeType>('forest');
  const [canFish, setCanFish] = useState<boolean>(false);
  const [isFishing, setIsFishing] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);

  const [log, setLog] = useState<string[]>([
    'Craft Tools, Find Chests, Fish [F], and Beware Night Wolves!',
  ]);
  const [isGameOver, setIsGameOver] = useState<boolean>(false);
  const [isWon, setIsWon] = useState<boolean>(false);

  const [playerPos, setPlayerPos] = useState({ x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 });
  const [nearestNode, setNearestNode] = useState<WorldNode | null>(null);
  const [screenSize, setScreenSize] = useState({ w: window.innerWidth, h: window.innerHeight });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const keysPressed = useRef<{ [key: string]: boolean }>({});
  const tickRef = useRef<number>(0);
  const particlesRef = useRef<Particle[]>([]);
  const nodesRef = useRef<WorldNode[]>(generateWorldNodes());
  const animalsRef = useRef<Animal[]>(generateAnimals());
  const hurtCooldownRef = useRef<number>(0);

  const animStateRef = useRef({
    x: WORLD_WIDTH / 2,
    y: WORLD_HEIGHT / 2,
    dir: 'right' as 'left' | 'right',
    isMoving: false,
    isChopping: false,
    isFishing: false,
    buildings: { shelter: false, campfire: false, purifier: false },
    tools: { axeLevel: 0, pickLevel: 0, hasTorch: false, hasSpear: false },
    timeOfDay: 0,
    weather: 'clear' as 'clear' | 'rain',
    currentBiome: 'forest' as BiomeType,
    nearestNodeId: null as number | null,
  });

  useEffect(() => {
    animStateRef.current.buildings = buildings;
    animStateRef.current.tools = tools;
    animStateRef.current.timeOfDay = timeOfDay;
    animStateRef.current.weather = weather;
    animStateRef.current.isFishing = isFishing;
  }, [buildings, tools, timeOfDay, weather, isFishing]);

  const viewportW = screenSize.w;
  const viewportH = screenSize.h;
  const cameraX = Math.max(0, Math.min(WORLD_WIDTH - viewportW, playerPos.x - viewportW / 2));
  const cameraY = Math.max(0, Math.min(WORLD_HEIGHT - viewportH, playerPos.y - viewportH / 2));

  const addLog = (msg: string) => {
    setLog((prev) => [msg, ...prev.slice(0, 4)]);
  };

  const spawnParticles = (x: number, y: number, colors: string[], count = 12) => {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * 3.5;
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: Math.random() > 0.5 ? 6 : 4,
        life: 0,
        maxLife: 22 + Math.floor(Math.random() * 14),
      });
    }
  };

  const checkStatus = (newHealth: number) => {
    if (newHealth <= 0) {
      setIsGameOver(true);
      addLog('Game Over! Your health dropped to zero.');
    }
  };

  const handleFishing = () => {
    if (isGameOver || isWon || isFishing) return;
    if (!isNearWaterForFishing(animStateRef.current.x, animStateRef.current.y, nodesRef.current)) {
      addLog('Move next to water or beach to fish!');
      return;
    }
    if (stats.energy < 10) {
      addLog('Too tired to fish!');
      return;
    }

    setIsFishing(true);
    setStats((s) => ({ ...s, energy: s.energy - 10 }));
    addLog('Casting fishing line...');
    spawnParticles(animStateRef.current.x + (animStateRef.current.dir === 'right' ? 35 : -35), animStateRef.current.y + 10, ['#38bdf8', '#ffffff'], 8);

    setTimeout(() => {
      setIsFishing(false);
      if (Math.random() < 0.8) {
        const caught = Math.random() > 0.75 ? 2 : 1;
        setResources((r) => ({ ...r, fish: r.fish + caught }));
        playRetroSound('fish', muted);
        spawnParticles(animStateRef.current.x, animStateRef.current.y - 25, ['#38bdf8', '#facc15', '#ffffff'], 14);
        addLog(`Caught +${caught} Fresh Fish!`);
      } else {
        addLog('The fish got away...');
      }
    }, 950);
  };

  const harvestNode = (node: WorldNode) => {
    if (isGameOver || isWon) return;

    const dist = Math.hypot(animStateRef.current.x - node.x, animStateRef.current.y - node.y);
    if (dist > INTERACT_RANGE) {
      addLog('Too far! Move closer to gather.');
      return;
    }

    if (node.cooldown > 0) {
      addLog('Depleted! Wait for it to regrow.');
      return;
    }

    // פתיחת תיבת אוצר
    if (node.type === 'chest') {
      node.cooldown = 999999; // נפתחת פעם אחת
      playRetroSound('chest', muted);
      const bonusWood = 6 + Math.floor(Math.random() * 6);
      const bonusStone = 4 + Math.floor(Math.random() * 5);
      const bonusCrystal = Math.random() > 0.35 ? 2 : 0;
      const bonusObsidian = Math.random() > 0.5 ? 2 : 0;
      setResources((r) => ({
        ...r,
        wood: r.wood + bonusWood,
        stone: r.stone + bonusStone,
        crystal: r.crystal + bonusCrystal,
        obsidian: r.obsidian + bonusObsidian,
        food: r.food + 3,
        water: r.water + 3,
      }));
      spawnParticles(node.x, node.y - 20, ['#fbbf24', '#fef08a', '#38bdf8', '#a855f7'], 24);
      addLog(
        `Opened Treasure Chest! +${bonusWood}W, +${bonusStone}S${bonusCrystal ? `, +${bonusCrystal} Crystal` : ''}${
          bonusObsidian ? `, +${bonusObsidian} Obsidian` : ''
        }!`
      );
      return;
    }

    // חישוב חיסכון באנרגיה ובונוס תפוקה לפי הכלים
    let cost = 15;
    if (node.type === 'tree') cost = Math.max(5, 15 - tools.axeLevel * 4);
    else if (node.type === 'rock') cost = Math.max(7, 20 - tools.pickLevel * 5);
    else if (node.type === 'water') cost = 8;
    else if (node.type === 'food') cost = 10;

    if (stats.energy < cost) {
      addLog('Too tired! Drink water, eat fish, or sleep.');
      return;
    }

    animStateRef.current.dir = node.x >= animStateRef.current.x ? 'right' : 'left';
    animStateRef.current.isChopping = true;
    setTimeout(() => {
      animStateRef.current.isChopping = false;
    }, 320);

    setStats((prev) => ({ ...prev, energy: prev.energy - cost }));
    setTimeOfDay((t) => (t + 0.16) % 3);

    const sizeBonus = node.scale > 1.15 ? 1 : 0;

    if (node.type === 'tree') {
      playRetroSound('chop', muted);
      const toolBonus = tools.axeLevel * 2;
      if (node.variant === 3) {
        const woodAmt = 2 + sizeBonus + toolBonus;
        setResources((r) => ({ ...r, wood: r.wood + woodAmt, water: r.water + 1 }));
        spawnParticles(node.x, node.y - 30, ['#15803d', '#4ade80', '#38bdf8'], 14);
        addLog(`Cut Cactus (+${woodAmt} Wood, +1 Water).`);
      } else {
        const amount = Math.floor(Math.random() * 2) + 2 + sizeBonus + toolBonus;
        setResources((r) => ({ ...r, wood: r.wood + amount }));
        spawnParticles(node.x, node.y - 30, ['#78350f', '#b45309', '#22c55e'], 14);
        addLog(`Chopped Wood (+${amount} Wood).`);
      }
      node.cooldown = 900;
    } else if (node.type === 'rock') {
      playRetroSound('mine', muted);
      const toolBonus = tools.pickLevel * 2;
      const amount = Math.floor(Math.random() * 2) + 1 + sizeBonus + toolBonus;

      if (node.variant === 1) {
        // קריסטל בהרים
        const crys = 1 + (tools.pickLevel >= 1 ? 1 : 0);
        setResources((r) => ({ ...r, stone: r.stone + amount, crystal: r.crystal + crys }));
        spawnParticles(node.x, node.y - 10, ['#38bdf8', '#c084fc', '#64748b'], 16);
        addLog(`Mined +${amount} Stone & +${crys} Crystal!`);
      } else if (node.variant === 3) {
        // אובסידיאן באזור הוולקני
        const obs = 1 + (tools.pickLevel >= 2 ? 1 : 0);
        setResources((r) => ({ ...r, stone: r.stone + amount, obsidian: r.obsidian + obs }));
        spawnParticles(node.x, node.y - 10, ['#0f172a', '#ef4444', '#f97316'], 16);
        addLog(`Mined +${amount} Stone & +${obs} Obsidian!`);
      } else {
        setResources((r) => ({ ...r, stone: r.stone + amount }));
        spawnParticles(node.x, node.y - 10, ['#94a3b8', '#cbd5e1', '#475569'], 14);
        addLog(`Mined +${amount} Stone.`);
      }
      node.cooldown = 1200;
    } else if (node.type === 'food') {
      playRetroSound('pickup', muted);
      const amount = Math.floor(Math.random() * 3) + 2 + sizeBonus;
      setResources((r) => ({ ...r, food: r.food + amount }));
      spawnParticles(node.x, node.y - 10, ['#ef4444', '#facc15', '#22c55e'], 12);
      addLog(`Gathered +${amount} Food!`);
      node.cooldown = 800;
    } else if (node.type === 'water') {
      playRetroSound('pickup', muted);
      const amount = buildings.purifier ? 4 : Math.floor(Math.random() * 2) + 2;
      setResources((r) => ({ ...r, water: r.water + amount }));
      spawnParticles(node.x, node.y, ['#38bdf8', '#bae6fd', '#ffffff'], 12);
      addLog(`Collected +${amount} Fresh Water.`);
      node.cooldown = 500;
    }
  };

  const eatFood = () => {
    if (resources.fish > 0) {
      setResources((r) => ({ ...r, fish: r.fish - 1 }));
      setStats((s) => ({
        ...s,
        health: Math.min(100, s.health + 25),
        energy: Math.min(100, s.energy + 15),
        hunger: Math.min(100, s.hunger + 40),
      }));
      playRetroSound('pickup', muted);
      spawnParticles(animStateRef.current.x, animStateRef.current.y - 20, ['#38bdf8', '#4ade80'], 10);
      addLog('Ate Fish (+25 HP, +15 NRG, +40 Hunger).');
      return;
    }
    if (resources.food <= 0) {
      addLog('No food or fish in backpack!');
      return;
    }
    setResources((r) => ({ ...r, food: r.food - 1 }));
    setStats((s) => ({
      ...s,
      health: Math.min(100, s.health + 15),
      hunger: Math.min(100, s.hunger + 25),
    }));
    playRetroSound('pickup', muted);
    spawnParticles(animStateRef.current.x, animStateRef.current.y - 20, ['#4ade80', '#bbf7d0'], 8);
    addLog('Ate Berries (+15 HP, +25 Hunger).');
  };

  const drinkWater = () => {
    if (resources.water <= 0) {
      addLog('No water in backpack!');
      return;
    }
    setResources((r) => ({ ...r, water: r.water - 1 }));
    setStats((s) => ({
      ...s,
      energy: Math.min(100, s.energy + 20),
      thirst: Math.min(100, s.thirst + 35),
    }));
    playRetroSound('pickup', muted);
    spawnParticles(animStateRef.current.x, animStateRef.current.y - 20, ['#38bdf8', '#bae6fd'], 8);
    addLog('Drank Water (+20 NRG, +35 Thirst).');
  };

  const craftTool = (kind: 'axe' | 'pick' | 'torch' | 'spear') => {
    if (kind === 'axe') {
      if (tools.axeLevel === 0) {
        if (resources.wood < 5 || resources.stone < 3) return addLog('Need 5W, 3S for Stone Axe!');
        setResources((r) => ({ ...r, wood: r.wood - 5, stone: r.stone - 3 }));
        setTools((t) => ({ ...t, axeLevel: 1 }));
        playRetroSound('build', muted);
        addLog('Crafted Stone Axe! (+2 Wood, -NRG cost)');
      } else if (tools.axeLevel === 1) {
        if (resources.wood < 8 || resources.crystal < 3) return addLog('Need 8W, 3 Crystal for Crystal Axe!');
        setResources((r) => ({ ...r, wood: r.wood - 8, crystal: r.crystal - 3 }));
        setTools((t) => ({ ...t, axeLevel: 2 }));
        playRetroSound('build', muted);
        addLog('Crafted Crystal Axe! (+4 Wood, Max Efficiency)');
      }
    } else if (kind === 'pick') {
      if (tools.pickLevel === 0) {
        if (resources.wood < 5 || resources.stone < 4) return addLog('Need 5W, 4S for Stone Pickaxe!');
        setResources((r) => ({ ...r, wood: r.wood - 5, stone: r.stone - 4 }));
        setTools((t) => ({ ...t, pickLevel: 1 }));
        playRetroSound('build', muted);
        addLog('Crafted Stone Pickaxe! (+2 Stone, -NRG cost)');
      } else if (tools.pickLevel === 1) {
        if (resources.wood < 8 || resources.obsidian < 3) return addLog('Need 8W, 3 Obsidian for Obsidian Pick!');
        setResources((r) => ({ ...r, wood: r.wood - 8, obsidian: r.obsidian - 3 }));
        setTools((t) => ({ ...t, pickLevel: 2 }));
        playRetroSound('build', muted);
        addLog('Crafted Obsidian Pickaxe! (+4 Stone, Max Efficiency)');
      }
    } else if (kind === 'torch') {
      if (tools.hasTorch) return;
      if (resources.wood < 4) return addLog('Need 4 Wood for Torch!');
      setResources((r) => ({ ...r, wood: r.wood - 4 }));
      setTools((t) => ({ ...t, hasTorch: true }));
      playRetroSound('build', muted);
      addLog('Crafted Torch! Lights up the night & scares wolves.');
    } else if (kind === 'spear') {
      if (tools.hasSpear) return;
      if (resources.wood < 6 || resources.stone < 2) return addLog('Need 6W, 2S for Spear!');
      setResources((r) => ({ ...r, wood: r.wood - 6, stone: r.stone - 2 }));
      setTools((t) => ({ ...t, hasSpear: true }));
      playRetroSound('build', muted);
      addLog('Crafted Hunting Spear! Protects against wild beasts.');
    }
  };

  const build = (type: keyof Buildings, woodCost: number, stoneCost: number) => {
    if (resources.wood < woodCost || resources.stone < stoneCost) {
      addLog('Not enough resources!');
      return;
    }

    setResources((r) => ({
      ...r,
      wood: r.wood - woodCost,
      stone: r.stone - stoneCost,
    }));

    setBuildings((b) => ({ ...b, [type]: true }));
    playRetroSound('build', muted);
    spawnParticles(WORLD_WIDTH / 2, WORLD_HEIGHT / 2, ['#fbbf24', '#fef08a', '#ffffff'], 20);

    if (type === 'shelter') addLog('Built Wooden Cabin at camp!');
    if (type === 'campfire') addLog('Lit Campfire at camp!');
    if (type === 'purifier') addLog('Built Water Purifier at camp!');
  };

  const nextDay = () => {
    if (isGameOver || isWon) return;

    let healthPenalty = 0;
    const newLog: string[] = [];

    if (stats.hunger < 20) {
      healthPenalty += 15;
      newLog.push('Starving during sleep (-15 HP)');
    }
    if (stats.thirst < 20) {
      healthPenalty += 15;
      newLog.push('Dehydrated during sleep (-15 HP)');
    }

    const nextWeather = Math.random() > 0.65 ? 'rain' : 'clear';
    setWeather(nextWeather);
    if (nextWeather === 'rain') {
      newLog.push('Rainstorm started!');
      if (buildings.purifier) {
        setResources((r) => ({ ...r, water: r.water + 5 }));
        newLog.push('Water Purifier collected +5 Rainwater!');
      }
    }

    nodesRef.current.forEach((n) => {
      if (n.type !== 'chest') n.cooldown = 0;
    });

    const nextHealth = Math.max(0, stats.health - healthPenalty);
    const energyGain = buildings.shelter ? 95 : 60;

    setStats((s) => ({
      health: nextHealth,
      energy: Math.min(100, s.energy + energyGain),
      hunger: Math.max(0, s.hunger - 15),
      thirst: Math.max(0, s.thirst - 20),
    }));

    setDay((prev) => prev + 1);
    setTimeOfDay(0);

    addLog(`Day ${day + 1} dawned.`);
    newLog.forEach((m) => addLog(m));

    checkStatus(nextHealth);
  };

  const signalRescue = () => {
    if (resources.wood < 20 || resources.stone < 10 || resources.crystal < 2) {
      addLog('Need 20 Wood, 10 Stone & 2 Crystal for Signal Beacon!');
      return;
    }
    setIsWon(true);
    playRetroSound('chest', muted);
    addLog('Crystal Signal Beacon lit! Rescue ship arrived! YOU WIN!');
  };

  const resetGame = () => {
    setResources({ wood: 10, stone: 5, food: 8, water: 8, crystal: 0, obsidian: 0, fish: 0 });
    setStats({ health: 100, energy: 100, hunger: 100, thirst: 100 });
    setBuildings({ shelter: false, campfire: false, purifier: false });
    setTools({ axeLevel: 0, pickLevel: 0, hasTorch: false, hasSpear: false });
    setDay(1);
    setTimeOfDay(0);
    setWeather('clear');
    nodesRef.current = generateWorldNodes();
    animalsRef.current = generateAnimals();
    const startPos = { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 };
    setPlayerPos(startPos);
    animStateRef.current.x = startPos.x;
    animStateRef.current.y = startPos.y;
    setLog(['New Survival Run Started!']);
    setIsGameOver(false);
    setIsWon(false);
  };

  useEffect(() => {
    const handleResize = () => {
      setScreenSize({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // לולאת משחק ראשית: תנועת שחקן, AI חיות בר וזאבים, רעב/צמא ואינטראקציה
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      keysPressed.current[e.key] = true;

      if (e.key === 'e' || e.key === 'E' || e.key === ' ') {
        const curId = animStateRef.current.nearestNodeId;
        if (curId !== null) {
          const target = nodesRef.current.find((n) => n.id === curId);
          if (target) harvestNode(target);
        }
      } else if (e.key === 'f' || e.key === 'F') {
        handleFishing();
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressed.current[e.key] = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    let frameCounter = 0;

    const interval = setInterval(() => {
      if (isGameOver || isWon) return;
      frameCounter++;

      if (hurtCooldownRef.current > 0) hurtCooldownRef.current--;

      // ירידה איטית וטבעית של רעב וצמא
      if (frameCounter % 240 === 0) {
        setStats((prev) => {
          const nextHunger = Math.max(0, prev.hunger - 1);
          const nextThirst = Math.max(0, prev.thirst - 1);
          const hpLoss = (nextHunger === 0 ? 2 : 0) + (nextThirst === 0 ? 2 : 0);
          const nextHp = Math.max(0, prev.health - hpLoss);
          if (nextHp <= 0) checkStatus(0);
          return { ...prev, hunger: nextHunger, thirst: nextThirst, health: nextHp };
        });
      }

      for (const n of nodesRef.current) {
        if (n.cooldown > 0) n.cooldown--;
      }

      // תנועת שחקן
      const speed = isFishing ? 0 : 11;
      let dx = 0;
      let dy = 0;

      if (keysPressed.current['ArrowUp'] || keysPressed.current['w'] || keysPressed.current['W']) dy -= speed;
      if (keysPressed.current['ArrowDown'] || keysPressed.current['s'] || keysPressed.current['S']) dy += speed;
      if (keysPressed.current['ArrowLeft'] || keysPressed.current['a'] || keysPressed.current['A']) {
        dx -= speed;
        animStateRef.current.dir = 'left';
      }
      if (keysPressed.current['ArrowRight'] || keysPressed.current['d'] || keysPressed.current['D']) {
        dx += speed;
        animStateRef.current.dir = 'right';
      }

      const moving = dx !== 0 || dy !== 0;
      animStateRef.current.isMoving = moving;

      if (moving) {
        const prev = animStateRef.current;
        let nextX = prev.x;
        let nextY = prev.y;

        if (canPlayerMoveTo(prev.x + dx, prev.y)) nextX = prev.x + dx;
        if (canPlayerMoveTo(nextX, prev.y + dy)) nextY = prev.y + dy;

        if (nextX !== prev.x || nextY !== prev.y) {
          animStateRef.current.x = nextX;
          animStateRef.current.y = nextY;
          setPlayerPos({ x: nextX, y: nextY });
          const b = getBiome(nextX, nextY);
          animStateRef.current.currentBiome = b;
          setCurrentBiome(b);
          setCanFish(isNearWaterForFishing(nextX, nextY, nodesRef.current));
        }
      }

      // AI של חיות בר וזאבים
      const px = animStateRef.current.x;
      const py = animStateRef.current.y;
      const isNight = animStateRef.current.timeOfDay >= 2;
      const nearCampfire =
        animStateRef.current.buildings.campfire &&
        Math.hypot(px - (WORLD_WIDTH / 2 + 90), py - (WORLD_HEIGHT / 2 + 20)) < 260;

      for (const a of animalsRef.current) {
        // מעבדים רק חיות שבסביבת השחקן לביצועים חלקים
        const distToPlayer = Math.hypot(a.x - px, a.y - py);
        if (distToPlayer > 1800) continue;

        a.timer--;
        if (a.kind === 'wolf' && isNight && distToPlayer < 450 && !nearCampfire) {
          // זאב בלילה: אם לשחקן יש לפיד או חנית, הזאב נרתע; אחרת רודף!
          const angle = Math.atan2(py - a.y, px - a.x);
          if (animStateRef.current.tools.hasTorch || animStateRef.current.tools.hasSpear) {
            a.vx = -Math.cos(angle) * 4;
            a.vy = -Math.sin(angle) * 4;
          } else {
            a.vx = Math.cos(angle) * 5.2;
            a.vy = Math.sin(angle) * 5.2;
          }
          a.dir = a.vx >= 0 ? 'right' : 'left';

          if (distToPlayer < 48 && hurtCooldownRef.current === 0) {
            hurtCooldownRef.current = 75;
            playRetroSound('wolf', muted);
            spawnParticles(px, py - 20, ['#ef4444', '#991b1b'], 12);
            setStats((s) => {
              const nextHp = Math.max(0, s.health - 12);
              checkStatus(nextHp);
              return { ...s, health: nextHp };
            });
            addLog('Wolf bit you (-12 HP)! Craft a Torch or Spear!');
          }
        } else {
          // חיות שלווה בורחות אם מתקרבים מדי
          if (distToPlayer < 160 && a.kind !== 'wolf') {
            const awayAngle = Math.atan2(a.y - py, a.x - px);
            a.vx = Math.cos(awayAngle) * 4.5;
            a.vy = Math.sin(awayAngle) * 4.5;
            a.dir = a.vx >= 0 ? 'right' : 'left';
          } else if (a.timer <= 0) {
            a.timer = 60 + Math.floor(Math.random() * 120);
            if (Math.random() < 0.4) {
              a.vx = 0;
              a.vy = 0;
            } else {
              const randAng = Math.random() * Math.PI * 2;
              a.vx = Math.cos(randAng) * 2;
              a.vy = Math.sin(randAng) * 2;
              a.dir = a.vx >= 0 ? 'right' : 'left';
            }
          }
        }

        if (canPlayerMoveTo(a.x + a.vx, a.y + a.vy)) {
          a.x += a.vx;
          a.y += a.vy;
        } else {
          a.vx = -a.vx;
          a.vy = -a.vy;
        }
      }

      // איתור המשאב הקרוב ביותר
      let closest: WorldNode | null = null;
      let minDist = INTERACT_RANGE;
      for (const node of nodesRef.current) {
        if (node.cooldown > 0) continue;
        const d = Math.hypot(px - node.x, py - node.y);
        if (d < minDist) {
          minDist = d;
          closest = node;
        }
      }

      const newNearestId = closest ? closest.id : null;
      if (animStateRef.current.nearestNodeId !== newNearestId) {
        animStateRef.current.nearestNodeId = newNearestId;
        setNearestNode(closest);
      }
    }, 1000 / 60);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      clearInterval(interval);
    };
  }, [isGameOver, isWon, stats.energy, buildings.purifier, tools, isFishing, muted]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;

    const render = () => {
      tickRef.current++;
      const tick = tickRef.current;
      const state = animStateRef.current;

      const curCamX = Math.max(0, Math.min(WORLD_WIDTH - viewportW, state.x - viewportW / 2));
      const curCamY = Math.max(0, Math.min(WORLD_HEIGHT - viewportH, state.y - viewportH / 2));

      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, viewportW, viewportH);

      ctx.save();
      ctx.translate(-Math.floor(curCamX), -Math.floor(curCamY));

      // 1. אוקיינוס עמוק
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(curCamX, curCamY, viewportW, viewportH);

      const wavePhase = Math.floor(tick / 18) % 4;
      const startGridX = Math.floor(curCamX / 160) * 160;
      const startGridY = Math.floor(curCamY / 160) * 160;

      for (let gx = startGridX; gx < curCamX + viewportW + 160; gx += 160) {
        for (let gy = startGridY; gy < curCamY + viewportH + 160; gy += 160) {
          ctx.fillStyle = '#1d4ed8';
          ctx.fillRect(gx + 16, gy + 20, 64, 12);
          ctx.fillStyle = '#3b82f6';
          ctx.fillRect(gx + 24 + wavePhase * 4, gy + 48, 28, 6);
          ctx.fillStyle = '#60a5fa';
          ctx.fillRect(gx + 92 - wavePhase * 3, gy + 112, 20, 4);
        }
      }

      // 2. קרקע אורגנית
      const startTileX = Math.floor(curCamX / TILE_SIZE) * TILE_SIZE;
      const startTileY = Math.floor(curCamY / TILE_SIZE) * TILE_SIZE;

      for (let x = startTileX; x < curCamX + viewportW + TILE_SIZE; x += TILE_SIZE) {
        for (let y = startTileY; y < curCamY + viewportH + TILE_SIZE; y += TILE_SIZE) {
          const biome = getBiome(x + TILE_SIZE / 2, y + TILE_SIZE / 2);
          drawOrganicGroundTile(ctx, x, y, biome, tick);
        }
      }

      // רחבת המחנה
      const baseX = WORLD_WIDTH / 2;
      const baseY = WORLD_HEIGHT / 2;
      ctx.fillStyle = '#a16207';
      ctx.fillRect(baseX - 240, baseY - 160, 480, 320);
      ctx.fillStyle = '#ca8a04';
      ctx.fillRect(baseX - 220, baseY - 140, 440, 280);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(baseX - 20, baseY + 40, 40, 24);
      ctx.fillRect(baseX - 16, baseY + 84, 32, 20);
      ctx.fillRect(baseX - 24, baseY + 120, 48, 22);

      // 3. טבעת סימון מתחת למשאב הקרוב
      if (state.nearestNodeId !== null) {
        const target = nodesRef.current.find((n) => n.id === state.nearestNodeId);
        if (target && target.cooldown === 0) {
          const pulse = Math.floor(Math.sin(tick * 0.15) * 4);
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 4;
          ctx.strokeRect(target.x - 42 - pulse, target.y - 24 - pulse, 84 + pulse * 2, 48 + pulse * 2);
        }
      }

      // 4. מיון עומקים לכל האובייקטים, החיות והשחקן
      type Renderable = { y: number; draw: () => void };
      const renderList: Renderable[] = [];

      for (const n of nodesRef.current) {
        if (
          n.x < curCamX - 180 ||
          n.x > curCamX + viewportW + 180 ||
          n.y < curCamY - 180 ||
          n.y > curCamY + viewportH + 180
        ) {
          continue;
        }

        renderList.push({
          y: n.y,
          draw: () => {
            const isDepleted = n.cooldown > 0;
            const sway = Math.floor(Math.sin(tick * 0.05 + n.x * 0.01) * 3);

            ctx.save();
            ctx.translate(n.x, n.y);
            ctx.scale(n.flip ? -n.scale : n.scale, n.scale);

            if (n.type === 'chest') {
              // תיבת אוצר מפוקסלת עם עיטורי זהב
              ctx.fillStyle = 'rgba(0,0,0,0.35)';
              ctx.fillRect(-24, 10, 48, 10);
              ctx.fillStyle = '#451a03';
              ctx.fillRect(-22, -18, 44, 30);
              ctx.fillStyle = isDepleted ? '#78350f' : '#b45309';
              ctx.fillRect(-18, -14, 36, 22);
              // רצועות ברזל וזהב
              ctx.fillStyle = '#fbbf24';
              ctx.fillRect(-22, -6, 44, 4);
              ctx.fillRect(-6, -10, 12, 12);
              if (!isDepleted) {
                // נצנוץ על התיבה
                const sparkle = Math.floor(tick / 15) % 2;
                ctx.fillStyle = sparkle === 0 ? '#ffffff' : '#fef08a';
                ctx.fillRect(-12, -22, 6, 6);
              }
            } else if (n.type === 'water') {
              const borderCol =
                n.variant === 1
                  ? '#b45309'
                  : n.variant === 2
                  ? '#052e16'
                  : n.variant === 3
                  ? '#94a3b8'
                  : '#78350f';
              const waterDeep = n.variant === 2 ? '#0f766e' : n.variant === 3 ? '#7dd3fc' : '#0284c7';
              const waterLight = n.variant === 2 ? '#2dd4bf' : n.variant === 3 ? '#e0f2fe' : '#38bdf8';

              if (n.subShape === 0) {
                ctx.fillStyle = borderCol;
                ctx.fillRect(-46, -26, 92, 52);
                ctx.fillRect(-34, -34, 68, 68);
                ctx.fillStyle = waterDeep;
                ctx.fillRect(-38, -20, 76, 40);
                ctx.fillRect(-26, -28, 52, 56);
                ctx.fillStyle = waterLight;
                ctx.fillRect(-28, -14, 56, 28);
              } else if (n.subShape === 1) {
                ctx.fillStyle = borderCol;
                ctx.fillRect(-44, -32, 60, 64);
                ctx.fillRect(-10, -14, 56, 46);
                ctx.fillStyle = waterDeep;
                ctx.fillRect(-38, -26, 48, 52);
                ctx.fillRect(-4, -8, 44, 34);
                ctx.fillStyle = waterLight;
                ctx.fillRect(-30, -18, 34, 36);
              } else {
                ctx.fillStyle = borderCol;
                ctx.fillRect(-48, -24, 48, 48);
                ctx.fillRect(4, -18, 44, 42);
                ctx.fillStyle = waterDeep;
                ctx.fillRect(-42, -18, 36, 36);
                ctx.fillRect(-6, -10, 48, 28);
                ctx.fillStyle = waterLight;
                ctx.fillRect(-36, -12, 24, 24);
              }

              if (!isDepleted) {
                ctx.fillStyle = '#ffffff';
                const rip = (Math.floor(tick / 14) % 3) * 4;
                ctx.fillRect(-16 - rip, -6, 24 + rip * 2, 4);
              }
            } else if (n.type === 'food') {
              ctx.fillStyle = 'rgba(0,0,0,0.3)';
              ctx.fillRect(-26, 10, 52, 10);

              if (n.variant === 1) {
                ctx.fillStyle = '#3f6212';
                ctx.fillRect(-24, -18, 48, 28);
                ctx.fillStyle = '#65a30d';
                ctx.fillRect(-16, -28, 32, 24);
                if (!isDepleted) {
                  ctx.fillStyle = '#f97316';
                  ctx.fillRect(-12, -24, 8, 8);
                  ctx.fillRect(6, -20, 8, 8);
                }
              } else if (n.variant === 2) {
                ctx.fillStyle = '#cbd5e1';
                ctx.fillRect(-14, -12, 8, 18);
                ctx.fillRect(6, -8, 6, 14);
                ctx.fillStyle = isDepleted ? '#475569' : '#9333ea';
                ctx.fillRect(-22, -22, 24, 12);
                ctx.fillRect(0, -16, 18, 10);
                if (!isDepleted) {
                  ctx.fillStyle = '#f0abfc';
                  ctx.fillRect(-16, -20, 4, 4);
                  ctx.fillRect(-6, -18, 4, 4);
                  ctx.fillRect(6, -14, 4, 4);
                }
              } else if (n.variant === 3) {
                ctx.fillStyle = '#15803d';
                ctx.fillRect(-28, -10, 56, 18);
                if (!isDepleted) {
                  ctx.fillStyle = '#ea580c';
                  ctx.fillRect(-20, -16, 18, 16);
                  ctx.fillRect(4, -14, 16, 14);
                  ctx.fillStyle = '#facc15';
                  ctx.fillRect(-14, -14, 6, 12);
                }
              } else {
                ctx.fillStyle = '#052e16';
                if (n.subShape === 0) {
                  ctx.fillRect(-26 + sway, -18, 52, 32);
                  ctx.fillStyle = '#15803d';
                  ctx.fillRect(-22 + sway, -24, 44, 30);
                } else {
                  ctx.fillRect(-32 + sway, -16, 64, 28);
                  ctx.fillStyle = '#22c55e';
                  ctx.fillRect(-24 + sway, -22, 48, 22);
                }
                if (!isDepleted) {
                  ctx.fillStyle = '#ef4444';
                  ctx.fillRect(-16 + sway, -14, 7, 7);
                  ctx.fillRect(8 + sway, -16, 7, 7);
                  ctx.fillRect(-4 + sway, -6, 7, 7);
                }
              }
            } else if (n.type === 'rock') {
              ctx.fillStyle = 'rgba(0,0,0,0.32)';
              ctx.fillRect(-28, 10, 56, 12);

              if (isDepleted) {
                ctx.fillStyle = '#334155';
                ctx.fillRect(-18, -4, 36, 16);
                ctx.fillStyle = '#64748b';
                ctx.fillRect(-12, -2, 24, 10);
              } else if (n.variant === 1) {
                ctx.fillStyle = '#1e293b';
                ctx.fillRect(-26, -18, 52, 32);
                ctx.fillStyle = '#475569';
                ctx.fillRect(-22, -24, 44, 32);
                const cMain = n.subShape === 1 ? '#a855f7' : '#0284c7';
                const cLight = n.subShape === 1 ? '#e879f9' : '#38bdf8';
                ctx.fillStyle = cMain;
                ctx.fillRect(-16, -38, 12, 22);
                ctx.fillRect(2, -34, 12, 20);
                ctx.fillStyle = cLight;
                ctx.fillRect(-14, -36, 6, 14);
                ctx.fillRect(4, -32, 6, 12);
              } else if (n.variant === 2) {
                ctx.fillStyle = '#7c2d12';
                ctx.fillRect(-30, -16, 60, 30);
                ctx.fillStyle = '#c2410c';
                ctx.fillRect(-24, -28, 48, 22);
                ctx.fillStyle = '#ea580c';
                ctx.fillRect(-16, -34, 32, 12);
              } else if (n.variant === 3) {
                ctx.fillStyle = '#020617';
                ctx.fillRect(-28, -22, 56, 36);
                ctx.fillStyle = '#1e293b';
                ctx.fillRect(-22, -32, 44, 36);
                ctx.fillStyle = '#ea580c';
                ctx.fillRect(-12, -18, 24, 4);
                ctx.fillRect(-4, -26, 4, 16);
              } else if (n.variant === 4) {
                ctx.fillStyle = '#0284c7';
                ctx.fillRect(-24, -20, 48, 34);
                ctx.fillStyle = '#38bdf8';
                ctx.fillRect(-18, -34, 36, 42);
                ctx.fillStyle = '#e0f2fe';
                ctx.fillRect(-12, -30, 16, 24);
              } else {
                ctx.fillStyle = '#0f172a';
                ctx.fillRect(-28, -16, 56, 30);
                ctx.fillStyle = '#475569';
                ctx.fillRect(-24, -24, 48, 32);
                ctx.fillStyle = '#94a3b8';
                ctx.fillRect(-16, -20, 20, 10);
              }
            } else if (n.type === 'tree') {
              ctx.fillStyle = 'rgba(0,0,0,0.32)';
              ctx.fillRect(-32, 10, 64, 14);

              if (isDepleted) {
                ctx.fillStyle = '#451a03';
                ctx.fillRect(-14, -12, 28, 24);
                ctx.fillStyle = '#d97706';
                ctx.fillRect(-10, -14, 20, 8);
              } else if (n.variant === 1) {
                ctx.fillStyle = '#78350f';
                ctx.fillRect(-8, -24, 16, 36);
                ctx.fillStyle = '#92400e';
                ctx.fillRect(-4, -54, 16, 34);
                ctx.fillRect(2, -84, 14, 34);
                ctx.fillStyle = '#15803d';
                ctx.fillRect(-42 + sway, -96, 96, 16);
                ctx.fillStyle = '#22c55e';
                ctx.fillRect(-34 + sway, -108, 80, 18);
                ctx.fillRect(-50 + sway, -84, 24, 14);
                ctx.fillRect(38 + sway, -84, 24, 14);
              } else if (n.variant === 2) {
                ctx.fillStyle = '#451a03';
                ctx.fillRect(-10, -30, 20, 42);
                ctx.fillStyle = '#064e3b';
                ctx.fillRect(-42 + sway, -56, 84, 28);
                ctx.fillStyle = '#047857';
                ctx.fillRect(-34 + sway, -82, 68, 28);
                ctx.fillStyle = '#10b981';
                ctx.fillRect(-22 + sway, -108, 44, 28);
              } else if (n.variant === 3) {
                ctx.fillStyle = '#14532d';
                ctx.fillRect(-12, -76, 24, 88);
                ctx.fillStyle = '#16a34a';
                ctx.fillRect(-8, -72, 16, 80);
                ctx.fillStyle = '#15803d';
                ctx.fillRect(-28, -46, 16, 12);
                ctx.fillRect(-28, -64, 12, 22);
                ctx.fillRect(12, -38, 16, 12);
                ctx.fillRect(16, -58, 12, 24);
              } else if (n.variant === 4) {
                ctx.fillStyle = '#451a03';
                ctx.fillRect(-14, -52, 28, 64);
                ctx.fillStyle = '#9a3412';
                ctx.fillRect(-48 + sway, -104, 96, 60);
                ctx.fillStyle = '#ea580c';
                ctx.fillRect(-40 + sway, -118, 80, 62);
                ctx.fillStyle = '#f59e0b';
                ctx.fillRect(-30 + sway, -108, 60, 40);
                ctx.fillStyle = '#facc15';
                ctx.fillRect(-18 + sway, -100, 32, 20);
              } else if (n.variant === 5) {
                ctx.fillStyle = '#1c1917';
                ctx.fillRect(-16, -56, 32, 68);
                ctx.fillStyle = '#064e3b';
                ctx.fillRect(-52 + sway, -106, 104, 54);
                ctx.fillStyle = '#15803d';
                ctx.fillRect(-44 + sway, -116, 88, 48);
                ctx.fillStyle = '#166534';
                ctx.fillRect(-48 + sway, -56, 10, 34);
                ctx.fillRect(-24 + sway, -56, 10, 42);
                ctx.fillRect(14 + sway, -56, 10, 38);
                ctx.fillRect(38 + sway, -56, 10, 32);
              } else if (n.variant === 6) {
                ctx.fillStyle = '#451a03';
                ctx.fillRect(-10, -30, 20, 42);
                ctx.fillStyle = '#0f766e';
                ctx.fillRect(-42 + sway, -56, 84, 28);
                ctx.fillStyle = '#f8fafc';
                ctx.fillRect(-38 + sway, -58, 76, 8);
                ctx.fillStyle = '#0d9488';
                ctx.fillRect(-32 + sway, -82, 64, 26);
                ctx.fillStyle = '#f8fafc';
                ctx.fillRect(-28 + sway, -84, 56, 8);
                ctx.fillStyle = '#f8fafc';
                ctx.fillRect(-18 + sway, -108, 36, 26);
              } else if (n.variant === 7) {
                ctx.fillStyle = '#09090b';
                ctx.fillRect(-12, -74, 24, 86);
                ctx.fillStyle = '#27272a';
                ctx.fillRect(-8, -74, 10, 86);
                ctx.fillStyle = '#09090b';
                ctx.fillRect(-32, -58, 22, 10);
                ctx.fillRect(-32, -72, 10, 18);
                ctx.fillRect(10, -64, 24, 10);
                ctx.fillRect(24, -80, 10, 20);
                ctx.fillStyle = '#ea580c';
                ctx.fillRect(-4, -40, 6, 8);
              } else {
                ctx.fillStyle = '#451a03';
                ctx.fillRect(-14, -52, 28, 64);
                ctx.fillStyle = '#78350f';
                ctx.fillRect(-10, -52, 12, 64);
                ctx.fillStyle = '#052e16';
                ctx.fillRect(-48 + sway, -104, 96, 60);
                ctx.fillStyle = '#14532d';
                ctx.fillRect(-42 + sway, -118, 84, 62);
                ctx.fillStyle = '#15803d';
                ctx.fillRect(-32 + sway, -110, 64, 44);
                ctx.fillStyle = '#22c55e';
                ctx.fillRect(-24 + sway, -104, 40, 24);
              }
            }

            ctx.restore();
          },
        });
      }

      // הוספת חיות בר וזאבים למיון עומקים
      for (const a of animalsRef.current) {
        if (
          a.x < curCamX - 120 ||
          a.x > curCamX + viewportW + 120 ||
          a.y < curCamY - 120 ||
          a.y > curCamY + viewportH + 120
        ) {
          continue;
        }
        renderList.push({
          y: a.y,
          draw: () => {
            const hop = a.vx !== 0 || a.vy !== 0 ? Math.abs(Math.floor(Math.sin(tick * 0.3) * 5)) : 0;
            const ax = Math.floor(a.x);
            const ay = Math.floor(a.y);

            ctx.fillStyle = 'rgba(0,0,0,0.28)';
            ctx.fillRect(ax - 10, ay + 6, 20, 6);

            if (a.kind === 'rabbit') {
              ctx.fillStyle = '#f8fafc';
              ctx.fillRect(ax - 8, ay - 8 - hop, 16, 12);
              // אוזניים
              ctx.fillRect(ax + (a.dir === 'right' ? 2 : -6), ay - 16 - hop, 4, 8);
              ctx.fillStyle = '#f472b6';
              ctx.fillRect(ax + (a.dir === 'right' ? 6 : -8), ay - 4 - hop, 3, 3);
            } else if (a.kind === 'crab') {
              ctx.fillStyle = '#ef4444';
              ctx.fillRect(ax - 10, ay - 6 - hop, 20, 10);
              ctx.fillStyle = '#dc2626';
              ctx.fillRect(ax - 14, ay - 10 - hop, 6, 6);
              ctx.fillRect(ax + 8, ay - 10 - hop, 6, 6);
            } else if (a.kind === 'fox') {
              ctx.fillStyle = '#ea580c';
              ctx.fillRect(ax - 12, ay - 10 - hop, 24, 14);
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(ax + (a.dir === 'right' ? -18 : 12), ay - 8 - hop, 8, 8);
              ctx.fillStyle = '#0f172a';
              ctx.fillRect(ax + (a.dir === 'right' ? 8 : -10), ay - 6 - hop, 3, 3);
            } else if (a.kind === 'wolf') {
              ctx.fillStyle = '#334155';
              ctx.fillRect(ax - 14, ay - 12 - hop, 28, 16);
              ctx.fillStyle = '#1e293b';
              ctx.fillRect(ax + (a.dir === 'right' ? 6 : -14), ay - 18 - hop, 10, 10);
              // עיניים אדומות זוהרות בלילה!
              ctx.fillStyle = state.timeOfDay >= 2 ? '#ef4444' : '#facc15';
              ctx.fillRect(ax + (a.dir === 'right' ? 12 : -12), ay - 14 - hop, 4, 4);
            }
          },
        });
      }

      // מבני המחנה
      if (state.buildings.shelter) {
        const sx = baseX - 150;
        const sy = baseY - 60;
        renderList.push({
          y: sy + 60,
          draw: () => {
            ctx.fillStyle = 'rgba(0,0,0,0.35)';
            ctx.fillRect(sx - 10, sy + 64, 140, 18);
            ctx.fillStyle = '#78350f';
            ctx.fillRect(sx, sy - 10, 120, 80);
            ctx.fillStyle = '#92400e';
            ctx.fillRect(sx + 8, sy - 2, 104, 64);
            ctx.fillStyle = '#451a03';
            ctx.fillRect(sx, sy - 10, 12, 80);
            ctx.fillRect(sx + 108, sy - 10, 12, 80);
            ctx.fillStyle = '#451a03';
            ctx.fillRect(sx - 14, sy - 34, 148, 28);
            ctx.fillStyle = '#b45309';
            ctx.fillRect(sx - 6, sy - 48, 132, 18);
            ctx.fillStyle = '#1c1917';
            ctx.fillRect(sx + 46, sy + 22, 28, 48);
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(sx + 18, sy + 14, 18, 18);
          },
        });
      }

      if (state.buildings.campfire) {
        const cx = baseX + 90;
        const cy = baseY + 20;
        renderList.push({
          y: cy,
          draw: () => {
            ctx.fillStyle = '#475569';
            ctx.fillRect(cx - 24, cy - 4, 48, 18);
            ctx.fillStyle = '#451a03';
            ctx.fillRect(cx - 18, cy - 2, 36, 10);
            const flameTick = Math.floor(tick / 5) % 4;
            const fH = (flameTick % 2) * 6 + (flameTick === 2 ? 4 : 0);
            ctx.fillStyle = '#dc2626';
            ctx.fillRect(cx - 14, cy - 24 - fH, 28, 22 + fH);
            ctx.fillStyle = '#f97316';
            ctx.fillRect(cx - 10, cy - 18 - fH, 20, 16 + fH);
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(cx - 4, cy - 12 - fH, 8, 12);
          },
        });
      }

      if (state.buildings.purifier) {
        const px = baseX - 200;
        const py = baseY + 50;
        renderList.push({
          y: py,
          draw: () => {
            ctx.fillStyle = '#334155';
            ctx.fillRect(px, py - 24, 40, 52);
            ctx.fillStyle = '#0ea5e9';
            ctx.fillRect(px + 6, py - 6, 28, 26);
            ctx.fillStyle = '#bae6fd';
            ctx.fillRect(px + 10, py - 2, 10, 8);
          },
        });
      }

      // 5. דמות השחקן (כולל לפיד, חנית וחכת דיג מונפשת!)
      renderList.push({
        y: state.y,
        draw: () => {
          const px = Math.floor(state.x);
          const py = Math.floor(state.y);
          const walkCycle = state.isMoving ? Math.floor(tick / 7) % 4 : 0;
          const walkBob = walkCycle === 1 || walkCycle === 3 ? -4 : 0;
          const scarfWave = Math.floor(Math.sin(tick * 0.25) * 3);

          let leftLegY = 0;
          let rightLegY = 0;
          let leftLegX = -10;
          let rightLegX = 2;

          if (walkCycle === 1) {
            leftLegY = -4;
            rightLegY = 3;
            leftLegX = -12;
            rightLegX = 4;
          } else if (walkCycle === 3) {
            leftLegY = 3;
            rightLegY = -4;
            leftLegX = -8;
            rightLegX = 0;
          }

          ctx.fillStyle = 'rgba(0,0,0,0.38)';
          ctx.fillRect(px - 16, py + 15, 32, 8);

          ctx.fillStyle = '#1e3a8a';
          ctx.fillRect(px + leftLegX, py + 5 + leftLegY, 8, 9);
          ctx.fillRect(px + rightLegX, py + 5 + rightLegY, 8, 9);
          ctx.fillStyle = '#451a03';
          ctx.fillRect(px + leftLegX - 1, py + 13 + leftLegY, 10, 5);
          ctx.fillRect(px + rightLegX - 1, py + 13 + rightLegY, 10, 5);

          const packX = state.dir === 'right' ? px - 18 : px + 10;
          ctx.fillStyle = '#78350f';
          ctx.fillRect(packX, py - 16 + walkBob, 9, 20);
          ctx.fillStyle = '#92400e';
          ctx.fillRect(packX + 1, py - 14 + walkBob, 7, 8);
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(packX + 3, py - 8 + walkBob, 3, 3);

          ctx.fillStyle = '#dc2626';
          ctx.fillRect(px - 11, py - 18 + walkBob, 22, 24);
          ctx.fillStyle = '#991b1b';
          ctx.fillRect(px - 11, py - 18 + walkBob, 5, 22);
          ctx.fillRect(px + 6, py - 18 + walkBob, 5, 22);

          ctx.fillStyle = '#451a03';
          ctx.fillRect(px - 11, py + 1 + walkBob, 22, 5);
          ctx.fillStyle = '#facc15';
          ctx.fillRect(px - 3, py + 1 + walkBob, 6, 5);

          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(px - 11, py - 19 + walkBob, 22, 5);
          const tailX = state.dir === 'right' ? px - 22 : px + 12;
          ctx.fillRect(tailX, py - 17 + walkBob + scarfWave, 11, 5);
          ctx.fillRect(
            state.dir === 'right' ? tailX - 5 : tailX + 6,
            py - 14 + walkBob - scarfWave,
            9,
            4
          );

          const armSwing = walkCycle === 1 ? -4 : walkCycle === 3 ? 4 : 0;
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(px - 3 + armSwing, py - 14 + walkBob, 7, 7);
          ctx.fillStyle = '#fed7aa';
          ctx.fillRect(px - 3 + armSwing, py - 7 + walkBob, 7, 7);

          ctx.fillStyle = '#fed7aa';
          ctx.fillRect(px - 11, py - 35 + walkBob, 22, 16);
          ctx.fillStyle = '#451a03';
          ctx.fillRect(px - 12, py - 35 + walkBob, 24, 5);
          if (state.dir === 'right') {
            ctx.fillRect(px - 12, py - 32 + walkBob, 5, 10);
          } else {
            ctx.fillRect(px + 7, py - 32 + walkBob, 5, 10);
          }

          const isBlinking = tick % 180 < 6;
          if (!isBlinking) {
            ctx.fillStyle = '#ffffff';
            const eyeX = state.dir === 'right' ? px + 2 : px - 8;
            ctx.fillRect(eyeX, py - 28 + walkBob, 5, 5);
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(state.dir === 'right' ? eyeX + 2 : eyeX, py - 27 + walkBob, 3, 4);
          } else {
            ctx.fillStyle = '#9a3412';
            const eyeX = state.dir === 'right' ? px + 2 : px - 8;
            ctx.fillRect(eyeX, py - 26 + walkBob, 5, 2);
          }

          ctx.fillStyle = '#eab308';
          ctx.fillRect(px - 16, py - 39 + walkBob, 32, 5);
          ctx.fillStyle = '#ca8a04';
          ctx.fillRect(px - 11, py - 48 + walkBob, 22, 9);
          ctx.fillStyle = '#991b1b';
          ctx.fillRect(px - 11, py - 41 + walkBob, 22, 3);
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(state.dir === 'right' ? px - 13 : px + 9, py - 47 + walkBob, 4, 7);

          // לפיד דולק ביד אם נבנה
          if (state.tools.hasTorch && !state.isChopping && !state.isFishing) {
            const tx = state.dir === 'right' ? px + 14 : px - 18;
            ctx.fillStyle = '#78350f';
            ctx.fillRect(tx, py - 18 + walkBob, 4, 16);
            const fFlicker = (Math.floor(tick / 4) % 2) * 3;
            ctx.fillStyle = '#f97316';
            ctx.fillRect(tx - 2, py - 26 - fFlicker + walkBob, 8, 8 + fFlicker);
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(tx, py - 24 - fFlicker + walkBob, 4, 6);
          }

          // חכת דיג בזמן דיג
          if (state.isFishing) {
            const dirMult = state.dir === 'right' ? 1 : -1;
            ctx.fillStyle = '#92400e';
            ctx.fillRect(px + dirMult * 10, py - 28, dirMult * 26, 4);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(px + dirMult * 36, py - 24, 2, 34);
            ctx.fillStyle = '#ef4444';
            ctx.fillRect(px + dirMult * 34, py + 8 + Math.sin(tick * 0.2) * 3, 6, 6);
          }

          // גרזן / מכוש משודרג בזמן חציבה
          if (state.isChopping) {
            const headCol =
              state.tools.axeLevel === 2 || state.tools.pickLevel === 2
                ? '#38bdf8'
                : state.tools.axeLevel === 1 || state.tools.pickLevel === 1
                ? '#cbd5e1'
                : '#fed7aa';
            ctx.fillStyle = headCol;
            const swingX = state.dir === 'right' ? px + 14 : px - 30;
            ctx.fillRect(swingX, py - 22, 16, 12);
            ctx.fillStyle = '#78350f';
            ctx.fillRect(swingX + 6, py - 10, 4, 18);
          }
        },
      });

      renderList.sort((a, b) => a.y - b.y);
      for (const item of renderList) {
        item.draw();
      }

      // 6. חלקיקים
      const activeParticles: Particle[] = [];
      for (const p of particlesRef.current) {
        p.life++;
        if (p.life < p.maxLife) {
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.25;
          ctx.fillStyle = p.color;
          ctx.fillRect(Math.floor(p.x), Math.floor(p.y), p.size, p.size);
          activeParticles.push(p);
        }
      }
      particlesRef.current = activeParticles;

      ctx.restore();

      // 7. מזג אוויר דינמי (גשם / שלג בטונדרה / גיצים בוולקני)
      if (state.weather === 'rain' || state.currentBiome === 'tundra' || state.currentBiome === 'volcanic') {
        const isSnow = state.currentBiome === 'tundra';
        const isAsh = state.currentBiome === 'volcanic' && state.weather !== 'rain';
        ctx.fillStyle = isSnow ? '#ffffff' : isAsh ? '#fb923c' : '#7dd3fc';

        for (let i = 0; i < 45; i++) {
          const rx = ((i * 317 + tick * (isSnow ? 2 : 6)) % viewportW);
          const ry = ((i * 193 + tick * (isSnow ? 4 : 14)) % viewportH);
          ctx.fillRect(rx, ry, isSnow ? 4 : 2, isSnow ? 4 : 10);
        }
      }

      // 8. תאורת יום / שקיעה / לילה אמיתית עם חיתוך הילות אור סביב הלפיד והמדורה!
      if (state.timeOfDay >= 1 && state.timeOfDay < 2) {
        ctx.fillStyle = 'rgba(234, 88, 12, 0.22)';
        ctx.fillRect(0, 0, viewportW, viewportH);
      } else if (state.timeOfDay >= 2) {
        ctx.save();
        ctx.fillStyle = 'rgba(10, 15, 30, 0.84)';
        ctx.beginPath();
        ctx.rect(0, 0, viewportW, viewportH);

        // הילת אור סביב השחקן (גדולה יותר אם יש לפיד)
        const pScreenX = state.x - curCamX;
        const pScreenY = state.y - curCamY;
        const playerLightRadius = state.tools.hasTorch ? 260 : 110;
        ctx.arc(pScreenX, pScreenY, playerLightRadius, 0, Math.PI * 2, true);

        // הילת אור סביב המדורה במחנה
        if (state.buildings.campfire) {
          const cScreenX = baseX + 90 - curCamX;
          const cScreenY = baseY + 20 - curCamY;
          ctx.arc(cScreenX, cScreenY, 320, 0, Math.PI * 2, true);
        }
        ctx.fill();
        ctx.restore();
      }

      // 9. MINIMAP (כולל אייקון בית הבסיס!)
      const minimap = minimapRef.current;
      if (minimap) {
        const mctx = minimap.getContext('2d');
        if (mctx) {
          const mw = minimap.width;
          const mh = minimap.height;
          mctx.imageSmoothingEnabled = false;
          mctx.clearRect(0, 0, mw, mh);

          mctx.fillStyle = '#1e3a8a';
          mctx.fillRect(0, 0, mw, mh);

          const scaleX = mw / WORLD_WIDTH;
          const scaleY = mh / WORLD_HEIGHT;

          for (let mx = 0; mx < mw; mx += 2) {
            for (let my = 0; my < mh; my += 2) {
              const wx = mx / scaleX;
              const wy = my / scaleY;
              const b = getBiome(wx, wy);
              if (b === 'beach') mctx.fillStyle = '#fde047';
              else if (b === 'desert') mctx.fillStyle = '#f59e0b';
              else if (b === 'autumn') mctx.fillStyle = '#ea580c';
              else if (b === 'swamp') mctx.fillStyle = '#065f46';
              else if (b === 'volcanic') mctx.fillStyle = '#334155';
              else if (b === 'tundra') mctx.fillStyle = '#f1f5f9';
              else if (b === 'highlands') mctx.fillStyle = '#65a30d';
              else if (b === 'forest') mctx.fillStyle = '#22c55e';
              else continue;
              mctx.fillRect(mx, my, 2, 2);
            }
          }

          // סימון הבסיס במרכז המפה (ריבוע צהוב עם גג)
          const bmx = baseX * scaleX;
          const bmy = baseY * scaleY;
          mctx.fillStyle = '#facc15';
          mctx.fillRect(bmx - 3, bmy - 3, 6, 6);

          // נקודת השחקן
          const pmx = state.x * scaleX;
          const pmy = state.y * scaleY;
          mctx.fillStyle = '#ef4444';
          mctx.fillRect(pmx - 2, pmy - 2, 4, 4);

          mctx.strokeStyle = '#ffffff';
          mctx.lineWidth = 1;
          mctx.strokeRect(curCamX * scaleX, curCamY * scaleY, viewportW * scaleX, viewportH * scaleY);
        }
      }

      animId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animId);
  }, [viewportW, viewportH]);

  const getNearestScreenPos = (node: WorldNode) => {
    const offsetY = node.type === 'tree' ? -80 * node.scale : -38 * node.scale;
    return {
      screenX: node.x - cameraX,
      screenY: node.y + offsetY - cameraY,
    };
  };

  const getButtonLabel = (node: WorldNode) => {
    if (node.type === 'chest') return '[E] Open Treasure';
    if (node.type === 'tree') return node.variant === 3 ? '[E] Cut Cactus' : '[E] Chop Wood';
    if (node.type === 'rock') {
      if (node.variant === 1) return '[E] Mine Crystal';
      if (node.variant === 3) return '[E] Mine Obsidian';
      return '[E] Mine Stone';
    }
    if (node.type === 'water') return '[E] Collect Water';
    return '[E] Gather Food';
  };

  const biomeLabels: Record<BiomeType, string> = {
    ocean: '🌊 Deep Ocean',
    shallow: '🏖️ Shallow Reef',
    beach: '🏝️ Tropical Beach',
    forest: '🌲 Lush Forest',
    autumn: '🍁 Autumn Woods',
    swamp: '🐸 Mystic Swamp',
    desert: '🌵 Arid Savanna',
    volcanic: '🌋 Volcanic Ashlands',
    highlands: '⛰️ Rocky Highlands',
    tundra: '❄️ Snowy Tundra',
  };

  return (
    <div style={styles.fullscreenContainer}>
      <canvas ref={canvasRef} width={viewportW} height={viewportH} style={styles.canvas} />

      {/* MINIMAP */}
      <div style={styles.minimapContainer}>
        <canvas ref={minimapRef} width={170} height={130} style={styles.minimapCanvas} />
        <span style={styles.minimapLabel}>{biomeLabels[currentBiome]}</span>
        <span style={styles.minimapSub}>🏠 Yellow = Camp • 🔴 You</span>
      </div>

      {/* כפתור אינטראקציה קרוב */}
      {!isGameOver && !isWon && nearestNode && nearestNode.cooldown === 0 && (
        <button
          style={{
            ...styles.worldBtn,
            left: `${getNearestScreenPos(nearestNode).screenX}px`,
            top: `${getNearestScreenPos(nearestNode).screenY}px`,
          }}
          onClick={() => harvestNode(nearestNode)}
        >
          {getButtonLabel(nearestNode)}
        </button>
      )}

      {/* כפתור דיג כשעומדים ליד מים */}
      {!isGameOver && !isWon && canFish && !isFishing && (
        <button
          style={{
            ...styles.worldBtn,
            borderColor: '#38bdf8',
            color: '#38bdf8',
            left: `${playerPos.x - cameraX}px`,
            top: `${playerPos.y - 68 - cameraY}px`,
          }}
          onClick={handleFishing}
        >
          [F] Go Fishing
        </button>
      )}

      {/* Top Left Stats & Vitals HUD */}
      <div style={styles.hudTopLeft}>
        <div style={styles.hudCard}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={styles.hudTitle}>16-BIT SURVIVAL</span>
            <button style={styles.muteBtn} onClick={() => setMuted((m) => !m)}>
              {muted ? '🔇' : '🔊'}
            </button>
          </div>
          <span style={styles.hudSubtitle}>
            Day {day} • {timeOfDay < 1 ? '☀️ Day' : timeOfDay < 2 ? '🌅 Sunset' : '🌙 Night'}{' '}
            {weather === 'rain' ? '• 🌧️ Rain' : ''}
          </span>
        </div>

        <div style={styles.hudStatsGrid}>
          <div style={styles.statBox}>
            <span>HP</span>
            <strong style={{ color: stats.health < 30 ? '#ef4444' : '#4ade80' }}>{stats.health}%</strong>
          </div>
          <div style={styles.statBox}>
            <span>NRG</span>
            <strong style={{ color: stats.energy < 30 ? '#facc15' : '#38bdf8' }}>{stats.energy}%</strong>
          </div>
          <div style={styles.statBox}>
            <span>HUNGER</span>
            <strong style={{ color: stats.hunger < 25 ? '#ef4444' : '#fb923c' }}>{stats.hunger}%</strong>
          </div>
          <div style={styles.statBox}>
            <span>THIRST</span>
            <strong style={{ color: stats.thirst < 25 ? '#ef4444' : '#38bdf8' }}>{stats.thirst}%</strong>
          </div>
        </div>
      </div>

      {/* Top Right Inventory & Tools Crafting */}
      <div style={styles.hudTopRight}>
        <div style={styles.hudCard}>
          <span style={styles.hudTitle}>BACKPACK</span>
          <div style={styles.invGrid}>
            <span>Wood: <strong>{resources.wood}</strong></span>
            <span>Stone: <strong>{resources.stone}</strong></span>
            <span>Berries: <strong>{resources.food}</strong></span>
            <span>Water: <strong>{resources.water}</strong></span>
            <span>Fish: <strong>{resources.fish}</strong></span>
            <span style={{ color: '#38bdf8' }}>Crystal: <strong>{resources.crystal}</strong></span>
            <span style={{ color: '#f97316' }}>Obsidian: <strong>{resources.obsidian}</strong></span>
          </div>
          <div style={styles.invActions}>
            <button style={styles.actionBtnSm} onClick={eatFood}>
              {resources.fish > 0 ? 'Eat Fish' : 'Eat Berry'}
            </button>
            <button style={styles.actionBtnSm} onClick={drinkWater}>
              Drink
            </button>
          </div>

          <span style={{ ...styles.hudTitle, marginTop: '10px' }}>CRAFT TOOLS</span>
          <div style={styles.toolsGrid}>
            <button
              style={styles.toolBtn}
              onClick={() => craftTool('axe')}
              disabled={tools.axeLevel >= 2}
            >
              {tools.axeLevel === 0
                ? 'Stone Axe (5W,3S)'
                : tools.axeLevel === 1
                ? 'Crystal Axe (8W,3C)'
                : 'Crystal Axe ✓'}
            </button>
            <button
              style={styles.toolBtn}
              onClick={() => craftTool('pick')}
              disabled={tools.pickLevel >= 2}
            >
              {tools.pickLevel === 0
                ? 'Stone Pick (5W,4S)'
                : tools.pickLevel === 1
                ? 'Obsid. Pick (8W,3O)'
                : 'Obsidian Pick ✓'}
            </button>
            <button
              style={styles.toolBtn}
              onClick={() => craftTool('torch')}
              disabled={tools.hasTorch}
            >
              {tools.hasTorch ? 'Torch ✓' : 'Torch (4W)'}
            </button>
            <button
              style={styles.toolBtn}
              onClick={() => craftTool('spear')}
              disabled={tools.hasSpear}
            >
              {tools.hasSpear ? 'Spear ✓' : 'Spear (6W,2S)'}
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Center Camp Buildings */}
      {!isGameOver && !isWon && (
        <div style={styles.hudBottomCenter}>
          <div style={styles.hudCardHorizontal}>
            <button
              style={{ ...styles.actionBtn, opacity: buildings.shelter ? 0.5 : 1 }}
              onClick={() => build('shelter', 10, 5)}
              disabled={buildings.shelter}
            >
              {buildings.shelter ? 'Cabin ✓' : 'Cabin (10W,5S)'}
            </button>
            <button
              style={{ ...styles.actionBtn, opacity: buildings.campfire ? 0.5 : 1 }}
              onClick={() => build('campfire', 5, 2)}
              disabled={buildings.campfire}
            >
              {buildings.campfire ? 'Fire ✓' : 'Campfire (5W,2S)'}
            </button>
            <button
              style={{ ...styles.actionBtn, opacity: buildings.purifier ? 0.5 : 1 }}
              onClick={() => build('purifier', 8, 8)}
              disabled={buildings.purifier}
            >
              {buildings.purifier ? 'Purifier ✓' : 'Purifier (8W,8S)'}
            </button>
            <button style={{ ...styles.actionBtn, backgroundColor: '#2563eb' }} onClick={nextDay}>
              Sleep
            </button>
            <button style={{ ...styles.actionBtn, backgroundColor: '#ca8a04' }} onClick={signalRescue}>
              Rescue (20W,10S,2C)
            </button>
          </div>
        </div>
      )}

      {/* GameOver / Victory Overlay */}
      {(isGameOver || isWon) && (
        <div style={styles.modalOverlay}>
          <div style={{ ...styles.modalCard, borderColor: isWon ? '#22c55e' : '#ef4444' }}>
            <h2>{isWon ? 'RESCUED! YOU WON!' : 'YOU PERISHED'}</h2>
            <p>
              {isWon
                ? 'Your Crystal Signal Beacon guided a rescue ship to the island!'
                : 'The wild island claimed another survivor.'}
            </p>
            <button style={styles.resetBtn} onClick={resetGame}>
              Play Again
            </button>
          </div>
        </div>
      )}

      {/* Bottom Left Log */}
      <div style={styles.hudBottomLeft}>
        <div style={styles.logCard}>
          <span style={styles.hudTitle}>ADVENTURE LOG</span>
          <ul style={styles.logList}>
            {log.map((item, index) => (
              <li key={index}>{'>'} {item}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

const styles: { [key: string]: React.CSSProperties } = {
  fullscreenContainer: {
    position: 'fixed',
    top: 0,
    left: 0,
    width: '100vw',
    height: '100vh',
    overflow: 'hidden',
    backgroundColor: '#1e3a8a',
    fontFamily: '"Courier New", Courier, monospace',
    userSelect: 'none',
  },
  canvas: {
    display: 'block',
    width: '100%',
    height: '100%',
    imageRendering: 'pixelated',
  },
  minimapContainer: {
    position: 'absolute',
    top: '16px',
    left: '16px',
    zIndex: 30,
    backgroundColor: '#0f172a',
    padding: '6px',
    borderRadius: '4px',
    border: '3px solid #eab308',
    boxShadow: '4px 4px 0px rgba(0,0,0,0.6)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  },
  minimapCanvas: {
    display: 'block',
    imageRendering: 'pixelated',
  },
  minimapLabel: {
    fontSize: '10px',
    fontWeight: 'bold',
    color: '#eab308',
    marginTop: '4px',
  },
  minimapSub: {
    fontSize: '9px',
    color: '#94a3b8',
    marginTop: '2px',
  },
  worldBtn: {
    position: 'absolute',
    transform: 'translate(-50%, -100%)',
    padding: '5px 10px',
    backgroundColor: '#0f172a',
    color: '#fbbf24',
    border: '2px solid #fbbf24',
    borderRadius: '3px',
    fontSize: '12px',
    fontWeight: 'bold',
    fontFamily: '"Courier New", Courier, monospace',
    cursor: 'pointer',
    zIndex: 15,
    whiteSpace: 'nowrap',
    boxShadow: '3px 3px 0px rgba(0,0,0,0.85)',
  },
  hudTopLeft: {
    position: 'absolute',
    top: '188px',
    left: '16px',
    zIndex: 20,
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  hudTopRight: {
    position: 'absolute',
    top: '16px',
    right: '16px',
    zIndex: 20,
  },
  hudBottomLeft: {
    position: 'absolute',
    bottom: '16px',
    left: '16px',
    zIndex: 20,
  },
  hudBottomCenter: {
    position: 'absolute',
    bottom: '16px',
    left: '50%',
    transform: 'translateX(-50%)',
    zIndex: 20,
  },
  hudCard: {
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    padding: '10px 14px',
    borderRadius: '4px',
    border: '3px solid #475569',
    boxShadow: '4px 4px 0px rgba(0,0,0,0.5)',
    color: '#f8fafc',
    minWidth: '215px',
  },
  hudCardHorizontal: {
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    padding: '8px 12px',
    borderRadius: '4px',
    border: '3px solid #475569',
    boxShadow: '4px 4px 0px rgba(0,0,0,0.5)',
    display: 'flex',
    gap: '8px',
  },
  hudTitle: {
    display: 'block',
    fontSize: '12px',
    fontWeight: 'bold',
    color: '#fbbf24',
    letterSpacing: '0.5px',
  },
  hudSubtitle: {
    display: 'block',
    fontSize: '11px',
    color: '#cbd5e1',
    marginTop: '3px',
  },
  muteBtn: {
    background: 'none',
    border: '1px solid #475569',
    color: '#fff',
    borderRadius: '3px',
    cursor: 'pointer',
    fontSize: '12px',
    padding: '1px 5px',
  },
  hudStatsGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '6px',
  },
  statBox: {
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    padding: '6px 8px',
    borderRadius: '4px',
    border: '2px solid #475569',
    fontSize: '11px',
    display: 'flex',
    justifyContent: 'space-between',
    color: '#cbd5e1',
  },
  invGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '4px',
    fontSize: '11px',
    marginTop: '6px',
    color: '#e2e8f0',
  },
  invActions: {
    display: 'flex',
    gap: '6px',
    marginTop: '8px',
  },
  toolsGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '5px',
    marginTop: '6px',
  },
  toolBtn: {
    padding: '5px 6px',
    backgroundColor: '#1e293b',
    color: '#fbbf24',
    border: '1px solid #fbbf24',
    borderRadius: '2px',
    fontSize: '10px',
    fontWeight: 'bold',
    fontFamily: '"Courier New", Courier, monospace',
    cursor: 'pointer',
  },
  actionBtnSm: {
    flex: 1,
    padding: '5px 8px',
    backgroundColor: '#1e293b',
    color: '#38bdf8',
    border: '2px solid #38bdf8',
    borderRadius: '2px',
    fontSize: '11px',
    fontWeight: 'bold',
    fontFamily: '"Courier New", Courier, monospace',
    cursor: 'pointer',
  },
  actionBtn: {
    padding: '8px 10px',
    backgroundColor: '#334155',
    color: '#fff',
    border: '2px solid #64748b',
    borderRadius: '2px',
    fontSize: '11px',
    fontWeight: 'bold',
    fontFamily: '"Courier New", Courier, monospace',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  logCard: {
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    padding: '10px 14px',
    borderRadius: '4px',
    border: '3px solid #475569',
    boxShadow: '4px 4px 0px rgba(0,0,0,0.5)',
    maxWidth: '320px',
  },
  logList: {
    listStyle: 'none',
    padding: 0,
    margin: '6px 0 0',
    fontSize: '11px',
    color: '#cbd5e1',
    lineHeight: '1.4',
  },
  modalOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    backgroundColor: 'rgba(0,0,0,0.75)',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 50,
  },
  modalCard: {
    backgroundColor: '#0f172a',
    padding: '24px 32px',
    borderRadius: '4px',
    border: '4px solid',
    boxShadow: '6px 6px 0px rgba(0,0,0,0.8)',
    textAlign: 'center',
    color: '#fff',
  },
  resetBtn: {
    marginTop: '16px',
    padding: '8px 20px',
    backgroundColor: '#eab308',
    color: '#0f172a',
    border: '2px solid #fef08a',
    borderRadius: '2px',
    fontWeight: 'bold',
    fontFamily: '"Courier New", Courier, monospace',
    cursor: 'pointer',
  },
};