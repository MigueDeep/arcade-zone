# Juegos de Arcade Vault

Juegos registrados en la tabla `games` de Supabase, ordenados por `sort_order`.

| #   | ID              | Título        | Categoría | Motor                     |
| --- | --------------- | ------------- | --------- | ------------------------- |
| 1   | `bloque-buster` | BLOQUE BUSTER | ARCADE    | Real (Arkanoid, SPEC 08)  |
| 2   | `caida`         | CAÍDA         | PUZZLE    | Real (Tetris, SPEC 07)    |
| 3   | `serpentina`    | SERPENTINA    | ARCADE    | Real (Snake, SPEC 09)     |
| 4   | `gloton`        | GLOTÓN        | ARCADE    | Simulador de puntaje      |
| 5   | `invasores`     | INVASORES     | SHOOTER   | Simulador de puntaje      |
| 6   | `rocas`         | ROCAS         | SHOOTER   | Real (Asteroids, SPEC 05) |
| 7   | `ranaria`       | RANARIA       | ARCADE    | Simulador de puntaje      |
| 8   | `duelo-pixel`   | DUELO PIXEL   | VERSUS    | Simulador de puntaje      |

## Notas

- **Motor real**: lógica en `lib/<id>/engine.ts` y canvas en `components/<id>-canvas.tsx`, registrado en `ARENAS` de `components/game-player.tsx`.
- **Simulador de puntaje**: aún sin motor propio; `GamePlayer` genera un puntaje aleatorio.
