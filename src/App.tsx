import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AbandonedMine,
  AmbientCritter,
  AnimState,
  Animal,
  DEFAULT_SETTINGS,
  EnterableBuilding,
  FloatingText,
  GameSettings,
  INTERACT_RANGE,
  MountainTunnel,
  Particle,
  PlacedStructure,
  Resources,
  Stats,
  Tools,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  WorldNode,
  snap,
} from './types';
import { playRetroSound, startBackgroundMusic } from './audio';
import {
  canEntityMoveTo,
  canPlaceStructureAt,
  generateAbandonedMines,
  generateAmbientCritters,
  generateAnimals,
  generateEnterableBuildings,
  generateMountainTunnels,
  generateWorldNodes,
  getBiome,
  getElevationLevel,
  isNearWaterForFishing,
  isPointInsideBuilding,
  isPointInsideMine,
} from './worldGen';
import { renderGameFrame, renderMinimap } from './renderer';
import { StartScreen } from './StartScreen';
import { GameModals } from './GameModals';

const INITIAL_RESOURCES: Resources = {
  wood: 4,
  stone: 2,
  food: 3,
  water: 3,
  crystal: 0,
  obsidian: 0,
  fish: 0,
  rawMeat: 0,
  cookedMeat: 0,
  fur: 0,
};

const INITIAL_STATS: Stats = {
  health: 100,
  energy: 100,
  hunger: 85,
  thirst: 85,
  temp: 50,
};

const INITIAL_TOOLS: Tools = {
  axeLevel: 0,
  pickLevel: 0,
  hasTorch: false,
  hasSpear: false,
  hasFurCoat: false,
};

const BUILDING_LABELS: Record<EnterableBuilding['kind'], string> = {
  cabin: 'WOODEN CABIN',
  watchtower: 'STONE WATCHTOWER',
  shrine: 'ANCIENT SHRINE',
  shipwreck: 'STRANDED SHIPWRECK',
  manor: 'GRAND ISLAND MANOR',
};

export function App() {
  const [hasStarted, setHasStarted] = useState(false);
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [resources, setResources] = useState<Resources>(INITIAL_RESOURCES);
  const [stats, setStats] = useState<Stats>(INITIAL_STATS);
  const [tools, setTools] = useState<Tools>(INITIAL_TOOLS);
  const [placedStructures, setPlacedStructures] = useState<PlacedStructure[]>([
    { id: 1, type: 'campfire', x: snap(WORLD_WIDTH / 2 + 120), y: snap(WORLD_HEIGHT / 2 + 80), lit: false },
  ]);

  const [day, setDay] = useState(1);
  const [timeOfDay, setTimeOfDay] = useState(0.2);
  const [weather, setWeather] = useState<'clear' | 'rain'>('clear');

  const sfxMuted = settings.sfxMuted;
  const bgmMuted = settings.bgmMuted;

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [menuTab, setMenuTab] = useState<'inventory' | 'crafting'>('inventory');
  const [placingType, setPlacingType] = useState<'shelter' | 'campfire' | 'purifier' | 'chest' | null>(null);
  const [activeChestId, setActiveChestId] = useState<number | null>(null);

  const [isGameOver, setIsGameOver] = useState(false);
  const [isWon, setIsWon] = useState(false);
  const [log, setLog] = useState<string[]>([
    'Washed ashore on a vast 16-bit island.',
    'Explore Manors, Tunnels & Mines. Press [TAB] to craft.',
  ]);

  const [playerPos, setPlayerPos] = useState({ x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 });
  const [cameraPos, setCameraPos] = useState({
    x: WORLD_WIDTH / 2 - window.innerWidth / 2,
    y: WORLD_HEIGHT / 2 - window.innerHeight / 2,
  });

  const [nearestNode, setNearestNode] = useState<WorldNode | null>(null);
  const [nearestBuildingLoot, setNearestBuildingLoot] = useState<EnterableBuilding | null>(null);
  const [nearestMineLoot, setNearestMineLoot] = useState<AbandonedMine | null>(null);
  const [nearestStructure, setNearestStructure] = useState<PlacedStructure | null>(null);
  const [canFish, setCanFish] = useState(false);
  const [isFishing, setIsFishing] = useState(false);
  const [nearLitCampfire, setNearLitCampfire] = useState(false);
  const [insideBuildingName, setInsideBuildingName] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);

  const nodesRef = useRef<WorldNode[]>([]);
  const buildingsRef = useRef<EnterableBuilding[]>([]);
  const tunnelsRef = useRef<MountainTunnel[]>([]);
  const minesRef = useRef<AbandonedMine[]>([]);
  const animalsRef = useRef<Animal[]>([]);
  const crittersRef = useRef<AmbientCritter[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const floatingTextsRef = useRef<FloatingText[]>([]);

  if (nodesRef.current.length === 0) {
    nodesRef.current = generateWorldNodes();
    buildingsRef.current = generateEnterableBuildings();
    tunnelsRef.current = generateMountainTunnels();
    minesRef.current = generateAbandonedMines(buildingsRef.current);
    animalsRef.current = generateAnimals();
    crittersRef.current = generateAmbientCritters();
  }

  const keysRef = useRef<Record<string, boolean>>({});
  const posRef = useRef({ x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 });
  const dirRef = useRef<'left' | 'right'>('right');
  const mouseWorldRef = useRef({ x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 });
  const camRef = useRef({ x: cameraPos.x, y: cameraPos.y });
  const shakeRef = useRef(0);
  const chopTimerRef = useRef(0);
  const attackTimerRef = useRef(0);
  const structureIdRef = useRef(2);

  const respawnWorldAfterNight = useCallback(() => {
    nodesRef.current.forEach((n) => {
      if (n.type !== 'chest' && n.cooldown > 0) {
        n.cooldown = 0;
      }
    });
    if (animalsRef.current.length < 25) {
      animalsRef.current = generateAnimals();
    }
  }, []);

  const handleStartGame = () => {
    const startTimes = { day: 0.2, sunset: 1.25, night: 2.15 };
    setTimeOfDay(startTimes[settings.startingTime]);
    setHasStarted(true);
  };

  const addLog = useCallback((msg: string) => {
    setLog((prev) => [msg, ...prev.slice(0, 4)]);
  }, []);

  const spawnFeedback = useCallback((x: number, y: number, text: string, color: string, count = 8) => {
    floatingTextsRef.current.push({ x, y: y - 24, text, color, life: 0, maxLife: 45 });
    for (let i = 0; i < count; i++) {
      particlesRef.current.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 6,
        vy: -1.5 - Math.random() * 4,
        color,
        size: 4,
        life: 0,
        maxLife: 24 + Math.floor(Math.random() * 12),
      });
    }
  }, []);

  const harvestNode = useCallback(
    (node: WorldNode) => {
      if (node.cooldown > 0) return;

      if (node.type === 'chest') {
        node.cooldown = 999999;
        playRetroSound('chest', sfxMuted);
        setResources((r) => ({
          ...r,
          wood: r.wood + 6,
          stone: r.stone + 4,
          crystal: r.crystal + 1,
          cookedMeat: r.cookedMeat + 1,
        }));
        spawnFeedback(node.x, node.y, '+TREASURE LOOT!', '#facc15', 14);
        addLog('Opened a hidden treasure chest!');
        return;
      }

      if (node.type === 'tree') {
        chopTimerRef.current = 12;
        playRetroSound('chop', sfxMuted);
        const amount = 2 + tools.axeLevel;
        node.cooldown = 999999;
        setResources((r) => ({ ...r, wood: r.wood + amount }));
        setStats((s) => ({ ...s, energy: Math.max(0, s.energy - 3) }));
        spawnFeedback(node.x, node.y, `+${amount} WOOD`, '#a3e635');
        addLog(`Chopped ${amount} wood. (Regrows after night)`);
      } else if (node.type === 'rock') {
        chopTimerRef.current = 12;
        playRetroSound('mine', sfxMuted);
        if (node.variant === 1) {
          if (tools.pickLevel < 1) {
            spawnFeedback(node.x, node.y, 'NEED STONE PICK!', '#38bdf8', 4);
            addLog('Craft a Stone Pickaxe to mine Crystals.');
            return;
          }
          node.cooldown = 999999;
          setResources((r) => ({ ...r, crystal: r.crystal + 1, stone: r.stone + 1 }));
          spawnFeedback(node.x, node.y, '+1 CRYSTAL', '#38bdf8', 12);
          addLog('Mined a glowing blue Crystal!');
        } else if (node.variant === 3) {
          if (tools.pickLevel < 2) {
            spawnFeedback(node.x, node.y, 'NEED OBSIDIAN PICK!', '#f97316', 4);
            addLog('Craft an Obsidian Pickaxe to mine Volcanic Obsidian.');
            return;
          }
          node.cooldown = 999999;
          setResources((r) => ({ ...r, obsidian: r.obsidian + 1, stone: r.stone + 2 }));
          spawnFeedback(node.x, node.y, '+1 OBSIDIAN', '#f97316', 12);
          addLog('Mined rare Volcanic Obsidian!');
        } else {
          const amount = 2 + tools.pickLevel;
          node.cooldown = 999999;
          setResources((r) => ({ ...r, stone: r.stone + amount }));
          setStats((s) => ({ ...s, energy: Math.max(0, s.energy - 4) }));
          spawnFeedback(node.x, node.y, `+${amount} STONE`, '#cbd5e1');
          addLog(`Mined ${amount} stone. (Respawns after night)`);
        }
      } else if (node.type === 'food') {
        playRetroSound('pickup', sfxMuted);
        node.cooldown = 999999;
        setResources((r) => ({ ...r, food: r.food + 2 }));
        spawnFeedback(node.x, node.y, '+2 BERRIES', '#f87171');
        addLog('Gathered fresh berries.');
      } else if (node.type === 'water') {
        playRetroSound('pickup', sfxMuted);
        node.cooldown = 999999;
        setResources((r) => ({ ...r, water: r.water + 2 }));
        spawnFeedback(node.x, node.y, '+2 WATER', '#38bdf8');
        addLog('Collected fresh spring water.');
      }
    },
    [addLog, sfxMuted, spawnFeedback, tools.axeLevel, tools.pickLevel]
  );

  const lootBuilding = useCallback(
    (b: EnterableBuilding) => {
      if (b.looted) return;
      b.looted = true;
      playRetroSound('chest', sfxMuted);
      setResources((r) => ({
        ...r,
        wood: r.wood + 8,
        stone: r.stone + 6,
        crystal: r.crystal + 1,
        cookedMeat: r.cookedMeat + 2,
      }));
      spawnFeedback(b.x, b.y - 20, '+BUILDING VAULT LOOT!', '#c084fc', 16);
      addLog(`Looted the ${BUILDING_LABELS[b.kind]}!`);
    },
    [addLog, sfxMuted, spawnFeedback]
  );

  const lootMine = useCallback(
    (m: AbandonedMine) => {
      if (m.looted) return;
      m.looted = true;
      playRetroSound('chest', sfxMuted);
      setResources((r) => ({
        ...r,
        stone: r.stone + 10,
        crystal: r.crystal + 2,
        obsidian: r.obsidian + 1,
      }));
      spawnFeedback(m.x, m.y - 36, '+MINE ORE CART!', '#f97316', 16);
      addLog('Looted rare ores from the Abandoned Mine!');
    },
    [addLog, sfxMuted, spawnFeedback]
  );

  const interactStructure = useCallback(
    (st: PlacedStructure) => {
      if (st.type === 'chest') {
        setActiveChestId(st.id);
        playRetroSound('chest', sfxMuted);
      } else if (st.type === 'campfire' && !st.lit) {
        if (resources.wood < 2) {
          addLog('Need 2 Wood to light the campfire.');
          return;
        }
        setResources((r) => ({ ...r, wood: r.wood - 2 }));
        setPlacedStructures((prev) => prev.map((item) => (item.id === st.id ? { ...item, lit: true } : item)));
        playRetroSound('build', sfxMuted);
        spawnFeedback(st.x, st.y, 'FIRE LIT!', '#fb923c', 10);
        addLog('Lit the campfire! Warmth & cooking ready.');
      }
    },
    [addLog, resources.wood, sfxMuted, spawnFeedback]
  );

  const transferChestItem = (key: keyof Resources, dir: 'store' | 'take') => {
    if (activeChestId === null) return;
    const chest = placedStructures.find((s) => s.id === activeChestId);
    if (!chest) return;

    if (dir === 'store' && resources[key] > 0) {
      setResources((r) => ({ ...r, [key]: r[key] - 1 }));
      setPlacedStructures((prev) =>
        prev.map((s) =>
          s.id === activeChestId
            ? { ...s, storage: { ...s.storage, [key]: (s.storage?.[key] || 0) + 1 } }
            : s
        )
      );
      playRetroSound('pickup', sfxMuted);
    } else if (dir === 'take' && (chest.storage?.[key] || 0) > 0) {
      setResources((r) => ({ ...r, [key]: r[key] + 1 }));
      setPlacedStructures((prev) =>
        prev.map((s) =>
          s.id === activeChestId
            ? { ...s, storage: { ...s.storage, [key]: Math.max(0, (s.storage?.[key] || 0) - 1) } }
            : s
        )
      );
      playRetroSound('pickup', sfxMuted);
    }
  };

  const performAttack = useCallback(() => {
    if (attackTimerRef.current > 0) return;
    attackTimerRef.current = 14;
    playRetroSound('slash', sfxMuted);

    const reach = tools.hasSpear ? 115 : 75;
    const damage = tools.hasSpear ? 25 : 12;
    const px = posRef.current.x;
    const py = posRef.current.y;

    let hitAny = false;
    for (let i = animalsRef.current.length - 1; i >= 0; i--) {
      const a = animalsRef.current[i];
      if (Math.hypot(a.x - px, a.y - py) <= reach) {
        hitAny = true;
        a.hp -= damage;
        a.flashTimer = 8;
        const angle = Math.atan2(a.y - py, a.x - px);
        a.vx = Math.cos(angle) * 5;
        a.vy = Math.sin(angle) * 5;
        spawnFeedback(a.x, a.y, `-${damage} HP`, '#ef4444', 6);

        if (a.hp <= 0) {
          const furGain = a.kind === 'wolf' || a.kind === 'fox' ? 2 : a.kind === 'rabbit' ? 1 : 0;
          const meatGain = a.kind === 'crab' ? 1 : 2;
          setResources((r) => ({
            ...r,
            rawMeat: r.rawMeat + meatGain,
            fur: r.fur + furGain,
          }));
          spawnFeedback(
            a.x,
            a.y - 16,
            `+${meatGain} MEAT${furGain > 0 ? ` +${furGain} FUR` : ''}`,
            '#facc15',
            12
          );
          addLog(`Hunted a ${a.kind}!`);
          animalsRef.current.splice(i, 1);
        }
      }
    }

    if (hitAny) {
      setStats((s) => ({ ...s, energy: Math.max(0, s.energy - 3) }));
    }
  }, [addLog, sfxMuted, spawnFeedback, tools.hasSpear]);

  const handleFishing = useCallback(() => {
    if (!canFish || isFishing) return;
    setIsFishing(true);
    playRetroSound('pickup', sfxMuted);
    addLog('Cast fishing line into the water...');

    setTimeout(() => {
      setIsFishing(false);
      playRetroSound('fish', sfxMuted);
      setResources((r) => ({ ...r, fish: r.fish + 1 }));
      setStats((s) => ({ ...s, energy: Math.max(0, s.energy - 4) }));
      spawnFeedback(posRef.current.x, posRef.current.y, '+1 FRESH FISH!', '#38bdf8', 10);
      addLog('Caught a fresh fish!');
    }, 900);
  }, [addLog, canFish, isFishing, sfxMuted, spawnFeedback]);

  const eatBestFood = () => {
    if (resources.cookedMeat > 0) {
      setResources((r) => ({ ...r, cookedMeat: r.cookedMeat - 1 }));
      setStats((s) => ({
        ...s,
        health: Math.min(100, s.health + 40),
        hunger: Math.min(100, s.hunger + 35),
      }));
      playRetroSound('pickup', sfxMuted);
      addLog('Ate Cooked Steak (+40 HP, +35 Food).');
    } else if (resources.fish > 0) {
      setResources((r) => ({ ...r, fish: r.fish - 1 }));
      setStats((s) => ({
        ...s,
        health: Math.min(100, s.health + 25),
        hunger: Math.min(100, s.hunger + 25),
      }));
      playRetroSound('pickup', sfxMuted);
      addLog('Ate Fish (+25 HP, +25 Food).');
    } else if (resources.food > 0) {
      setResources((r) => ({ ...r, food: r.food - 1 }));
      setStats((s) => ({
        ...s,
        health: Math.min(100, s.health + 15),
        hunger: Math.min(100, s.hunger + 15),
      }));
      playRetroSound('pickup', sfxMuted);
      addLog('Ate Berries (+15 HP, +15 Food).');
    } else {
      addLog('No food left in your backpack!');
    }
  };

  const drinkWater = () => {
    if (resources.water <= 0) {
      addLog('No clean water in your backpack!');
      return;
    }
    setResources((r) => ({ ...r, water: r.water - 1 }));
    setStats((s) => ({
      ...s,
      energy: Math.min(100, s.energy + 20),
      thirst: Math.min(100, s.thirst + 30),
    }));
    playRetroSound('pickup', sfxMuted);
    addLog('Drank fresh water (+20 Energy, +30 H2O).');
  };

  const cookRawMeat = () => {
    if (!nearLitCampfire || resources.rawMeat <= 0) return;
    setResources((r) => ({ ...r, rawMeat: r.rawMeat - 1, cookedMeat: r.cookedMeat + 1 }));
    playRetroSound('cook', sfxMuted);
    spawnFeedback(posRef.current.x, posRef.current.y, '+1 COOKED STEAK', '#fb923c', 8);
    addLog('Roasted raw meat over the campfire!');
  };

  const craftTool = (kind: 'axe' | 'pick' | 'torch' | 'spear' | 'coat') => {
    if (kind === 'axe') {
      if (tools.axeLevel === 0 && resources.wood >= 5 && resources.stone >= 3) {
        setResources((r) => ({ ...r, wood: r.wood - 5, stone: r.stone - 3 }));
        setTools((t) => ({ ...t, axeLevel: 1 }));
        playRetroSound('build', sfxMuted);
        addLog('Crafted a Stone Axe!');
      } else if (tools.axeLevel === 1 && resources.wood >= 8 && resources.crystal >= 3) {
        setResources((r) => ({ ...r, wood: r.wood - 8, crystal: r.crystal - 3 }));
        setTools((t) => ({ ...t, axeLevel: 2 }));
        playRetroSound('build', sfxMuted);
        addLog('Crafted a Crystal Axe!');
      } else {
        addLog('Not enough resources to upgrade Axe.');
      }
    } else if (kind === 'pick') {
      if (tools.pickLevel === 0 && resources.wood >= 5 && resources.stone >= 4) {
        setResources((r) => ({ ...r, wood: r.wood - 5, stone: r.stone - 4 }));
        setTools((t) => ({ ...t, pickLevel: 1 }));
        playRetroSound('build', sfxMuted);
        addLog('Crafted a Stone Pickaxe!');
      } else if (tools.pickLevel === 1 && resources.wood >= 8 && resources.obsidian >= 3) {
        setResources((r) => ({ ...r, wood: r.wood - 8, obsidian: r.obsidian - 3 }));
        setTools((t) => ({ ...t, pickLevel: 2 }));
        playRetroSound('build', sfxMuted);
        addLog('Crafted an Obsidian Pickaxe!');
      } else {
        addLog('Not enough resources to upgrade Pickaxe.');
      }
    } else if (kind === 'spear' && !tools.hasSpear) {
      if (resources.wood >= 6 && resources.stone >= 2) {
        setResources((r) => ({ ...r, wood: r.wood - 6, stone: r.stone - 2 }));
        setTools((t) => ({ ...t, hasSpear: true }));
        playRetroSound('build', sfxMuted);
        addLog('Crafted a Hunting Spear!');
      } else {
        addLog('Need 6 Wood & 2 Stone for a Spear.');
      }
    } else if (kind === 'coat' && !tools.hasFurCoat) {
      if (resources.fur >= 4 && resources.wood >= 2) {
        setResources((r) => ({ ...r, fur: r.fur - 4, wood: r.wood - 2 }));
        setTools((t) => ({ ...t, hasFurCoat: true }));
        playRetroSound('build', sfxMuted);
        addLog('Crafted a Warm Fur Coat!');
      } else {
        addLog('Need 4 Fur & 2 Wood for a Fur Coat.');
      }
    } else if (kind === 'torch' && !tools.hasTorch) {
      if (resources.wood >= 4) {
        setResources((r) => ({ ...r, wood: r.wood - 4 }));
        setTools((t) => ({ ...t, hasTorch: true }));
        playRetroSound('build', sfxMuted);
        addLog('Crafted a Torch for dark tunnels and nights!');
      } else {
        addLog('Need 4 Wood for a Torch.');
      }
    }
  };

  const startFreeBuild = (type: 'shelter' | 'campfire' | 'purifier' | 'chest') => {
    const costs: Record<typeof type, { wood: number; stone: number }> = {
      campfire: { wood: 5, stone: 2 },
      chest: { wood: 6, stone: 2 },
      shelter: { wood: 10, stone: 5 },
      purifier: { wood: 8, stone: 8 },
    };
    const cost = costs[type];
    if (resources.wood < cost.wood || resources.stone < cost.stone) {
      addLog(`Need ${cost.wood}W & ${cost.stone}S to build ${type}.`);
      return;
    }
    setIsMenuOpen(false);
    setPlacingType(type);
    addLog(`Click anywhere on land to place ${type.toUpperCase()}.`);
  };

  const signalRescue = () => {
    if (resources.wood < 20 || resources.stone < 10 || resources.crystal < 2) {
      addLog('Need 20 Wood, 10 Stone & 2 Crystals for Signal Beacon!');
      return;
    }
    setResources((r) => ({ ...r, wood: r.wood - 20, stone: r.stone - 10, crystal: r.crystal - 2 }));
    playRetroSound('chest', sfxMuted);
    setIsMenuOpen(false);
    setIsWon(true);
  };

  const nextDay = () => {
    setDay((d) => d + 1);
    setTimeOfDay(0.1);
    setWeather(Math.random() < 0.28 ? 'rain' : 'clear');
    setStats((s) => ({
      ...s,
      energy: 100,
      health: Math.min(100, s.health + 15),
      hunger: Math.max(0, s.hunger - 12),
      thirst: Math.max(0, s.thirst - 14),
    }));
    respawnWorldAfterNight();
    playRetroSound('pickup', sfxMuted);
    addLog(`Slept until Day ${day + 1}. Island resources & wildlife respawned!`);
  };

  const resetGame = () => {
    const startTimes = { day: 0.2, sunset: 1.25, night: 2.15 };
    setResources(INITIAL_RESOURCES);
    setStats(INITIAL_STATS);
    setTools(INITIAL_TOOLS);
    setPlacedStructures([
      { id: 1, type: 'campfire', x: snap(WORLD_WIDTH / 2 + 120), y: snap(WORLD_HEIGHT / 2 + 80), lit: false },
    ]);
    setDay(1);
    setTimeOfDay(startTimes[settings.startingTime]);
    setWeather('clear');
    setIsGameOver(false);
    setIsWon(false);
    setIsMenuOpen(false);
    setPlacingType(null);
    setActiveChestId(null);
    posRef.current = { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 };
    setPlayerPos({ x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 });
    nodesRef.current = generateWorldNodes();
    buildingsRef.current = generateEnterableBuildings();
    tunnelsRef.current = generateMountainTunnels();
    minesRef.current = generateAbandonedMines(buildingsRef.current);
    animalsRef.current = generateAnimals();
    crittersRef.current = generateAmbientCritters();
    particlesRef.current = [];
    floatingTextsRef.current = [];
    setLog(['Started a new survival adventure!']);
  };

  const latestRef = useRef({
    hasStarted,
    settings,
    isGameOver,
    isWon,
    isMenuOpen,
    activeChestId,
    placingType,
    placedStructures,
    tools,
    timeOfDay,
    weather,
    sfxMuted,
    nearestNode,
    nearestBuildingLoot,
    nearestMineLoot,
    nearestStructure,
    harvestNode,
    lootBuilding,
    lootMine,
    interactStructure,
    performAttack,
    handleFishing,
    respawnWorldAfterNight,
    addLog,
    spawnFeedback,
  });

  latestRef.current = {
    hasStarted,
    settings,
    isGameOver,
    isWon,
    isMenuOpen,
    activeChestId,
    placingType,
    placedStructures,
    tools,
    timeOfDay,
    weather,
    sfxMuted,
    nearestNode,
    nearestBuildingLoot,
    nearestMineLoot,
    nearestStructure,
    harvestNode,
    lootBuilding,
    lootMine,
    interactStructure,
    performAttack,
    handleFishing,
    respawnWorldAfterNight,
    addLog,
    spawnFeedback,
  };

  useEffect(() => {
    if (!hasStarted || bgmMuted) return;
    return startBackgroundMusic(() => ({
      isNight: latestRef.current.timeOfDay >= 2,
      isPaused:
        latestRef.current.isMenuOpen ||
        latestRef.current.isGameOver ||
        latestRef.current.isWon ||
        latestRef.current.activeChestId !== null,
    }));
  }, [hasStarted, bgmMuted]);

  useEffect(() => {
    if (!hasStarted) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const keyLower = e.key.toLowerCase();

      if (code === 'Tab' || keyLower === 'tab') {
        e.preventDefault();
        if (!latestRef.current.isGameOver && !latestRef.current.isWon) {
          setActiveChestId(null);
          setPlacingType(null);
          setIsMenuOpen((prev) => !prev);
        }
        return;
      }

      if (code === 'Escape' || keyLower === 'escape') {
        setPlacingType(null);
        setActiveChestId(null);
        setIsMenuOpen(false);
        return;
      }

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }

      keysRef.current[code] = true;
      keysRef.current[keyLower] = true;

      const cur = latestRef.current;
      if (cur.isMenuOpen || cur.isGameOver || cur.isWon || cur.activeChestId !== null || cur.placingType) {
        return;
      }

      if (code === 'KeyE' || keyLower === 'e' || keyLower === 'ק') {
        if (cur.nearestStructure) cur.interactStructure(cur.nearestStructure);
        else if (cur.nearestMineLoot && !cur.nearestMineLoot.looted) cur.lootMine(cur.nearestMineLoot);
        else if (cur.nearestBuildingLoot && !cur.nearestBuildingLoot.looted)
          cur.lootBuilding(cur.nearestBuildingLoot);
        else if (cur.nearestNode && cur.nearestNode.cooldown === 0) cur.harvestNode(cur.nearestNode);
      } else if (code === 'KeyQ' || keyLower === 'q' || keyLower === '/') {
        cur.performAttack();
      } else if (code === 'KeyF' || keyLower === 'f' || keyLower === 'כ') {
        cur.handleFishing();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
      keysRef.current[e.key.toLowerCase()] = false;
    };

    const onBlur = () => {
      keysRef.current = {};
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [hasStarted]);

  useEffect(() => {
    if (!hasStarted) return;

    const interval = setInterval(() => {
      const cur = latestRef.current;
      if (cur.isMenuOpen || cur.isGameOver || cur.isWon || cur.activeChestId !== null) return;

      setTimeOfDay((prev) => {
        const next = prev + 0.035;
        if (next >= 3) {
          setDay((d) => {
            cur.addLog(`Dawn of Day ${d + 1}! Resources & wildlife respawned.`);
            return d + 1;
          });
          setWeather(Math.random() < 0.25 ? 'rain' : 'clear');
          cur.respawnWorldAfterNight();
          return 0;
        }
        return next;
      });

      const px = posRef.current.x;
      const py = posRef.current.y;
      const biome = getBiome(px, py);
      const isNight = cur.timeOfDay >= 2;
      const nearFire = cur.placedStructures.some(
        (st) => st.type === 'campfire' && st.lit && Math.hypot(st.x - px, st.y - py) < 220
      );
      const inShelter =
        cur.placedStructures.some((st) => st.type === 'shelter' && Math.hypot(st.x - px, st.y - py) < 120) ||
        buildingsRef.current.some((b) => isPointInsideBuilding(px, py, b));

      if (cur.weather === 'rain') {
        const purifierCount = cur.placedStructures.filter((st) => st.type === 'purifier').length;
        if (purifierCount > 0) {
          setResources((r) => ({ ...r, water: r.water + purifierCount }));
        }
      }

      const drain = cur.settings.difficulty === 'easy' ? 0.5 : cur.settings.difficulty === 'hard' ? 1.5 : 1;

      setStats((s) => {
        let targetTemp = 50;
        if (biome === 'tundra') targetTemp = cur.tools.hasFurCoat ? 42 : 12;
        else if (biome === 'volcanic' || biome === 'desert') targetTemp = 82;
        else if (biome === 'highlands') targetTemp = cur.tools.hasFurCoat ? 46 : 28;

        if (isNight) targetTemp -= 14;
        if (cur.weather === 'rain') targetTemp -= 8;
        if (nearFire) targetTemp = Math.max(targetTemp, 62);
        if (inShelter) targetTemp = 52;
        if (cur.tools.hasTorch) targetTemp += 8;

        const nextTemp = Math.round(s.temp + (targetTemp - s.temp) * 0.25);
        const nextHunger = Math.max(0, Number((s.hunger - drain).toFixed(1)));
        const nextThirst = Math.max(0, Number((s.thirst - drain).toFixed(1)));

        let hpDelta = 0;
        if (nextHunger === 0 || nextThirst === 0) hpDelta -= 4;
        if (nextTemp <= 15 || nextTemp >= 85) hpDelta -= 3;
        if (hpDelta === 0 && nextHunger > 60 && nextThirst > 60 && s.health < 100) hpDelta += 1;

        const nextHealth = Math.max(0, Math.min(100, s.health + hpDelta));
        if (nextHealth <= 0) {
          setIsGameOver(true);
        }

        return {
          health: nextHealth,
          energy: Math.min(100, s.energy + 2),
          hunger: nextHunger,
          thirst: nextThirst,
          temp: nextTemp,
        };
      });
    }, 2400);

    return () => clearInterval(interval);
  }, [hasStarted]);

  useEffect(() => {
    if (!hasStarted) return;

    let animId: number;
    let tick = 0;

    const loop = () => {
      tick++;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) {
        animId = requestAnimationFrame(loop);
        return;
      }

      const viewportW = (canvas.width = window.innerWidth);
      const viewportH = (canvas.height = window.innerHeight);

      const cur = latestRef.current;
      const paused = cur.isMenuOpen || cur.isGameOver || cur.isWon || cur.activeChestId !== null;

      if (chopTimerRef.current > 0) chopTimerRef.current--;
      if (attackTimerRef.current > 0) attackTimerRef.current--;
      if (shakeRef.current > 0) shakeRef.current--;

      let isMoving = false;
      if (!paused) {
        const keys = keysRef.current;
        let dx = 0;
        let dy = 0;
        if (keys['KeyW'] || keys['ArrowUp'] || keys['w'] || keys['arrowup']) dy -= 1;
        if (keys['KeyS'] || keys['ArrowDown'] || keys['s'] || keys['arrowdown']) dy += 1;
        if (keys['KeyA'] || keys['ArrowLeft'] || keys['a'] || keys['arrowleft']) {
          dx -= 1;
          dirRef.current = 'left';
        }
        if (keys['KeyD'] || keys['ArrowRight'] || keys['d'] || keys['arrowright']) {
          dx += 1;
          dirRef.current = 'right';
        }

        if (dx !== 0 || dy !== 0) {
          isMoving = true;
          const len = Math.hypot(dx, dy);
          const speed = 4.6;
          const nx = posRef.current.x + (dx / len) * speed;
          const ny = posRef.current.y + (dy / len) * speed;

          if (
            canEntityMoveTo(
              posRef.current.x,
              posRef.current.y,
              nx,
              posRef.current.y,
              buildingsRef.current,
              tunnelsRef.current,
              minesRef.current
            )
          ) {
            posRef.current.x = nx;
          }
          if (
            canEntityMoveTo(
              posRef.current.x,
              posRef.current.y,
              posRef.current.x,
              ny,
              buildingsRef.current,
              tunnelsRef.current,
              minesRef.current
            )
          ) {
            posRef.current.y = ny;
          }
        }

        // הגגות נעלמים אך ורק כשהשחקן נכנס לתוך המבנה או המכרה
        for (const b of buildingsRef.current) {
          const isInside = isPointInsideBuilding(posRef.current.x, posRef.current.y, b);
          b.roofAlpha += ((isInside ? 0 : 1) - b.roofAlpha) * 0.18;
        }
        for (const m of minesRef.current) {
          const isInside = isPointInsideMine(posRef.current.x, posRef.current.y, m);
          m.roofAlpha += ((isInside ? 0 : 1) - m.roofAlpha) * 0.18;
        }

        for (const a of animalsRef.current) {
          if (a.flashTimer > 0) a.flashTimer--;
          a.timer--;

          const distToPlayer = Math.hypot(posRef.current.x - a.x, posRef.current.y - a.y);
          const aggroRange = cur.timeOfDay >= 2 ? 320 : 210;

          if (a.kind === 'wolf' && distToPlayer < aggroRange) {
            const ang = Math.atan2(posRef.current.y - a.y, posRef.current.x - a.x);
            a.vx = Math.cos(ang) * 2.5;
            a.vy = Math.sin(ang) * 2.5;
            a.dir = a.vx >= 0 ? 'right' : 'left';

            if (distToPlayer < 34 && a.timer <= 0) {
              a.timer = 55;
              const wolfDmg = cur.settings.difficulty === 'easy' ? 7 : cur.settings.difficulty === 'hard' ? 18 : 12;
              if (cur.settings.cameraShake) shakeRef.current = 10;
              playRetroSound('wolf', cur.sfxMuted);
              cur.spawnFeedback(posRef.current.x, posRef.current.y, `-${wolfDmg} WOLF BITE!`, '#ef4444', 8);
              setStats((s) => {
                const nextHp = Math.max(0, s.health - wolfDmg);
                if (nextHp <= 0) setIsGameOver(true);
                return { ...s, health: nextHp };
              });
            }
          } else if (a.timer <= 0) {
            a.timer = 50 + Math.floor(Math.random() * 90);
            if (Math.random() < 0.45) {
              a.vx = 0;
              a.vy = 0;
            } else {
              const ang = Math.random() * Math.PI * 2;
              const spd = distToPlayer < 160 ? 2.4 : 1.1;
              a.vx = Math.cos(ang) * spd;
              a.vy = Math.sin(ang) * spd;
              a.dir = a.vx >= 0 ? 'right' : 'left';
            }
          }

          if (a.vx !== 0 || a.vy !== 0) {
            const nextAx = a.x + a.vx;
            const nextAy = a.y + a.vy;
            if (
              canEntityMoveTo(
                a.x,
                a.y,
                nextAx,
                nextAy,
                buildingsRef.current,
                tunnelsRef.current,
                minesRef.current
              )
            ) {
              a.x = nextAx;
              a.y = nextAy;
            } else {
              a.vx = -a.vx;
              a.vy = -a.vy;
            }
          }
        }
      }

      const px = posRef.current.x;
      const py = posRef.current.y;

      let closestNode: WorldNode | null = null;
      let minNodeDist = INTERACT_RANGE;
      for (const n of nodesRef.current) {
        if (n.cooldown > 0) continue;
        const d = Math.hypot(n.x - px, n.y - py);
        if (d < minNodeDist) {
          minNodeDist = d;
          closestNode = n;
        }
      }

      let closestBuilding: EnterableBuilding | null = null;
      let insideBName: string | null = null;
      for (const b of buildingsRef.current) {
        if (isPointInsideBuilding(px, py, b)) {
          insideBName = BUILDING_LABELS[b.kind];
          if (!b.looted && Math.hypot(b.x - px, b.y - 20 - py) < 120) {
            closestBuilding = b;
          }
        }
      }

      let closestMine: AbandonedMine | null = null;
      for (const m of minesRef.current) {
        if (isPointInsideMine(px, py, m) && !m.looted && Math.hypot(m.x - px, m.y - 36 - py) < 120) {
          closestMine = m;
        }
      }

      let closestSt: PlacedStructure | null = null;
      let minStDist = INTERACT_RANGE;
      let nearFire = false;
      for (const st of cur.placedStructures) {
        const d = Math.hypot(st.x - px, st.y - py);
        if (st.type === 'campfire' && st.lit && d < 220) nearFire = true;
        if ((st.type === 'chest' || (st.type === 'campfire' && !st.lit)) && d < minStDist) {
          minStDist = d;
          closestSt = st;
        }
      }

      const shakeX = shakeRef.current > 0 ? (Math.random() - 0.5) * 10 : 0;
      const shakeY = shakeRef.current > 0 ? (Math.random() - 0.5) * 10 : 0;

      const animState: AnimState = {
        x: px,
        y: py,
        dir: dirRef.current,
        isMoving,
        isChopping: chopTimerRef.current > 0,
        isAttacking: attackTimerRef.current > 0,
        isFishing,
        timeOfDay: cur.timeOfDay,
        weather: cur.weather,
        currentBiome: getBiome(px, py),
        tools: cur.tools,
        nearestNodeId: closestNode ? closestNode.id : null,
        nearestBuildingLootId: closestBuilding ? closestBuilding.id : null,
        nearestMineLootId: closestMine ? closestMine.id : null,
        nearestStructureId: closestSt ? closestSt.id : null,
        placedStructures: cur.placedStructures,
        placingType: cur.placingType,
        mouseWorldX: mouseWorldRef.current.x,
        mouseWorldY: mouseWorldRef.current.y,
      };

      const { activeParticles, activeTexts, curCamX, curCamY } = renderGameFrame({
        ctx,
        viewportW,
        viewportH,
        tick,
        paused,
        shakeX,
        shakeY,
        state: animState,
        nodes: nodesRef.current,
        buildings: buildingsRef.current,
        tunnels: tunnelsRef.current,
        mines: minesRef.current,
        animals: animalsRef.current,
        critters: crittersRef.current,
        particles: particlesRef.current,
        floatingTexts: floatingTextsRef.current,
      });

      particlesRef.current = activeParticles;
      floatingTextsRef.current = activeTexts;
      camRef.current = { x: curCamX, y: curCamY };

      if (minimapRef.current && tick % 6 === 0) {
        renderMinimap({
          minimap: minimapRef.current,
          viewportW,
          viewportH,
          curCamX,
          curCamY,
          state: animState,
          buildings: buildingsRef.current,
          mines: minesRef.current,
        });
      }

      if (tick % 4 === 0) {
        setPlayerPos({ x: px, y: py });
        setCameraPos({ x: curCamX, y: curCamY });
        setNearestNode(closestNode);
        setNearestBuildingLoot(closestBuilding);
        setNearestMineLoot(closestMine);
        setNearestStructure(closestSt);
        setCanFish(isNearWaterForFishing(px, py, nodesRef.current));
        setNearLitCampfire(nearFire);
        setInsideBuildingName(insideBName);
      }

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [hasStarted, isFishing]);

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseWorldRef.current = {
      x: e.clientX - rect.left + camRef.current.x,
      y: e.clientY - rect.top + camRef.current.y,
    };
  };

  const handleCanvasContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (placingType) {
      setPlacingType(null);
      addLog('Cancelled structure placement.');
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const wx = e.clientX - rect.left + camRef.current.x;
    const wy = e.clientY - rect.top + camRef.current.y;

    if (placingType) {
      const gx = snap(wx);
      const gy = snap(wy);
      if (!canPlaceStructureAt(gx, gy, posRef.current.x, posRef.current.y, placedStructures)) {
        addLog('Cannot build there! Choose flat, clear land nearby.');
        return;
      }

      const costs: Record<typeof placingType, { wood: number; stone: number }> = {
        campfire: { wood: 5, stone: 2 },
        chest: { wood: 6, stone: 2 },
        shelter: { wood: 10, stone: 5 },
        purifier: { wood: 8, stone: 8 },
      };
      const cost = costs[placingType];
      setResources((r) => ({ ...r, wood: r.wood - cost.wood, stone: r.stone - cost.stone }));
      setPlacedStructures((prev) => [
        ...prev,
        {
          id: structureIdRef.current++,
          type: placingType,
          x: gx,
          y: gy,
          lit: false,
          storage: placingType === 'chest' ? {} : undefined,
        },
      ]);
      playRetroSound('build', sfxMuted);
      spawnFeedback(gx, gy, `BUILT ${placingType.toUpperCase()}!`, '#4ade80', 12);
      addLog(`Built a ${placingType.toUpperCase()}!`);
      setPlacingType(null);
      return;
    }

    if (nearestNode && Math.hypot(wx - nearestNode.x, wy - nearestNode.y) < 90) {
      harvestNode(nearestNode);
    } else {
      performAttack();
    }
  };

  if (!hasStarted) {
    return (
      <StartScreen
        settings={settings}
        onUpdateSettings={setSettings}
        onPlay={handleStartGame}
      />
    );
  }

  const currentBiome = getBiome(playerPos.x, playerPos.y);
  const currentLevel = getElevationLevel(playerPos.x, playerPos.y);
  const activeChest = activeChestId !== null ? placedStructures.find((s) => s.id === activeChestId) : undefined;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-950 select-none font-mono text-white">
      <canvas
        ref={canvasRef}
        tabIndex={0}
        onMouseMove={handleCanvasMouseMove}
        onClick={handleCanvasClick}
        onContextMenu={handleCanvasContextMenu}
        className="block w-full h-full cursor-crosshair outline-none"
      />

      <GameModals
        resources={resources}
        stats={stats}
        tools={tools}
        day={day}
        timeOfDay={timeOfDay}
        weather={weather}
        currentBiome={currentBiome}
        currentLevel={currentLevel}
        insideBuildingName={insideBuildingName}
        showMinimap={settings.showMinimap}
        sfxMuted={sfxMuted}
        bgmMuted={bgmMuted}
        onToggleSfx={() => setSettings((s) => ({ ...s, sfxMuted: !s.sfxMuted }))}
        onToggleBgm={() => setSettings((s) => ({ ...s, bgmMuted: !s.bgmMuted }))}
        isMenuOpen={isMenuOpen}
        setIsMenuOpen={setIsMenuOpen}
        menuTab={menuTab}
        setMenuTab={setMenuTab}
        placingType={placingType}
        onCancelPlacing={() => setPlacingType(null)}
        activeChest={activeChest}
        onCloseChest={() => setActiveChestId(null)}
        onTransferChestItem={transferChestItem}
        onEatBestFood={eatBestFood}
        onDrinkWater={drinkWater}
        onCraftTool={craftTool}
        onStartFreeBuild={startFreeBuild}
        onSignalRescue={signalRescue}
        onPerformAttack={performAttack}
        nearLitCampfire={nearLitCampfire}
        onCookRawMeat={cookRawMeat}
        onNextDay={nextDay}
        isGameOver={isGameOver}
        isWon={isWon}
        onResetGame={resetGame}
        log={log}
        minimapRef={minimapRef}
        nearestStructure={nearestStructure}
        nearestMineLoot={nearestMineLoot}
        nearestBuildingLoot={nearestBuildingLoot}
        nearestNode={nearestNode}
        canFish={canFish}
        isFishing={isFishing}
        playerPos={playerPos}
        cameraX={cameraPos.x}
        cameraY={cameraPos.y}
        onInteractStructure={interactStructure}
        onLootMine={lootMine}
        onLootBuilding={lootBuilding}
        onHarvestNode={harvestNode}
        onHandleFishing={handleFishing}
      />
    </div>
  );
}

export default App;