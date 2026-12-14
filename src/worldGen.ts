import {
  AbandonedMine,
  AmbientCritter,
  Animal,
  BiomeType,
  EnterableBuilding,
  MountainTunnel,
  PlacedStructure,
  TILE_SIZE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  WorldNode,
  hash2D,
  snap,
} from './types';

export const getTerrainValue = (x: number, y: number) => {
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

// רמת גובה: 0 = קרקע רגילה, 1 = רמה מוגבהת, 2 = רכס הר גבוה (בלתי עביר מלבד דרך מנהרות)
export const getElevationLevel = (x: number, y: number): 0 | 1 | 2 => {
  const tx = Math.floor(x / TILE_SIZE);
  const ty = Math.floor(y / TILE_SIZE);
  const wx = tx * TILE_SIZE + TILE_SIZE / 2;
  const wy = ty * TILE_SIZE + TILE_SIZE / 2;

  const val = getTerrainValue(wx, wy);
  if (val <= 0.16) return 0;
  if (Math.hypot(wx - WORLD_WIDTH / 2, wy - WORLD_HEIGHT / 2) < 680) return 0;

  // עיוות קואורדינטות לשבירת הצורות המרובעות ויצירת רכסים טבעיים מתפתלים
  const warpX = tx + Math.sin(ty * 0.09 + 0.4) * 2.2 + Math.cos((tx - ty) * 0.05) * 1.4;
  const warpY = ty + Math.cos(tx * 0.085 - 0.7) * 2.2 + Math.sin((tx + ty) * 0.055) * 1.4;

  const ridge1 = Math.sin(warpX * 0.072 + warpY * 0.058 + 0.3);
  const ridge2 = Math.cos(warpX * -0.055 + warpY * 0.082 - 1.1);
  const ridge3 = Math.sin((warpX - warpY) * 0.105 + 2.0) * 0.42;
  const plateauNoise = (ridge1 + ridge2) * 0.65 + ridge3;

  if (plateauNoise > 1.12) return 2;
  if (plateauNoise > 0.38) return 1;
  return 0;
};

export const isRampTile = (x: number, y: number): boolean => {
  const tx = Math.floor(x / TILE_SIZE);
  const ty = Math.floor(y / TILE_SIZE);
  const curLevel = getElevationLevel(tx * TILE_SIZE + 80, ty * TILE_SIZE + 80);
  if (curLevel !== 0) return false;

  const northLevel = getElevationLevel(tx * TILE_SIZE + 80, (ty - 1) * TILE_SIZE + 80);
  const southLevel = getElevationLevel(tx * TILE_SIZE + 80, (ty + 1) * TILE_SIZE + 80);
  const eastLevel = getElevationLevel((tx + 1) * TILE_SIZE + 80, ty * TILE_SIZE + 80);
  const westLevel = getElevationLevel((tx - 1) * TILE_SIZE + 80, ty * TILE_SIZE + 80);

  const bordersUpper = northLevel === 1 || southLevel === 1 || eastLevel === 1 || westLevel === 1;
  if (!bordersUpper) return false;

  return Math.abs(tx * 7 + ty * 13) % 6 === 0;
};

export const getBiome = (x: number, y: number): BiomeType => {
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

// סנכרון מלא עם renderer.ts:
// אזורי סלעים/מינרלים הם כיסים קומפקטיים ומרוכזים ("מסעות כרייה"), ויערות דחוסים רחבים ועשירים
export const getGroundZoneModifier = (wx: number, wy: number): 'rocky' | 'dense_forest' | 'normal' => {
  // כיסי מינרלים קטנים וממוקדים יותר (תדר גבוה יותר וסף גבוה יותר)
  const rx = Math.sin(wx * 0.0046 + 0.7);
  const ry = Math.cos(wy * 0.0046 - 0.3);
  const rDiag = Math.sin((wx - wy) * 0.0034);
  const rockyScore = rx * ry * 0.72 + rDiag * 0.28;
  if (rockyScore > 0.54) return 'rocky';

  // אזורי יערות דחוסים
  const fx = Math.sin(wx * 0.0023 - 0.4);
  const fy = Math.cos(wy * 0.0023 + 0.8);
  const fDiag = Math.cos((wx + wy) * 0.0018);
  const forestScore = fx * 0.45 + fy * 0.45 + fDiag * 0.3;
  if (forestScore > 0.42) return 'dense_forest';

  return 'normal';
};

export const getBlendedGroundBiome = (wx: number, wy: number, fallbackBiome: BiomeType): BiomeType => {
  if (fallbackBiome === 'ocean' || fallbackBiome === 'shallow') return fallbackBiome;

  const waveX = Math.sin(wy * 0.0045) * 320 + Math.cos((wx + wy) * 0.009) * 180;
  const waveY = Math.cos(wx * 0.0045) * 320 + Math.sin((wx - wy) * 0.009) * 180;

  const h1 = hash2D(wx, wy);
  const h2 = hash2D(wx + 7919, wy + 104729);
  const jitterX = (h1 - 0.5) * 1100 + waveX;
  const jitterY = (h2 - 0.5) * 1100 + waveY;

  const sampled = getBiome(wx + jitterX, wy + jitterY);
  if (sampled === 'ocean' || sampled === 'shallow') {
    return fallbackBiome;
  }
  return sampled;
};

export const isTileWalkable = (x: number, y: number) => {
  const tileX = Math.floor(x / TILE_SIZE) * TILE_SIZE + TILE_SIZE / 2;
  const tileY = Math.floor(y / TILE_SIZE) * TILE_SIZE + TILE_SIZE / 2;
  return getTerrainValue(tileX, tileY) > 0;
};

export const isPointInsideTunnel = (px: number, py: number, tunnels?: MountainTunnel[]) => {
  if (!tunnels) return false;
  for (const t of tunnels) {
    if (Math.abs(px - t.x) < t.w / 2 && Math.abs(py - t.y) < t.h / 2) {
      return true;
    }
  }
  return false;
};

export const canEntityMoveTo = (
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  buildingsList?: EnterableBuilding[],
  tunnelsList?: MountainTunnel[],
  minesList?: AbandonedMine[]
) => {
  const r = 14;
  const walkable =
    isTileWalkable(toX - r, toY - r) &&
    isTileWalkable(toX + r, toY - r) &&
    isTileWalkable(toX - r, toY + r) &&
    isTileWalkable(toX + r, toY + r);
  if (!walkable) return false;

  const inTunnel = isPointInsideTunnel(toX, toY, tunnelsList);

  const fromLevel = getElevationLevel(fromX, fromY);
  const toLevel = getElevationLevel(toX, toY);

  if (toLevel === 2 && !inTunnel) {
    return false;
  }

  if (fromLevel !== toLevel && !inTunnel && !isPointInsideTunnel(fromX, fromY, tunnelsList)) {
    if (!isRampTile(fromX, fromY) && !isRampTile(toX, toY)) {
      return false;
    }
  }

  if (buildingsList) {
    for (const b of buildingsList) {
      const halfW = b.w / 2;
      const halfH = b.h / 2;
      const minX = b.x - halfW;
      const maxX = b.x + halfW;
      const minY = b.y - halfH;
      const maxY = b.y + halfH;
      const wallThick = 16;

      if (toX + r > minX && toX - r < maxX && toY + r > minY && toY - r < maxY) {
        if (toY - r < minY + wallThick) return false;
        if (toX - r < minX + wallThick) return false;
        if (toX + r > maxX - wallThick) return false;
        if (toY + r > maxY - wallThick) {
          const inDoorway = Math.abs(toX - b.x) < b.doorHalfW - 6;
          if (!inDoorway) return false;
        }
      }
    }
  }

  if (minesList) {
    for (const m of minesList) {
      const halfW = m.w / 2;
      const halfH = m.h / 2;
      const minX = m.x - halfW;
      const maxX = m.x + halfW;
      const minY = m.y - halfH;
      const maxY = m.y + halfH;
      const wallThick = 18;

      if (toX + r > minX && toX - r < maxX && toY + r > minY && toY - r < maxY) {
        if (toY - r < minY + wallThick) return false;
        if (toX - r < minX + wallThick) return false;
        if (toX + r > maxX - wallThick) return false;
        if (toY + r > maxY - wallThick) {
          const inEntrance = Math.abs(toX - m.x) < 42;
          if (!inEntrance) return false;
        }
      }
    }
  }

  return true;
};

export const isPointInsideBuilding = (px: number, py: number, b: EnterableBuilding) => {
  return (
    Math.abs(px - b.x) < b.w / 2 - 6 &&
    py > b.y - b.h / 2 + 4 &&
    py < b.y + b.h / 2 + 8
  );
};

export const isPointInsideMine = (px: number, py: number, m: AbandonedMine) => {
  return (
    Math.abs(px - m.x) < m.w / 2 - 6 &&
    py > m.y - m.h / 2 + 4 &&
    py < m.y + m.h / 2 + 8
  );
};

export const getBuildingFloorAt = (px: number, py: number, b: EnterableBuilding): number => {
  if (b.floors <= 1) return 0;
  if (py < b.y - 12) return 1;
  return 0;
};

export const isNearWaterForFishing = (x: number, y: number, nodes: WorldNode[]) => {
  for (let dx = -180; dx <= 180; dx += 90) {
    for (let dy = -180; dy <= 180; dy += 90) {
      if (getTerrainValue(x + dx, y + dy) <= 0.02) return true;
    }
  }
  for (const n of nodes) {
    if (n.type === 'water' && Math.hypot(x - n.x, y - n.y) < 250) return true;
  }
  return false;
};

export const canPlaceStructureAt = (
  wx: number,
  wy: number,
  playerX: number,
  playerY: number,
  placedStructures: PlacedStructure[]
) => {
  if (getTerrainValue(wx, wy) <= 0.02) return false;
  if (getElevationLevel(wx, wy) === 2) return false;
  if (isRampTile(wx, wy)) return false;
  if (Math.hypot(wx - playerX, wy - playerY) > 480) return false;
  for (const s of placedStructures) {
    if (Math.hypot(wx - s.x, wy - s.y) < 96) return false;
  }
  return true;
};

export const generateWorldNodes = (): WorldNode[] => {
  const nodes: WorldNode[] = [];
  let idCounter = 1;

  const isValidSpawn = (x: number, y: number, minVal: number, minSpacing = 110, isLake = false) => {
    if (getTerrainValue(x, y) <= minVal) return false;
    if (getElevationLevel(x, y) === 2) return false;
    if (isRampTile(x, y)) return false;
    if (Math.hypot(x - WORLD_WIDTH / 2, y - WORLD_HEIGHT / 2) < 380) return false;

    for (const n of nodes) {
      const dist = Math.hypot(x - n.x, y - n.y);
      if (isLake && n.type === 'water') {
        // מונע משני אגמים להופיע קרוב אחד לשני
        if (dist < 1150) return false;
      } else if (isLake || n.type === 'water') {
        // מרווח סביב אגם גדול כדי שעצים וסלעים לא יגדלו בתוך המים
        if (dist < 245) return false;
      } else {
        if (dist < minSpacing) return false;
      }
    }
    return true;
  };

  // 1. אגמים גדולים ומרווחים ברחבי העולם (ללא 2 אגמים צמודים)
  let lakeAttempts = 0;
  let lakesPlaced = 0;
  while (lakesPlaced < 42 && lakeAttempts < 4500) {
    lakeAttempts++;
    const lx = snap(3200 + Math.random() * (WORLD_WIDTH - 6400));
    const ly = snap(3200 + Math.random() * (WORLD_HEIGHT - 6400));
    if (getGroundZoneModifier(lx, ly) === 'rocky') continue;

    if (isValidSpawn(lx, ly, 0.12, 260, true)) {
      const biome = getBiome(lx, ly);
      let variant = 0;
      if (biome === 'desert') variant = 1;
      else if (biome === 'swamp') variant = 2;
      else if (biome === 'tundra') variant = 3;

      nodes.push({
        id: idCounter++,
        type: 'water',
        x: lx,
        y: ly,
        variant,
        subShape: 0,
        scale: 1,
        flip: Math.random() > 0.5,
        cooldown: 0,
      });
      lakesPlaced++;
    }
  }

  // 2. מסעות כרייה ממוקדים בתוך כיסי האבנים והמינרלים (rocky)
  // סורק ישירות את מרכזי הכיסים כדי שכל כיס יהיה מלא באבנים, קריסטלים, מינרלים ותיבת אוצר
  for (let gx = 3200; gx < WORLD_WIDTH - 3200; gx += 480) {
    for (let gy = 3200; gy < WORLD_HEIGHT - 3200; gy += 480) {
      if (getGroundZoneModifier(gx, gy) !== 'rocky') continue;
      if (getTerrainValue(gx, gy) <= 0.08 || getElevationLevel(gx, gy) === 2) continue;

      // תיבת אוצר במרכז מסע המינרלים
      if (Math.random() < 0.55 && isValidSpawn(gx, gy, 0.08, 120)) {
        nodes.push({
          id: idCounter++,
          type: 'chest',
          x: snap(gx),
          y: snap(gy),
          variant: 0,
          subShape: 0,
          scale: 1,
          flip: false,
          cooldown: 0,
        });
      }

      // 8 עד 12 אבנים ומינרלים צפופים בתוך הכיס הסלעי
      const rockCount = 8 + Math.floor(Math.random() * 5);
      for (let i = 0; i < rockCount * 3; i++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 55 + Math.random() * 210;
        const rx = snap(gx + Math.cos(angle) * radius);
        const ry = snap(gy + Math.sin(angle) * radius);

        if (getGroundZoneModifier(rx, ry) !== 'rocky') continue;
        if (!isValidSpawn(rx, ry, 0.06, 82)) continue;

        // שילוב עשיר של אבן רגילה (0), קריסטל כחול (1) ומינרל וולקני כתום (3)
        const rRoll = Math.random();
        const variant = rRoll < 0.42 ? 1 : rRoll < 0.72 ? 3 : 0;

        nodes.push({
          id: idCounter++,
          type: 'rock',
          x: rx,
          y: ry,
          variant,
          subShape: Math.floor(Math.random() * 3),
          scale: 1,
          flip: Math.random() > 0.5,
          cooldown: 0,
        });
      }
    }
  }

  // 3. יערות דחוסים מלאים בהרבה עצים ומסעות חקירה ביער (dense_forest)
  for (let gx = 3200; gx < WORLD_WIDTH - 3200; gx += 520) {
    for (let gy = 3200; gy < WORLD_HEIGHT - 3200; gy += 520) {
      if (getGroundZoneModifier(gx, gy) !== 'dense_forest') continue;
      const biome = getBiome(gx, gy);
      if (biome === 'ocean' || biome === 'shallow' || biome === 'beach' || biome === 'desert' || biome === 'volcanic') {
        continue;
      }
      if (getTerrainValue(gx, gy) <= 0.06 || getElevationLevel(gx, gy) === 2) continue;

      let treeVariant = 0;
      if (biome === 'highlands') treeVariant = 2;
      else if (biome === 'autumn') treeVariant = 4;
      else if (biome === 'swamp') treeVariant = 5;
      else if (biome === 'tundra') treeVariant = 6;

      // 14 עד 22 עצים צפופים בכל מקטע של יער דחוס
      const treeCount = 14 + Math.floor(Math.random() * 9);
      for (let i = 0; i < treeCount * 3; i++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 40 + Math.random() * 270;
        const tx = snap(gx + Math.cos(angle) * radius);
        const ty = snap(gy + Math.sin(angle) * radius);

        if (getGroundZoneModifier(tx, ty) !== 'dense_forest') continue;
        if (!isValidSpawn(tx, ty, 0.04, 78)) continue;

        nodes.push({
          id: idCounter++,
          type: 'tree',
          x: tx,
          y: ty,
          variant: treeVariant,
          subShape: Math.floor(Math.random() * 3),
          scale: 1,
          flip: Math.random() > 0.5,
          cooldown: 0,
        });
      }

      // תיבת אוצר או שיח פירות חבויים בתוך היער הדחוס
      if (Math.random() < 0.45) {
        const cx = snap(gx + (Math.random() - 0.5) * 140);
        const cy = snap(gy + (Math.random() - 0.5) * 140);
        if (isValidSpawn(cx, cy, 0.05, 85)) {
          nodes.push({
            id: idCounter++,
            type: Math.random() < 0.45 ? 'chest' : 'food',
            x: cx,
            y: cy,
            variant: 0,
            subShape: 0,
            scale: 1,
            flip: false,
            cooldown: 0,
          });
        }
      }
    }
  }

  // 4. עצים, סלעים ושיחי מזון פזורים בשאר אזורי המפה הרגילים
  const spawnScatterCluster = (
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
      const cx = snap(3000 + Math.random() * (WORLD_WIDTH - 6000));
      const cy = snap(3000 + Math.random() * (WORLD_HEIGHT - 6000));

      if (!isValidSpawn(cx, cy, minElevation, 180)) continue;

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
      }

      const countInCluster = minPerCluster + Math.floor(Math.random() * (maxPerCluster - minPerCluster + 1));
      let placed = 0;

      for (let i = 0; i < countInCluster * 4 && placed < countInCluster; i++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = i === 0 ? 0 : 95 + Math.random() * spreadRadius;
        const nx = snap(cx + Math.cos(angle) * dist);
        const ny = snap(cy + Math.sin(angle) * dist);

        if (isValidSpawn(nx, ny, minElevation, 115)) {
          nodes.push({
            id: idCounter++,
            type,
            x: nx,
            y: ny,
            variant,
            subShape: Math.floor(Math.random() * 3),
            scale: 1,
            flip: Math.random() > 0.5,
            cooldown: 0,
          });
          placed++;
        }
      }

      if (placed > 0) createdClusters++;
    }
  };

  spawnScatterCluster('tree', 65, 3, 6, 260, 0.03);
  spawnScatterCluster('rock', 40, 2, 5, 220, 0.06);
  spawnScatterCluster('food', 65, 3, 6, 200, 0.08);

  let chestAttempts = 0;
  let chestsPlaced = 0;
  while (chestsPlaced < 35 && chestAttempts < 3000) {
    chestAttempts++;
    const rx = snap(3000 + Math.random() * (WORLD_WIDTH - 6000));
    const ry = snap(3000 + Math.random() * (WORLD_HEIGHT - 6000));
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

export const generateEnterableBuildings = (): EnterableBuilding[] => {
  const list: EnterableBuilding[] = [];
  let id = 1;

  list.push({
    id: id++,
    kind: 'manor',
    x: snap(WORLD_WIDTH / 2 + 520),
    y: snap(WORLD_HEIGHT / 2 - 180),
    w: 360,
    h: 280,
    doorHalfW: 44,
    floors: 2,
    looted: false,
    roofAlpha: 1,
  });

  let attempts = 0;
  while (list.length < 58 && attempts < 6500) {
    attempts++;
    const rx = snap(2600 + Math.random() * (WORLD_WIDTH - 5200));
    const ry = snap(2600 + Math.random() * (WORLD_HEIGHT - 5200));

    const val = getTerrainValue(rx, ry);
    if (val <= 0.05) continue;
    if (getElevationLevel(rx, ry) === 2) continue;
    if (isRampTile(rx, ry)) continue;
    if (Math.hypot(rx - WORLD_WIDTH / 2, ry - WORLD_HEIGHT / 2) < 750) continue;

    let tooClose = false;
    for (const b of list) {
      if (Math.hypot(rx - b.x, ry - b.y) < 1450) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const biome = getBiome(rx, ry);
    const level = getElevationLevel(rx, ry);
    let kind: EnterableBuilding['kind'] = 'cabin';
    let w = 256;
    let h = 200;
    let floors = 1;

    if (biome === 'beach') {
      kind = 'shipwreck';
      w = 300;
      h = 192;
      floors = 2;
    } else if (level === 1 || biome === 'highlands') {
      kind = 'watchtower';
      w = 272;
      h = 264;
      floors = 2;
    } else if (biome === 'volcanic' || biome === 'swamp' || biome === 'desert') {
      kind = 'shrine';
      w = 264;
      h = 224;
      floors = 1;
    } else if (Math.random() < 0.45) {
      kind = 'manor';
      w = 360;
      h = 280;
      floors = 2;
    }

    list.push({
      id: id++,
      kind,
      x: rx,
      y: ry,
      w,
      h,
      doorHalfW: 44,
      floors,
      looted: false,
      roofAlpha: 1,
    });
  }

  return list;
};

export const generateMountainTunnels = (): MountainTunnel[] => {
  const tunnels: MountainTunnel[] = [];
  let id = 1;

  for (let tx = 20; tx < WORLD_WIDTH / TILE_SIZE - 20; tx += 3) {
    for (let ty = 20; ty < WORLD_HEIGHT / TILE_SIZE - 20; ty += 3) {
      const cx = tx * TILE_SIZE + TILE_SIZE / 2;
      const cy = ty * TILE_SIZE + TILE_SIZE / 2;
      if (getElevationLevel(cx, cy) !== 2) continue;

      const north = getElevationLevel(cx, cy - TILE_SIZE);
      const south = getElevationLevel(cx, cy + TILE_SIZE);
      const west = getElevationLevel(cx - TILE_SIZE, cy);
      const east = getElevationLevel(cx + TILE_SIZE, cy);

      if (tunnels.some((t) => Math.hypot(t.x - cx, t.y - cy) < 900)) continue;

      if (north < 2 && south < 2) {
        tunnels.push({
          id: id++,
          x: snap(cx),
          y: snap(cy),
          w: 112,
          h: 224,
          orientation: 'vertical',
        });
      } else if (west < 2 && east < 2) {
        tunnels.push({
          id: id++,
          x: snap(cx),
          y: snap(cy),
          w: 224,
          h: 112,
          orientation: 'horizontal',
        });
      }
    }
  }

  return tunnels;
};

export const generateAbandonedMines = (buildings: EnterableBuilding[]): AbandonedMine[] => {
  const mines: AbandonedMine[] = [];
  let id = 1;
  let attempts = 0;

  while (mines.length < 28 && attempts < 6000) {
    attempts++;
    const rx = snap(3000 + Math.random() * (WORLD_WIDTH - 6000));
    const ry = snap(3000 + Math.random() * (WORLD_HEIGHT - 6000));

    if (getTerrainValue(rx, ry) <= 0.12) continue;
    if (getElevationLevel(rx, ry) === 2) continue;
    if (isRampTile(rx, ry)) continue;
    if (Math.hypot(rx - WORLD_WIDTH / 2, ry - WORLD_HEIGHT / 2) < 900) continue;

    const nearMountain =
      getElevationLevel(rx, ry - 240) === 2 ||
      getElevationLevel(rx + 240, ry) === 2 ||
      getElevationLevel(rx - 240, ry) === 2 ||
      getBiome(rx, ry) === 'highlands' ||
      getBiome(rx, ry) === 'volcanic';

    if (!nearMountain) continue;

    if (buildings.some((b) => Math.hypot(b.x - rx, b.y - ry) < 700)) continue;
    if (mines.some((m) => Math.hypot(m.x - rx, m.y - ry) < 1600)) continue;

    mines.push({
      id: id++,
      x: rx,
      y: ry,
      w: 280,
      h: 240,
      looted: false,
      roofAlpha: 1,
    });
  }

  return mines;
};

export const generateAnimals = (): Animal[] => {
  const list: Animal[] = [];
  let id = 1;
  let attempts = 0;

  while (list.length < 105 && attempts < 4500) {
    attempts++;
    const rx = snap(3000 + Math.random() * (WORLD_WIDTH - 6000));
    const ry = snap(3000 + Math.random() * (WORLD_HEIGHT - 6000));
    if (getTerrainValue(rx, ry) <= 0.04) continue;
    if (getElevationLevel(rx, ry) === 2) continue;
    if (Math.hypot(rx - WORLD_WIDTH / 2, ry - WORLD_HEIGHT / 2) < 420) continue;

    const biome = getBiome(rx, ry);
    let kind: Animal['kind'] = 'rabbit';
    if (biome === 'beach') kind = 'crab';
    else if (biome === 'tundra' || biome === 'highlands') kind = 'fox';
    else if (biome === 'volcanic' || biome === 'swamp') kind = 'wolf';
    else if (Math.random() < 0.24) kind = 'wolf';

    const maxHp = kind === 'wolf' ? 50 : kind === 'fox' ? 35 : 20;

    list.push({
      id: id++,
      kind,
      x: rx,
      y: ry,
      vx: 0,
      vy: 0,
      dir: Math.random() > 0.5 ? 'right' : 'left',
      timer: Math.floor(Math.random() * 100),
      hp: maxHp,
      maxHp,
      flashTimer: 0,
    });
  }
  return list;
};

export const generateAmbientCritters = (): AmbientCritter[] => {
  const list: AmbientCritter[] = [];
  const colors = ['#fef08a', '#f472b6', '#38bdf8', '#a3e635', '#ffffff'];
  for (let i = 0; i < 160; i++) {
    list.push({
      x: 2000 + Math.random() * (WORLD_WIDTH - 4000),
      y: 2000 + Math.random() * (WORLD_HEIGHT - 4000),
      vx: (Math.random() - 0.5) * 1.4,
      vy: (Math.random() - 0.5) * 1.4,
      color: colors[i % colors.length],
      phase: Math.random() * Math.PI * 2,
    });
  }
  return list;
};