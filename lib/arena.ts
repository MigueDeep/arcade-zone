// Contrato entre GamePlayer y un juego con motor real.
// Sin React ni acceso al navegador: lo importan motores y componentes por igual.

export interface ArenaStats {
  score: number;
  /** null = el juego no tiene vidas (el HUD muestra "—"). */
  lives: number | null;
  level: number;
}

export interface ArenaInput {
  /** Teclas mantenidas, por `KeyboardEvent.code` (p. ej. "ArrowLeft"). */
  held: ReadonlySet<string>;
  /** true una sola vez por pulsación; consume el evento. */
  pressed(code: string): boolean;
  /**
   * Opcional. Última posición X del puntero en coordenadas lógicas del canvas
   * desde la llamada anterior, o null si no se movió. Consume el valor.
   */
  takePointerX?(): number | null;
}

export interface ArenaEngine {
  /** dt en segundos (el llamador lo limita a 0.05). */
  update(dt: number): void;
  /** Dibuja solo el juego; el HUD y el fin de partida son de GamePlayer. */
  draw(ctx: CanvasRenderingContext2D): void;
  stats(): ArenaStats;
  /** true cuando la partida terminó y GamePlayer debe abrir el modal. */
  isOver(): boolean;
  /** Nueva partida. */
  reset(): void;
}

/** Props que GamePlayer pasa al componente de arena de cada juego. */
export interface ArenaProps {
  /** Cambia en cada partida nueva; el motor se reinicia cuando cambia. */
  runId: number;
  /** false con pausa o con el modal abierto: el motor no avanza. */
  running: boolean;
  /** Solo cuando score, lives o level cambian. */
  onStats(stats: ArenaStats): void;
  /** Una vez por partida. */
  onGameOver(): void;
  /** Tecla P. */
  onTogglePause(): void;
}
