// Motor de SERPENTINA (Snake). TypeScript puro: sin React ni acceso al navegador.
// Diseñado desde cero en SPEC 09; solo las frutas vienen de un atlas (sprites.ts).

import type { ArenaEngine, ArenaInput, ArenaStats } from "@/lib/arena";
import { FRUITS, type SpriteRect } from "./sprites";

export const WIDTH = 800;
export const HEIGHT = 600;
export const COLS = 20;
export const ROWS = 15;
export const CELL = 40;

/** Devuelve la imagen de frutas cuando ya cargó, o null mientras no. */
export type SheetGetter = () => CanvasImageSource | null;

// ── Constantes ────────────────────────────────────────────────────────────────
const BASE_TICK_MS = 150;
const TICK_STEP_MS = 10;
const MIN_TICK_MS = 70;
const FRUITS_PER_LEVEL = 5;
const POINTS_PER_FRUIT = 10;
const MAX_QUEUED_TURNS = 2;
const START_HEAD = { x: 10, y: 7 };
const FRUIT_BOX = 36;

const COLOR_TILE_A = "#14301a";
const COLOR_TILE_B = "#112a16";
const COLOR_BODY = "#4ade80";
const COLOR_HEAD = "#bbf7d0";
const COLOR_EYE = "#052e16";
const COLOR_FRUIT_FALLBACK = "#ef4444";

// ── Tipos internos ────────────────────────────────────────────────────────────
interface Cell {
  x: number;
  y: number;
}

interface Dir {
  dx: number;
  dy: number;
}

interface Fruit extends Cell {
  sprite: SpriteRect;
}

const DIRS: Record<string, Dir> = {
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowUp: { dx: 0, dy: -1 },
  ArrowRight: { dx: 1, dy: 0 },
  ArrowDown: { dx: 0, dy: 1 },
};
const ARROW_CODES = Object.keys(DIRS);
const SPRITES = Object.values(FRUITS);

function levelFor(fruitsEaten: number): number {
  return 1 + Math.floor(fruitsEaten / FRUITS_PER_LEVEL);
}

function tickFor(level: number): number {
  return Math.max(MIN_TICK_MS, BASE_TICK_MS - TICK_STEP_MS * (level - 1));
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ── Motor ─────────────────────────────────────────────────────────────────────
export function createSerpentinaEngine(
  input: ArenaInput,
  getSheet: SheetGetter,
): ArenaEngine {
  let snake: Cell[] = [];
  let dir: Dir = { dx: 1, dy: 0 };
  let turnQueue: Dir[] = [];
  let fruit: Fruit = { x: 0, y: 0, sprite: SPRITES[0] };
  let acc = 0; // ms acumulados hacia el siguiente paso
  let fruitsEaten = 0;
  let score = 0;
  let over = false;

  function spawnFruit() {
    const occupied = new Set(snake.map((c) => c.y * COLS + c.x));
    const free: number[] = [];
    for (let i = 0; i < COLS * ROWS; i++) {
      if (!occupied.has(i)) free.push(i);
    }
    const idx = free[Math.floor(Math.random() * free.length)];
    fruit = {
      x: idx % COLS,
      y: Math.floor(idx / COLS),
      sprite: SPRITES[Math.floor(Math.random() * SPRITES.length)],
    };
  }

  function reset() {
    snake = [
      { x: START_HEAD.x, y: START_HEAD.y },
      { x: START_HEAD.x - 1, y: START_HEAD.y },
      { x: START_HEAD.x - 2, y: START_HEAD.y },
    ];
    dir = { dx: 1, dy: 0 };
    turnQueue = [];
    acc = 0;
    fruitsEaten = 0;
    score = 0;
    over = false;
    spawnFruit();
  }

  function readTurns() {
    for (const code of ARROW_CODES) {
      if (!input.pressed(code)) continue;
      if (turnQueue.length >= MAX_QUEUED_TURNS) continue;
      const next = DIRS[code];
      const ref = turnQueue.length > 0 ? turnQueue[turnQueue.length - 1] : dir;
      const same = next.dx === ref.dx && next.dy === ref.dy;
      const opposite = next.dx === -ref.dx && next.dy === -ref.dy;
      if (same || opposite) continue;
      turnQueue.push(next);
    }
  }

  function step() {
    const turn = turnQueue.shift();
    if (turn) dir = turn;

    const head = snake[0];
    const nx = head.x + dir.dx;
    const ny = head.y + dir.dy;

    if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) {
      over = true;
      return;
    }

    const eating = nx === fruit.x && ny === fruit.y;
    // Si no se come, la cola se mueve y su celda queda libre en este paso.
    const bodyLimit = eating ? snake.length : snake.length - 1;
    for (let i = 0; i < bodyLimit; i++) {
      if (snake[i].x === nx && snake[i].y === ny) {
        over = true;
        return;
      }
    }

    snake.unshift({ x: nx, y: ny });
    if (!eating) {
      snake.pop();
      return;
    }

    fruitsEaten += 1;
    score += POINTS_PER_FRUIT;
    if (snake.length >= COLS * ROWS) {
      over = true; // victoria: tablero lleno
      return;
    }
    spawnFruit();
  }

  function update(dt: number) {
    if (over) return;
    readTurns();
    acc += dt * 1000;
    while (!over) {
      const tick = tickFor(levelFor(fruitsEaten));
      if (acc < tick) break;
      step();
      acc -= tick;
    }
  }

  function drawFruit(ctx: CanvasRenderingContext2D) {
    const sheet = getSheet();
    const cx = fruit.x * CELL + CELL / 2;
    const cy = fruit.y * CELL + CELL / 2;
    if (!sheet) {
      ctx.fillStyle = COLOR_FRUIT_FALLBACK;
      ctx.beginPath();
      ctx.arc(cx, cy, FRUIT_BOX / 2 - 4, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    const s = fruit.sprite;
    const scale = Math.min(FRUIT_BOX / s.w, FRUIT_BOX / s.h);
    const dw = s.w * scale;
    const dh = s.h * scale;
    ctx.drawImage(sheet, s.x, s.y, s.w, s.h, cx - dw / 2, cy - dh / 2, dw, dh);
  }

  function drawHead(ctx: CanvasRenderingContext2D, head: Cell) {
    const cx = head.x * CELL + CELL / 2;
    const cy = head.y * CELL + CELL / 2;
    ctx.fillStyle = COLOR_HEAD;
    roundedRect(
      ctx,
      head.x * CELL + 1,
      head.y * CELL + 1,
      CELL - 2,
      CELL - 2,
      12,
    );
    ctx.fill();

    // Ojos: adelantados en la dirección de avance y separados en el eje perpendicular.
    const fx = dir.dx;
    const fy = dir.dy;
    const px = -fy;
    const py = fx;
    ctx.fillStyle = COLOR_EYE;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(
        cx + fx * 8 + px * 8 * side,
        cy + fy * 8 + py * 8 * side,
        4,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }

  function draw(ctx: CanvasRenderingContext2D) {
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? COLOR_TILE_A : COLOR_TILE_B;
        ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
      }
    }

    drawFruit(ctx);

    ctx.fillStyle = COLOR_BODY;
    for (let i = snake.length - 1; i >= 1; i--) {
      const c = snake[i];
      roundedRect(ctx, c.x * CELL + 2, c.y * CELL + 2, CELL - 4, CELL - 4, 10);
      ctx.fill();
    }
    drawHead(ctx, snake[0]);
  }

  function stats(): ArenaStats {
    return { score, lives: null, level: levelFor(fruitsEaten) };
  }

  reset();

  return { update, draw, stats, isOver: () => over, reset };
}
