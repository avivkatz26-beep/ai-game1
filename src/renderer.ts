import {
  AbandonedMine,
  AmbientCritter,
  AnimState,
  Animal,
  BIOME_PALETTES,
  BiomeType,
  CLIFF_HEIGHT,
  EnterableBuilding,
  FloatingText,
  MOUNTAIN_HEIGHT,
  MountainTunnel,
  PIXEL_UNIT,
  Particle,
  SUB_TILE,
  TILE_SIZE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  WorldNode,
  hash2D,
  pRect,
  snap,
} from './types';
import {
  canPlaceStructureAt,
  getBiome,
  getElevationLevel,
  getGroundZoneModifier,
  getTerrainValue,
  isPointInsideMine,
  isRampTile,
} from './worldGen';

const drawCastShadow = (ctx: CanvasRenderingContext2D, w: number, h: number, offsetX = 12, offsetY = 8) => {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  pRect(ctx, -w / 2 + offsetX, offsetY, w, h);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  pRect(ctx, -w / 2 + offsetX - 4, offsetY + 4, w + 8, h - 4);
};

// חישוב ביומה חלקה עם קו תפר אורגני עדין (ללא רעש מפוקסל מפוזר)
const getSmoothGroundBiome = (wx: number, wy: number, fallback: BiomeType): BiomeType => {
  const shiftX = Math.sin(wy * 0.014) * 34 + Math.cos(wx * 0.009) * 18;
  const shiftY = Math.cos(wx * 0.014) * 34 + Math.sin(wy * 0.009) * 18;
  const b = getBiome(wx + shiftX, wy + shiftY);
  if (b === 'ocean' || b === 'shallow') return fallback;
  return b;
};

export const drawOrganicGroundTile = (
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
        const wx = x + sx;
        const wy = y + sy;
        const n = hash2D(wx, wy);
        const n2 = hash2D(wx + 313, wy + 977);
        const localElev = getTerrainValue(wx + SUB_TILE / 2, wy + SUB_TILE / 2);

        if (localElev > -0.018 && n > 0.3) {
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(wx, wy, SUB_TILE, SUB_TILE);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(wx + 4, wy + 4, 8, 8);
          ctx.fillRect(wx + 12, wy + 12, 4, 4);
        } else {
          if (n > 0.55) {
            ctx.fillStyle = '#0ea5e9';
            ctx.fillRect(wx, wy, SUB_TILE, SUB_TILE);
          }
          ctx.fillStyle = n2 > 0.5 ? '#38bdf8' : '#0369a1';
          ctx.fillRect(wx + (n > 0.5 ? 4 : 12), wy + (n2 > 0.5 ? 4 : 12), 8, 4);
          if (n > 0.4) {
            ctx.fillRect(wx + 12, wy + 4, 4, 4);
          }
        }
      }
    }
    ctx.fillStyle = '#e0f2fe';
    const foamOffset = snap(Math.sin(tick * 0.08 + x * 0.02) * 8);
    ctx.fillRect(x + 20, y + 24 + foamOffset, 44, 4);
    ctx.fillRect(x + 88, y + 104 - foamOffset, 40, 4);
    return;
  }

  const level = getElevationLevel(x + 80, y + 80);
  const drawY = level === 2 ? y - MOUNTAIN_HEIGHT : level === 1 ? y - CLIFF_HEIGHT : y;
  const pal = BIOME_PALETTES[biome];

  const southLevel = getElevationLevel(x + 80, y + TILE_SIZE + 80);
  const northLevel = getElevationLevel(x + 80, y - 80);
  const eastLevel = getElevationLevel(x + TILE_SIZE + 80, y + 80);
  const westLevel = getElevationLevel(x - 80, y + 80);
  const nwLevel = getElevationLevel(x - 80, y - 80);
  const neLevel = getElevationLevel(x + TILE_SIZE + 80, y - 80);
  const swLevel = getElevationLevel(x - 80, y + TILE_SIZE + 80);
  const seLevel = getElevationLevel(x + TILE_SIZE + 80, y + TILE_SIZE + 80);

  const isMountainSubTile = (sx: number, sy: number): boolean => {
    const cx = sx + SUB_TILE / 2;
    const cy = sy + SUB_TILE / 2;
    const r = 44;
    if (northLevel < 2 && westLevel < 2 && cx < r && cy < r) {
      return Math.hypot(cx - r, cy - r) <= r;
    }
    if (northLevel < 2 && eastLevel < 2 && cx > TILE_SIZE - r && cy < r) {
      return Math.hypot(cx - (TILE_SIZE - r), cy - r) <= r;
    }
    if (southLevel < 2 && westLevel < 2 && cx < r && cy > TILE_SIZE - r) {
      return Math.hypot(cx - r, cy - (TILE_SIZE - r)) <= r;
    }
    if (southLevel < 2 && eastLevel < 2 && cx > TILE_SIZE - r && cy > TILE_SIZE - r) {
      return Math.hypot(cx - (TILE_SIZE - r), cy - (TILE_SIZE - r)) <= r;
    }
    return true;
  };

  const getMountainRidgeHeight = (sx: number, sy: number): number => {
    const cx = sx + SUB_TILE / 2;
    const cy = sy + SUB_TILE / 2;
    const wx = x + cx;
    const wy = y + cy;

    let dist = 240;
    if (northLevel < 2) dist = Math.min(dist, cy);
    if (southLevel < 2) dist = Math.min(dist, TILE_SIZE - cy);
    if (westLevel < 2) dist = Math.min(dist, cx);
    if (eastLevel < 2) dist = Math.min(dist, TILE_SIZE - cx);

    if (nwLevel < 2) dist = Math.min(dist, Math.hypot(cx, cy));
    if (neLevel < 2) dist = Math.min(dist, Math.hypot(TILE_SIZE - cx, cy));
    if (swLevel < 2) dist = Math.min(dist, Math.hypot(cx, TILE_SIZE - cy));
    if (seLevel < 2) dist = Math.min(dist, Math.hypot(TILE_SIZE - cx, TILE_SIZE - cy));

    const terrainNoise = (getTerrainValue(wx, wy) + 0.15) * 62;
    const microGrain = (hash2D(x + sx, y + sy) - 0.5) * 10;
    return dist + terrainNoise + microGrain;
  };

  if (level === 2) {
    const underY = y - CLIFF_HEIGHT;
    for (let sx = 0; sx < TILE_SIZE; sx += SUB_TILE) {
      for (let sy = 0; sy < TILE_SIZE; sy += SUB_TILE) {
        const h = hash2D(x + sx, y + sy);
        ctx.fillStyle = h > 0.5 ? pal.base : pal.alt1;
        ctx.fillRect(x + sx, underY + sy, SUB_TILE, SUB_TILE);
        ctx.fillRect(x + sx, y + sy, SUB_TILE, SUB_TILE);
      }
    }

    const cliffH = MOUNTAIN_HEIGHT - (southLevel === 1 ? CLIFF_HEIGHT : 0);
    if (cliffH > 0) {
      for (let sx = 0; sx < TILE_SIZE; sx += SUB_TILE) {
        if (!isMountainSubTile(sx, TILE_SIZE - SUB_TILE)) continue;
        const wx = x + sx;
        const colH = hash2D(wx, y + 71);

        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.fillRect(wx, drawY + TILE_SIZE + cliffH, SUB_TILE, 12);

        ctx.fillStyle = '#1e293b';
        ctx.fillRect(wx, drawY + TILE_SIZE, SUB_TILE, cliffH);

        ctx.fillStyle = '#334155';
        ctx.fillRect(wx, drawY + TILE_SIZE, SUB_TILE, Math.round(cliffH * 0.38));

        if (colH > 0.45) {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(wx + 4, drawY + TILE_SIZE + 6, 8, cliffH - 10);
        } else if (colH < 0.25) {
          ctx.fillStyle = '#475569';
          ctx.fillRect(wx + 4, drawY + TILE_SIZE + 4, 8, Math.round(cliffH * 0.5));
        }

        ctx.fillStyle = '#020617';
        ctx.fillRect(wx, drawY + TILE_SIZE + cliffH - 4, SUB_TILE, 4);
      }
    }

    const snowThreshold = biome === 'tundra' ? 72 : biome === 'highlands' ? 96 : 116;

    for (let sx = 0; sx < TILE_SIZE; sx += SUB_TILE) {
      for (let sy = 0; sy < TILE_SIZE; sy += SUB_TILE) {
        if (!isMountainSubTile(sx, sy)) continue;

        const wx = x + sx;
        const wy = drawY + sy;
        const h = hash2D(wx, y + sy);
        const h2 = hash2D(wx + 311, y + sy + 617);
        const ridge = getMountainRidgeHeight(sx, sy);
        const ridgeNW = getMountainRidgeHeight(sx - SUB_TILE, sy - SUB_TILE);

        let mainCol = '#334155';
        let accentCol = '#475569';
        let shadowCol = '#1e293b';

        if (ridge >= snowThreshold + 22) {
          mainCol = '#ffffff';
          accentCol = '#f8fafc';
          shadowCol = '#cbd5e1';
        } else if (ridge >= snowThreshold) {
          mainCol = '#e2e8f0';
          accentCol = '#ffffff';
          shadowCol = '#94a3b8';
        } else if (ridge >= 84) {
          mainCol = '#64748b';
          accentCol = '#94a3b8';
          shadowCol = '#475569';
        } else if (ridge >= 46) {
          mainCol = '#475569';
          accentCol = '#64748b';
          shadowCol = '#334155';
        }

        ctx.fillStyle = mainCol;
        ctx.fillRect(wx, wy, SUB_TILE, SUB_TILE);

        if (ridge > ridgeNW + 7) {
          ctx.fillStyle = accentCol;
          ctx.fillRect(wx, wy, SUB_TILE, 8);
          ctx.fillRect(wx, wy, 8, SUB_TILE);
        } else if (ridge < ridgeNW - 7) {
          ctx.fillStyle = shadowCol;
          ctx.fillRect(wx, wy + SUB_TILE - 8, SUB_TILE, 8);
          ctx.fillRect(wx + SUB_TILE - 8, wy, 8, SUB_TILE);
        }

        if (h > 0.52) {
          ctx.fillStyle = accentCol;
          ctx.fillRect(wx + 4, wy + 4, 8, 4);
        } else if (h2 > 0.58) {
          ctx.fillStyle = shadowCol;
          ctx.fillRect(wx + 8, wy + 12, 8, 4);
        }

        if (northLevel < 2 && sy === 0) {
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(wx, wy, SUB_TILE, 4);
        }
        if (westLevel < 2 && sx === 0) {
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(wx, wy, 4, SUB_TILE);
        }
      }
    }
    return;
  }

  // עלייה חלקה ורציפה (רמפה אורגנית שמשתלבת בצבעי הרצפה ללא מדרגות מרובעות)
  if (isRampTile(x + 80, y + 80)) {
    const isHorizontal = (eastLevel === 1 || westLevel === 1) && northLevel === 0 && southLevel === 0;
    const goingUpNorth = northLevel === 1;
    const goingUpWest = westLevel === 1;

    for (let sx = 0; sx < TILE_SIZE; sx += SUB_TILE) {
      for (let sy = 0; sy < TILE_SIZE; sy += SUB_TILE) {
        const wx = x + sx;
        const wy = y + sy;
        const h = hash2D(wx, wy);
        ctx.fillStyle = h > 0.6 ? pal.alt1 : pal.base;
        ctx.fillRect(wx, wy, SUB_TILE, SUB_TILE);
      }
    }

    for (let sx = 0; sx < TILE_SIZE; sx += SUB_TILE) {
      for (let sy = 0; sy < TILE_SIZE; sy += SUB_TILE) {
        const wx = x + sx;
        const wy = y + sy;

        const progX = (sx + SUB_TILE / 2) / TILE_SIZE;
        const progY = (sy + SUB_TILE / 2) / TILE_SIZE;

        let progress = 0;
        let edgeDist = 0.5;
        if (!isHorizontal) {
          progress = goingUpNorth ? 1 - progY : progY;
          edgeDist = Math.min(progX, 1 - progX);
        } else {
          progress = goingUpWest ? 1 - progX : progX;
          edgeDist = Math.min(progY, 1 - progY);
        }

        const edgeJitter = (hash2D(wx + 19, wy + 83) - 0.5) * 0.08;
        const isOutsideSlope = edgeDist + edgeJitter < 0.06;

        const lift = isOutsideSlope ? 0 : snap(progress * CLIFF_HEIGHT);
        const drawSy = wy - lift;

        if (!isOutsideSlope && lift > 4) {
          const leftNeighborOut =
            !isHorizontal &&
            (sx === 0 ||
              (sx - SUB_TILE + SUB_TILE / 2) / TILE_SIZE +
                (hash2D(wx - SUB_TILE + 19, wy + 83) - 0.5) * 0.08 <
                0.06);
          const rightNeighborOut =
            !isHorizontal &&
            (sx === TILE_SIZE - SUB_TILE ||
              1 -
                (sx + SUB_TILE + SUB_TILE / 2) / TILE_SIZE +
                (hash2D(wx + SUB_TILE + 19, wy + 83) - 0.5) * 0.08 <
                0.06);
          const bottomNeighborOut =
            isHorizontal &&
            (sy === TILE_SIZE - SUB_TILE ||
              1 -
                (sy + SUB_TILE + SUB_TILE / 2) / TILE_SIZE +
                (hash2D(wx + 19, wy + SUB_TILE + 83) - 0.5) * 0.08 <
                0.06);

          if (leftNeighborOut || rightNeighborOut || bottomNeighborOut) {
            ctx.fillStyle = pal.cliff;
            ctx.fillRect(wx, drawSy + SUB_TILE, SUB_TILE, lift);
          }
        }

        const localBiome = getSmoothGroundBiome(wx + SUB_TILE / 2, wy + SUB_TILE / 2, biome);
        const localPal =
          localBiome === 'ocean' || localBiome === 'shallow' ? pal : BIOME_PALETTES[localBiome];

        const h = hash2D(wx, wy);
        const h2 = hash2D(wx + 419, wy + 881);
        const h3 = hash2D(wx + 911, wy + 277);
        const wave = Math.sin(wx * 0.005 + wy * 0.005) * 0.14;
        const val = h * 0.6 + h2 * 0.4 + wave;

        let mainColor = localPal.base;
        let subColor = localPal.alt1;

        if (val > 0.66) {
          mainColor = localPal.alt1;
          subColor = localPal.base;
        } else if (val < 0.24) {
          mainColor = localPal.alt2;
          subColor = localPal.base;
        }

        ctx.fillStyle = mainColor;
        ctx.fillRect(wx, drawSy, SUB_TILE, SUB_TILE);

        if (h2 > 0.45) {
          ctx.fillStyle = subColor;
          const px1 = Math.floor(h * 3) * 4;
          const py1 = Math.floor(h2 * 3) * 4;
          ctx.fillRect(wx + px1, drawSy + py1, 8, 4);
        }
        if (h3 > 0.72) {
          ctx.fillStyle = h > 0.5 ? localPal.alt1 : localPal.alt2;
          const px2 = Math.floor(h3 * 4) * 4;
          const py2 = Math.floor(h * 4) * 4;
          ctx.fillRect(wx + px2, drawSy + py2, 4, 4);
        }
      }
    }
    return;
  }

  const hasAdjacentRamp =
    isRampTile(x + 80, y - 80) ||
    isRampTile(x + 80, y + TILE_SIZE + 80) ||
    isRampTile(x - 80, y + 80) ||
    isRampTile(x + TILE_SIZE + 80, y + 80);

  const isPlateauSubTile = (sx: number, sy: number): boolean => {
    if (level !== 1 || hasAdjacentRamp) return true;
    const cx = sx + SUB_TILE / 2;
    const cy = sy + SUB_TILE / 2;
    const wx = x + cx;
    const wy = y + cy;
    const organicWobble = Math.sin(wx * 0.045) * 8 + Math.cos(wy * 0.045) * 8;
    const r = 64 + organicWobble;

    if (northLevel === 0 && westLevel === 0 && cx < r && cy < r) {
      return Math.hypot(cx - r, cy - r) <= r;
    }
    if (northLevel === 0 && eastLevel === 0 && cx > TILE_SIZE - r && cy < r) {
      return Math.hypot(cx - (TILE_SIZE - r), cy - r) <= r;
    }
    if (southLevel === 0 && westLevel === 0 && cx < r && cy > TILE_SIZE - r) {
      return Math.hypot(cx - r, cy - (TILE_SIZE - r)) <= r;
    }
    if (southLevel === 0 && eastLevel === 0 && cx > TILE_SIZE - r && cy > TILE_SIZE - r) {
      return Math.hypot(cx - (TILE_SIZE - r), cy - (TILE_SIZE - r)) <= r;
    }
    return true;
  };

  if (level === 1) {
    for (let sx = 0; sx < TILE_SIZE; sx += SUB_TILE) {
      for (let sy = 0; sy < TILE_SIZE; sy += SUB_TILE) {
        const wx = x + sx;
        const wy = y + sy;
        const h = hash2D(wx, wy);
        ctx.fillStyle = h > 0.62 ? pal.alt1 : pal.base;
        ctx.fillRect(wx, wy, SUB_TILE, SUB_TILE);
        if (h > 0.35 && h <= 0.62) {
          ctx.fillStyle = pal.alt1;
          ctx.fillRect(wx + 4, wy + 4, 8, 8);
        }
      }
    }

    for (let sx = 0; sx < TILE_SIZE; sx += SUB_TILE) {
      for (let sy = 0; sy < TILE_SIZE; sy += SUB_TILE) {
        if (!isPlateauSubTile(sx, sy)) continue;
        const isBottomEdge =
          sy === TILE_SIZE - SUB_TILE
            ? southLevel === 0 && !isRampTile(x + 80, y + TILE_SIZE + 80)
            : !isPlateauSubTile(sx, sy + SUB_TILE);

        if (isBottomEdge) {
          const wx = x + sx;
          const topY = drawY + sy + SUB_TILE;
          const colH = hash2D(wx, y + sy + 37);

          ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
          ctx.fillRect(wx, topY + CLIFF_HEIGHT, SUB_TILE, 14);

          ctx.fillStyle = pal.cliff;
          ctx.fillRect(wx, topY, SUB_TILE, CLIFF_HEIGHT);
          ctx.fillStyle = pal.cliffDark;
          ctx.fillRect(wx, topY + CLIFF_HEIGHT - 12, SUB_TILE, 12);

          if (colH > 0.45) {
            ctx.fillRect(wx + 4, topY + 4, 8, CLIFF_HEIGHT - 12);
          }
          ctx.fillStyle = '#09090b';
          ctx.fillRect(wx, topY + CLIFF_HEIGHT - 4, SUB_TILE, 4);
        }
      }
    }
  }

  // רינדור רצפה חלקה עם שינוי צבע באזורי סלע/מינרלים ויערות דחוסים
  for (let sx = 0; sx < TILE_SIZE; sx += SUB_TILE) {
    for (let sy = 0; sy < TILE_SIZE; sy += SUB_TILE) {
      if (level === 1 && !isPlateauSubTile(sx, sy)) continue;

      const wx = x + sx;
      const wy = y + sy;

      const localBiome = getSmoothGroundBiome(wx + SUB_TILE / 2, wy + SUB_TILE / 2, biome);
      const localPal =
        localBiome === 'ocean' || localBiome === 'shallow' ? pal : BIOME_PALETTES[localBiome];

      const zoneMod = getGroundZoneModifier(wx + SUB_TILE / 2, wy + SUB_TILE / 2);

      const h = hash2D(wx, wy);
      const h2 = hash2D(wx + 419, wy + 881);
      const h3 = hash2D(wx + 911, wy + 277);
      const wave = Math.sin(wx * 0.005 + wy * 0.005) * 0.14;
      const val = h * 0.6 + h2 * 0.4 + wave;

      let mainColor = localPal.base;
      let blendColor = localPal.alt1;

      if (val > 0.66) {
        mainColor = localPal.alt1;
        blendColor = localPal.base;
      } else if (val < 0.24) {
        mainColor = localPal.alt2;
        blendColor = localPal.base;
      }

      if (zoneMod === 'rocky' && localBiome !== 'beach') {
        mainColor = val > 0.58 ? '#64748b' : val < 0.3 ? '#334155' : '#475569';
        blendColor = val > 0.5 ? '#94a3b8' : '#1e293b';
      } else if (
        zoneMod === 'dense_forest' &&
        (localBiome === 'forest' || localBiome === 'swamp' || localBiome === 'highlands')
      ) {
        mainColor = val > 0.6 ? '#15803d' : val < 0.28 ? '#052e16' : '#14532d';
        blendColor = '#166534';
      }

      ctx.fillStyle = mainColor;
      ctx.fillRect(wx, drawY + sy, SUB_TILE, SUB_TILE);

      if (h2 > 0.45) {
        ctx.fillStyle = blendColor;
        const px1 = Math.floor(h * 3) * 4;
        const py1 = Math.floor(h2 * 3) * 4;
        ctx.fillRect(wx + px1, drawY + sy + py1, 8, 4);
      }

      if (zoneMod === 'rocky' && h3 > 0.84) {
        ctx.fillStyle = h > 0.5 ? '#38bdf8' : '#fb923c';
        ctx.fillRect(wx + 4, drawY + sy + 4, 4, 4);
      } else if (h3 > 0.72) {
        ctx.fillStyle = zoneMod === 'dense_forest' ? '#22c55e' : h > 0.5 ? localPal.alt1 : localPal.alt2;
        const px2 = Math.floor(h3 * 4) * 4;
        const py2 = Math.floor(h * 4) * 4;
        ctx.fillRect(wx + px2, drawY + sy + py2, 4, 4);
      }

      const northBiome = getSmoothGroundBiome(wx + SUB_TILE / 2, wy - SUB_TILE / 2, localBiome);
      if (northBiome !== localBiome && northBiome !== 'ocean' && northBiome !== 'shallow') {
        const nPal = BIOME_PALETTES[northBiome];
        ctx.fillStyle = nPal.base;
        ctx.fillRect(wx, drawY + sy, SUB_TILE, 4);
        if (h > 0.45) {
          ctx.fillRect(wx + 4, drawY + sy + 4, 8, 4);
        }
      }

      const westBiome = getSmoothGroundBiome(wx - SUB_TILE / 2, wy + SUB_TILE / 2, localBiome);
      if (westBiome !== localBiome && westBiome !== 'ocean' && westBiome !== 'shallow') {
        const wPal = BIOME_PALETTES[westBiome];
        ctx.fillStyle = wPal.base;
        ctx.fillRect(wx, drawY + sy, 4, SUB_TILE);
        if (h2 > 0.45) {
          ctx.fillRect(wx + 4, drawY + sy + 4, 4, 8);
        }
      }

      if (level === 1) {
        ctx.fillStyle = pal.highlight;
        const topEmpty =
          sy === 0 ? northLevel === 0 && !isRampTile(x + 80, y - 80) : !isPlateauSubTile(sx, sy - SUB_TILE);
        const botEmpty =
          sy === TILE_SIZE - SUB_TILE
            ? southLevel === 0 && !isRampTile(x + 80, y + TILE_SIZE + 80)
            : !isPlateauSubTile(sx, sy + SUB_TILE);
        const leftEmpty =
          sx === 0 ? westLevel === 0 && !isRampTile(x - 80, y + 80) : !isPlateauSubTile(sx - SUB_TILE, sy);
        const rightEmpty =
          sx === TILE_SIZE - SUB_TILE
            ? eastLevel === 0 && !isRampTile(x + TILE_SIZE + 80, y + 80)
            : !isPlateauSubTile(sx + SUB_TILE, sy);

        if (topEmpty) ctx.fillRect(wx, drawY + sy, SUB_TILE, 4);
        if (botEmpty) ctx.fillRect(wx, drawY + sy + SUB_TILE - 4, SUB_TILE, 4);
        if (leftEmpty) ctx.fillRect(wx, drawY + sy, 4, SUB_TILE);
        if (rightEmpty) ctx.fillRect(wx + SUB_TILE - 4, drawY + sy, 4, SUB_TILE);
      }
    }
  }

  if (level === 0 && !isRampTile(x + 80, y + 80)) {
    if (northLevel >= 1) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.fillRect(x, y, TILE_SIZE, 16);
    }
    if (westLevel >= 1) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
      ctx.fillRect(x, y, 12, TILE_SIZE);
    }
  }

  const tileHash = hash2D(x * 1.37, y * 2.13);
  const offsetHashX = Math.floor(hash2D(x + 73, y + 19) * 100);
  const offsetHashY = Math.floor(hash2D(x + 29, y + 97) * 100);

  if (biome === 'beach') {
    if (tileHash > 0.65) {
      ctx.fillStyle = '#fffbeb';
      ctx.fillRect(x + 24 + offsetHashX, drawY + 24 + offsetHashY, 12, 8);
      ctx.fillStyle = '#f472b6';
      ctx.fillRect(x + 28 + offsetHashX, drawY + 28 + offsetHashY, 4, 4);
    }
  } else if (biome === 'forest') {
    if (tileHash > 0.72) {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(x + 20 + offsetHashX, drawY + 20 + offsetHashY, 8, 8);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(x + 24 + offsetHashX, drawY + 20 + offsetHashY, 4, 4);
    } else if (tileHash < 0.14) {
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(x + 24 + offsetHashX, drawY + 24 + offsetHashY, 4, 8);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(x + 20 + offsetHashX, drawY + 20 + offsetHashY, 12, 4);
    }
  } else if (biome === 'volcanic') {
    if (tileHash > 0.62) {
      const glow = Math.floor(tick / 12) % 2;
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(x + 20 + offsetHashX * 0.6, drawY + 20 + offsetHashY * 0.6, 36, 10);
      ctx.fillStyle = glow === 0 ? '#f97316' : '#facc15';
      ctx.fillRect(x + 24 + offsetHashX * 0.6, drawY + 22 + offsetHashY * 0.6, 24, 4);
    }
  }
};

export interface RenderFrameParams {
  ctx: CanvasRenderingContext2D;
  viewportW: number;
  viewportH: number;
  tick: number;
  paused: boolean;
  shakeX: number;
  shakeY: number;
  state: AnimState;
  nodes: WorldNode[];
  buildings: EnterableBuilding[];
  tunnels: MountainTunnel[];
  mines: AbandonedMine[];
  animals: Animal[];
  critters: AmbientCritter[];
  particles: Particle[];
  floatingTexts: FloatingText[];
}

export const renderGameFrame = ({
  ctx,
  viewportW,
  viewportH,
  tick,
  paused,
  shakeX,
  shakeY,
  state,
  nodes,
  buildings,
  tunnels,
  mines,
  animals,
  particles,
  floatingTexts,
}: RenderFrameParams) => {
  const curCamX = Math.max(0, Math.min(WORLD_WIDTH - viewportW, state.x - viewportW / 2)) + shakeX;
  const curCamY = Math.max(0, Math.min(WORLD_HEIGHT - viewportH, state.y - viewportH / 2)) + shakeY;

  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, viewportW, viewportH);

  ctx.save();
  ctx.translate(-snap(curCamX), -snap(curCamY));

  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(curCamX, curCamY, viewportW, viewportH);

  const wavePhase = (Math.floor(tick / 18) % 4) * PIXEL_UNIT;
  const startGridX = Math.floor(curCamX / 160) * 160;
  const startGridY = Math.floor(curCamY / 160) * 160;

  for (let gx = startGridX; gx < curCamX + viewportW + 160; gx += 160) {
    for (let gy = startGridY; gy < curCamY + viewportH + 160; gy += 160) {
      ctx.fillStyle = '#172554';
      pRect(ctx, gx + 12, gy + 24, 68, 8);
      ctx.fillStyle = '#1d4ed8';
      pRect(ctx, gx + 16, gy + 20, 64, 12);
      ctx.fillStyle = '#3b82f6';
      pRect(ctx, gx + 24 + wavePhase, gy + 48, 28, 4);
    }
  }

  const startTileX = Math.floor(curCamX / TILE_SIZE) * TILE_SIZE;
  const startTileY = Math.floor(curCamY / TILE_SIZE) * TILE_SIZE;

  for (let y = startTileY; y < curCamY + viewportH + TILE_SIZE * 2; y += TILE_SIZE) {
    for (let x = startTileX; x < curCamX + viewportW + TILE_SIZE; x += TILE_SIZE) {
      const biome = getBiome(x + TILE_SIZE / 2, y + TILE_SIZE / 2);
      drawOrganicGroundTile(ctx, x, y, biome, tick);
    }
  }

  for (const t of tunnels) {
    if (
      t.x < curCamX - 300 ||
      t.x > curCamX + viewportW + 300 ||
      t.y < curCamY - 300 ||
      t.y > curCamY + viewportH + 300
    ) {
      continue;
    }
    const tx = snap(t.x - t.w / 2);
    const ty = snap(t.y - t.h / 2);

    ctx.fillStyle = '#1e293b';
    pRect(ctx, tx, ty, t.w, t.h);
    ctx.fillStyle = '#334155';
    pRect(ctx, tx + 8, ty + 8, t.w - 16, t.h - 16);

    ctx.fillStyle = '#78350f';
    if (t.orientation === 'vertical') {
      pRect(ctx, tx, ty, 12, t.h);
      pRect(ctx, tx + t.w - 12, ty, 12, t.h);
      for (let py = ty + 20; py < ty + t.h - 16; py += 56) {
        pRect(ctx, tx, py, t.w, 10);
        ctx.fillStyle = '#facc15';
        pRect(ctx, tx + 16, py + 2, 6, 6);
        pRect(ctx, tx + t.w - 22, py + 2, 6, 6);
        ctx.fillStyle = '#78350f';
      }
    } else {
      pRect(ctx, tx, ty, t.w, 12);
      pRect(ctx, tx, ty + t.h - 12, t.w, 12);
      for (let px = tx + 20; px < tx + t.w - 16; px += 56) {
        pRect(ctx, px, ty, 10, t.h);
        ctx.fillStyle = '#facc15';
        pRect(ctx, px + 2, ty + 16, 6, 6);
        pRect(ctx, px + 2, ty + t.h - 22, 6, 6);
        ctx.fillStyle = '#78350f';
      }
    }
  }

  const visibleMines: AbandonedMine[] = [];
  for (const m of mines) {
    if (
      m.x < curCamX - 360 ||
      m.x > curCamX + viewportW + 360 ||
      m.y < curCamY - 360 ||
      m.y > curCamY + viewportH + 360
    ) {
      continue;
    }
    visibleMines.push(m);

    const elevOffset = getElevationLevel(m.x, m.y) === 1 ? -CLIFF_HEIGHT : 0;
    const mx = snap(m.x);
    const my = snap(m.y + elevOffset);
    const hw = snap(m.w / 2);
    const hh = snap(m.h / 2);
    const insideMine = isPointInsideMine(state.x, state.y, m);

    ctx.fillStyle = '#0f172a';
    pRect(ctx, mx - hw, my - hh, m.w, m.h);
    ctx.fillStyle = insideMine ? '#263348' : '#1e293b';
    pRect(ctx, mx - hw + 12, my - hh + 12, m.w - 24, m.h - 24);

    ctx.fillStyle = '#78350f';
    for (let ry = my - hh + 24; ry < my + hh - 8; ry += 16) {
      pRect(ctx, mx - 24, ry, 48, 6);
    }
    ctx.fillStyle = '#94a3b8';
    pRect(ctx, mx - 16, my - hh + 20, 4, m.h - 20);
    pRect(ctx, mx + 12, my - hh + 20, 4, m.h - 20);

    ctx.fillStyle = '#334155';
    pRect(ctx, mx - hw, my - hh - 28, m.w, 40);
    pRect(ctx, mx - hw, my - hh, 18, m.h);
    pRect(ctx, mx + hw - 18, my - hh, 18, m.h);

    ctx.fillStyle = '#38bdf8';
    pRect(ctx, mx - hw + 24, my - hh + 24, 16, 16);
    ctx.fillStyle = '#f97316';
    pRect(ctx, mx + hw - 44, my - hh + 32, 16, 16);

    ctx.fillStyle = '#451a03';
    pRect(ctx, mx - 26, my - 52, 52, 32);
    ctx.fillStyle = m.looted ? '#64748b' : '#38bdf8';
    pRect(ctx, mx - 18, my - 48, 36, 12);
    ctx.fillStyle = '#fbbf24';
    pRect(ctx, mx - 22, my - 40, 44, 4);
  }

  const visibleBuildings: EnterableBuilding[] = [];
  for (const b of buildings) {
    if (
      b.x < curCamX - 420 ||
      b.x > curCamX + viewportW + 420 ||
      b.y < curCamY - 420 ||
      b.y > curCamY + viewportH + 420
    ) {
      continue;
    }
    visibleBuildings.push(b);

    const elevOffset = getElevationLevel(b.x, b.y) === 1 ? -CLIFF_HEIGHT : 0;
    const bx = snap(b.x);
    const by = snap(b.y + elevOffset);
    const hw = snap(b.w / 2);
    const hh = snap(b.h / 2);

    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    pRect(ctx, bx - hw + 12, by - hh + 12, b.w, b.h);

    if (b.kind === 'cabin' || b.kind === 'shipwreck' || b.kind === 'manor') {
      ctx.fillStyle = '#78350f';
      pRect(ctx, bx - hw, by - hh, b.w, b.h);
      ctx.fillStyle = '#92400e';
      for (let fy = by - hh + 8; fy < by + hh - 8; fy += 16) {
        pRect(ctx, bx - hw + 8, fy, b.w - 16, 12);
      }
    } else {
      ctx.fillStyle = '#334155';
      pRect(ctx, bx - hw, by - hh, b.w, b.h);
      ctx.fillStyle = '#475569';
      for (let fx = bx - hw + 12; fx < bx + hw - 24; fx += 28) {
        for (let fy = by - hh + 12; fy < by + hh - 24; fy += 28) {
          pRect(ctx, fx, fy, 24, 24);
        }
      }
    }

    if (b.floors > 1) {
      const upperH = snap(b.h * 0.44);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      pRect(ctx, bx - hw + 16, by - hh + upperH, b.w - 32, 12);

      ctx.fillStyle = b.kind === 'watchtower' ? '#64748b' : '#b45309';
      pRect(ctx, bx - hw + 16, by - hh + 12, b.w - 32, upperH - 12);
      ctx.fillStyle = '#facc15';
      pRect(ctx, bx - hw + 16, by - hh + upperH - 4, b.w - 92, 4);

      const stairX = bx + hw - 76;
      for (let st = 0; st < 6; st++) {
        const sy = by - hh + upperH - 8 + st * 10;
        ctx.fillStyle = st % 2 === 0 ? '#d97706' : '#92400e';
        pRect(ctx, stairX, sy, 52, 10);
      }
    }

    ctx.fillStyle = b.kind === 'shrine' ? '#312e81' : '#991b1b';
    pRect(ctx, bx - 48, by + 12, 96, 56);
    ctx.fillStyle = '#facc15';
    pRect(ctx, bx - 44, by + 16, 88, 4);
    pRect(ctx, bx - 44, by + 60, 88, 4);

    const wallCol = b.kind === 'cabin' || b.kind === 'shipwreck' || b.kind === 'manor' ? '#451a03' : '#1e293b';
    const wallTopCol =
      b.kind === 'cabin' || b.kind === 'shipwreck' || b.kind === 'manor' ? '#b45309' : '#64748b';
    ctx.fillStyle = wallCol;
    pRect(ctx, bx - hw, by - hh - 28, b.w, 40);
    pRect(ctx, bx - hw, by - hh, 16, b.h);
    pRect(ctx, bx + hw - 16, by - hh, 16, b.h);
    ctx.fillStyle = wallTopCol;
    pRect(ctx, bx - hw, by - hh - 28, b.w, 8);

    const chestY = b.floors > 1 ? by - hh + 44 : by - 20;
    if (b.kind === 'shrine') {
      const floatY = snap(Math.sin(tick * 0.1) * 4);
      ctx.fillStyle = '#1e293b';
      pRect(ctx, bx - 20, chestY - 16, 40, 24);
      ctx.fillStyle = b.looted ? '#64748b' : '#38bdf8';
      pRect(ctx, bx - 10, chestY - 36 + floatY, 20, 24);
    } else {
      ctx.fillStyle = '#291002';
      pRect(ctx, bx - 22, chestY - 16, 44, 28);
      ctx.fillStyle = b.looted ? '#78350f' : '#b45309';
      pRect(ctx, bx - 18, chestY - 12, 36, 20);
      ctx.fillStyle = '#fbbf24';
      pRect(ctx, bx - 22, chestY - 4, 44, 4);
      pRect(ctx, bx - 6, chestY - 8, 12, 12);
    }
  }

  let activePromptTarget: { x: number; y: number; label: string } | null = null;

  if (state.nearestNodeId !== null) {
    const target = nodes.find((n) => n.id === state.nearestNodeId);
    if (target && target.cooldown === 0) {
      const elevOffset = getElevationLevel(target.x, target.y) === 1 ? -CLIFF_HEIGHT : 0;
      const pulse = snap(Math.sin(tick * 0.15) * 4);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = PIXEL_UNIT;
      ctx.strokeRect(
        snap(target.x - 40 - pulse),
        snap(target.y + elevOffset - 24 - pulse),
        snap(80 + pulse * 2),
        snap(48 + pulse * 2)
      );

      const labelMap: Record<WorldNode['type'], string> = {
        rock: 'MINE STONE [E]',
        tree: 'CHOP WOOD [E]',
        food: 'GATHER FOOD [E]',
        water: 'DRINK WATER [E]',
        chest: 'OPEN CHEST [E]',
      };
      activePromptTarget = {
        x: target.x,
        y: target.y + elevOffset - 46,
        label: labelMap[target.type],
      };
    }
  }

  type Renderable = { y: number; draw: () => void };
  const renderList: Renderable[] = [];

  for (const b of visibleBuildings) {
    const elevOffset = getElevationLevel(b.x, b.y) === 1 ? -CLIFF_HEIGHT : 0;
    const bx = snap(b.x);
    const by = snap(b.y + elevOffset);
    const hw = snap(b.w / 2);
    const hh = snap(b.h / 2);
    const wallCol = b.kind === 'cabin' || b.kind === 'shipwreck' || b.kind === 'manor' ? '#78350f' : '#334155';
    const trimCol = b.kind === 'cabin' || b.kind === 'shipwreck' || b.kind === 'manor' ? '#451a03' : '#1e293b';

    renderList.push({
      y: b.y + hh,
      draw: () => {
        const leftSegW = hw - b.doorHalfW;
        ctx.fillStyle = wallCol;
        pRect(ctx, bx - hw, by + hh - 28, leftSegW, 28);
        ctx.fillStyle = trimCol;
        pRect(ctx, bx - hw, by + hh - 8, leftSegW, 8);
        ctx.fillStyle = wallCol;
        pRect(ctx, bx + b.doorHalfW, by + hh - 28, leftSegW, 28);
        ctx.fillStyle = trimCol;
        pRect(ctx, bx + b.doorHalfW, by + hh - 8, leftSegW, 8);

        ctx.fillStyle = '#fbbf24';
        pRect(ctx, bx - b.doorHalfW - 4, by + hh - 32, 8, 32);
        pRect(ctx, bx + b.doorHalfW - 4, by + hh - 32, 8, 32);
      },
    });
  }

  for (const m of visibleMines) {
    const elevOffset = getElevationLevel(m.x, m.y) === 1 ? -CLIFF_HEIGHT : 0;
    const mx = snap(m.x);
    const my = snap(m.y + elevOffset);
    const hw = snap(m.w / 2);
    const hh = snap(m.h / 2);

    renderList.push({
      y: m.y + hh,
      draw: () => {
        const leftSegW = hw - 44;
        ctx.fillStyle = '#334155';
        pRect(ctx, mx - hw, my + hh - 32, leftSegW, 32);
        pRect(ctx, mx + 44, my + hh - 32, leftSegW, 32);
        ctx.fillStyle = '#78350f';
        pRect(ctx, mx - 48, my + hh - 40, 10, 40);
        pRect(ctx, mx + 38, my + hh - 40, 10, 40);
        pRect(ctx, mx - 52, my + hh - 44, 104, 10);
      },
    });
  }

  for (const n of nodes) {
    if (
      n.x < curCamX - 320 ||
      n.x > curCamX + viewportW + 320 ||
      n.y < curCamY - 320 ||
      n.y > curCamY + viewportH + 320
    ) {
      continue;
    }
    const elevOffset = getElevationLevel(n.x, n.y) === 1 ? -CLIFF_HEIGHT : 0;

    renderList.push({
      y: n.type === 'water' ? n.y - 90 : n.y,
      draw: () => {
        const isDepleted = n.cooldown > 0;
        const sway = snap(Math.sin(tick * 0.05 + n.x * 0.01) * 4);

        ctx.save();
        ctx.translate(snap(n.x), snap(n.y + elevOffset));
        if (n.flip) ctx.scale(-1, 1);

        if (n.type === 'chest') {
          drawCastShadow(ctx, 48, 12, 8, 8);
          ctx.fillStyle = '#291002';
          pRect(ctx, -24, -20, 48, 32);
          ctx.fillStyle = isDepleted ? '#78350f' : '#b45309';
          pRect(ctx, -20, -16, 36, 24);
          ctx.fillStyle = '#d97706';
          pRect(ctx, -20, -16, 36, 8);
          ctx.fillStyle = '#fbbf24';
          pRect(ctx, -24, -8, 48, 4);
          pRect(ctx, -8, -12, 16, 12);
        } else if (n.type === 'water') {
          // אגם גדול וטבעי עם חוף, מים רדודים ועמוקים, קני סוף ואבנים
          const shoreCol = n.variant === 1 ? '#d97706' : n.variant === 2 ? '#14532d' : '#eab308';
          const waterOuter = n.variant === 2 ? '#0f766e' : '#0284c7';
          const waterMid = n.variant === 2 ? '#14b8a6' : '#0ea5e9';
          const waterDeep = n.variant === 2 ? '#115e59' : '#0369a1';

          // גדת חול/אדמה מעוגלת מסביב לאגם
          ctx.fillStyle = shoreCol;
          pRect(ctx, -164, -96, 328, 192);
          pRect(ctx, -192, -64, 384, 128);
          pRect(ctx, -124, -116, 248, 232);

          // קו מים חיצוני (רדוד)
          ctx.fillStyle = waterOuter;
          pRect(ctx, -152, -84, 304, 168);
          pRect(ctx, -180, -52, 360, 104);
          pRect(ctx, -112, -104, 224, 208);

          // מים בינוניים
          ctx.fillStyle = waterMid;
          pRect(ctx, -132, -68, 264, 136);
          pRect(ctx, -160, -38, 320, 76);
          pRect(ctx, -92, -88, 184, 176);

          // מרכז עמוק של האגם
          ctx.fillStyle = waterDeep;
          pRect(ctx, -84, -44, 168, 88);
          pRect(ctx, -56, -58, 112, 116);

          // אדוות וברק על המים
          ctx.fillStyle = '#bae6fd';
          pRect(ctx, -76 + sway, -36, 44, 4);
          pRect(ctx, 24 - sway, 18, 48, 4);
          pRect(ctx, -36 + sway, 48, 36, 4);
          pRect(ctx, 18 + sway, -56, 32, 4);
          ctx.fillStyle = '#e0f2fe';
          pRect(ctx, -64 + sway, -36, 18, 4);
          pRect(ctx, 36 - sway, 18, 18, 4);

          // קני סוף ואבנים קטנות על שפת האגם
          ctx.fillStyle = '#15803d';
          pRect(ctx, -164, -76, 10, 22);
          pRect(ctx, -152, -70, 10, 16);
          pRect(ctx, 148, 60, 10, 22);
          pRect(ctx, 136, 66, 10, 16);
          ctx.fillStyle = '#64748b';
          pRect(ctx, 132, -82, 22, 14);
          pRect(ctx, -144, 72, 20, 14);
        } else if (n.type === 'food') {
          drawCastShadow(ctx, 52, 12, 8, 8);
          ctx.fillStyle = '#052e16';
          pRect(ctx, -28 + sway, -20, 56, 32);
          ctx.fillStyle = '#15803d';
          pRect(ctx, -24 + sway, -24, 48, 28);
          ctx.fillStyle = '#22c55e';
          pRect(ctx, -20 + sway, -24, 32, 16);
          if (!isDepleted) {
            ctx.fillStyle = '#ef4444';
            pRect(ctx, -16 + sway, -16, 8, 8);
            pRect(ctx, 8 + sway, -16, 8, 8);
            pRect(ctx, -4 + sway, -8, 8, 8);
          }
        } else if (n.type === 'rock') {
          drawCastShadow(ctx, 56, 16, 12, 8);
          if (isDepleted) {
            ctx.fillStyle = '#334155';
            pRect(ctx, -20, -4, 40, 16);
          } else if (n.variant === 1) {
            ctx.fillStyle = '#1e293b';
            pRect(ctx, -28, -20, 56, 32);
            ctx.fillStyle = '#0284c7';
            pRect(ctx, -16, -40, 12, 24);
            pRect(ctx, 4, -36, 12, 20);
            ctx.fillStyle = '#7dd3fc';
            pRect(ctx, -16, -40, 4, 16);
          } else if (n.variant === 3) {
            ctx.fillStyle = '#09090b';
            pRect(ctx, -30, -24, 60, 36);
            ctx.fillStyle = '#7c2d12';
            pRect(ctx, -22, -36, 44, 16);
            ctx.fillStyle = '#f97316';
            pRect(ctx, -14, -28, 12, 16);
            pRect(ctx, 6, -24, 10, 12);
          } else {
            ctx.fillStyle = '#334155';
            pRect(ctx, -28, -24, 56, 36);
            ctx.fillStyle = '#64748b';
            pRect(ctx, -24, -28, 44, 28);
            ctx.fillStyle = '#94a3b8';
            pRect(ctx, -20, -28, 28, 12);
          }
        } else if (n.type === 'tree') {
          drawCastShadow(ctx, 64, 16, 14, 8);
          if (isDepleted) {
            ctx.fillStyle = '#451a03';
            pRect(ctx, -12, -12, 24, 20);
            ctx.fillStyle = '#d97706';
            pRect(ctx, -8, -12, 16, 8);
          } else if (n.variant === 3) {
            ctx.fillStyle = '#14532d';
            pRect(ctx, -10, -56, 20, 64);
            ctx.fillStyle = '#16a34a';
            pRect(ctx, -6, -56, 12, 64);
            pRect(ctx, -24, -40, 14, 12);
            pRect(ctx, -24, -52, 8, 16);
            pRect(ctx, 10, -32, 14, 12);
            pRect(ctx, 16, -44, 8, 16);
          } else {
            ctx.fillStyle = '#451a03';
            pRect(ctx, -10, -32, 20, 40);
            ctx.fillStyle = '#78350f';
            pRect(ctx, -6, -32, 10, 40);

            const leafDark = n.variant === 1 ? '#9a3412' : n.variant === 2 ? '#0f172a' : '#14532d';
            const leafMid = n.variant === 1 ? '#ea580c' : n.variant === 2 ? '#1e3a8a' : '#15803d';
            const leafLight = n.variant === 1 ? '#fb923c' : n.variant === 2 ? '#bae6fd' : '#22c55e';

            ctx.fillStyle = leafDark;
            pRect(ctx, -40 + sway, -76, 80, 48);
            ctx.fillStyle = leafMid;
            pRect(ctx, -36 + sway, -84, 72, 48);
            ctx.fillStyle = leafLight;
            pRect(ctx, -28 + sway, -84, 48, 24);
          }
        }
        ctx.restore();
      },
    });
  }

  for (const st of state.placedStructures) {
    const elevOffset = getElevationLevel(st.x, st.y) === 1 ? -CLIFF_HEIGHT : 0;
    renderList.push({
      y: st.y,
      draw: () => {
        const sx = snap(st.x);
        const sy = snap(st.y + elevOffset);
        if (st.type === 'campfire') {
          ctx.fillStyle = '#475569';
          pRect(ctx, sx - 20, sy + 2, 40, 10);
          ctx.fillStyle = '#78350f';
          pRect(ctx, sx - 16, sy - 4, 32, 8);
          if (st.lit) {
            const flicker = snap(Math.sin(tick * 0.4) * 4);
            ctx.fillStyle = '#dc2626';
            pRect(ctx, sx - 12, sy - 20 - flicker, 24, 20 + flicker);
            ctx.fillStyle = '#f97316';
            pRect(ctx, sx - 8, sy - 16 - flicker, 16, 14 + flicker);
            ctx.fillStyle = '#fef08a';
            pRect(ctx, sx - 4, sy - 10, 8, 8);
          }
        } else if (st.type === 'chest') {
          drawCastShadow(ctx, 44, 12, 6, 8);
          ctx.fillStyle = '#451a03';
          pRect(ctx, sx - 20, sy - 16, 40, 26);
          ctx.fillStyle = '#b45309';
          pRect(ctx, sx - 16, sy - 12, 32, 18);
          ctx.fillStyle = '#facc15';
          pRect(ctx, sx - 4, sy - 8, 8, 10);
        } else if (st.type === 'shelter') {
          drawCastShadow(ctx, 96, 20, 10, 10);
          ctx.fillStyle = '#451a03';
          pRect(ctx, sx - 44, sy - 52, 88, 60);
          ctx.fillStyle = '#92400e';
          pRect(ctx, sx - 40, sy - 48, 80, 52);
          ctx.fillStyle = '#15803d';
          pRect(ctx, sx - 48, sy - 64, 96, 20);
          ctx.fillStyle = '#0f172a';
          pRect(ctx, sx - 14, sy - 24, 28, 32);
        } else if (st.type === 'purifier') {
          drawCastShadow(ctx, 48, 12, 6, 8);
          ctx.fillStyle = '#334155';
          pRect(ctx, sx - 20, sy - 28, 40, 36);
          ctx.fillStyle = '#0284c7';
          pRect(ctx, sx - 14, sy - 24, 28, 14);
          ctx.fillStyle = '#7dd3fc';
          pRect(ctx, sx - 10, sy - 22, 20, 6);
        }
      },
    });
  }

  for (const a of animals) {
    if (
      a.x < curCamX - 120 ||
      a.x > curCamX + viewportW + 120 ||
      a.y < curCamY - 120 ||
      a.y > curCamY + viewportH + 120
    ) {
      continue;
    }
    const elevOffset = getElevationLevel(a.x, a.y) === 1 ? -CLIFF_HEIGHT : 0;
    renderList.push({
      y: a.y,
      draw: () => {
        const ax = snap(a.x);
        const ay = snap(a.y + elevOffset);
        const hop = a.vx !== 0 || a.vy !== 0 ? Math.abs(snap(Math.sin(tick * 0.25 + a.id) * 4)) : 0;

        ctx.save();
        ctx.translate(ax, ay - hop);
        if (a.dir === 'left') ctx.scale(-1, 1);

        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        pRect(ctx, -12, 6 + hop, 24, 6);

        if (a.flashTimer > 0) {
          ctx.fillStyle = '#ffffff';
          pRect(ctx, -14, -14, 28, 20);
        } else if (a.kind === 'wolf') {
          ctx.fillStyle = '#334155';
          pRect(ctx, -18, -14, 34, 18);
          ctx.fillStyle = '#64748b';
          pRect(ctx, 8, -22, 16, 16);
          ctx.fillStyle = '#ef4444';
          pRect(ctx, 18, -18, 4, 4);
        } else if (a.kind === 'fox') {
          ctx.fillStyle = '#ea580c';
          pRect(ctx, -14, -12, 28, 16);
          ctx.fillStyle = '#ffffff';
          pRect(ctx, -22, -10, 10, 10);
          pRect(ctx, 10, -14, 8, 8);
        } else if (a.kind === 'crab') {
          ctx.fillStyle = '#dc2626';
          pRect(ctx, -12, -8, 24, 12);
          ctx.fillStyle = '#ef4444';
          pRect(ctx, -16, -12, 6, 8);
          pRect(ctx, 10, -12, 6, 8);
        } else {
          ctx.fillStyle = '#f8fafc';
          pRect(ctx, -10, -12, 20, 16);
          pRect(ctx, 2, -22, 6, 12);
          ctx.fillStyle = '#f472b6';
          pRect(ctx, 8, -10, 4, 4);
        }
        ctx.restore();
      },
    });
  }

  // רינדור דמות שחקן בסגנון Chibi 16-bit RPG עם קווי מתאר כהים (Pixel Outline)
  const playerElevOffset = getElevationLevel(state.x, state.y) === 1 ? -CLIFF_HEIGHT : 0;
  renderList.push({
    y: state.y,
    draw: () => {
      const px = snap(state.x);
      const py = snap(state.y + playerElevOffset);
      const cycle = state.isMoving ? Math.sin(tick * 0.34) : 0;
      const bounce = state.isMoving ? Math.abs(snap(cycle * 3)) : 0;
      const legL = state.isMoving ? snap(cycle * 3) : 0;
      const legR = state.isMoving ? snap(-cycle * 3) : 0;

      ctx.save();
      ctx.translate(px, py - bounce);
      if (state.dir === 'left') ctx.scale(-1, 1);

      const outline = '#18181b';

      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      pRect(ctx, -14, 10 + bounce, 28, 6);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      pRect(ctx, -10, 16 + bounce, 20, 3);

      ctx.fillStyle = outline;
      pRect(ctx, -19, -22, 9, 18);
      ctx.fillStyle = '#78350f';
      pRect(ctx, -17, -20, 6, 14);
      ctx.fillStyle = '#d97706';
      pRect(ctx, -17, -20, 6, 5);
      ctx.fillStyle = '#facc15';
      pRect(ctx, -15, -13, 3, 3);

      ctx.fillStyle = outline;
      pRect(ctx, -9 + legL, 2, 8, 12);
      ctx.fillStyle = '#334155';
      pRect(ctx, -7 + legL, 3, 5, 5);
      ctx.fillStyle = '#78350f';
      pRect(ctx, -7 + legL, 8, 6, 4);

      ctx.fillStyle = outline;
      pRect(ctx, 1 + legR, 2, 8, 12);
      ctx.fillStyle = '#475569';
      pRect(ctx, 3 + legR, 3, 5, 5);
      ctx.fillStyle = '#92400e';
      pRect(ctx, 3 + legR, 8, 6, 4);

      ctx.fillStyle = outline;
      pRect(ctx, -12, -21, 24, 24);

      if (state.tools.hasFurCoat) {
        ctx.fillStyle = '#78350f';
        pRect(ctx, -10, -19, 20, 19);
        ctx.fillStyle = '#92400e';
        pRect(ctx, -8, -19, 16, 18);
        ctx.fillStyle = '#fef3c7';
        pRect(ctx, -11, -20, 22, 6);
        pRect(ctx, -10, -3, 20, 3);
      } else {
        ctx.fillStyle = '#0369a1';
        pRect(ctx, -10, -19, 20, 19);
        ctx.fillStyle = '#0284c7';
        pRect(ctx, -8, -19, 16, 17);
        ctx.fillStyle = '#b91c1c';
        pRect(ctx, -10, -20, 20, 5);
        ctx.fillStyle = '#ef4444';
        pRect(ctx, -8, -20, 16, 4);
        const scarfWave = snap(Math.sin(tick * 0.25) * 2);
        ctx.fillStyle = outline;
        pRect(ctx, -16, -18 + scarfWave, 6, 7);
        ctx.fillStyle = '#ef4444';
        pRect(ctx, -15, -17 + scarfWave, 4, 5);
      }

      ctx.fillStyle = '#451a03';
      pRect(ctx, -10, -4, 20, 4);
      ctx.fillStyle = '#facc15';
      pRect(ctx, 1, -4, 5, 4);

      ctx.fillStyle = outline;
      pRect(ctx, -13, -43, 26, 23);

      ctx.fillStyle = '#fdba74';
      pRect(ctx, -11, -41, 22, 19);
      ctx.fillStyle = '#fed7aa';
      pRect(ctx, -9, -41, 19, 17);

      ctx.fillStyle = '#451a03';
      pRect(ctx, -11, -41, 22, 6);
      pRect(ctx, -11, -36, 6, 12);
      pRect(ctx, -6, -36, 4, 5);
      ctx.fillStyle = '#78350f';
      pRect(ctx, -9, -40, 16, 4);

      ctx.fillStyle = '#0f172a';
      pRect(ctx, 0, -33, 3, 5);
      ctx.fillStyle = '#ffffff';
      pRect(ctx, 1, -33, 2, 2);

      ctx.fillStyle = '#0f172a';
      pRect(ctx, 6, -33, 3, 5);
      ctx.fillStyle = '#ffffff';
      pRect(ctx, 7, -33, 2, 2);

      ctx.fillStyle = '#fb7185';
      pRect(ctx, -2, -27, 3, 2);
      ctx.fillStyle = '#fb7185';
      pRect(ctx, 7, -27, 3, 2);

      ctx.fillStyle = outline;
      pRect(ctx, -16, -45, 32, 5);
      pRect(ctx, -12, -52, 24, 8);
      ctx.fillStyle = '#d97706';
      pRect(ctx, -14, -44, 28, 3);
      ctx.fillStyle = '#f59e0b';
      pRect(ctx, -10, -50, 20, 6);
      ctx.fillStyle = '#fbbf24';
      pRect(ctx, -8, -50, 14, 3);
      ctx.fillStyle = '#78350f';
      pRect(ctx, -10, -46, 20, 2);

      const handX = 8;
      const handY = -12;

      if (state.isAttacking || state.isChopping) {
        if (state.tools.hasSpear) {
          ctx.fillStyle = outline;
          pRect(ctx, handX, -15, 34, 6);
          ctx.fillStyle = '#92400e';
          pRect(ctx, handX + 1, -14, 22, 4);
          ctx.fillStyle = '#38bdf8';
          pRect(ctx, handX + 23, -16, 10, 8);
          ctx.fillStyle = '#e0f2fe';
          pRect(ctx, handX + 25, -14, 6, 4);
        } else {
          ctx.fillStyle = outline;
          pRect(ctx, handX, -15, 18, 6);
          pRect(ctx, handX + 12, -22, 10, 16);
          ctx.fillStyle = '#92400e';
          pRect(ctx, handX + 1, -14, 14, 4);
          ctx.fillStyle = '#cbd5e1';
          pRect(ctx, handX + 14, -20, 6, 12);
        }
      } else if (state.tools.hasTorch) {
        const flicker = snap(Math.sin(tick * 0.45) * 2);
        ctx.fillStyle = outline;
        pRect(ctx, handX + 3, -22, 6, 16);
        ctx.fillStyle = '#92400e';
        pRect(ctx, handX + 4, -20, 4, 13);
        ctx.fillStyle = '#f97316';
        pRect(ctx, handX + 2, -28 - flicker, 8, 8 + flicker);
        ctx.fillStyle = '#fef08a';
        pRect(ctx, handX + 4, -26 - flicker, 4, 5);
      }

      ctx.fillStyle = outline;
      pRect(ctx, handX - 2, handY - 2, 7, 7);
      ctx.fillStyle = '#fed7aa';
      pRect(ctx, handX - 1, handY - 1, 5, 5);

      ctx.restore();
    },
  });

  renderList.sort((a, b) => a.y - b.y);
  for (const item of renderList) {
    item.draw();
  }

  for (const b of visibleBuildings) {
    if (b.roofAlpha <= 0.02) continue;
    const elevOffset = getElevationLevel(b.x, b.y) === 1 ? -CLIFF_HEIGHT : 0;
    const bx = snap(b.x);
    const by = snap(b.y + elevOffset);
    const hw = snap(b.w / 2);
    const hh = snap(b.h / 2);
    const isWood = b.kind === 'cabin' || b.kind === 'shipwreck' || b.kind === 'manor';

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, b.roofAlpha));

    ctx.fillStyle = isWood ? '#92400e' : '#334155';
    pRect(ctx, bx - hw - 8, by - hh - 36, b.w + 16, b.h + 24);

    ctx.fillStyle = isWood ? '#b45309' : '#475569';
    for (let ry = by - hh - 28; ry < by + hh - 20; ry += 20) {
      pRect(ctx, bx - hw - 4, ry, b.w + 8, 12);
    }

    ctx.fillStyle = isWood ? '#f59e0b' : '#94a3b8';
    pRect(ctx, bx - hw - 8, by - 12, b.w + 16, 8);

    ctx.fillStyle = isWood ? '#451a03' : '#0f172a';
    pRect(ctx, bx - hw - 8, by + hh - 16, b.w + 16, 8);

    ctx.restore();
  }

  for (const m of visibleMines) {
    if (m.roofAlpha <= 0.02) continue;
    const elevOffset = getElevationLevel(m.x, m.y) === 1 ? -CLIFF_HEIGHT : 0;
    const mx = snap(m.x);
    const my = snap(m.y + elevOffset);
    const hw = snap(m.w / 2);
    const hh = snap(m.h / 2);

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, m.roofAlpha));

    ctx.fillStyle = '#1e293b';
    pRect(ctx, mx - hw - 6, my - hh - 32, m.w + 12, m.h + 20);
    ctx.fillStyle = '#334155';
    pRect(ctx, mx - hw + 8, my - hh - 20, m.w - 16, m.h - 12);
    ctx.fillStyle = '#475569';
    pRect(ctx, mx - hw + 24, my - hh - 8, m.w - 48, m.h - 36);

    ctx.restore();
  }

  if (state.placingType) {
    const gx = snap(state.mouseWorldX);
    const gy = snap(state.mouseWorldY);
    const valid = canPlaceStructureAt(gx, gy, state.x, state.y, state.placedStructures);
    ctx.strokeStyle = valid ? '#4ade80' : '#ef4444';
    ctx.lineWidth = PIXEL_UNIT;
    ctx.strokeRect(gx - 28, gy - 28, 56, 56);
  }

  const activeParticles: Particle[] = [];
  for (const p of particles) {
    if (!paused) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.25;
      p.life++;
    }
    if (p.life < p.maxLife) {
      activeParticles.push(p);
      ctx.fillStyle = p.color;
      pRect(ctx, p.x, p.y, p.size, p.size);
    }
  }

  const activeTexts: FloatingText[] = [];
  ctx.font = 'bold 13px "Courier New", monospace';
  ctx.textAlign = 'center';
  for (const ft of floatingTexts) {
    if (!paused) {
      ft.y -= 0.7;
      ft.life++;
    }
    if (ft.life < ft.maxLife) {
      activeTexts.push(ft);
      ctx.fillStyle = '#020617';
      ctx.fillText(ft.text, snap(ft.x) + 2, snap(ft.y) + 2);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, snap(ft.x), snap(ft.y));
    }
  }

  if (activePromptTarget) {
    ctx.font = 'bold 12px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172a';
    pRect(ctx, activePromptTarget.x - 68, activePromptTarget.y - 14, 136, 20);
    ctx.fillStyle = '#facc15';
    ctx.fillText(activePromptTarget.label, snap(activePromptTarget.x), snap(activePromptTarget.y));
  }

  if (state.weather === 'rain') {
    ctx.fillStyle = 'rgba(125, 211, 252, 0.45)';
    for (let i = 0; i < 90; i++) {
      const rx = curCamX + ((i * 193 + tick * 7) % viewportW);
      const ry = curCamY + ((i * 97 + tick * 18) % viewportH);
      ctx.fillRect(snap(rx), snap(ry), 4, 14);
    }
  }

  ctx.restore();

  if (state.timeOfDay >= 1.1) {
    const nightAlpha =
      state.timeOfDay >= 2 ? 0.58 : Math.min(0.58, ((state.timeOfDay - 1.1) / 0.9) * 0.58);
    ctx.fillStyle = `rgba(2, 6, 23, ${nightAlpha})`;
    ctx.fillRect(0, 0, viewportW, viewportH);

    if (state.tools.hasTorch) {
      const screenPx = snap(state.x - curCamX);
      const screenPy = snap(state.y + playerElevOffset - curCamY);
      const grad = ctx.createRadialGradient(screenPx, screenPy, 20, screenPx, screenPy, 220);
      grad.addColorStop(0, 'rgba(254, 240, 138, 0.28)');
      grad.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, viewportW, viewportH);
    }
  }

  return { activeParticles, activeTexts, curCamX, curCamY };
};

export interface RenderMinimapParams {
  minimap: HTMLCanvasElement;
  viewportW: number;
  viewportH: number;
  curCamX: number;
  curCamY: number;
  state: AnimState;
  buildings: EnterableBuilding[];
  mines: AbandonedMine[];
}

export const renderMinimap = ({
  minimap,
  state,
  buildings,
  mines,
}: RenderMinimapParams) => {
  const mctx = minimap.getContext('2d');
  if (!mctx) return;

  const mw = minimap.width;
  const mh = minimap.height;
  mctx.imageSmoothingEnabled = false;

  mctx.fillStyle = '#0c4a6e';
  mctx.fillRect(0, 0, mw, mh);

  const stepX = 4;
  const stepY = 4;
  for (let mx = 0; mx < mw; mx += stepX) {
    for (let my = 0; my < mh; my += stepY) {
      const wx = (mx / mw) * WORLD_WIDTH;
      const wy = (my / mh) * WORLD_HEIGHT;
      const biome = getBiome(wx, wy);
      if (biome === 'ocean') continue;
      if (biome === 'shallow') mctx.fillStyle = '#0284c7';
      else if (biome === 'beach') mctx.fillStyle = '#facc15';
      else if (biome === 'tundra') mctx.fillStyle = '#f1f5f9';
      else if (biome === 'volcanic') mctx.fillStyle = '#334155';
      else if (biome === 'desert') mctx.fillStyle = '#f59e0b';
      else if (biome === 'autumn') mctx.fillStyle = '#d97706';
      else if (biome === 'swamp') mctx.fillStyle = '#14532d';
      else mctx.fillStyle = '#22c55e';
      mctx.fillRect(mx, my, stepX, stepY);
    }
  }

  mctx.fillStyle = '#c084fc';
  for (const b of buildings) {
    mctx.fillRect(Math.round((b.x / WORLD_WIDTH) * mw) - 2, Math.round((b.y / WORLD_HEIGHT) * mh) - 2, 4, 4);
  }

  mctx.fillStyle = '#f97316';
  for (const m of mines) {
    mctx.fillRect(Math.round((m.x / WORLD_WIDTH) * mw) - 2, Math.round((m.y / WORLD_HEIGHT) * mh) - 2, 4, 4);
  }

  const px = Math.round((state.x / WORLD_WIDTH) * mw);
  const py = Math.round((state.y / WORLD_HEIGHT) * mh);
  mctx.fillStyle = '#ffffff';
  mctx.fillRect(px - 3, py - 3, 6, 6);
  mctx.fillStyle = '#ef4444';
  mctx.fillRect(px - 2, py - 2, 4, 4);
};