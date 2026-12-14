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
  getBlendedGroundBiome,
  getElevationLevel,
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
    const r = 38;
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
    const hasRoundedCorner =
      (northLevel < 2 && westLevel < 2) ||
      (northLevel < 2 && eastLevel < 2) ||
      (southLevel < 2 && westLevel < 2) ||
      (southLevel < 2 && eastLevel < 2);

    if (hasRoundedCorner) {
      const underY = y - CLIFF_HEIGHT;
      for (let sx = 0; sx < TILE_SIZE; sx += SUB_TILE) {
        for (let sy = 0; sy < TILE_SIZE; sy += SUB_TILE) {
          if (!isMountainSubTile(sx, sy)) {
            const h = hash2D(x + sx, y + sy);
            ctx.fillStyle = h > 0.5 ? pal.base : pal.alt1;
            ctx.fillRect(x + sx, underY + sy, SUB_TILE, SUB_TILE);
          }
        }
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

  const hasAdjacentRamp =
    isRampTile(x + 80, y - 80) ||
    isRampTile(x + 80, y + TILE_SIZE + 80) ||
    isRampTile(x - 80, y + 80) ||
    isRampTile(x + TILE_SIZE + 80, y + 80);

  const isPlateauSubTile = (sx: number, sy: number): boolean => {
    if (level !== 1 || hasAdjacentRamp) return true;
    const cx = sx + SUB_TILE / 2;
    const cy = sy + SUB_TILE / 2;
    const r = 38;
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
    const hasPlateauCorner =
      !hasAdjacentRamp &&
      ((northLevel === 0 && westLevel === 0) ||
        (northLevel === 0 && eastLevel === 0) ||
        (southLevel === 0 && westLevel === 0) ||
        (southLevel === 0 && eastLevel === 0));

    if (hasPlateauCorner) {
      for (let sx = 0; sx < TILE_SIZE; sx += SUB_TILE) {
        for (let sy = 0; sy < TILE_SIZE; sy += SUB_TILE) {
          if (!isPlateauSubTile(sx, sy)) {
            const h = hash2D(x + sx, y + sy);
            ctx.fillStyle = h > 0.5 ? pal.base : pal.alt1;
            ctx.fillRect(x + sx, y + sy, SUB_TILE, SUB_TILE);
          }
        }
      }
    }

    if (southLevel === 0 && !isRampTile(x + 80, y + TILE_SIZE + 80)) {
      for (let sx = 0; sx < TILE_SIZE; sx += SUB_TILE) {
        if (!isPlateauSubTile(sx, TILE_SIZE - SUB_TILE)) continue;
        const wx = x + sx;
        const colH = hash2D(wx, y + 37);

        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.fillRect(wx, y + TILE_SIZE, SUB_TILE, 16);

        ctx.fillStyle = pal.cliff;
        ctx.fillRect(wx, y + TILE_SIZE - CLIFF_HEIGHT, SUB_TILE, CLIFF_HEIGHT);
        ctx.fillStyle = pal.cliffDark;
        ctx.fillRect(wx, y + TILE_SIZE - 12, SUB_TILE, 12);

        if (colH > 0.45) {
          ctx.fillRect(wx + 4, y + TILE_SIZE - CLIFF_HEIGHT + 4, 8, CLIFF_HEIGHT - 12);
        }
        ctx.fillStyle = '#09090b';
        ctx.fillRect(wx, y + TILE_SIZE - 4, SUB_TILE, 4);
      }
    }
  }

  for (let sx = 0; sx < TILE_SIZE; sx += SUB_TILE) {
    for (let sy = 0; sy < TILE_SIZE; sy += SUB_TILE) {
      if (level === 1 && !isPlateauSubTile(sx, sy)) continue;

      const wx = x + sx;
      const wy = y + sy;

      const localBiome = getBlendedGroundBiome(wx, wy, biome);
      const localPal =
        localBiome === 'ocean' || localBiome === 'shallow' ? pal : BIOME_PALETTES[localBiome];

      const h = hash2D(wx, wy);
      const h2 = hash2D(wx + 419, wy + 881);
      const h3 = hash2D(wx + 1237, wy + 2903);
      const wave = Math.sin(wx * 0.008 + wy * 0.006) * 0.25;
      const val = h + wave;

      let mainColor = localPal.base;
      let ditherColor1 = localPal.alt1;
      let ditherColor2 = localPal.alt2;

      if (val > 0.72) {
        mainColor = localPal.alt1;
        ditherColor1 = localPal.base;
        ditherColor2 = localPal.accent;
      } else if (val < 0.28) {
        mainColor = localPal.alt2;
        ditherColor1 = localPal.base;
        ditherColor2 = localPal.alt1;
      }

      ctx.fillStyle = mainColor;
      ctx.fillRect(wx, drawY + sy, SUB_TILE, SUB_TILE);

      ctx.fillStyle = ditherColor1;
      const px1 = Math.floor(h * 3) * 4;
      const py1 = Math.floor(h2 * 3) * 4;
      ctx.fillRect(wx + px1, drawY + sy + py1, 8, 8);

      if (h2 > 0.32) {
        ctx.fillStyle = ditherColor2;
        const px2 = Math.floor(h3 * 4) * 4;
        const py2 = Math.floor(h * 4) * 4;
        ctx.fillRect(wx + px2, drawY + sy + py2, 4, 4);
      }

      if (h3 > 0.48) {
        ctx.fillStyle = h > 0.5 ? localPal.accent : ditherColor1;
        const px3 = Math.floor(h2 * 4) * 4;
        const py3 = Math.floor(h3 * 4) * 4;
        ctx.fillRect(wx + px3, drawY + sy + py3, 4, 4);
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

      const topBiome = getBlendedGroundBiome(wx, wy - SUB_TILE, biome);
      if (topBiome !== localBiome && topBiome !== 'ocean' && topBiome !== 'shallow') {
        const topPal = BIOME_PALETTES[topBiome];
        ctx.fillStyle = h > 0.5 ? topPal.base : topPal.alt1;
        ctx.fillRect(wx + (h > 0.5 ? 4 : 12), drawY + sy, 8, 8);
        if (h > 0.35) ctx.fillRect(wx + 12, drawY + sy + 8, 4, 4);
      }

      const leftBiome = getBlendedGroundBiome(wx - SUB_TILE, wy, biome);
      if (leftBiome !== localBiome && leftBiome !== 'ocean' && leftBiome !== 'shallow') {
        const leftPal = BIOME_PALETTES[leftBiome];
        ctx.fillStyle = h > 0.5 ? leftPal.base : leftPal.alt1;
        ctx.fillRect(wx, drawY + sy + (h > 0.5 ? 4 : 12), 8, 8);
        if (h > 0.35) ctx.fillRect(wx + 8, drawY + sy + 12, 4, 4);
      }
    }
  }

  if (level === 0 && !isRampTile(x + 80, y + 80)) {
    if (northLevel >= 1) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(x, y, TILE_SIZE, 20);
    }
    if (westLevel >= 1) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.fillRect(x, y, 16, TILE_SIZE);
    }
  }

  if (isRampTile(x + 80, y + 80)) {
    const isHorizontal = (eastLevel === 1 || westLevel === 1) && northLevel === 0 && southLevel === 0;
    const stepsCount = 6;

    if (!isHorizontal) {
      const goingUpNorth = northLevel === 1;

      ctx.fillStyle = pal.cliff;
      ctx.fillRect(x, y - CLIFF_HEIGHT, TILE_SIZE, CLIFF_HEIGHT + 8);
      ctx.fillStyle = pal.base;
      ctx.fillRect(x + 12, y - CLIFF_HEIGHT, TILE_SIZE - 24, CLIFF_HEIGHT + 8);

      for (let i = 0; i < stepsCount; i++) {
        const progress = goingUpNorth ? i / stepsCount : (stepsCount - 1 - i) / stepsCount;
        const lift = snap(progress * CLIFF_HEIGHT);
        const sy = y + snap(i * (TILE_SIZE / stepsCount)) - lift;
        const sh = snap(TILE_SIZE / stepsCount) + 8;

        const sideIndent = 16 + ((i * 4) % 8);
        const rw = TILE_SIZE - sideIndent * 2;
        const rx = x + sideIndent;

        ctx.fillStyle = pal.cliff;
        ctx.fillRect(rx, sy + sh - 4, rw, lift + 8);
        ctx.fillStyle = pal.stepMid;
        ctx.fillRect(rx, sy, rw, sh);
        ctx.fillStyle = pal.stepLight;
        ctx.fillRect(rx + 4, sy, rw - 8, 4);
        ctx.fillStyle = pal.stepShadow;
        ctx.fillRect(rx + 4, sy + sh - 4, rw - 8, 4);
      }
    } else {
      const goingUpWest = westLevel === 1;
      for (let i = 0; i < stepsCount; i++) {
        const progress = goingUpWest ? (stepsCount - 1 - i) / stepsCount : i / stepsCount;
        const lift = snap(progress * CLIFF_HEIGHT);
        const sx = x + snap(i * (TILE_SIZE / stepsCount));
        const sw = snap(TILE_SIZE / stepsCount) + 4;

        const topIndent = 16 + ((i * 4) % 8);
        const rh = TILE_SIZE - topIndent * 2;
        const ry = y + topIndent - lift;

        ctx.fillStyle = pal.cliff;
        ctx.fillRect(sx, ry + rh, sw, lift + 4);
        ctx.fillStyle = pal.stepMid;
        ctx.fillRect(sx, ry, sw, rh);
        ctx.fillStyle = pal.stepLight;
        ctx.fillRect(sx, ry + 4, 4, rh - 8);
        ctx.fillStyle = pal.stepShadow;
        ctx.fillRect(sx + sw - 4, ry + 4, 4, rh - 8);
      }
    }
    return;
  }

  const tileHash = hash2D(x, y);
  if (biome === 'beach') {
    ctx.fillStyle = '#ca8a04';
    ctx.fillRect(x + 24, drawY + 40, 36, 4);
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(x + 24, drawY + 36, 36, 4);
    if (tileHash > 0.45) {
      ctx.fillStyle = '#fffbeb';
      ctx.fillRect(x + 56, drawY + 72, 12, 8);
      ctx.fillStyle = '#f472b6';
      ctx.fillRect(x + 60, drawY + 76, 4, 4);
    }
  } else if (biome === 'forest') {
    ctx.fillStyle = '#14532d';
    ctx.fillRect(x + 28, drawY + 40, 4, 12);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(x + 24, drawY + 36, 4, 8);
    if (tileHash > 0.35) {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(x + 48, drawY + 60, 8, 8);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(x + 52, drawY + 60, 4, 4);
    }
    if (tileHash > 0.72) {
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(x + 112, drawY + 116, 4, 8);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(x + 108, drawY + 112, 12, 4);
    }
  } else if (biome === 'volcanic') {
    if (tileHash > 0.55) {
      const glow = Math.floor(tick / 12) % 2;
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(x + 52, drawY + 72, 44, 12);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(x + 56, drawY + 76, 36, 8);
      ctx.fillStyle = glow === 0 ? '#f97316' : '#facc15';
      ctx.fillRect(x + 60, drawY + 76, 24, 4);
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
      n.x < curCamX - 180 ||
      n.x > curCamX + viewportW + 180 ||
      n.y < curCamY - 180 ||
      n.y > curCamY + viewportH + 180
    ) {
      continue;
    }
    const elevOffset = getElevationLevel(n.x, n.y) === 1 ? -CLIFF_HEIGHT : 0;

    renderList.push({
      y: n.y,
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
          const borderCol = n.variant === 1 ? '#b45309' : n.variant === 2 ? '#052e16' : '#78350f';
          const waterDeep = n.variant === 2 ? '#0f766e' : '#0284c7';
          const waterLight = n.variant === 2 ? '#2dd4bf' : '#38bdf8';

          ctx.fillStyle = borderCol;
          pRect(ctx, -48, -28, 96, 56);
          pRect(ctx, -36, -36, 72, 72);
          ctx.fillStyle = '#0c4a6e';
          pRect(ctx, -40, -20, 80, 40);
          ctx.fillStyle = waterDeep;
          pRect(ctx, -40, -16, 80, 36);
          ctx.fillStyle = waterLight;
          pRect(ctx, -28, -12, 56, 24);
          ctx.fillStyle = '#e0f2fe';
          pRect(ctx, -16 + sway, -8, 20, 4);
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

  const playerElevOffset = getElevationLevel(state.x, state.y) === 1 ? -CLIFF_HEIGHT : 0;
  renderList.push({
    y: state.y,
    draw: () => {
      const px = snap(state.x);
      const py = snap(state.y + playerElevOffset);
      const walkBob = state.isMoving ? Math.abs(snap(Math.sin(tick * 0.28) * 4)) : 0;

      ctx.save();
      ctx.translate(px, py - walkBob);
      if (state.dir === 'left') ctx.scale(-1, 1);

      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      pRect(ctx, -14, 10 + walkBob, 28, 8);

      ctx.fillStyle = '#1e3a8a';
      pRect(ctx, -10, 2, 8, 10);
      pRect(ctx, 2, 2, 8, 10);

      ctx.fillStyle = state.tools.hasFurCoat ? '#78350f' : '#dc2626';
      pRect(ctx, -12, -20, 24, 24);
      if (state.tools.hasFurCoat) {
        ctx.fillStyle = '#fef3c7';
        pRect(ctx, -12, -20, 24, 6);
      }

      ctx.fillStyle = '#fed7aa';
      pRect(ctx, -10, -36, 20, 16);
      ctx.fillStyle = '#0f172a';
      pRect(ctx, 4, -30, 4, 4);

      ctx.fillStyle = '#eab308';
      pRect(ctx, -14, -40, 28, 4);
      ctx.fillStyle = '#ca8a04';
      pRect(ctx, -10, -48, 20, 8);

      if (state.isAttacking || state.isChopping) {
        ctx.fillStyle = state.tools.hasSpear ? '#38bdf8' : '#cbd5e1';
        pRect(ctx, 12, -16, state.tools.hasSpear ? 28 : 16, 6);
      } else if (state.tools.hasTorch) {
        ctx.fillStyle = '#78350f';
        pRect(ctx, 12, -22, 4, 16);
        ctx.fillStyle = '#f97316';
        pRect(ctx, 10, -28, 8, 8);
      }

      ctx.restore();
    },
  });

  renderList.sort((a, b) => a.y - b.y);
  for (const item of renderList) {
    item.draw();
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