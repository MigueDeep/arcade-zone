"use client";

import { useEffect, useRef } from "react";
import type {
  ArenaEngine,
  ArenaInput,
  ArenaProps,
  ArenaStats,
} from "@/lib/arena";
import { createCaidaEngine, HEIGHT, WIDTH } from "@/lib/caida/engine";

const GAME_KEYS = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Space",
  "KeyX",
]);

function isTextTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
  );
}

interface Controls {
  reset(): void;
}

export function CaidaCanvas({
  runId,
  running,
  onStats,
  onGameOver,
  onTogglePause,
}: ArenaProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const held = useRef<Set<string>>(new Set());
  const just = useRef<Set<string>>(new Set());
  const runningRef = useRef(running);
  const callbacks = useRef({ onStats, onGameOver, onTogglePause });
  const controls = useRef<Controls | null>(null);
  const lastRunId = useRef(runId);

  // Mantiene refs al día sin reiniciar el bucle.
  useEffect(() => {
    callbacks.current = { onStats, onGameOver, onTogglePause };
  });

  // Al dejar de correr, soltar teclas para no dejarlas atascadas.
  useEffect(() => {
    runningRef.current = running;
    if (!running) {
      held.current.clear();
      just.current.clear();
    }
  }, [running]);

  // Motor, listeners y bucle: una sola vez por montaje.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const heldKeys = held.current;
    const justKeys = just.current;
    const input: ArenaInput = {
      held: heldKeys,
      pressed: (code) => justKeys.delete(code),
    };
    const engine: ArenaEngine = createCaidaEngine(input);

    let lastStats: ArenaStats | null = null;
    let overSent = false;
    let last: number | null = null;
    let raf = 0;

    const report = () => {
      const s = engine.stats();
      if (
        !lastStats ||
        s.score !== lastStats.score ||
        s.lives !== lastStats.lives ||
        s.level !== lastStats.level
      ) {
        lastStats = s;
        callbacks.current.onStats(s);
      }
    };

    controls.current = {
      reset() {
        engine.reset();
        heldKeys.clear();
        justKeys.clear();
        overSent = false;
        last = null;
        // GamePlayer.restart() pone lives = 3: hay que notificar siempre.
        lastStats = null;
        report();
      },
    };

    const frame = (ts: number) => {
      if (runningRef.current) {
        const dt = last === null ? 0 : Math.min((ts - last) / 1000, 0.05);
        last = ts;
        engine.update(dt);
        report();
        if (engine.isOver() && !overSent) {
          overSent = true;
          callbacks.current.onGameOver();
        }
      } else {
        last = null; // evita un salto de dt al reanudar
      }
      engine.draw(ctx);
      raf = requestAnimationFrame(frame);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTextTarget(e.target)) return;
      if (e.code === "KeyP") {
        if (!e.repeat) callbacks.current.onTogglePause();
        return;
      }
      if (!runningRef.current || !GAME_KEYS.has(e.code)) return;
      e.preventDefault();
      if (!heldKeys.has(e.code)) justKeys.add(e.code);
      heldKeys.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      heldKeys.delete(e.code);
    };
    const onBlur = () => {
      heldKeys.clear();
      justKeys.clear();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);

    report();
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      controls.current = null;
    };
  }, []);

  // Partida nueva: runId cambió.
  useEffect(() => {
    if (lastRunId.current === runId) return;
    lastRunId.current = runId;
    controls.current?.reset();
  }, [runId]);

  return (
    <canvas
      ref={canvasRef}
      className="game-canvas"
      width={WIDTH}
      height={HEIGHT}
      role="img"
      aria-label="Juego CAÍDA"
    />
  );
}
