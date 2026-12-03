// Motor de CAÍDA (Tetris). TypeScript puro: sin React ni acceso al navegador.
// Portado de references/started-games/03-tetris/game.js.

import type { ArenaEngine, ArenaInput, ArenaStats } from "@/lib/arena";

export const WIDTH = 800;
export const HEIGHT = 600;
export const COLS = 10;
export const ROWS = 20;
export const BLOCK = 30;

// ── Constantes ────────────────────────────────────────────────────────────────
const COLORS: (string | null)[] = [
  null,
  "#4dd0e1", // I
  "#ffd54f", // O
  "#ba68c8", // T
  "#81c784", // S
  "#e57373", // Z
  "#90caf9", // J
  "#ffb74d", // L
  "#9e9e9e", // N (tuerca)
];

const PIECES: number[][][] = [
  [],
  [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ], // I
  [
    [2, 2],
    [2, 2],
  ], // O
  [
    [0, 3, 0],
    [3, 3, 3],
    [0, 0, 0],
  ], // T
  [
    [0, 4, 4],
    [4, 4, 0],
    [0, 0, 0],
  ], // S
  [
    [5, 5, 0],
    [0, 5, 5],
    [0, 0, 0],
  ], // Z
  [
    [6, 0, 0],
    [6, 6, 6],
    [0, 0, 0],
  ], // J
  [
    [0, 0, 7],
    [7, 7, 7],
    [0, 0, 0],
  ], // L
  [
    [8, 8, 8],
    [8, 0, 8],
    [8, 8, 8],
  ], // N (tuerca)
];

const LINE_SCORES = [0, 100, 300, 500, 800];
const KICKS = [0, -1, 1, -2, 2];

// Equivalen al auto-repeat del sistema operativo que usaba el original.
const REPEAT_DELAY = 0.17;
const REPEAT_RATE = 0.05;
const REPEAT_KEYS = ["ArrowLeft", "ArrowRight", "ArrowDown"] as const;

// Disposición del canvas 800×600.
const BOARD_X = 250;
const NEXT_X = 580;
const NEXT_Y = 40;
const NEXT_SIZE = 120;

interface Piece {
  type: number;
  shape: number[][];
  x: number;
  y: number;
}

type Board = number[][];

const createBoard = (): Board =>
  Array.from({ length: ROWS }, () => new Array<number>(COLS).fill(0));

function randomPiece(): Piece {
  const type = Math.floor(Math.random() * 8) + 1;
  const shape = PIECES[type].map((row) => [...row]);
  return {
    type,
    shape,
    x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2),
    y: 0,
  };
}

function rotateCW(shape: number[][]): number[][] {
  const rows = shape.length;
  const cols = shape[0].length;
  const result = Array.from({ length: cols }, () =>
    new Array<number>(rows).fill(0),
  );
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function drawBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  colorIndex: number,
  alpha = 1,
) {
  const color = COLORS[colorIndex];
  if (!color) return;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(x * BLOCK + 1, y * BLOCK + 1, BLOCK - 2, BLOCK - 2);
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.fillRect(x * BLOCK + 1, y * BLOCK + 1, BLOCK - 2, 4);
  ctx.globalAlpha = 1;
}

// ── Motor ─────────────────────────────────────────────────────────────────────
export function createCaidaEngine(input: ArenaInput): ArenaEngine {
  let board: Board = createBoard();
  let current: Piece = randomPiece();
  let next: Piece = randomPiece();
  let score = 0;
  let lines = 0;
  let level = 1;
  let dropInterval = 1;
  let dropAccum = 0;
  let over = false;
  const timers = new Map<string, number>();

  function collide(shape: number[][], ox: number, oy: number): boolean {
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const nx = ox + c;
        const ny = oy + r;
        if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
        if (ny >= 0 && board[ny][nx]) return true;
      }
    }
    return false;
  }

  function tryRotate() {
    const rotated = rotateCW(current.shape);
    for (const kick of KICKS) {
      if (!collide(rotated, current.x + kick, current.y)) {
        current.shape = rotated;
        current.x += kick;
        return;
      }
    }
  }

  function merge() {
    for (let r = 0; r < current.shape.length; r++)
      for (let c = 0; c < current.shape[r].length; c++)
        if (current.shape[r][c])
          board[current.y + r][current.x + c] = current.shape[r][c];
  }

  function clearLines() {
    let cleared = 0;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (board[r].every((v) => v !== 0)) {
        board.splice(r, 1);
        board.unshift(new Array<number>(COLS).fill(0));
        cleared++;
        r++;
      }
    }
    if (cleared) {
      lines += cleared;
      score += (LINE_SCORES[cleared] ?? 0) * level;
      level = Math.floor(lines / 10) + 1;
      dropInterval = Math.max(0.1, 1 - (level - 1) * 0.09);
    }
  }

  function ghostY(): number {
    let gy = current.y;
    while (!collide(current.shape, current.x, gy + 1)) gy++;
    return gy;
  }

  function spawn() {
    current = next;
    next = randomPiece();
    if (collide(current.shape, current.x, current.y)) over = true;
  }

  function lockPiece() {
    merge();
    clearLines();
    spawn();
  }

  function hardDrop() {
    const gy = ghostY();
    score += (gy - current.y) * 2;
    current.y = gy;
    lockPiece();
  }

  function softDrop() {
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
      score += 1;
    } else {
      lockPiece();
    }
  }

  function act(code: string) {
    switch (code) {
      case "ArrowLeft":
        if (!collide(current.shape, current.x - 1, current.y)) current.x--;
        break;
      case "ArrowRight":
        if (!collide(current.shape, current.x + 1, current.y)) current.x++;
        break;
      case "ArrowDown":
        softDrop();
        break;
    }
  }

  function reset() {
    board = createBoard();
    score = 0;
    lines = 0;
    level = 1;
    dropInterval = 1;
    dropAccum = 0;
    over = false;
    timers.clear();
    next = randomPiece();
    spawn();
  }

  function update(dt: number) {
    if (over) return;

    // Auto-repeat de ← → ↓: cada tecla con su temporizador.
    for (const code of REPEAT_KEYS) {
      if (over) return;
      if (input.pressed(code)) {
        act(code);
        timers.set(code, REPEAT_DELAY);
      } else if (input.held.has(code)) {
        let t = (timers.get(code) ?? REPEAT_DELAY) - dt;
        while (t <= 0 && !over) {
          act(code);
          t += REPEAT_RATE;
        }
        timers.set(code, t);
      } else {
        timers.delete(code);
      }
    }
    if (over) return;

    // Rotar y caída: una vez por pulsación.
    const rotate = input.pressed("ArrowUp");
    const rotateX = input.pressed("KeyX");
    if (rotate || rotateX) tryRotate();
    if (input.pressed("Space")) {
      hardDrop();
      if (over) return;
    }

    // Gravedad (como el original: dropAccum se reinicia a 0, no se resta).
    dropAccum += dt;
    if (dropAccum >= dropInterval) {
      dropAccum = 0;
      if (!collide(current.shape, current.x, current.y + 1)) current.y++;
      else lockPiece();
    }
  }

  function draw(ctx: CanvasRenderingContext2D) {
    // Fondo
    ctx.fillStyle = "#0f0f17";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Tablero
    ctx.save();
    ctx.translate(BOARD_X, 0);
    ctx.fillStyle = "#1a1a25";
    ctx.fillRect(0, 0, COLS * BLOCK, ROWS * BLOCK);

    ctx.strokeStyle = "#22222e";
    ctx.lineWidth = 0.5;
    for (let c = 1; c < COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(c * BLOCK, 0);
      ctx.lineTo(c * BLOCK, ROWS * BLOCK);
      ctx.stroke();
    }
    for (let r = 1; r < ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * BLOCK);
      ctx.lineTo(COLS * BLOCK, r * BLOCK);
      ctx.stroke();
    }

    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) drawBlock(ctx, c, r, board[r][c]);

    // Fantasma (no tiene sentido con la pieza solapada tras el fin)
    if (!over) {
      const gy = ghostY();
      for (let r = 0; r < current.shape.length; r++)
        for (let c = 0; c < current.shape[r].length; c++)
          if (current.shape[r][c])
            drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], 0.2);
    }

    // Pieza actual
    for (let r = 0; r < current.shape.length; r++)
      for (let c = 0; c < current.shape[r].length; c++)
        drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c]);
    ctx.restore();

    // NEXT
    ctx.fillStyle = "#8a8aa0";
    ctx.font = "bold 14px monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("NEXT", NEXT_X, NEXT_Y - 10);
    ctx.fillStyle = "#1a1a25";
    ctx.fillRect(NEXT_X, NEXT_Y, NEXT_SIZE, NEXT_SIZE);
    ctx.strokeStyle = "#2a2a3a";
    ctx.lineWidth = 1;
    ctx.strokeRect(NEXT_X + 0.5, NEXT_Y + 0.5, NEXT_SIZE - 1, NEXT_SIZE - 1);

    ctx.save();
    ctx.translate(NEXT_X, NEXT_Y);
    const shape = next.shape;
    const offX = Math.floor((4 - shape[0].length) / 2);
    const offY = Math.floor((4 - shape.length) / 2);
    for (let r = 0; r < shape.length; r++)
      for (let c = 0; c < shape[r].length; c++)
        drawBlock(ctx, offX + c, offY + r, shape[r][c]);
    ctx.restore();
  }

  function stats(): ArenaStats {
    return { score, lives: null, level };
  }

  reset();

  return { update, draw, stats, isOver: () => over, reset };
}
