"use client";

import { useEffect, useState, type ComponentType } from "react";
import Link from "next/link";
import type { Game } from "@/lib/games";
import { saveScore } from "@/lib/saved-scores";
import type { RocasStats } from "@/lib/rocas/engine";
import { useSession } from "@/components/session-provider";
import { RocasCanvas } from "@/components/rocas-canvas";

const LIVES = 3;

/** Contrato entre GamePlayer y la arena de un juego con motor real. */
export interface ArenaProps {
  /** Cambia en cada partida nueva; el motor se reinicia cuando cambia. */
  runId: number;
  /** false con pausa o con el modal abierto: el motor no avanza. */
  running: boolean;
  /** Solo cuando score, lives o level cambian. */
  onStats(stats: RocasStats): void;
  /** Una vez por partida. */
  onGameOver(): void;
  /** Tecla P. */
  onTogglePause(): void;
}

/** Juegos con motor real. El resto usa el simulador de puntaje. */
const ARENAS: Partial<Record<string, ComponentType<ArenaProps>>> = {
  rocas: RocasCanvas,
};

export function GamePlayer({ game }: { game: Game }) {
  const { user } = useSession();
  const Arena = ARENAS[game.id];
  const [score, setScore] = useState(0);
  const [paused, setPaused] = useState(false);
  const [over, setOver] = useState(false);
  // Solo se usan con arena real: partida actual y vidas/nivel del motor
  const [runId, setRunId] = useState(0);
  const [lives, setLives] = useState(LIVES);
  const [arenaLevel, setArenaLevel] = useState(1);
  // null = sin editar: se usa el usuario de la sesión (o INVITADO)
  const [nameEdit, setNameEdit] = useState<string | null>(null);
  const [saved, setSaved] = useState<"idle" | "ok" | "fail">("idle");

  const name = nameEdit ?? user?.name ?? "INVITADO";
  const level = Arena ? arenaLevel : Math.floor(score / 2500) + 1;

  useEffect(() => {
    if (Arena || over || paused) return;
    const t = setInterval(
      () => setScore((s) => s + Math.floor(10 + Math.random() * 90)),
      220,
    );
    return () => clearInterval(t);
  }, [Arena, over, paused]);

  const restart = () => {
    setScore(0);
    setLives(LIVES);
    setArenaLevel(1);
    setPaused(false);
    setOver(false);
    setSaved("idle");
    setRunId((r) => r + 1);
  };

  const save = () => {
    const ok = saveScore({
      game: game.id,
      score,
      name: name.trim() || "INVITADO",
      at: Date.now(),
    });
    setSaved(ok ? "ok" : "fail");
  };

  return (
    <div className="av-player fade-in">
      <div className="player-hud">
        <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
          <div className="hud-stat">
            <div className="l">Jugador</div>
            <div className="v" style={{ color: "var(--ink)" }}>
              {name}
            </div>
          </div>
          <div className="hud-stat">
            <div className="l">Puntuación</div>
            <div className="v">{score.toLocaleString("es-ES")}</div>
          </div>
          <div className="hud-stat lives">
            <div className="l">Vidas</div>
            <div className="v">{"♥ ".repeat(lives).trim() || "—"}</div>
          </div>
          <div className="hud-stat level">
            <div className="l">Nivel</div>
            <div className="v">{String(level).padStart(2, "0")}</div>
          </div>
        </div>
        <div className="hud-actions">
          <button
            type="button"
            className="btn yellow"
            onClick={() => setPaused((p) => !p)}
          >
            {paused ? "REANUDAR" : "PAUSA"}
          </button>
          <button
            type="button"
            className="btn magenta"
            onClick={() => setOver(true)}
          >
            FIN
          </button>
          <Link href={`/juegos/${game.id}`} className="btn ghost">
            SALIR
          </Link>
        </div>
      </div>

      <div className="crt">
        <div className="crt-screen">
          {Arena ? (
            <Arena
              runId={runId}
              running={!paused && !over}
              onStats={(s) => {
                setScore(s.score);
                setLives(s.lives);
                setArenaLevel(s.level);
              }}
              onGameOver={() => setOver(true)}
              onTogglePause={() => {
                if (!over) setPaused((p) => !p);
              }}
            />
          ) : (
            <div className="game-arena">
              <div className="grid-floor"></div>
              <div className="enemy e1"></div>
              <div className="enemy e2"></div>
              <div className="enemy e3"></div>
              <div className="player-ship"></div>
            </div>
          )}
          {paused && (
            <div
              className="crt-content"
              style={{ background: "rgba(0,0,0,0.6)", zIndex: 5 }}
            >
              <div>
                <div className="pixel neon-yellow" style={{ fontSize: 22 }}>
                  EN PAUSA
                </div>
                <div
                  className="mono"
                  style={{
                    fontSize: 11,
                    color: "var(--ink-dim)",
                    marginTop: 10,
                    letterSpacing: "0.16em",
                  }}
                >
                  PULSA REANUDAR PARA CONTINUAR
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="crt-bottom">
          <span className="led">SEÑAL OK</span>
          <span>{game.title} · CRT-83 · 60 HZ</span>
          <span>CARGA · 1MB</span>
        </div>
      </div>

      {over && (
        <div className="modal-bd">
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label="Fin del juego"
          >
            <h2>FIN DEL JUEGO</h2>
            <div className="final-label">PUNTUACIÓN FINAL</div>
            <div className="final">{score.toLocaleString("es-ES")}</div>
            {saved !== "ok" ? (
              <>
                <div className="input-row">
                  <input
                    value={name}
                    onChange={(e) =>
                      setNameEdit(e.target.value.toUpperCase().slice(0, 10))
                    }
                    placeholder="TUS INICIALES"
                    aria-label="Tus iniciales"
                  />
                  <button type="button" className="btn yellow" onClick={save}>
                    GUARDAR PUNTUACIÓN
                  </button>
                </div>
                {saved === "fail" && (
                  <div
                    role="alert"
                    style={{
                      color: "var(--magenta)",
                      fontFamily: "var(--mono)",
                      fontSize: 11,
                      marginTop: 8,
                    }}
                  >
                    NO SE PUDO GUARDAR EN ESTE NAVEGADOR
                  </div>
                )}
              </>
            ) : (
              <div className="toast-saved">▸ PUNTUACIÓN GUARDADA_</div>
            )}
            <div className="actions">
              <button type="button" className="btn" onClick={restart}>
                JUGAR DE NUEVO
              </button>
              <Link href="/juegos" className="btn magenta">
                VOLVER AL VAULT
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
