// Motor de BLOQUE BUSTER (Arkanoid). TypeScript puro: sin React ni acceso al navegador.
// Portado de references/started-games/04-arkanoid/game.js y assets/spritesheet.js.

import type { ArenaEngine, ArenaInput, ArenaStats } from "@/lib/arena";
import { LEVELS, type BlockColor } from "./levels";

export const WIDTH = 800;
export const HEIGHT = 600;

/** Devuelve el spritesheet cuando ya cargó, o null mientras no. */
export type SheetGetter = () => CanvasImageSource | null;

// ── Constantes ────────────────────────────────────────────────────────────────
const PADDLE_SPEED = 400;
const BLOCK_COLS = 10;
const BLOCK_W = 64;
const BLOCK_H = 24;
const BLOCKS_ORIGIN_X = (WIDTH - BLOCK_COLS * BLOCK_W) / 2;
const BLOCKS_ORIGIN_Y = 80;
const BASE_BALL_VX = 200;
const BASE_BALL_VY = -300;
const POINTS_PER_BLOCK = 10;
const INITIAL_LIVES = 3;
const LAST_LEVEL = 5;
const EXPLOSION_DURATION = 150; // ms

interface Frame {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

const PADDLE_SPRITE: Frame = { sx: 32, sy: 112, sw: 162, sh: 14 };
const BALL_SPRITE: Frame = { sx: 32, sy: 32, sw: 16, sh: 16 };

const BLOCK_SPRITES: Record<BlockColor, Frame> = {
  gray: { sx: 32, sy: 288, sw: 32, sh: 16 },
  red: { sx: 32, sy: 176, sw: 32, sh: 16 },
  yellow: { sx: 32, sy: 240, sw: 32, sh: 16 },
  cyan: { sx: 32, sy: 192, sw: 32, sh: 16 },
  magenta: { sx: 32, sy: 224, sw: 32, sh: 16 },
  hotpink: { sx: 32, sy: 256, sw: 32, sh: 16 },
  green: { sx: 32, sy: 208, sw: 32, sh: 16 },
};

function explosionRow(sy: number): Frame[] {
  return [256, 288, 320, 352].map((sx) => ({ sx, sy, sw: 32, sh: 16 }));
}

const EXPLOSION_FRAMES: Record<BlockColor, Frame[]> = {
  red: explosionRow(176),
  cyan: explosionRow(192),
  green: explosionRow(208),
  magenta: explosionRow(224),
  yellow: explosionRow(240),
  hotpink: explosionRow(256),
  gray: explosionRow(176), // igual que el original: usa los frames del rojo
};

// ── Tipos internos ────────────────────────────────────────────────────────────
interface Paddle {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Ball {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
}

interface Block {
  x: number;
  y: number;
  w: number;
  h: number;
  color: BlockColor;
  alive: boolean;
}

interface Explosion {
  x: number;
  y: number;
  w: number;
  h: number;
  color: BlockColor;
  elapsed: number;
}

type State = "playing" | "gameover" | "win";

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function createBloqueBusterEngine(
  input: ArenaInput,
  getSheet: SheetGetter,
): ArenaEngine {
  const paddle: Paddle = { x: (WIDTH - 81) / 2, y: 560, w: 81, h: 14 };
  const ball: Ball = {
    x: 0,
    y: 0,
    w: 16,
    h: 16,
    vx: BASE_BALL_VX,
    vy: BASE_BALL_VY,
  };

  let blocks: Block[] = [];
  let explosions: Explosion[] = [];
  let score = 0;
  let lives = INITIAL_LIVES;
  let currentLevel = 1;
  let state: State = "playing";

  function placeBall(speed: number) {
    ball.x = paddle.x + (paddle.w - ball.w) / 2;
    ball.y = paddle.y - ball.h;
    ball.vx = BASE_BALL_VX * speed;
    ball.vy = BASE_BALL_VY * speed;
  }

  function initBall() {
    placeBall(LEVELS[currentLevel - 1].speed);
  }

  function loadLevel(n: number) {
    currentLevel = n;
    const level = LEVELS[n - 1];
    blocks = level.blocks.map((b) => ({
      x: BLOCKS_ORIGIN_X + b.col * BLOCK_W,
      y: BLOCKS_ORIGIN_Y + b.row * BLOCK_H,
      w: BLOCK_W,
      h: BLOCK_H,
      color: b.color,
      alive: true,
    }));
    explosions = [];
    placeBall(level.speed);
  }

  function collideAABB(block: Block): boolean {
    return (
      ball.x < block.x + block.w &&
      ball.x + ball.w > block.x &&
      ball.y < block.y + block.h &&
      ball.y + ball.h > block.y
    );
  }

  function reset() {
    paddle.x = (WIDTH - paddle.w) / 2;
    score = 0;
    lives = INITIAL_LIVES;
    state = "playing";
    loadLevel(1);
  }

  function update(dt: number) {
    if (state !== "playing") return;

    // Paleta: primero el puntero, luego las flechas (como el original)
    const px = input.takePointerX?.();
    if (typeof px === "number") {
      paddle.x = clamp(px - paddle.w / 2, 0, WIDTH - paddle.w);
    }
    if (input.held.has("ArrowLeft")) {
      paddle.x = Math.max(0, paddle.x - PADDLE_SPEED * dt);
    }
    if (input.held.has("ArrowRight")) {
      paddle.x = Math.min(WIDTH - paddle.w, paddle.x + PADDLE_SPEED * dt);
    }

    // Movimiento de la pelota
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    // Rebote en paredes (izquierda, derecha, techo)
    if (ball.x <= 0) {
      ball.x = 0;
      ball.vx = Math.abs(ball.vx);
    }
    if (ball.x + ball.w >= WIDTH) {
      ball.x = WIDTH - ball.w;
      ball.vx = -Math.abs(ball.vx);
    }
    if (ball.y <= 0) {
      ball.y = 0;
      ball.vy = Math.abs(ball.vy);
    }

    // Rebote en la paleta
    if (
      ball.vy > 0 &&
      ball.x + ball.w > paddle.x &&
      ball.x < paddle.x + paddle.w &&
      ball.y + ball.h >= paddle.y &&
      ball.y + ball.h <= paddle.y + paddle.h + 8
    ) {
      ball.y = paddle.y - ball.h;
      ball.vy = -Math.abs(ball.vy);
    }

    // Colisión con bloques (uno por fotograma)
    for (const block of blocks) {
      if (!block.alive) continue;
      if (collideAABB(block)) {
        block.alive = false;
        explosions.push({
          x: block.x,
          y: block.y,
          w: block.w,
          h: block.h,
          color: block.color,
          elapsed: 0,
        });
        score += POINTS_PER_BLOCK;
        ball.vy = -ball.vy;
        if (blocks.every((b) => !b.alive)) {
          if (currentLevel < LAST_LEVEL) loadLevel(currentLevel + 1);
          else state = "win";
        }
        break;
      }
    }

    // Explosiones
    for (const exp of explosions) exp.elapsed += dt * 1000;
    explosions = explosions.filter((exp) => exp.elapsed < EXPLOSION_DURATION);

    // Pelota perdida (si ya ganó, la pelota no se evalúa)
    if (state === "playing" && ball.y > HEIGHT) {
      lives--;
      if (lives <= 0) {
        lives = 0;
        state = "gameover";
      } else {
        initBall();
      }
    }
  }

  function drawFrame(
    ctx: CanvasRenderingContext2D,
    sheet: CanvasImageSource,
    f: Frame,
    x: number,
    y: number,
    w: number,
    h: number,
  ) {
    ctx.drawImage(sheet, f.sx, f.sy, f.sw, f.sh, x, y, w, h);
  }

  function draw(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    const sheet = getSheet();
    if (!sheet) return;

    for (const block of blocks) {
      if (block.alive) {
        drawFrame(
          ctx,
          sheet,
          BLOCK_SPRITES[block.color],
          block.x,
          block.y,
          block.w,
          block.h,
        );
      }
    }

    for (const exp of explosions) {
      const frameIndex = Math.min(
        Math.floor((exp.elapsed / EXPLOSION_DURATION) * 4),
        3,
      );
      drawFrame(
        ctx,
        sheet,
        EXPLOSION_FRAMES[exp.color][frameIndex],
        exp.x,
        exp.y,
        exp.w,
        exp.h,
      );
    }

    drawFrame(
      ctx,
      sheet,
      PADDLE_SPRITE,
      paddle.x,
      paddle.y,
      paddle.w,
      paddle.h,
    );
    drawFrame(ctx, sheet, BALL_SPRITE, ball.x, ball.y, ball.w, ball.h);
  }

  function stats(): ArenaStats {
    return { score, lives, level: currentLevel };
  }

  function isOver(): boolean {
    return state !== "playing";
  }

  reset();

  return { update, draw, stats, isOver, reset };
}
