import React, { useEffect, useRef, useState } from 'react';
import {
  DifficultyLevel,
  GameSettings,
  PIXEL_CLIP_LG,
  PIXEL_CLIP_SM,
  SkyTimePreset,
  hash2D,
  snap,
} from './types';
import { playRetroSound } from './audio';

interface StartScreenProps {
  settings: GameSettings;
  onUpdateSettings?: React.Dispatch<React.SetStateAction<GameSettings>>;
  onChangeSettings?: React.Dispatch<React.SetStateAction<GameSettings>>;
  onPlay?: () => void;
  onStart?: () => void;
}

interface Cloud {
  x: number;
  yRatio: number;
  speed: number;
  scale: number;
  layer: number;
}

interface Seagull {
  x: number;
  yRatio: number;
  speed: number;
  phase: number;
  scale: number;
}

interface Crab {
  xRatio: number;
  yRatio: number;
  vx: number;
  dir: 1 | -1;
  phase: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

interface FallingCoconut {
  x: number;
  y: number;
  targetY: number;
  vy: number;
  bounces: number;
  life: number;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const lerpHex = (hexA: string, hexB: string, t: number): string => {
  const clamped = Math.max(0, Math.min(1, t));
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const rA = (a >> 16) & 255;
  const gA = (a >> 8) & 255;
  const bA = a & 255;
  const rB = (b >> 16) & 255;
  const gB = (b >> 8) & 255;
  const bB = b & 255;
  const r = Math.round(lerp(rA, rB, clamped));
  const g = Math.round(lerp(gA, gB, clamped));
  const bl = Math.round(lerp(bA, bB, clamped));
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
};

const PALETTES: Record<
  SkyTimePreset,
  {
    sky: string[];
    sunCore: string;
    sunMid: string;
    sunGlow: string;
    cloudMain: string;
    cloudShadow: string;
    horizonIsland: string;
    horizonHighlight: string;
    oceanDeep: string;
    oceanMid: string;
    oceanShallow: string;
    waveHighlight: string;
    sandBase: string;
    sandWet: string;
    sandDetail: string;
  }
> = {
  day: {
    sky: ['#0284c7', '#0ea5e9', '#38bdf8', '#7dd3fc', '#bae6fd'],
    sunCore: '#fef9c3',
    sunMid: '#fde047',
    sunGlow: '#fef08a',
    cloudMain: '#ffffff',
    cloudShadow: '#bae6fd',
    horizonIsland: '#0369a1',
    horizonHighlight: '#38bdf8',
    oceanDeep: '#1e3a8a',
    oceanMid: '#1d4ed8',
    oceanShallow: '#0284c7',
    waveHighlight: '#7dd3fc',
    sandBase: '#fde047',
    sandWet: '#ca8a04',
    sandDetail: '#facc15',
  },
  sunset: {
    sky: ['#311042', '#701a75', '#be185d', '#ea580c', '#fdba74'],
    sunCore: '#fef08a',
    sunMid: '#fb923c',
    sunGlow: '#f43f5e',
    cloudMain: '#fed7aa',
    cloudShadow: '#f472b6',
    horizonIsland: '#4c1d95',
    horizonHighlight: '#fb7185',
    oceanDeep: '#1e1b4b',
    oceanMid: '#4c1d95',
    oceanShallow: '#9d174d',
    waveHighlight: '#fda4af',
    sandBase: '#f59e0b',
    sandWet: '#9a3412',
    sandDetail: '#d97706',
  },
  night: {
    sky: ['#020617', '#090d24', '#0f172a', '#1e1b4b', '#1e293b'],
    sunCore: '#f8fafc',
    sunMid: '#e2e8f0',
    sunGlow: '#94a3b8',
    cloudMain: '#334155',
    cloudShadow: '#1e293b',
    horizonIsland: '#090d16',
    horizonHighlight: '#334155',
    oceanDeep: '#020617',
    oceanMid: '#0f172a',
    oceanShallow: '#1e293b',
    waveHighlight: '#475569',
    sandBase: '#94a3b8',
    sandWet: '#475569',
    sandDetail: '#64748b',
  },
};

export const StartScreen: React.FC<StartScreenProps> = ({
  settings,
  onUpdateSettings,
  onChangeSettings,
  onPlay,
  onStart,
}) => {
  const updateSettings = onUpdateSettings ?? onChangeSettings ?? (() => {});
  const startGame = onPlay ?? onStart ?? (() => {});

  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const settingsRef = useRef<GameSettings>(settings);
  settingsRef.current = settings;

  const targetMouseRef = useRef({ normX: 0, normY: 0 });
  const smoothMouseRef = useRef({ normX: 0, normY: 0 });

  const cloudsRef = useRef<Cloud[]>([
    { x: 120, yRatio: 0.14, speed: 18, scale: 1.35, layer: 1 },
    { x: 520, yRatio: 0.25, speed: 12, scale: 1.0, layer: 0.6 },
    { x: 940, yRatio: 0.11, speed: 22, scale: 1.5, layer: 1.2 },
    { x: 1350, yRatio: 0.29, speed: 14, scale: 0.85, layer: 0.5 },
    { x: 1700, yRatio: 0.18, speed: 16, scale: 1.15, layer: 0.9 },
  ]);

  const seagullsRef = useRef<Seagull[]>([
    { x: 260, yRatio: 0.22, speed: 46, phase: 0, scale: 1 },
    { x: 305, yRatio: 0.25, speed: 44, phase: 1.4, scale: 0.85 },
    { x: 880, yRatio: 0.17, speed: 38, phase: 2.7, scale: 0.9 },
  ]);

  const crabsRef = useRef<Crab[]>([
    { xRatio: 0.44, yRatio: 0.84, vx: 22, dir: 1, phase: 0 },
    { xRatio: 0.58, yRatio: 0.91, vx: -18, dir: -1, phase: 2.1 },
  ]);

  const sparksRef = useRef<Spark[]>([]);
  const coconutsRef = useRef<FallingCoconut[]>([]);
  const shootingStarsRef = useRef<ShootingStar[]>([]);
  const treeShakeRef = useRef<[number, number, number]>([0, 0, 0]);
  const characterStateRef = useRef({ jumpTimer: 0, emote: '' });
  const shipXRef = useRef(0.42);

  const hitboxesRef = useRef<{
    sun: { x: number; y: number; r: number };
    campfire: { x: number; y: number; r: number };
    character: { x: number; y: number; r: number };
    palms: { x: number; y: number; r: number; idx: number }[];
  }>({
    sun: { x: 0, y: 0, r: 60 },
    campfire: { x: 0, y: 0, r: 55 },
    character: { x: 0, y: 0, r: 45 },
    palms: [],
  });

  const cycleTimeMode = () => {
    const order: SkyTimePreset[] = ['day', 'sunset', 'night'];
    const cur = settingsRef.current.startingTime;
    const next = order[(order.indexOf(cur) + 1) % order.length];
    updateSettings((prev) => ({ ...prev, startingTime: next }));
    playRetroSound('pickup', settingsRef.current.sfxMuted);
  };

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showGuide) setShowGuide(false);
        if (showSettings) setShowSettings(false);
        return;
      }
      if ((e.key === 'Enter' || e.key === ' ') && !showGuide && !showSettings) {
        e.preventDefault();
        playRetroSound('pickup', settingsRef.current.sfxMuted);
        startGame();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [startGame, showGuide, showSettings]);

  useEffect(() => {
    const canvas = bgCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let lastTime = performance.now();
    let elapsed = 0;

    const curPalette = {
      sky: [...PALETTES.day.sky],
      sunCore: PALETTES.day.sunCore,
      sunMid: PALETTES.day.sunMid,
      sunGlow: PALETTES.day.sunGlow,
      cloudMain: PALETTES.day.cloudMain,
      cloudShadow: PALETTES.day.cloudShadow,
      horizonIsland: PALETTES.day.horizonIsland,
      horizonHighlight: PALETTES.day.horizonHighlight,
      oceanDeep: PALETTES.day.oceanDeep,
      oceanMid: PALETTES.day.oceanMid,
      oceanShallow: PALETTES.day.oceanShallow,
      waveHighlight: PALETTES.day.waveHighlight,
      sandBase: PALETTES.day.sandBase,
      sandWet: PALETTES.day.sandWet,
      sandDetail: PALETTES.day.sandDetail,
    };

    const renderScene = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      const w = (canvas.width = window.innerWidth);
      const h = (canvas.height = window.innerHeight);
      ctx.imageSmoothingEnabled = false;

      smoothMouseRef.current.normX = lerp(smoothMouseRef.current.normX, targetMouseRef.current.normX, dt * 5);
      smoothMouseRef.current.normY = lerp(smoothMouseRef.current.normY, targetMouseRef.current.normY, dt * 5);
      const mx = smoothMouseRef.current.normX;
      const my = smoothMouseRef.current.normY;

      const mode = settingsRef.current.startingTime;
      const targetPal = PALETTES[mode];
      const colorSpeed = dt * 3.2;
      curPalette.sky = curPalette.sky.map((c, i) => lerpHex(c, targetPal.sky[i], colorSpeed));
      curPalette.sunCore = lerpHex(curPalette.sunCore, targetPal.sunCore, colorSpeed);
      curPalette.sunMid = lerpHex(curPalette.sunMid, targetPal.sunMid, colorSpeed);
      curPalette.sunGlow = lerpHex(curPalette.sunGlow, targetPal.sunGlow, colorSpeed);
      curPalette.cloudMain = lerpHex(curPalette.cloudMain, targetPal.cloudMain, colorSpeed);
      curPalette.cloudShadow = lerpHex(curPalette.cloudShadow, targetPal.cloudShadow, colorSpeed);
      curPalette.horizonIsland = lerpHex(curPalette.horizonIsland, targetPal.horizonIsland, colorSpeed);
      curPalette.horizonHighlight = lerpHex(curPalette.horizonHighlight, targetPal.horizonHighlight, colorSpeed);
      curPalette.oceanDeep = lerpHex(curPalette.oceanDeep, targetPal.oceanDeep, colorSpeed);
      curPalette.oceanMid = lerpHex(curPalette.oceanMid, targetPal.oceanMid, colorSpeed);
      curPalette.oceanShallow = lerpHex(curPalette.oceanShallow, targetPal.oceanShallow, colorSpeed);
      curPalette.waveHighlight = lerpHex(curPalette.waveHighlight, targetPal.waveHighlight, colorSpeed);
      curPalette.sandBase = lerpHex(curPalette.sandBase, targetPal.sandBase, colorSpeed);
      curPalette.sandWet = lerpHex(curPalette.sandWet, targetPal.sandWet, colorSpeed);
      curPalette.sandDetail = lerpHex(curPalette.sandDetail, targetPal.sandDetail, colorSpeed);

      const horizonY = Math.round(h * 0.44 + my * 10);
      const shoreY = Math.round(h * 0.68 + my * 16);

      const bandH = Math.ceil(horizonY / curPalette.sky.length) + 2;
      curPalette.sky.forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.fillRect(0, i * bandH, w, bandH + 2);
      });

      const starAlpha = mode === 'night' ? 0.9 : mode === 'sunset' ? 0.25 : 0;
      if (starAlpha > 0.02) {
        for (let s = 0; s < 55; s++) {
          const sx = Math.floor(hash2D(s * 17, 31) * w);
          const sy = Math.floor(hash2D(s * 53, 97) * (horizonY - 24));
          const twinkle = 0.4 + 0.6 * Math.sin(elapsed * 3.5 + s * 1.9);
          ctx.fillStyle = `rgba(255, 255, 255, ${starAlpha * twinkle})`;
          ctx.fillRect(snap(sx - mx * 6), snap(sy - my * 4), s % 4 === 0 ? 6 : 4, s % 4 === 0 ? 6 : 4);
        }

        if (mode === 'night' && Math.random() < dt * 0.45) {
          shootingStarsRef.current.push({
            x: Math.random() * w * 0.8 + w * 0.1,
            y: Math.random() * horizonY * 0.4,
            vx: -380 - Math.random() * 180,
            vy: 160 + Math.random() * 90,
            life: 0,
            maxLife: 0.7,
          });
        }
      }

      for (let i = shootingStarsRef.current.length - 1; i >= 0; i--) {
        const st = shootingStarsRef.current[i];
        st.x += st.vx * dt;
        st.y += st.vy * dt;
        st.life += dt;
        if (st.life >= st.maxLife) {
          shootingStarsRef.current.splice(i, 1);
          continue;
        }
        const alpha = 1 - st.life / st.maxLife;
        ctx.fillStyle = `rgba(254, 249, 195, ${alpha})`;
        ctx.fillRect(st.x, st.y, 12, 4);
        ctx.fillStyle = `rgba(125, 211, 252, ${alpha * 0.6})`;
        ctx.fillRect(st.x + 12, st.y - 4, 16, 4);
      }

      const sunTargetY = mode === 'sunset' ? horizonY - 28 : Math.round(horizonY * 0.34);
      const sunX = Math.round(w * 0.56 - mx * 14);
      const sunY = Math.round(sunTargetY - my * 8);
      hitboxesRef.current.sun = { x: sunX, y: sunY, r: 64 };

      const pulse = Math.sin(elapsed * 2.4) * 5;
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = curPalette.sunGlow;
      ctx.fillRect(sunX - 66 - pulse, sunY - 66 - pulse, 132 + pulse * 2, 132 + pulse * 2);
      ctx.globalAlpha = 0.42;
      ctx.fillRect(sunX - 52 - pulse * 0.5, sunY - 52 - pulse * 0.5, 104 + pulse, 104 + pulse);
      ctx.restore();

      ctx.fillStyle = curPalette.sunMid;
      ctx.fillRect(sunX - 42, sunY - 42, 84, 84);
      ctx.fillStyle = curPalette.sunCore;
      ctx.fillRect(sunX - 30, sunY - 30, 60, 60);

      if (mode === 'night') {
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(sunX - 16, sunY - 12, 12, 12);
        ctx.fillRect(sunX + 8, sunY + 6, 16, 12);
      }

      for (const c of cloudsRef.current) {
        c.x += c.speed * dt;
        if (c.x > w + 220) c.x = -220;
        const cx = c.x - mx * 24 * c.layer;
        const cy = horizonY * c.yRatio - my * 10 * c.layer;
        const s = c.scale;

        ctx.fillStyle = curPalette.cloudShadow;
        ctx.fillRect(cx, cy + 14 * s, 104 * s, 14 * s);
        ctx.fillStyle = curPalette.cloudMain;
        ctx.fillRect(cx + 8 * s, cy, 88 * s, 20 * s);
        ctx.fillRect(cx + 24 * s, cy - 12 * s, 52 * s, 14 * s);
        ctx.fillRect(cx + 38 * s, cy - 20 * s, 26 * s, 10 * s);
      }

      const islX = Math.round(w * 0.34 - mx * 12);
      const islY = horizonY;
      ctx.fillStyle = curPalette.horizonIsland;
      ctx.fillRect(islX - 130, islY - 16, 260, 18);
      ctx.fillRect(islX - 95, islY - 36, 180, 22);
      ctx.fillRect(islX - 60, islY - 62, 100, 28);
      ctx.fillRect(islX - 36, islY - 82, 48, 22);
      ctx.fillStyle = curPalette.horizonHighlight;
      ctx.fillRect(islX - 36, islY - 82, 16, 18);
      ctx.fillRect(islX - 60, islY - 62, 16, 24);

      const smokeShift = Math.sin(elapsed * 1.8) * 8;
      ctx.fillStyle = 'rgba(203, 213, 225, 0.35)';
      ctx.fillRect(islX - 22 + smokeShift, islY - 96, 16, 10);
      ctx.fillRect(islX - 14 + smokeShift * 1.5, islY - 110, 22, 10);

      const lhX = islX + 95;
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(lhX, islY - 34, 8, 20);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(lhX, islY - 26, 8, 6);
      if (Math.sin(elapsed * 4) > 0.2) {
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(lhX - 2, islY - 38, 12, 6);
      }

      shipXRef.current += 0.008 * dt;
      if (shipXRef.current > 1.12) shipXRef.current = -0.12;
      const boatX = shipXRef.current * w - mx * 16;
      const boatBob = Math.sin(elapsed * 2.8) * 2.5;
      const boatY = horizonY + 8 + boatBob;
      ctx.fillStyle = '#451a03';
      ctx.fillRect(boatX - 22, boatY - 6, 44, 8);
      ctx.fillRect(boatX - 16, boatY + 2, 32, 4);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(boatX - 2, boatY - 32, 4, 26);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(boatX + 2, boatY - 30, 16, 18);
      ctx.fillRect(boatX - 14, boatY - 26, 12, 14);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(boatX - 2, boatY - 36, 8, 4);

      for (const g of seagullsRef.current) {
        g.x += g.speed * dt;
        if (g.x > w + 80) g.x = -80;
        const gx = g.x - mx * 28;
        const gy = horizonY * g.yRatio + Math.sin(elapsed * 2.5 + g.phase) * 6;
        const wingY = Math.sin(elapsed * 9 + g.phase) * 5 * g.scale;
        ctx.fillStyle = mode === 'night' ? '#94a3b8' : '#ffffff';
        ctx.fillRect(gx, gy, 6 * g.scale, 3 * g.scale);
        ctx.fillRect(gx - 6 * g.scale, gy - 2 * g.scale + wingY, 6 * g.scale, 3 * g.scale);
        ctx.fillRect(gx + 6 * g.scale, gy - 2 * g.scale + wingY, 6 * g.scale, 3 * g.scale);
      }

      const oceanH = shoreY - horizonY;
      ctx.fillStyle = curPalette.oceanDeep;
      ctx.fillRect(0, horizonY, w, oceanH);
      ctx.fillStyle = curPalette.oceanMid;
      ctx.fillRect(0, horizonY + Math.round(oceanH * 0.34), w, oceanH);
      ctx.fillStyle = curPalette.oceanShallow;
      ctx.fillRect(0, horizonY + Math.round(oceanH * 0.66), w, oceanH);

      for (let ry = horizonY + 10; ry < shoreY - 14; ry += 14) {
        const progress = (ry - horizonY) / oceanH;
        const shimmerW = 24 + progress * 56 + Math.sin(elapsed * 4 + ry * 0.1) * 14;
        const shimmerX = sunX - shimmerW / 2 + Math.sin(elapsed * 2.2 + ry * 0.08) * 12;
        ctx.fillStyle = curPalette.sunGlow;
        ctx.globalAlpha = 0.28 * (1 - progress * 0.4);
        ctx.fillRect(shimmerX, ry, shimmerW, 4);
      }
      ctx.globalAlpha = 1;

      for (let wy = horizonY + 18; wy < shoreY - 16; wy += 24) {
        const dir = wy % 48 === 0 ? 1 : -1;
        const offset = (elapsed * 26 * dir) % 160;
        ctx.fillStyle = curPalette.waveHighlight;
        for (let wx = -160; wx < w + 160; wx += 160) {
          ctx.fillRect(wx + offset, wy, 42, 4);
        }
      }

      const tideWave = Math.sin(elapsed * 1.45) * 14;
      ctx.fillStyle = curPalette.sandBase;
      ctx.fillRect(0, shoreY, w, h - shoreY);
      ctx.fillStyle = curPalette.sandWet;
      ctx.fillRect(0, shoreY - 4, w, 34);

      const foamY = shoreY + tideWave;
      ctx.fillStyle = curPalette.oceanShallow;
      ctx.fillRect(0, shoreY - 14, w, 18 + tideWave);
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(0, foamY + 2, w, 8);

      for (let fx = 0; fx < w + 48; fx += 48) {
        const curve = Math.sin(elapsed * 2.6 + fx * 0.025) * 6;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(fx, foamY + 6 + curve, 38, 5);
      }

      const sandStart = shoreY + 30;
      for (let sx = 0; sx < w; sx += 24) {
        for (let sy = sandStart; sy < h; sy += 24) {
          const n = hash2D(sx, Math.floor(sy / 24) * 24);
          if (n > 0.68) {
            ctx.fillStyle = curPalette.sandDetail;
            ctx.fillRect(sx + 4, sy + 4, 8, 8);
          } else if (n < 0.2) {
            ctx.fillStyle = '#fef9c3';
            ctx.fillRect(sx + 10, sy + 10, 4, 4);
          }
          if (n > 0.93) {
            ctx.fillStyle = '#fffbeb';
            ctx.fillRect(sx + 6, sy + 6, 8, 8);
            ctx.fillStyle = '#f472b6';
            ctx.fillRect(sx + 10, sy + 10, 4, 4);
          } else if (n < 0.025) {
            ctx.fillStyle = '#f97316';
            ctx.fillRect(sx + 8, sy + 4, 4, 12);
            ctx.fillRect(sx + 4, sy + 8, 12, 4);
          }
        }
      }

      const barrelX = Math.round(w * 0.41 - mx * 26);
      const barrelY = Math.round(h * 0.76 - my * 18);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(barrelX - 18, barrelY + 12, 38, 8);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(barrelX - 16, barrelY - 12, 32, 26);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(barrelX - 12, barrelY - 12, 20, 26);
      ctx.fillStyle = '#334155';
      ctx.fillRect(barrelX - 16, barrelY - 6, 32, 4);
      ctx.fillRect(barrelX - 16, barrelY + 6, 32, 4);

      const tentX = Math.round(w * 0.27 - mx * 30);
      const tentY = Math.round(h * 0.77 - my * 20);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(tentX - 10, tentY + 26, 118, 12);
      ctx.fillStyle = '#451a03';
      ctx.fillRect(tentX, tentY - 34, 8, 64);
      ctx.fillRect(tentX + 86, tentY - 10, 8, 40);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(tentX - 6, tentY - 38, 102, 14);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(tentX - 2, tentY - 26, 94, 14);
      ctx.fillStyle = '#15803d';
      ctx.fillRect(tentX + 4, tentY - 36, 86, 8);

      const palmConfigs = [
        { idx: 0, x: w * 0.34 - mx * 36, y: h * 0.89 - my * 24, scale: 1.25, flip: false },
        { idx: 1, x: w * 0.82 - mx * 30, y: h * 0.79 - my * 20, scale: 1.02, flip: false },
        { idx: 2, x: w * 0.91 - mx * 36, y: h * 0.89 - my * 24, scale: 1.32, flip: true },
      ];

      hitboxesRef.current.palms = [];

      for (const p of palmConfigs) {
        if (treeShakeRef.current[p.idx] > 0) {
          treeShakeRef.current[p.idx] = Math.max(0, treeShakeRef.current[p.idx] - dt);
        }
        const shakeOffset =
          treeShakeRef.current[p.idx] > 0 ? Math.sin(elapsed * 45) * 8 * treeShakeRef.current[p.idx] : 0;
        const sway = Math.sin(elapsed * 1.9 + p.idx * 1.7) * 7 + shakeOffset;

        hitboxesRef.current.palms.push({
          x: p.x + (p.flip ? -24 : 24),
          y: p.y - 165 * p.scale,
          r: 75 * p.scale,
          idx: p.idx,
        });

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(p.flip ? -p.scale : p.scale, p.scale);

        ctx.fillStyle = 'rgba(0,0,0,0.24)';
        ctx.fillRect(-48, 8, 108, 12);

        for (let seg = 0; seg < 7; seg++) {
          const segX = seg * 4 + (seg * sway) / 7;
          const segY = -seg * 24 - 24;
          ctx.fillStyle = seg % 2 === 0 ? '#78350f' : '#92400e';
          ctx.fillRect(segX - 8, segY, 20, 25);
          ctx.fillStyle = '#451a03';
          ctx.fillRect(segX + 4, segY, 8, 25);
        }

        const topX = 24 + sway;
        const topY = -188;

        ctx.fillStyle = '#451a03';
        ctx.fillRect(topX - 10, topY + 8, 10, 10);
        ctx.fillRect(topX + 4, topY + 8, 10, 10);
        ctx.fillRect(topX - 3, topY + 14, 10, 10);

        ctx.fillStyle = '#15803d';
        ctx.fillRect(topX - 80, topY - 8, 160, 16);
        ctx.fillRect(topX - 62, topY - 24, 124, 16);
        ctx.fillRect(topX - 88, topY + 8, 58, 12);
        ctx.fillRect(topX + 30, topY + 8, 58, 12);

        ctx.fillStyle = '#22c55e';
        ctx.fillRect(topX - 70, topY - 12, 140, 12);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(topX - 50, topY - 20, 100, 8);
        ctx.restore();
      }

      const bushX = Math.round(w * 0.78 - mx * 32);
      const bushY = Math.round(h * 0.89 - my * 22);
      ctx.fillStyle = '#052e16';
      ctx.fillRect(bushX - 28, bushY - 18, 56, 30);
      ctx.fillStyle = '#15803d';
      ctx.fillRect(bushX - 24, bushY - 22, 48, 26);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(bushX - 14, bushY - 14, 6, 6);
      ctx.fillRect(bushX + 6, bushY - 16, 6, 6);
      ctx.fillRect(bushX - 2, bushY - 8, 6, 6);

      for (let i = coconutsRef.current.length - 1; i >= 0; i--) {
        const coco = coconutsRef.current[i];
        coco.life += dt;
        if (coco.life > 5) {
          coconutsRef.current.splice(i, 1);
          continue;
        }
        if (coco.y < coco.targetY || coco.vy < 0) {
          coco.vy += 680 * dt;
          coco.y += coco.vy * dt;
          if (coco.y >= coco.targetY) {
            coco.y = coco.targetY;
            if (coco.bounces < 2) {
              coco.vy = -140 / (coco.bounces + 1);
              coco.bounces++;
            } else {
              coco.vy = 0;
            }
          }
        }
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(coco.x - 6, coco.targetY + 6, 14, 4);
        ctx.fillStyle = '#451a03';
        ctx.fillRect(coco.x - 6, coco.y - 6, 12, 12);
        ctx.fillStyle = '#78350f';
        ctx.fillRect(coco.x - 4, coco.y - 4, 6, 6);
      }

      const campX = Math.round(w * 0.68 - mx * 34);
      const campY = Math.round(h * 0.85 - my * 22);
      hitboxesRef.current.campfire = { x: campX, y: campY, r: 52 };

      const fireGlowRadius =
        (mode === 'night' ? 165 : mode === 'sunset' ? 125 : 85) + Math.sin(elapsed * 14) * 8;
      ctx.save();
      ctx.fillStyle = 'rgba(251, 146, 60, 0.22)';
      ctx.beginPath();
      ctx.arc(campX, campY - 6, fireGlowRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(254, 240, 138, 0.16)';
      ctx.beginPath();
      ctx.arc(campX, campY - 6, fireGlowRadius * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#475569';
      ctx.fillRect(campX - 28, campY + 2, 56, 14);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(campX - 24, campY + 2, 12, 8);
      ctx.fillRect(campX + 12, campY + 2, 12, 8);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(campX - 20, campY - 4, 40, 8);

      const flame1 = Math.sin(elapsed * 16) * 5;
      const flame2 = Math.cos(elapsed * 19) * 4;
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(campX - 16, campY - 26 - flame1, 32, 26 + flame1);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(campX - 12, campY - 22 - flame2, 24, 20 + flame2);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(campX - 6, campY - 14 - flame1 * 0.6, 12, 14 + flame1 * 0.6);

      if (Math.random() < dt * 8) {
        sparksRef.current.push({
          x: campX + (Math.random() - 0.5) * 20,
          y: campY - 22,
          vx: (Math.random() - 0.5) * 28,
          vy: -45 - Math.random() * 45,
          life: 0,
          maxLife: 0.9 + Math.random() * 0.7,
          color: Math.random() > 0.4 ? '#fef08a' : '#fb923c',
        });
      }

      for (let i = sparksRef.current.length - 1; i >= 0; i--) {
        const sp = sparksRef.current[i];
        sp.x += sp.vx * dt + Math.sin(elapsed * 8 + i) * 14 * dt;
        sp.y += sp.vy * dt;
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          sparksRef.current.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = 1 - sp.life / sp.maxLife;
        ctx.fillStyle = sp.color;
        ctx.fillRect(sp.x, sp.y, 4, 4);
      }
      ctx.globalAlpha = 1;

      if (characterStateRef.current.jumpTimer > 0) {
        characterStateRef.current.jumpTimer = Math.max(0, characterStateRef.current.jumpTimer - dt);
      }
      const charJump =
        characterStateRef.current.jumpTimer > 0
          ? Math.abs(Math.sin(characterStateRef.current.jumpTimer * Math.PI * 3)) * 18
          : 0;
      const charX = campX - 58;
      const charY = campY - 2 - charJump;
      hitboxesRef.current.character = { x: charX, y: campY - 18, r: 42 };

      const breathe = Math.sin(elapsed * 3.2) * 1.5;
      const scarfWave = Math.sin(elapsed * 5.5) * 3.5;

      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(charX - 16, campY + 10, 36, 8);

      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(charX - 10, charY + 2, 8, 10);
      ctx.fillRect(charX + 4, charY + 2, 8, 10);
      ctx.fillStyle = '#451a03';
      ctx.fillRect(charX - 10, charY + 8, 12, 4);
      ctx.fillRect(charX + 4, charY + 8, 12, 4);

      ctx.fillStyle = '#451a03';
      ctx.fillRect(charX - 20, charY - 18 + breathe, 8, 20);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(charX - 20, charY - 18 + breathe, 4, 16);

      ctx.fillStyle = '#991b1b';
      ctx.fillRect(charX - 12, charY - 22 + breathe, 24, 24);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(charX - 12, charY - 22 + breathe, 16, 20);
      ctx.fillStyle = '#451a03';
      ctx.fillRect(charX - 12, charY - 2 + breathe, 24, 4);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(charX - 4, charY - 2 + breathe, 8, 4);

      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(charX - 12, charY - 22 + breathe, 24, 4);
      ctx.fillRect(charX - 24, charY - 18 + breathe + scarfWave, 12, 4);

      ctx.fillStyle = '#fed7aa';
      ctx.fillRect(charX - 12, charY - 38 + breathe, 24, 16);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(charX + 4, charY - 30 + breathe, 4, 4);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(charX + 8, charY - 30 + breathe, 4, 4);

      ctx.fillStyle = '#ca8a04';
      ctx.fillRect(charX - 16, charY - 42 + breathe, 32, 4);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(charX - 16, charY - 42 + breathe, 24, 4);
      ctx.fillStyle = '#a16207';
      ctx.fillRect(charX - 12, charY - 50 + breathe, 24, 8);
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(charX - 12, charY - 46 + breathe, 24, 4);

      if (characterStateRef.current.jumpTimer > 0 && characterStateRef.current.emote) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(charX - 24, charY - 78, 52, 20);
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        ctx.strokeRect(charX - 24, charY - 78, 52, 20);
        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 11px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(characterStateRef.current.emote, charX + 2, charY - 64);
      }

      for (const crab of crabsRef.current) {
        crab.xRatio += (crab.vx / w) * dt;
        if (crab.xRatio > 0.62) {
          crab.xRatio = 0.62;
          crab.dir = -1;
          crab.vx = -Math.abs(crab.vx);
        } else if (crab.xRatio < 0.36) {
          crab.xRatio = 0.36;
          crab.dir = 1;
          crab.vx = Math.abs(crab.vx);
        }
        const cx = crab.xRatio * w - mx * 32;
        const cy = crab.yRatio * h - my * 22;
        const legBob = Math.sin(elapsed * 18 + crab.phase) * 2;

        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(cx - 10, cy + 6, 20, 4);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(cx - 10, cy - 4 + legBob * 0.4, 20, 10);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(cx - 8, cy - 6 + legBob * 0.4, 16, 6);
        ctx.fillRect(cx - 14, cy - 8 - legBob * 0.5, 4, 6);
        ctx.fillRect(cx + 10, cy - 8 + legBob * 0.5, 4, 6);
      }

      if (mode !== 'day') {
        for (let f = 0; f < 16; f++) {
          const fx = ((f * 197 + Math.sin(elapsed * 0.9 + f) * 45) % w + w) % w;
          const fy = shoreY + 10 + ((f * 73 + Math.cos(elapsed * 1.1 + f) * 24) % (h - shoreY - 20));
          const glow = 0.35 + 0.65 * Math.sin(elapsed * 4 + f * 2.3);
          ctx.fillStyle = `rgba(254, 240, 138, ${glow})`;
          ctx.fillRect(fx, fy, 4, 4);
        }
      }

      animId = requestAnimationFrame(renderScene);
    };

    animId = requestAnimationFrame(renderScene);
    return () => cancelAnimationFrame(animId);
  }, []);

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = (e.clientY / window.innerHeight) * 2 - 1;
    targetMouseRef.current = { normX: nx, normY: ny };

    const hb = hitboxesRef.current;
    const x = e.clientX;
    const y = e.clientY;
    const overSun = Math.hypot(x - hb.sun.x, y - hb.sun.y) < hb.sun.r;
    const overFire = Math.hypot(x - hb.campfire.x, y - hb.campfire.y) < hb.campfire.r;
    const overChar = Math.hypot(x - hb.character.x, y - hb.character.y) < hb.character.r;
    const overPalm = hb.palms.some((p) => Math.hypot(x - p.x, y - p.y) < p.r);

    e.currentTarget.style.cursor = overSun || overFire || overChar || overPalm ? 'pointer' : 'default';
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const x = e.clientX;
    const y = e.clientY;
    const hb = hitboxesRef.current;
    const muted = settingsRef.current.sfxMuted;

    if (Math.hypot(x - hb.sun.x, y - hb.sun.y) < hb.sun.r) {
      cycleTimeMode();
      return;
    }

    if (Math.hypot(x - hb.campfire.x, y - hb.campfire.y) < hb.campfire.r) {
      playRetroSound('cook', muted);
      for (let i = 0; i < 22; i++) {
        sparksRef.current.push({
          x: hb.campfire.x + (Math.random() - 0.5) * 24,
          y: hb.campfire.y - 16,
          vx: (Math.random() - 0.5) * 95,
          vy: -70 - Math.random() * 110,
          life: 0,
          maxLife: 0.8 + Math.random() * 0.7,
          color: i % 2 === 0 ? '#fef08a' : '#f97316',
        });
      }
      return;
    }

    if (Math.hypot(x - hb.character.x, y - hb.character.y) < hb.character.r) {
      const emotes = ['READY!', "LET'S GO!", 'WARM!', 'ADVENTURE!'];
      characterStateRef.current = {
        jumpTimer: 0.65,
        emote: emotes[Math.floor(Math.random() * emotes.length)],
      };
      playRetroSound('pickup', muted);
      return;
    }

    for (const p of hb.palms) {
      if (Math.hypot(x - p.x, y - p.y) < p.r) {
        treeShakeRef.current[p.idx] = 0.6;
        coconutsRef.current.push({
          x: p.x + (Math.random() - 0.5) * 28,
          y: p.y + 10,
          targetY: window.innerHeight * 0.88 + Math.random() * 24,
          vy: 40,
          bounces: 0,
          life: 0,
        });
        playRetroSound('chop', muted);
        return;
      }
    }
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden select-none font-mono text-white">
      <canvas
        ref={bgCanvasRef}
        onMouseMove={handleCanvasMouseMove}
        onClick={handleCanvasClick}
        className="absolute inset-0 block w-full h-full"
      />

      <div className="relative z-10 pointer-events-none flex flex-col items-end p-8 sm:p-12 text-right">
        <div className="inline-block bg-slate-950/80 border-2 border-amber-400 px-3 py-1 text-xs font-bold tracking-widest text-amber-300 mb-3">
          16-BIT SANDBOX SURVIVAL
        </div>
        <h1
          className="text-4xl sm:text-6xl font-black tracking-wider text-amber-300 drop-shadow-[0_4px_0_#451a03]"
          style={{ textShadow: '4px 4px 0 #451a03, -2px -2px 0 #020617' }}
        >
          CASTAWAY ISLE
        </h1>
        <p className="mt-2 text-xs sm:text-sm text-amber-100 bg-slate-950/65 px-3 py-1 border border-slate-700/80">
          EXPLORE • CRAFT • BUILD • SURVIVE
        </p>
      </div>

      <div className="absolute left-8 sm:left-12 top-1/2 -translate-y-1/2 z-10 flex flex-col gap-3 w-64">
        <button
          onClick={() => {
            playRetroSound('pickup', settings.sfxMuted);
            startGame();
          }}
          style={{ clipPath: PIXEL_CLIP_LG }}
          className="w-full py-4 px-6 bg-amber-400 hover:bg-amber-300 active:translate-y-0.5 text-slate-950 font-black text-lg tracking-wider border-b-4 border-amber-600 shadow-xl transition cursor-pointer"
        >
          ▶ PLAY GAME
        </button>

        <button
          onClick={() => {
            playRetroSound('pickup', settings.sfxMuted);
            setShowSettings(true);
            setShowGuide(false);
          }}
          style={{ clipPath: PIXEL_CLIP_SM }}
          className="w-full py-3 px-5 bg-slate-900/90 hover:bg-slate-800 text-amber-200 font-bold text-sm tracking-wide border-2 border-slate-600 shadow-lg transition cursor-pointer"
        >
          ⚙ SETTINGS
        </button>

        <button
          onClick={() => {
            playRetroSound('pickup', settings.sfxMuted);
            setShowGuide(true);
            setShowSettings(false);
          }}
          style={{ clipPath: PIXEL_CLIP_SM }}
          className="w-full py-3 px-5 bg-slate-900/90 hover:bg-slate-800 text-sky-200 font-bold text-sm tracking-wide border-2 border-slate-600 shadow-lg transition cursor-pointer"
        >
          ? SURVIVAL GUIDE
        </button>

        <button
          onClick={cycleTimeMode}
          style={{ clipPath: PIXEL_CLIP_SM }}
          className="w-full py-2.5 px-4 bg-slate-950/80 hover:bg-slate-900 text-slate-300 font-bold text-xs tracking-wide border border-slate-700 transition cursor-pointer"
        >
          SKY: {settings.startingTime.toUpperCase()} (CLICK SUN)
        </button>
      </div>

      {showSettings && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4">
          <div
            style={{ clipPath: PIXEL_CLIP_LG }}
            className="w-full max-w-md bg-slate-900 border-4 border-amber-400 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b-2 border-slate-700 pb-2">
              <h2 className="text-lg font-black text-amber-300">GAME SETTINGS</h2>
              <button
                onClick={() => setShowSettings(false)}
                className="px-2.5 py-1 bg-red-600 hover:bg-red-500 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <div className="text-slate-300 font-bold mb-1">DIFFICULTY</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['easy', 'normal', 'hard'] as DifficultyLevel[]).map((lvl) => (
                    <button
                      key={lvl}
                      onClick={() => updateSettings((prev) => ({ ...prev, difficulty: lvl }))}
                      className={`py-2 font-bold uppercase border-2 cursor-pointer ${
                        settings.difficulty === lvl
                          ? 'bg-amber-400 text-slate-950 border-amber-200'
                          : 'bg-slate-800 text-slate-300 border-slate-600'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-slate-300 font-bold mb-1">STARTING TIME</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['day', 'sunset', 'night'] as SkyTimePreset[]).map((preset) => (
                    <button
                      key={preset}
                      onClick={() => updateSettings((prev) => ({ ...prev, startingTime: preset }))}
                      className={`py-2 font-bold uppercase border-2 cursor-pointer ${
                        settings.startingTime === preset
                          ? 'bg-sky-400 text-slate-950 border-sky-200'
                          : 'bg-slate-800 text-slate-300 border-slate-600'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2">
                <button
                  onClick={() => updateSettings((prev) => ({ ...prev, sfxMuted: !prev.sfxMuted }))}
                  className={`py-2 font-bold border-2 cursor-pointer ${
                    !settings.sfxMuted
                      ? 'bg-emerald-600 border-emerald-400 text-white'
                      : 'bg-slate-800 border-slate-600 text-slate-400'
                  }`}
                >
                  SFX: {settings.sfxMuted ? 'OFF' : 'ON'}
                </button>
                <button
                  onClick={() => updateSettings((prev) => ({ ...prev, bgmMuted: !prev.bgmMuted }))}
                  className={`py-2 font-bold border-2 cursor-pointer ${
                    !settings.bgmMuted
                      ? 'bg-emerald-600 border-emerald-400 text-white'
                      : 'bg-slate-800 border-slate-600 text-slate-400'
                  }`}
                >
                  MUSIC: {settings.bgmMuted ? 'OFF' : 'ON'}
                </button>
                <button
                  onClick={() => updateSettings((prev) => ({ ...prev, cameraShake: !prev.cameraShake }))}
                  className={`py-2 font-bold border-2 cursor-pointer ${
                    settings.cameraShake
                      ? 'bg-emerald-600 border-emerald-400 text-white'
                      : 'bg-slate-800 border-slate-600 text-slate-400'
                  }`}
                >
                  SHAKE: {settings.cameraShake ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            <button
              onClick={() => setShowSettings(false)}
              className="w-full py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm cursor-pointer"
            >
              DONE
            </button>
          </div>
        </div>
      )}

      {showGuide && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4">
          <div
            style={{ clipPath: PIXEL_CLIP_LG }}
            className="w-full max-w-lg bg-slate-900 border-4 border-sky-400 p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b-2 border-slate-700 pb-2">
              <h2 className="text-lg font-black text-sky-300">SURVIVAL GUIDE & CONTROLS</h2>
              <button
                onClick={() => setShowGuide(false)}
                className="px-2.5 py-1 bg-red-600 hover:bg-red-500 font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 bg-slate-950/70 p-3 border border-slate-700">
              <div><span className="text-amber-300 font-bold">[WASD / ARROWS]</span> Move</div>
              <div><span className="text-amber-300 font-bold">[E]</span> Gather / Loot / Fire</div>
              <div><span className="text-amber-300 font-bold">[TAB]</span> Craft & Backpack</div>
              <div><span className="text-amber-300 font-bold">[Q / CLICK]</span> Attack / Hunt</div>
              <div><span className="text-amber-300 font-bold">[F]</span> Fish near water</div>
              <div><span className="text-amber-300 font-bold">[ESC]</span> Close / Cancel</div>
            </div>

            <p className="text-slate-300 leading-relaxed">
              Gather <span className="text-lime-300 font-bold">Wood</span> and{' '}
              <span className="text-slate-200 font-bold">Stone</span>, explore abandoned mines and manors for{' '}
              <span className="text-cyan-300 font-bold">Crystals</span>, craft warm gear for the tundra, and build a{' '}
              <span className="text-amber-300 font-bold">Signal Beacon</span> to escape the island!
            </p>

            <button
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 bg-sky-400 hover:bg-sky-300 text-slate-950 font-black text-sm cursor-pointer"
            >
              GOT IT
            </button>
          </div>
        </div>
      )}
    </div>
  );
};