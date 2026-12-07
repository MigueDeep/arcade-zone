# SPEC 07 — Segundo juego real: CAÍDA (Tetris)

> **Status:** Aprovado
> **Depends on:** SPEC 05, SPEC 06
> **Date:** 2026-12-03
> **Objective:** Portar `references/started-games/03-tetris` a TypeScript como motor puro más un componente de canvas, y montarlo en `/juegos/caida/jugar` dentro del `GamePlayer`, con puntaje real guardado en `scores` y visible en `/salon`.

## Por qué existe este spec

`caida` ("Encaja las piezas antes de que el techo te aplaste") ya está en el catálogo (`lib/games.ts`, portada `cover-tetro`) y sembrado en la tabla `games` (SPEC 06), pero hoy `/juegos/caida/jugar` usa el simulador de puntaje al azar. `references/started-games/03-tetris` es un Tetris completo en JS plano (`game.js`, ~330 líneas, globals y `document.getElementById`) que no se puede usar tal cual en Next.js con TypeScript estricto.

SPEC 05 definió el contrato `ArenaProps` y portó ROCAS; SPEC 06 hizo el guardado y el Salón genéricos por `gameId`. Este spec reutiliza ambos: el motor y el canvas son nuevos, la plataforma solo recibe una línea en `ARENAS`. Es el primer juego **sin vidas** (`lives: null`) y con **repetición de teclas**, dos casos que el contrato ya admite o necesita cubrir en el componente.

## Alcance

**Dentro:**

- Motor en `lib/caida/engine.ts`: TypeScript puro, sin `document`, `window` ni React. Tablero 10×20, 8 piezas, rotación con _wall kicks_, gravedad por nivel, soft drop, hard drop, pieza fantasma, limpieza de líneas, puntuación y niveles, con la misma jugabilidad y constantes que `game.js`.
- Auto-repeat en el motor para `←` `→` `↓` (el original lo obtenía del auto-repeat del sistema operativo).
- Componente cliente `components/caida-canvas.tsx` con el patrón de `rocas-canvas.tsx`: canvas 800×600, bucle `requestAnimationFrame`, teclado, limpieza de listeners.
- Registro `caida: CaidaCanvas` en `ARENAS` de `components/game-player.tsx`.
- Canvas 800×600 (4:3): tablero de 300×600 centrado y vista previa `NEXT` en una columna a la derecha, dentro del canvas. Encaja en `.crt-screen` sin CSS nuevo ni cambios al marco.
- Mapeo a `ArenaStats`: `score` = puntaje del original, `lives: null` (el HUD muestra `—`), `level = floor(lines / 10) + 1`.
- Fin de partida: `isOver()` es `true` en cuanto una pieza nueva colisiona al aparecer; el modal `FIN DEL JUEGO` se abre de inmediato (sin retraso, no hay animación final).
- Guardado en `scores` con `game_id = 'caida'` (infraestructura de SPEC 06, sin cambios) y aparición en `/salon`.
- Controles: `←` `→` mover, `↑` o `X` rotar, `↓` bajar, `Espacio` caída, `P` pausa.
- Estilo fiel al original en tema oscuro: colores por pieza, brillo superior del bloque, cuadrícula tenue, fantasma al 20 %.

**Fuera de alcance (para specs futuros):**

- Controles táctiles en pantalla. En móvil el canvas se ve pero no es jugable sin teclado.
- Sonido y música (el original no tiene).
- HiDPI/retina del canvas.
- Teclas alternativas (WASD).
- Tema claro/oscuro del original (`theme-toggle`, `tetris-theme` en `localStorage`): solo se porta el tema oscuro.
- Contador `LINES` visible: el motor lo calcula para el nivel, pero no se muestra.
- Mejoras de jugabilidad: rotación antihoraria, _hold_, bolsa de 7 piezas, SRS, bloqueo con retardo, repetición de rotación y caída con la tecla mantenida.
- Normalizar a `dt` los quirks del original (ver Riesgos).
- Recolorear con la paleta neón de la plataforma.
- Cambios en `lib/games.ts` (texto, portada, `best`, `plays`), en la base de datos o en `SavedScore`.
- Tests automatizados (no hay runner configurado).
- Modificar o borrar `references/started-games/03-tetris`.

## Modelo de datos

El spec no agrega tablas, migraciones ni cambia `lib/arena.ts`. `caida` ya existe en `lib/games.ts` y en la tabla `games` (SPEC 06, `sort_order` 2).

```ts
// lib/caida/engine.ts  (sin DOM, sin React)
import type { ArenaEngine, ArenaInput } from "@/lib/arena";

export const WIDTH = 800;
export const HEIGHT = 600;
export const COLS = 10;
export const ROWS = 20;
export const BLOCK = 30;

export function createCaidaEngine(input: ArenaInput): ArenaEngine;
// stats(): { score, lives: null, level }
// isOver(): true cuando una pieza nueva colisiona al aparecer
```

Estado interno del motor (no se exporta): `board` (`ROWS × COLS`, `0` vacío, `1–8` índice de pieza), `current` y `next` (`{ type, shape, x, y }`), `score`, `lines`, `level`, `dropInterval`, `dropAccum`, temporizadores de auto-repeat, `over`.

Constantes copiadas tal cual de `game.js`:

| Constante           | Valor                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------ |
| Tablero / bloque    | 10 columnas × 20 filas, bloque 30 px (300×600)                                                         |
| Piezas              | `I` (4×4), `O` (2×2), `T`, `S`, `Z`, `J`, `L` (3×3) y `N` tuerca (anillo 3×3 con centro vacío)         |
| Elección de pieza   | 1 de 8 al azar, equiprobables (`Math.floor(Math.random() * 8) + 1`)                                    |
| Aparición           | `x = floor(COLS / 2) - floor(ancho / 2)`, `y = 0`                                                      |
| Colores             | `#4dd0e1` I, `#ffd54f` O, `#ba68c8` T, `#81c784` S, `#e57373` Z, `#90caf9` J, `#ffb74d` L, `#9e9e9e` N |
| Rotación            | horaria (transponer + invertir filas); _wall kicks_ en orden `[0, -1, 1, -2, 2]` columnas              |
| Puntos por líneas   | `[0, 100, 300, 500, 800]` × nivel (el nivel vigente antes de recalcularlo)                             |
| Puntos por caída    | soft drop +1 por fila bajada; hard drop +2 por celda recorrida                                         |
| Nivel               | `floor(lines / 10) + 1`                                                                                |
| Gravedad            | `dropInterval = max(0.1, 1 - (level - 1) * 0.09)` s (1000 ms en nivel 1, 100 ms desde el nivel 11)     |
| Vista previa `NEXT` | cuadrícula 4×4 de bloques de 30 px, la pieza centrada con `floor((4 - ancho) / 2)`                     |
| Fantasma            | misma pieza proyectada hasta colisionar, `globalAlpha = 0.2`                                           |

Constantes nuevas (equivalen al auto-repeat del sistema operativo que el original usaba sin saberlo):

| Constante      | Valor  | Uso                                                              |
| -------------- | ------ | ---------------------------------------------------------------- |
| `REPEAT_DELAY` | 0.17 s | Espera tras la primera pulsación de `←` `→` `↓` antes de repetir |
| `REPEAT_RATE`  | 0.05 s | Intervalo entre repeticiones mientras la tecla sigue mantenida   |

Disposición del canvas 800×600:

| Elemento    | Posición / tamaño                                                                    |
| ----------- | ------------------------------------------------------------------------------------ |
| Fondo       | relleno `#0f0f17` en todo el canvas                                                  |
| Tablero     | `x = 250`, `y = 0`, 300×600, fondo `#1a1a25`, cuadrícula `#22222e` a 0.5 px          |
| Caja `NEXT` | `x = 580`, `y = 40`, 120×120, fondo `#1a1a25`, borde `#2a2a3a`; rótulo `NEXT` encima |

Convenciones:

- `engine.ts` no importa React ni toca `window`/`document`. Todo lo del navegador vive en `caida-canvas.tsx`. El motor dibuja con `fillRect` (sin `clearRect`, para no depender del CSS) y no lee variables CSS: el color de la cuadrícula es una constante.
- El motor **no dibuja** puntaje, nivel, `LINES`, `GAME OVER` ni `PAUSA`: son del HUD y del modal de `GamePlayer`. Solo conserva en el canvas el tablero, la pieza fantasma y la vista previa `NEXT` con su rótulo, que son información propia de la mecánica.
- El original no tiene `dt` en la caída salvo `dropAccum`: el motor acumula `dt` (segundos) y, al superar `dropInterval`, reinicia `dropAccum = 0` (no resta), como el original.
- Auto-repeat (solo `←` `→` `↓`, cada tecla con su temporizador): `input.pressed(code)` ejecuta la acción y arma `REPEAT_DELAY`; si no hay pulsación nueva y `input.held` contiene la tecla, el temporizador baja con `dt` y repite la acción cada `REPEAT_RATE`. `↑`/`KeyX` (rotar) y `Space` (hard drop) usan solo `pressed`, una vez por pulsación.
- `↓` con la pieza apoyada la fija de inmediato (`lockPiece`), igual que `softDrop()` del original.
- Tras `isOver()`, `update` no hace nada y `draw` sigue pintando el tablero final.
- `caida-canvas.tsx` no hace `setState` por fotograma; llama `onStats` solo si cambió `score`, `lives` o `level`. Su `reset()` pone `lastStats = null` antes de `report()` para que cada partida nueva notifique siempre (ver Riesgos).

## Plan de implementación

Antes del paso 1: leer en `node_modules/next/dist/docs/01-app/` las guías de componentes cliente y las reglas de `cacheComponents` (ver CLAUDE.md y AGENTS.md). No hay diseño visual nuevo ni portada nueva: se reutilizan `.crt`, `.crt-screen`, `.game-canvas` y el modal existentes, así que no hace falta `/frontend-design`.

Cada paso deja la app ejecutable. Al terminar cada paso con código, `npm run lint` pasa (lint de `app`, `components` y `lib`; `references/` tiene errores previos ajenos).

1. Crear `lib/caida/engine.ts` portando `game.js`: constantes, `PIECES`/`COLORS`, `createBoard`, `randomPiece`, `collide`, `rotateCW`, `tryRotate`, `merge`, `clearLines`, `ghostY`, `hardDrop`, `softDrop`, `lockPiece`, `spawn`, auto-repeat y `createCaidaEngine(input)` con `update`, `draw`, `stats`, `isOver` y `reset`. Se eliminan los globals, `document.getElementById`, el HUD HTML, el overlay, `init()` por botón, el tema claro/oscuro y `getComputedStyle`. Verificación: `npm run lint` y `npm run build` pasan; `grep -E "document|window|react" lib/caida/engine.ts` no devuelve nada.
2. Crear `components/caida-canvas.tsx` (`"use client"`) copiando el patrón de `rocas-canvas.tsx`: `<canvas width={WIDTH} height={HEIGHT} className="game-canvas" role="img" aria-label="Juego CAÍDA">`, refs para callbacks y `running`, un `useEffect([])` con `keydown`/`keyup`/`blur` y `requestAnimationFrame` (`dt = min((ts - last) / 1000, 0.05)`), `GAME_KEYS = ArrowLeft, ArrowRight, ArrowUp, ArrowDown, Space, KeyX`, `P` llama `onTogglePause` ignorando `e.repeat`, `preventDefault` solo con `running` y fuera de `input`/`textarea`/`select`/`contentEditable`, `onGameOver` una sola vez, `reset()` con `lastStats = null`. Aún no está montado. Verificación: `npm run lint` pasa.
3. Registrar `caida: CaidaCanvas` en `ARENAS` de `components/game-player.tsx` (import + una línea). Verificar con `list_tables`/`execute_sql` que la fila `caida` existe en `games`. Verificación: `/juegos/caida/jugar` muestra el Tetris real con `Vidas —`; `/juegos/serpentina/jugar` (otro juego con simulador) sigue igual; ROCAS sigue igual.
4. Verificación manual completa contra los criterios de aceptación, borrado de las filas de prueba en `scores` con `execute_sql` y `npm run build`.

## Criterios de aceptación

- [ ] `npm run lint` termina sin errores en el código de la app.
- [ ] `npm run build` termina sin errores con `cacheComponents` y `partialPrefetching` activos.
- [ ] `lib/caida/engine.ts` no contiene `document`, `window` ni imports de React.
- [ ] `/juegos/caida/jugar` muestra un canvas 800×600 con el tablero 10×20 vacío centrado (de `x = 250` a `x = 550`), una pieza en la fila superior y la caja `NEXT` con la siguiente pieza a la derecha.
- [ ] La pieza aparece centrada en `x = floor(10 / 2) - floor(ancho / 2)` y baja una fila por `dropInterval` (1 s en el nivel 1).
- [ ] `←` y `→` mueven una columna y no atraviesan las paredes ni bloques fijados; mantenerlas más de 0.17 s repite cada 0.05 s.
- [ ] `↑` y `X` rotan en sentido horario una vez por pulsación (sin repetir al mantener); junto a una pared la pieza rota con _wall kick_ (`0, -1, 1, -2, 2`), y si ninguno cabe no rota.
- [ ] `↓` baja una fila y suma 1 punto por fila; mantenerla repite cada 0.05 s; con la pieza apoyada la fija de inmediato.
- [ ] `Espacio` baja la pieza hasta el fondo, suma 2 puntos por celda recorrida y la fija, una vez por pulsación.
- [ ] Se dibuja la pieza fantasma al 20 % de opacidad donde caerá la pieza actual.
- [ ] Se generan las 8 piezas (`I O T S Z J L` y la tuerca gris `N` 3×3 con centro vacío), cada una con su color.
- [ ] Limpiar 1, 2, 3 o 4 líneas suma 100, 300, 500 u 800 puntos multiplicados por el nivel vigente; las filas completas desaparecen y las de arriba bajan.
- [ ] El nivel es `floor(lines / 10) + 1`: tras la 10.ª línea el HUD `Nivel` muestra `02` y la caída es de 0.91 s; desde el nivel 11 el intervalo se queda en 0.1 s.
- [ ] El HUD `Puntuación` refleja el estado real y `Vidas` muestra `—` durante toda la partida, también tras `FIN` con 0 puntos y `JUGAR DE NUEVO`.
- [ ] Cuando una pieza nueva colisiona al aparecer, se abre de inmediato el modal `FIN DEL JUEGO` con el puntaje real y la partida queda detenida (la pieza no sigue bajando).
- [ ] `FIN` abre el modal con el puntaje actual y detiene el motor.
- [ ] `JUGAR DE NUEVO` reinicia tablero, puntaje, nivel y piezas; ninguna tecla de juego (`Espacio`, flechas, `X`) reinicia por sí sola.
- [ ] `PAUSA` y la tecla `P` congelan el juego (la pieza no baja ni se mueve); `REANUDAR` continúa sin salto. En pausa las flechas y `Espacio` vuelven a hacer scroll.
- [ ] Con las flechas y `Espacio` en juego la página no hace scroll; con el modal abierto se escriben las iniciales sin que el juego reaccione ni se mueva el scroll.
- [ ] Si se mantiene `←` y se cambia de pestaña (`blur`) o se pausa, al volver la pieza no sigue moviéndose sola (sin teclas atascadas).
- [ ] Salir con `SALIR`, volver y entrar de nuevo deja un solo bucle (la pieza no baja el doble de rápido) y sin listeners duplicados.
- [ ] `GUARDAR PUNTUACIÓN` inserta una fila en `scores` con `game_id = 'caida'`, el nombre de la sesión y el puntaje del modal, y muestra `▸ PUNTUACIÓN GUARDADA_`; `av_scores` también contiene la entrada.
- [ ] Doble clic rápido en `GUARDAR PUNTUACIÓN` inserta una sola fila.
- [ ] `/salon`, pestaña `CAÍDA`, muestra la puntuación guardada como `#01` (si es la mejor).
- [ ] `/juegos/serpentina/jugar` (simulador) y ROCAS siguen igual.
- [ ] A 375 px de ancho `/juegos/caida/jugar` no tiene scroll horizontal y el canvas conserva la relación 4:3.
- [ ] No hay errores ni advertencias en la consola del navegador en `/juegos/caida/jugar`, `/salon` y `/juegos`.
- [ ] Al terminar, `scores` no contiene las filas de prueba de este spec.

## Decisiones tomadas y descartadas

- **Sí:** reemplazar el simulador de `caida` en lugar de crear un juego nuevo. `caida` ya es el juego de piezas del catálogo y está en `games`: no hace falta migración ni portada, y no se duplica el catálogo.
- **No:** juego nuevo con id `tetris`. Duplicaría a CAÍDA y exigiría catálogo, portada con `/frontend-design` y migración de siembra.
- **Sí:** `lives: null`. Tetris no tiene vidas; el HUD ya soporta `—` desde `lib/arena.ts`.
- **Sí:** `score` es el puntaje del original y `level = floor(lines / 10) + 1`. Fidelidad al original; el HUD de la plataforma ya tiene `Nivel`.
- **Sí:** modal de fin inmediato, sin retraso. A diferencia de ROCAS no hay explosión final que ver; el tablero lleno queda visible detrás del modal.
- **No:** retraso de 1 s antes del modal. Añade una fase al motor sin que el original la tenga.
- **Sí:** conservar la pieza `N` (tuerca) con 1/8 de probabilidad. Es parte de la jugabilidad del original; quitarla sería un cambio.
- **No:** quitar la tuerca ni pasar a las 7 piezas clásicas. Cambio de jugabilidad no pedido.
- **Sí:** `NEXT` dibujado dentro del canvas. Es información de la mecánica sin hueco en el HUD, igual que el contador `3x` de ROCAS.
- **No:** mostrar `LINES`. Solo sirve para el nivel y el HUD de la plataforma no tiene ese campo; ampliarlo toca `GamePlayer` para todos los juegos.
- **No:** solo tablero sin `NEXT`. El jugador perdería la información de la siguiente pieza.
- **Sí:** canvas 800×600 (4:3) con el tablero 300×600 centrado y `NEXT` a la derecha. Cabe en `.crt-screen` sin clase nueva ni cambios al marco CRT, y el escalado por CSS mantiene 4:3 a 375 px.
- **No:** canvas 450×600 con `object-fit: contain`. Requiere CSS modificador y deja barras laterales dentro del CRT.
- **Sí:** auto-repeat en el motor para `←` `→` `↓` (0.17 s de retardo, 0.05 s de intervalo). El original dependía del auto-repeat del sistema operativo; el contrato da `pressed()` una sola vez por pulsación y sin repetición la jugabilidad se sentiría peor.
- **No:** una acción por pulsación para el movimiento. Fuerza a pulsar cada columna y cada fila de bajada.
- **Sí:** rotar (`↑`/`X`) y caída (`Espacio`) una vez por pulsación. En el original también repetían con el auto-repeat del sistema; hacerlas por pulsación evita rotaciones y hard drops en cadena accidentales. Es la única diferencia de jugabilidad y se acepta de forma explícita.
- **Sí:** `X` además de `↑` para rotar, como el original.
- **Sí:** `preventDefault` en `←` `→` `↑` `↓` `Espacio` solo con el juego en marcha y fuera de inputs (el original solo lo hacía con `Espacio`). Sin él la página haría scroll al jugar; con la regla de SPEC 05 el input de iniciales y el scroll en pausa siguen funcionando.
- **Sí:** solo tema oscuro, con la paleta y los colores del original. Evita portar el toggle y `getComputedStyle(document.body)`, que el motor puro no puede usar.
- **No:** recolorear con la paleta neón. Sería diseño nuevo.
- **Sí:** el motor rellena con `fillRect` en lugar de `clearRect`. El fondo del tablero y de `NEXT` vive en el canvas, no en CSS.
- **No:** WASD, táctil, HiDPI, sonido, hold, 7-bag, SRS ni rotación antihoraria. Diseño nuevo o ajeno al port fiel.
- **Sí:** conservar los quirks del original (`dropAccum` se reinicia a 0 al caer, la gravedad no usa `dt` fino, `↓` apoyada fija al instante) y anotarlos en Riesgos.
- **Sí:** el guardado y el Salón no cambian: ya son genéricos por `gameId` (SPEC 06).

## Riesgos identificados

| Riesgo                                                                                                                                                                                                        | Mitigación                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GamePlayer.restart()` pone `lives = 3` y `rocas-canvas` solo notifica si las stats cambian: si la partida terminó con `FIN` a 0 puntos / nivel 1 / `lives: null`, el HUD mostraría 3 corazones al reiniciar. | `reset()` de `caida-canvas.tsx` pone `lastStats = null` antes de `report()`; criterio de aceptación dedicado (`Vidas` sigue en `—` tras `FIN` con 0 puntos y `JUGAR DE NUEVO`). |
| El auto-repeat (0.17 s / 0.05 s) es una aproximación del repeat del sistema operativo, que varía por usuario y plataforma.                                                                                    | Se documenta como constantes del motor (`REPEAT_DELAY`, `REPEAT_RATE`); ajustables en un spec posterior.                                                                        |
| Mantener `↓` con auto-repeat fija la pieza al apoyarse y baja las siguientes sin soltarla (el original se comportaba igual con el repeat del SO).                                                             | Se conserva por fidelidad; anotado. Un spec posterior puede exigir soltar la tecla tras fijar.                                                                                  |
| `dropAccum = 0` (en vez de restar) y gravedad por fotograma acumulado: a otras tasas de refresco el intervalo real puede variar hasta un fotograma.                                                           | Se conserva por fidelidad; imperceptible a 1 s de intervalo y con tope `dt = 0.05`. Un spec posterior lo normaliza.                                                             |
| En el original `loop` no limita `dt`: tras una pausa larga caía varias filas.                                                                                                                                 | `dt` con tope 0.05 s y `last = null` al pausar, como el resto de arenas.                                                                                                        |
| En desarrollo, React Strict Mode monta el efecto dos veces y duplica el bucle o los listeners.                                                                                                                | El efecto devuelve una limpieza completa; criterio de navegar y volver.                                                                                                         |
| Teclas atascadas al perder foco o pausar (`keyup` nunca llega) y temporizadores de repeat sin reiniciar.                                                                                                      | `held` y `just` se vacían en `blur` y con `running = false`; el motor reinicia los temporizadores cuando una tecla deja de estar en `held`.                                     |
| Tras `isOver()`, `just` conserva pulsaciones sin consumir.                                                                                                                                                    | `reset()` del canvas vacía `held` y `just`; el motor ignora `update` en game over.                                                                                              |
| El texto del catálogo de CAÍDA no menciona la pieza `N` (tuerca) ni el auto-repeat.                                                                                                                           | Se deja el copy tal cual (`lib/games.ts` fuera de alcance); anotado para un spec de contenido.                                                                                  |
| `best` y `plays` de CAÍDA en `lib/games.ts` son mock.                                                                                                                                                         | Comportamiento actual de la plataforma; el ranking real vive en `/salon`.                                                                                                       |
| Puntaje manipulable (clave pública, sin Auth).                                                                                                                                                                | Aceptado hasta el spec de Auth; el `CHECK` de `scores` limita el rango (0 a 9 999 999).                                                                                         |
| Las filas de prueba creadas al verificar quedan en producción.                                                                                                                                                | El paso 4 las borra con `execute_sql` (el rol anónimo no puede) y verifica que `scores` quedó limpio.                                                                           |

## Qué **no** está en este spec

- Controles táctiles y aviso de teclado en móvil.
- Sonido, WASD, HiDPI y recoloreo neón.
- Tema claro/oscuro del original y contador `LINES` visible.
- Mejoras de jugabilidad (hold, 7-bag, SRS, rotación antihoraria, bloqueo con retardo).
- Normalizar los quirks de tiempo del original.
- Cambios a `lib/games.ts`, a la base de datos o a `lib/arena.ts`.
- Motores reales para los otros 6 juegos del catálogo con simulador.
- Tests automatizados.

Cada uno de estos puntos, si se aborda, va en su propio spec.
