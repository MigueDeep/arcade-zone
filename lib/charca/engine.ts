// Motor de CHARCA: puzzle por turnos. Sin DOM ni librerías de UI.
// Dibuja solo el juego; HUD, pausa y fin de partida son de GamePlayer.

import type { ArenaEngine, ArenaInput } from "@/lib/arena";

export const WIDTH = 800;
export const HEIGHT = 600;
export const COLS = 8;
export const ROWS = 6;
export const CELL = 100;

const HOP_ANIM = 0.1; // segundos que dura el dibujo del salto
const FLIES_PER_LEVEL = 5;
const START: Pos = { c: 4, r: 3 };

const COLOR_WATER_A = "#0a2a43";
const COLOR_WATER_B = "#0c3350";
const COLOR_PAD = "#4ade80";
const COLOR_PAD_EDGE = "#166534";
const COLOR_FROG = "#bef264";
const COLOR_EYE = "#052e16";
const COLOR_FLY = "#fde047";
const COLOR_WING = "#e0f2fe";
const COLOR_RIPPLE = "#67e8f9";

interface Pos {
  c: number;
  r: number;
}

// Orden de resolución cuando se pulsan varias flechas en el mismo fotograma.
const MOVES: ReadonlyArray<{ code: string; dc: number; dr: number }> = [
  { code: "ArrowUp", dc: 0, dr: -1 },
  { code: "ArrowDown", dc: 0, dr: 1 },
  { code: "ArrowLeft", dc: -1, dr: 0 },
  { code: "ArrowRight", dc: 1, dr: 0 },
];

const center = (n: number) => n * CELL + CELL / 2;

export function createCharcaEngine(input: ArenaInput): ArenaEngine {
  let pads: boolean[][] = [];
  let frog: Pos = { ...START };
  let from: Pos = { ...START };
  let hopT = HOP_ANIM; // >= HOP_ANIM: sin animación en curso
  let fly: Pos | null = null;
  let flies = 0;
  let score = 0;
  let over = false;
  let clock = 0;

  const level = () => 1 + Math.floor(flies / FLIES_PER_LEVEL);

  const isPad = (c: number, r: number) =>
    c >= 0 && c < COLS && r >= 0 && r < ROWS && pads[r][c];

  const cellsWhere = (pred: (c: number, r: number) => boolean): Pos[] => {
    const out: Pos[] = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) if (pred(c, r)) out.push({ c, r });
    }
    return out;
  };

  const pick = <T>(list: T[]): T | null =>
    list.length ? list[Math.floor(Math.random() * list.length)] : null;

  const spawnFly = () => {
    fly = pick(
      cellsWhere((c, r) => pads[r][c] && !(c === frog.c && r === frog.r)),
    );
  };

  const isTrapped = () =>
    !MOVES.some((m) => isPad(frog.c + m.dc, frog.r + m.dr));

  const regrow = (count: number) => {
    const water = cellsWhere(
      (c, r) => !pads[r][c] && !(c === frog.c && r === frog.r),
    );
    for (let i = 0; i < count && water.length; i++) {
      const k = Math.floor(Math.random() * water.length);
      const [cell] = water.splice(k, 1);
      pads[cell.r][cell.c] = true;
    }
  };

  const hop = (dc: number, dr: number) => {
    const next: Pos = { c: frog.c + dc, r: frog.r + dr };
    if (!isPad(next.c, next.r)) return; // agua o fuera del tablero: nada

    // 1) salto y hundimiento
    pads[frog.r][frog.c] = false;
    from = frog;
    frog = next;
    hopT = 0;

    // 2) puntaje
    score += 1;
    const ate = fly !== null && fly.c === next.c && fly.r === next.r;
    if (ate) {
      score += 10;
      // 3) rebrote, con el nivel vigente antes de comer
      regrow(Math.max(1, 4 - level()));
      flies += 1;
      // 4) mosca nueva
      spawnFly();
    }

    // 5) comprobación de atrapada
    if (isTrapped()) over = true;
  };

  const reset = () => {
    pads = Array.from({ length: ROWS }, () => Array<boolean>(COLS).fill(true));
    frog = { ...START };
    from = { ...START };
    hopT = HOP_ANIM;
    flies = 0;
    score = 0;
    over = false;
    spawnFly();
  };

  reset();

  const drawPad = (ctx: CanvasRenderingContext2D, c: number, r: number) => {
    const x = center(c);
    const y = center(r);
    ctx.fillStyle = COLOR_PAD;
    ctx.strokeStyle = COLOR_PAD_EDGE;
    ctx.lineWidth = 4;
    ctx.beginPath();
    // Círculo con una muesca, como un nenúfar.
    ctx.arc(x, y, 38, 0.35, Math.PI * 2 - 0.35);
    ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };

  const drawFly = (ctx: CanvasRenderingContext2D, p: Pos) => {
    const x = center(p.c);
    const y = center(p.r) + Math.sin(clock * 6) * 3;
    ctx.fillStyle = COLOR_WING;
    ctx.beginPath();
    ctx.ellipse(x - 7, y - 6, 7, 4, -0.5, 0, Math.PI * 2);
    ctx.ellipse(x + 7, y - 6, 7, 4, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLOR_FLY;
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fill();
  };

  const drawFrog = (ctx: CanvasRenderingContext2D, x: number, y: number) => {
    ctx.fillStyle = COLOR_FROG;
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 22, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    // patas
    ctx.fillRect(x - 28, y + 8, 12, 10);
    ctx.fillRect(x + 16, y + 8, 12, 10);
    // ojos
    ctx.beginPath();
    ctx.arc(x - 11, y - 14, 8, 0, Math.PI * 2);
    ctx.arc(x + 11, y - 14, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLOR_EYE;
    ctx.beginPath();
    ctx.arc(x - 11, y - 14, 3.5, 0, Math.PI * 2);
    ctx.arc(x + 11, y - 14, 3.5, 0, Math.PI * 2);
    ctx.fill();
  };

  return {
    update(dt) {
      clock += dt;
      if (hopT < HOP_ANIM) hopT = Math.min(HOP_ANIM, hopT + dt);
      if (over) return;

      // Consume las cuatro flechas; aplica la primera según MOVES.
      let chosen: (typeof MOVES)[number] | null = null;
      for (const m of MOVES) {
        if (input.pressed(m.code) && !chosen) chosen = m;
      }
      if (chosen) hop(chosen.dc, chosen.dr);
    },

    draw(ctx) {
      ctx.clearRect(0, 0, WIDTH, HEIGHT);

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          ctx.fillStyle = (c + r) % 2 === 0 ? COLOR_WATER_A : COLOR_WATER_B;
          ctx.fillRect(c * CELL, r * CELL, CELL, CELL);
        }
      }

      // Ondas lentas sobre el agua.
      ctx.strokeStyle = COLOR_RIPPLE;
      ctx.lineWidth = 2;
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (pads[r][c]) continue;
          const t = (clock * 0.5 + (c * 7 + r * 13) * 0.17) % 1;
          ctx.globalAlpha = (1 - t) * 0.35;
          ctx.beginPath();
          ctx.arc(center(c), center(r), 8 + t * 30, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) if (pads[r][c]) drawPad(ctx, c, r);
      }

      if (fly) drawFly(ctx, fly);

      const k = hopT >= HOP_ANIM ? 1 : hopT / HOP_ANIM;
      const x = center(from.c) + (center(frog.c) - center(from.c)) * k;
      const y = center(from.r) + (center(frog.r) - center(from.r)) * k;
      drawFrog(ctx, x, y - Math.sin(k * Math.PI) * 10);
    },

    stats() {
      return { score, lives: null, level: level() };
    },

    isOver() {
      return over;
    },

    reset,
  };
}
