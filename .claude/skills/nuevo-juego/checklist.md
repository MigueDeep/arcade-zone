# Checklist para integrar un juego

Conocimiento reutilizable que el spec generado debe reflejar. Fuente: SPEC 05 (motor + canvas) y SPEC 06 (Supabase + Salón).

## 1. Contrato (`lib/arena.ts`, ya existe)

- `ArenaStats { score; lives: number | null; level }` — `lives: null` si el juego no tiene vidas (el HUD muestra `—`).
- `ArenaInput { held; pressed(code) }` — teclas por `KeyboardEvent.code`; `pressed` devuelve true una vez por pulsación.
- `ArenaEngine { update(dt); draw(ctx); stats(); isOver(); reset() }`.
- `ArenaProps { runId; running; onStats; onGameOver; onTogglePause }`.

Reglas:

- El motor vive en `lib/<id>/engine.ts`: TypeScript puro, **sin `document`, `window` ni React**. Verificación: `grep -E "document|window|react" lib/<id>/engine.ts` no devuelve nada.
- El motor exporta `createXEngine(input: ArenaInput): ArenaEngine`, más `WIDTH`/`HEIGHT` lógicos.
- El motor **no dibuja** puntaje, nivel, vidas ni `GAME OVER`: eso es del HUD y del modal de `GamePlayer`. Solo conserva en el canvas la información propia de la mecánica (p. ej. el contador `3x` de ROCAS).
- Al portar de `references/`: mismas constantes y jugabilidad; se eliminan globals, `document.getElementById`, audio, HUD y reinicio por tecla.
- Sin cambios de jugabilidad al portar. Si algo del original es sospechoso (p. ej. fricción por fotograma), se conserva y se anota en Riesgos.

## 2. Componente de arena (`components/<id>-canvas.tsx`, `"use client"`)

Copiar el patrón de `components/rocas-canvas.tsx`:

- `<canvas width={WIDTH} height={HEIGHT} className="game-canvas" role="img" aria-label="Juego …">`.
- Refs para callbacks (`callbacks.current = {...}` en un efecto sin deps) y para `running`, para no reiniciar el bucle.
- Al pasar `running` a false: vaciar `held` y `just` (evita teclas atascadas).
- Un único `useEffect([])` crea el motor, registra `keydown`/`keyup`/`blur` en `window` y corre `requestAnimationFrame`; devuelve limpieza que cancela el RAF y quita **todos** los listeners (Strict Mode monta dos veces).
- `dt = min((ts - last) / 1000, 0.05)`; `last = null` mientras `running` es false, para que no haya salto al reanudar.
- `preventDefault` solo con `running` y fuera de `input`/`textarea`/`select`/`contentEditable`; así el input de iniciales del modal y el scroll de la página no se rompen.
- `P` llama a `onTogglePause` (ignorar `e.repeat`).
- `onStats` solo si cambió `score`, `lives` o `level` (sin `setState` por fotograma).
- `onGameOver` una sola vez por partida (`overSent`), cuando `engine.isOver()`.
- `runId` distinto → `engine.reset()` sin recrear canvas ni listeners.
- Si el original usa mouse: convertir con `getBoundingClientRect()` y el cociente `canvas.width / rect.width`; el canvas se escala por CSS.

## 3. Registro en la plataforma

- Una línea en `ARENAS` de `components/game-player.tsx`: `<id>: <X>Canvas`. `GamePlayer` ya toma `score`/`lives`/`level`, desactiva el simulador, abre el modal en `onGameOver` y guarda.
- `.game-canvas` (en `app/globals.css`) ya llena `.crt-screen` (4:3). Si el juego no es 4:3, el spec debe proponer una clase modificadora con `object-fit: contain` sin tocar el marco CRT; si es muy vertical (p. ej. 300×600), decidir el encuadre antes de implementar.

## 4. Catálogo y leaderboard (Supabase)

El guardado y el Salón son genéricos: `insertScore`, `fetchLeaderboard` y `fetchPlayerBest` (`lib/supabase/scores.ts`) reciben el `gameId`. La tabla `scores` tiene FK a `games(id)`.

- **Juego que ya está en `lib/games.ts` y en la tabla `games`** (los 8 originales): no se necesita migración. Verificar con `list_tables`/`execute_sql`.
- **Juego nuevo** (id que no está): el spec debe incluir
  - entrada en `lib/games.ts` (`id`, `title`, `short`, `long`, `cat`, `cover`, `color`, `best`, `plays`),
  - clase `cover-*` en `app/globals.css` (diseño: `/frontend-design`),
  - migración `seed_game_<id>` con `apply_migration`: `insert into public.games (id, title, category, sort_order) values ('<id>', '<TÍTULO>', '<CAT>', (select max(sort_order)+1 from public.games));`
  - regenerar `lib/supabase/database.types.ts` solo si cambia el esquema (una siembra no lo cambia).
- Sin la fila en `games`, `insertScore` falla por la FK y el modal muestra `GUARDADA SOLO EN ESTE DISPOSITIVO`.
- Las filas de prueba creadas al verificar se borran con `execute_sql` al terminar (el rol anónimo no puede borrar).

## 5. Plan de implementación estándar

Cada paso deja la app ejecutable y `npm run lint` pasa (lint de `app`, `components`, `lib`; `references/` tiene errores previos ajenos).

0. Antes del paso 1: leer en `node_modules/next/dist/docs/01-app/` las guías de componentes cliente y las reglas de `cacheComponents` (CLAUDE.md/AGENTS.md).
1. Crear `lib/<id>/engine.ts` portando la lógica. Verificación: lint, build y el `grep` de pureza.
2. Crear `components/<id>-canvas.tsx` cumpliendo `ArenaProps`. Aún sin montar.
3. (Solo si no es 4:3 o hay estilos nuevos) CSS del encuadre.
4. Registrar en `ARENAS`; si el juego es nuevo, catálogo + portada + migración de siembra. Verificación: `/juegos/<id>/jugar` muestra el juego real; otro juego con simulador sigue igual.
5. Verificación manual completa contra los criterios, limpieza de filas de prueba y `npm run build`.

## 6. Criterios de aceptación base

Adaptar valores concretos (constantes, teclas, puntos) al juego:

- [ ] `npm run lint` sin errores en el código de la app.
- [ ] `npm run build` sin errores con `cacheComponents` y `partialPrefetching` activos.
- [ ] `lib/<id>/engine.ts` no contiene `document`, `window` ni imports de React.
- [ ] `/juegos/<id>/jugar` muestra el canvas con el estado inicial del juego original.
- [ ] Cada control definido funciona; se detallan las reglas de puntuación, vidas y nivel con valores concretos.
- [ ] El HUD (`Puntuación`, `Vidas`, `Nivel`) refleja el estado real; si no hay vidas, `Vidas` muestra `—`.
- [ ] Al terminar la partida se abre `FIN DEL JUEGO` con el puntaje real y la partida queda detenida.
- [ ] `FIN` abre el modal con el puntaje actual y detiene el motor.
- [ ] `JUGAR DE NUEVO` reinicia todo; ninguna tecla de juego reinicia por sí sola.
- [ ] `PAUSA` y la tecla `P` congelan el juego; `REANUDAR` continúa sin saltos. En pausa las flechas y `Espacio` vuelven a hacer scroll.
- [ ] Con el modal abierto se escriben las iniciales sin que el juego reaccione ni se mueva el scroll.
- [ ] Salir con `SALIR`, volver y entrar de nuevo deja un solo bucle y sin listeners duplicados.
- [ ] `GUARDAR PUNTUACIÓN` inserta una fila en `scores` con `game_id = '<id>'`, el nombre de la sesión y el puntaje del modal, y muestra `▸ PUNTUACIÓN GUARDADA_`; `av_scores` también contiene la entrada.
- [ ] Doble clic rápido en `GUARDAR PUNTUACIÓN` inserta una sola fila.
- [ ] `/salon`, pestaña del juego, muestra la puntuación guardada como `#01` (si es la mejor).
- [ ] Los demás juegos siguen igual (los que usan simulador conservan el simulador).
- [ ] A 375 px de ancho no hay scroll horizontal y el canvas conserva su relación de aspecto.
- [ ] Sin errores ni advertencias en consola en `/juegos/<id>/jugar`, `/salon` y `/juegos`.

Si el juego es nuevo, añadir: aparece en `/juegos` con su portada, la pestaña existe en `/salon` y la fila de `games` tiene el `sort_order` siguiente.

## 7. Riesgos típicos

| Riesgo                                                                      | Mitigación                                                                       |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Fricción o física por fotograma (no por `dt`): distinta velocidad a 144 Hz. | Conservar por fidelidad; un spec posterior lo normaliza.                         |
| React Strict Mode duplica bucle o listeners.                                | Limpieza completa del efecto; criterio de navegar y volver.                      |
| Teclas atascadas al perder foco o pausar.                                   | `held` se vacía en `blur` y con `running = false`.                               |
| `dt` enorme tras una pausa.                                                 | `last = null` al pausar y tope de 0.05 s.                                        |
| Demasiados `setState` por fotograma.                                        | `onStats` solo ante cambios.                                                     |
| Canvas no 4:3 deformado en `.crt-screen`.                                   | Decidir el encuadre en el spec (`object-fit: contain`).                          |
| `games` en BD desincronizada de `lib/games.ts`.                             | Todo juego nuevo incluye su migración de siembra.                                |
| Filas de prueba en producción.                                              | Borrarlas con `execute_sql` al final del paso 5.                                 |
| El original usa audio, mouse o módulos extra.                               | Preguntarlo en la Fase 2 y dejarlo dentro o fuera de alcance de forma explícita. |
| Puntaje manipulable (clave pública, sin Auth).                              | Aceptado hasta el spec de Auth; el `CHECK` limita el rango.                      |
