# SPEC 08 — Tercer juego real: BLOQUE BUSTER (Arkanoid)

> **Status:** Aprovado
> **Depends on:** SPEC 05, SPEC 06
> **Date:** 2026-12-07
> **Objective:** Portar `references/started-games/04-arkanoid` a TypeScript como motor puro más un componente de canvas, y montarlo en `/juegos/bloque-buster/jugar` dentro del `GamePlayer`, con puntaje real guardado en `scores` y visible en `/salon`.

## Por qué existe este spec

`bloque-buster` ("Rebota la pelota y destruye muros de neón") ya está en el catálogo (`lib/games.ts`, portada `cover-bricks`) y sembrado en la tabla `games` (SPEC 06), pero hoy `/juegos/bloque-buster/jugar` usa el simulador de puntaje al azar. `references/started-games/04-arkanoid` es un Arkanoid completo en JS plano (`game.js` ~270 líneas, `levels.js`, `assets/spritesheet.js`, globals y `document.getElementById`) que no se puede usar tal cual en Next.js con TypeScript estricto.

SPEC 05 definió el contrato `ArenaProps` y portó ROCAS; SPEC 06 hizo el guardado y el Salón genéricos por `gameId`; SPEC 07 portó CAÍDA. Este spec reutiliza todo eso: el motor y el canvas son nuevos y la plataforma solo recibe una línea en `ARENAS`. Introduce tres casos que los juegos anteriores no tenían:

- **Puntero (mouse):** el original mueve la paleta con `mousemove`. El contrato `ArenaInput` solo conoce teclas, así que se amplía con un método opcional.
- **Sprites:** el original dibuja con un spritesheet PNG. El motor es puro (sin `Image` ni `document`), así que el componente carga la imagen y se la da al motor.
- **Niveles y victoria:** 5 niveles con patrones de bloques; limpiar el 5.º termina la partida con victoria.

## Alcance

**Dentro:**

- Motor en `lib/bloque-buster/engine.ts` y niveles en `lib/bloque-buster/levels.ts`: TypeScript puro, sin `document`, `window` ni React. Paleta, pelota, bloques por nivel, colisiones AABB, explosión de 4 frames, vidas, niveles y victoria, con la misma jugabilidad y constantes que `game.js` y `levels.js`.
- Ampliar `ArenaInput` (`lib/arena.ts`) con `takePointerX?(): number | null`, opcional para no tocar ROCAS ni CAÍDA.
- Spritesheet copiado a `public/games/bloque-buster/spritesheet-breakout.png` (copia; `references/` no se toca).
- Componente cliente `components/bloque-buster-canvas.tsx` con el patrón de `rocas-canvas.tsx`: canvas 800×600, bucle `requestAnimationFrame`, teclado, mouse, carga del spritesheet, limpieza de listeners.
- Registro `"bloque-buster": BloqueBusterCanvas` en `ARENAS` de `components/game-player.tsx`.
- Canvas 800×600 (4:3), el mismo que el original: encaja en `.crt-screen` sin CSS nuevo ni cambios al marco.
- Mapeo a `ArenaStats`: `score` = 10 por bloque (acumulado en los 5 niveles), `lives` = 3 → 0, `level` = nivel actual (1–5).
- Fin de partida: `isOver()` es `true` al perder la última pelota **o** al limpiar el último bloque del nivel 5 (victoria). El modal `FIN DEL JUEGO` se abre de inmediato en ambos casos.
- Guardado en `scores` con `game_id = 'bloque-buster'` (infraestructura de SPEC 06, sin cambios) y aparición en `/salon`.
- Controles: `←` `→` mueven la paleta (400 px/s), el mouse sobre el canvas la coloca, `P` pausa.
- Estilo fiel al original: sprites del spritesheet sobre fondo negro `#000`.

**Fuera de alcance (para specs futuros):**

- Controles táctiles en pantalla. En móvil el canvas se ve pero no es jugable sin teclado ni mouse.
- Sonido (`ball-bounce.mp3`, `break-sound.mp3`): no se copian ni se reproducen.
- `Escape` como tecla de pausa y el selector de nivel (botones 1–5) del overlay de pausa del original.
- HiDPI/retina del canvas.
- Teclas alternativas (WASD, `A`/`D`).
- Mejoras de jugabilidad: ángulo de rebote según el punto de impacto en la paleta, bonus de victoria, power-ups, saque manual de la pelota, colisión por lado del bloque.
- Normalizar a `dt` los quirks del original (ver Riesgos).
- Recolorear con la paleta neón de la plataforma.
- Cambios en `lib/games.ts` (texto, portada, `best`, `plays`), en la base de datos o en `SavedScore`.
- Tests automatizados (no hay runner configurado).
- Modificar o borrar `references/started-games/04-arkanoid`.

## Modelo de datos

El spec no agrega tablas ni migraciones. `bloque-buster` ya existe en `lib/games.ts` y en la tabla `games` (SPEC 06). El único cambio de contrato es un método opcional en `ArenaInput`.

```ts
// lib/arena.ts  (cambio)
export interface ArenaInput {
  held: ReadonlySet<string>;
  pressed(code: string): boolean;
  /**
   * Opcional. Última posición X del puntero en coordenadas lógicas del canvas
   * desde la llamada anterior, o null si no se movió. Consume el valor.
   */
  takePointerX?(): number | null;
}
```

```ts
// lib/bloque-buster/engine.ts  (sin DOM, sin React)
import type { ArenaEngine, ArenaInput } from "@/lib/arena";

export const WIDTH = 800;
export const HEIGHT = 600;

/** Devuelve el spritesheet cuando ya cargó, o null mientras no. */
export type SheetGetter = () => CanvasImageSource | null;

export function createBloqueBusterEngine(
  input: ArenaInput,
  getSheet: SheetGetter,
): ArenaEngine;
// stats(): { score, lives, level }  (lives 3 → 0, level 1–5)
// isOver(): true al perder la última pelota o al limpiar el nivel 5
```

```ts
// lib/bloque-buster/levels.ts  (sin DOM, sin React)
export type BlockColor =
  "gray" | "red" | "yellow" | "cyan" | "magenta" | "hotpink" | "green";

export interface LevelBlock {
  col: number;
  row: number;
  color: BlockColor;
}
export interface Level {
  speed: number;
  blocks: LevelBlock[];
}

export const LEVELS: Level[]; // 5 niveles
```

`CanvasImageSource` es un tipo de `lib.dom` que se borra al compilar: no introduce `document` ni `window` en el motor.

Estado interno del motor (no se exporta): `paddle { x, y, w, h }`, `ball { x, y, w, h, vx, vy }`, `blocks[]` (`x, y, w, h, color, alive`), `explosions[]` (`x, y, w, h, color, elapsed`), `score`, `lives`, `currentLevel`, `state` (`"playing" | "gameover" | "win"`).

Constantes copiadas tal cual de `game.js`, `levels.js` y `spritesheet.js`:

| Constante           | Valor                                                                                                                      |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Canvas              | 800×600, fondo `#000`                                                                                                      |
| Paleta              | `w = 81`, `h = 14`, `y = 560`, centrada al inicio (`x = (800 - 81) / 2`), velocidad `400` px/s                             |
| Pelota              | 16×16; inicia sobre la paleta (`x = paddle.x + (81 - 16) / 2`, `y = paddle.y - 16`)                                        |
| Velocidad de pelota | `vx = 200 × speed`, `vy = -300 × speed`                                                                                    |
| Velocidad por nivel | nivel 1 ×1.00, 2 ×1.10, 3 ×1.21, 4 ×1.33, 5 ×1.46                                                                          |
| Bloques             | cuadrícula de 10 columnas × 6 filas, 64×24 px, origen `x = (800 - 640) / 2 = 80`, `y = 80`                                 |
| Puntos              | 10 por bloque; total posible en los 5 niveles = 208 bloques × 10 = **2080**                                                |
| Bloques por nivel   | N1 60 (parrilla completa), N2 40 (pirámide), N3 30 (ajedrez), N4 39 (filas con huecos), N5 39 (marco + cruz)               |
| Vidas               | 3; perder la pelota (`ball.y > 600`) resta 1; con 0 → `gameover`; si no, la pelota vuelve a la paleta                      |
| Rebote en paleta    | solo con `vy > 0`, solapamiento horizontal y `ball.y + 16 >= paddle.y` y `<= paddle.y + 14 + 8`                            |
| Explosión           | 4 frames, `EXPLOSION_DURATION = 150` ms; el frame es `min(floor(elapsed / 150 × 4), 3)`                                    |
| Sprites             | paleta `{sx:32, sy:112, sw:162, sh:14}`, pelota `{32, 32, 16, 16}`, bloques y explosiones por color según `spritesheet.js` |

Disposición del canvas (no hay HUD ni overlays dentro del canvas):

| Elemento        | Posición / tamaño                                                                 |
| --------------- | --------------------------------------------------------------------------------- |
| Fondo           | `fillRect` negro en todo el canvas                                                |
| Bloques         | desde `(80, 80)`, 64×24; la franja `y < 80` queda vacía (era el HUD del original) |
| Paleta / pelota | sprites escalados a `81×14` y `16×16`                                             |
| Explosiones     | sprite de 32×16 escalado al tamaño del bloque destruido                           |

Convenciones:

- `engine.ts` y `levels.ts` no importan React ni tocan `window`/`document`. Todo lo del navegador (carga de la imagen, `mousemove`, teclado) vive en `bloque-buster-canvas.tsx`.
- El motor **no dibuja** `Score`, `Nivel`, las bolitas de vidas, `GAME OVER`, `¡Completaste el juego!` ni `PAUSA`: son del HUD y del modal de `GamePlayer`. Al canvas solo van bloques, explosiones, paleta y pelota.
- Si `getSheet()` devuelve `null`, `draw` rellena el fondo y no dibuja sprites (el original hacía lo mismo mientras `ssLoaded` era falso). La lógica del juego corre igual.
- El motor rellena con `fillRect` (sin `clearRect`).
- Puntero: en cada `update`, si `input.takePointerX?.()` devuelve un número, `paddle.x = clamp(x - paddle.w / 2, 0, 800 - paddle.w)`, igual que el `mousemove` original. Las flechas se aplican después, también como en el original (`←` y luego `→`). Con el puntero quieto (`null`) las flechas mandan.
- `isOver()` es `true` en `gameover` y en `win`. Tras `isOver()`, `update` no hace nada y `draw` sigue pintando el último estado.
- Cambio de nivel (`loadLevel`): reconstruye `blocks`, vacía `explosions`, recoloca la pelota sobre la paleta con la velocidad del nuevo nivel; no mueve la paleta.
- `bloque-buster-canvas.tsx` no hace `setState` por fotograma; llama `onStats` solo si cambió `score`, `lives` o `level`. Su `reset()` pone `lastStats = null` antes de `report()` para que cada partida nueva notifique siempre.
- El canvas convierte el puntero con `getBoundingClientRect()` y el cociente `canvas.width / rect.width` (el canvas se escala por CSS). Guarda el último X en un ref y lo entrega con `takePointerX` (devuelve el valor y lo borra).

## Plan de implementación

Antes del paso 1: leer en `node_modules/next/dist/docs/01-app/` las guías de componentes cliente, de archivos estáticos en `public/` y las reglas de `cacheComponents` (ver CLAUDE.md y AGENTS.md). No hay diseño visual nuevo ni portada nueva: se reutilizan `.crt`, `.crt-screen`, `.game-canvas` y el modal existentes, así que no hace falta `/frontend-design`.

Cada paso deja la app ejecutable. Al terminar cada paso con código, `npm run lint` pasa (lint de `app`, `components` y `lib`; `references/` tiene errores previos ajenos).

1. Ampliar `ArenaInput` en `lib/arena.ts` con `takePointerX?(): number | null` y su comentario. Verificación: `npm run lint` y `npm run build` pasan; `lib/rocas/engine.ts`, `lib/caida/engine.ts` y sus componentes no cambian y siguen compilando.
2. Crear `lib/bloque-buster/levels.ts` (portando `levels.js`: `rowColors1/2/4`, pirámide, ajedrez, huecos, marco + cruz, con `speed` por nivel) y `lib/bloque-buster/engine.ts` (constantes, tabla de `SPRITES` y `EXPLOSION_FRAMES` de `spritesheet.js`, `loadLevel`, `initBall`, `collideAABB`, `update`, `draw`, `stats`, `isOver`, `reset`, `createBloqueBusterEngine(input, getSheet)`). Se eliminan los globals, `document.getElementById`, `Audio`, los listeners del original, el HUD dibujado, `drawOverlay`, `drawPauseOverlay`, el clic de los botones de nivel y la variable `isPaused`. Verificación: `npm run lint` y `npm run build` pasan; `grep -E "document|window|react" lib/bloque-buster/engine.ts lib/bloque-buster/levels.ts` no devuelve nada.
3. Copiar `references/started-games/04-arkanoid/assets/spritesheet-breakout.png` a `public/games/bloque-buster/spritesheet-breakout.png` (solo la imagen; sin mp3). Verificación: el hash del archivo copiado coincide con el original, `git status` no muestra cambios dentro de `references/` y `/games/bloque-buster/spritesheet-breakout.png` responde 200 con el servidor de desarrollo.
4. Crear `components/bloque-buster-canvas.tsx` (`"use client"`) copiando el patrón de `rocas-canvas.tsx`: `<canvas width={WIDTH} height={HEIGHT} className="game-canvas" role="img" aria-label="Juego BLOQUE BUSTER">`, refs para callbacks y `running`, un `useEffect([])` que crea el motor con `getSheet`, carga el `Image` desde `/games/bloque-buster/spritesheet-breakout.png` (ignora el `onload` si el efecto ya se limpió), registra `keydown`/`keyup`/`blur` en `window` y `mousemove` en el canvas, y corre `requestAnimationFrame` (`dt = min((ts - last) / 1000, 0.05)`). `GAME_KEYS = ArrowLeft, ArrowRight`; `P` llama `onTogglePause` ignorando `e.repeat`; `preventDefault` solo con `running` y fuera de `input`/`textarea`/`select`/`contentEditable`; el `mousemove` solo guarda el X con `running`; `onGameOver` una sola vez; `reset()` con `lastStats = null`, que además borra el X pendiente del puntero. Aún no está montado. Verificación: `npm run lint` pasa.
5. Registrar `"bloque-buster": BloqueBusterCanvas` en `ARENAS` de `components/game-player.tsx` (import + una línea). Verificar con `list_tables`/`execute_sql` que la fila `bloque-buster` existe en `games`. Verificación: `/juegos/bloque-buster/jugar` muestra el juego real con 3 `♥` y `Nivel 01`; el mouse mueve la paleta (si las capas `::before`/`::after` de `.crt-screen` interceptan el puntero, añadir `pointer-events: none` a esas capas en `app/globals.css` y anotarlo); `/juegos/serpentina/jugar` (otro juego con simulador), ROCAS y CAÍDA siguen igual.
6. Verificación manual completa contra los criterios de aceptación (los niveles 2–5 y la victoria se comprueban dejando que la paleta siga a la pelota con el mouse, p. ej. con Playwright, o con un script temporal fuera del repo que importe el motor), borrado de las filas de prueba en `scores` con `execute_sql` y `npm run build`.

## Criterios de aceptación

- [ ] `npm run lint` termina sin errores en el código de la app.
- [ ] `npm run build` termina sin errores con `cacheComponents` y `partialPrefetching` activos.
- [ ] `lib/bloque-buster/engine.ts` y `lib/bloque-buster/levels.ts` no contienen `document`, `window` ni imports de React.
- [ ] `references/started-games/04-arkanoid` no tiene cambios (`git status` limpio en esa ruta) y `public/games/bloque-buster/` contiene solo el PNG.
- [ ] `/juegos/bloque-buster/jugar` muestra un canvas 800×600 con fondo negro, la parrilla de 60 bloques (10×6, filas rojo, amarillo, cian, magenta, rosa y verde) desde `(80, 80)`, la paleta centrada en `y = 560` y la pelota sobre ella; sin texto `Score`, `Nivel` ni bolitas dentro del canvas.
- [ ] La pelota arranca en movimiento con `vx = 200` y `vy = -300` (nivel 1) y rebota en las paredes izquierda, derecha y techo.
- [ ] `←` y `→` mueven la paleta a 400 px/s sin salirse de `[0, 719]`; mover el mouse sobre el canvas coloca la paleta centrada en el puntero, también con el canvas escalado por CSS (a 375 px de ancho y a ancho de escritorio), y las flechas siguen funcionando mientras el puntero está quieto.
- [ ] La pelota rebota en la paleta (invierte `vy`) solo al bajar y dentro de su ancho; si pasa de largo y `ball.y > 600` se pierde una vida.
- [ ] Cada bloque destruido suma 10, desaparece, invierte `vy` de la pelota, muestra la explosión de 4 frames durante 150 ms, y solo se destruye un bloque por fotograma.
- [ ] El HUD `Puntuación` refleja el puntaje real y `Vidas` muestra `♥ ♥ ♥`, luego `♥ ♥`, `♥` al perder pelotas; tras perder una pelota con vidas restantes, esta reaparece sobre la paleta con la velocidad del nivel actual.
- [ ] Al destruir todos los bloques de un nivel, el HUD `Nivel` pasa de `01` a `02` (y así hasta `05`), se cargan los bloques del nivel siguiente (40, 30, 39 y 39) y la velocidad de la pelota es `×1.10`, `×1.21`, `×1.33` y `×1.46` (`vx = 220, 242, 266, 292`).
- [ ] El puntaje se conserva entre niveles.
- [ ] Al perder la tercera pelota se abre de inmediato el modal `FIN DEL JUEGO` con el puntaje real y la partida queda detenida (la pelota no sigue moviéndose); `Vidas` muestra `—`.
- [ ] Al limpiar el último bloque del nivel 5 se abre de inmediato el modal `FIN DEL JUEGO` con puntaje `2080` si no se perdió ningún bloque, y la partida queda detenida.
- [ ] `FIN` abre el modal con el puntaje actual y detiene el motor.
- [ ] `JUGAR DE NUEVO` reinicia puntaje (0), vidas (3 `♥`), nivel (`01`), bloques (60), paleta y pelota; ninguna tecla (`←`, `→`, `P`) ni clic reinicia por sí solo; tras `FIN` con 0 puntos y `JUGAR DE NUEVO` el HUD muestra 3 `♥`.
- [ ] `PAUSA` y la tecla `P` congelan el juego (la pelota no se mueve; el mouse no mueve la paleta); `REANUDAR` continúa sin salto de movimiento. En pausa `←` `→` vuelven a hacer scroll si la página lo permite. `Escape` no pausa.
- [ ] Con las flechas en juego la página no hace scroll horizontal; con el modal abierto se escriben las iniciales sin que la paleta se mueva ni se mueva el scroll.
- [ ] Si se mantiene `←` y se cambia de pestaña (`blur`) o se pausa, al volver la paleta no sigue moviéndose sola (sin teclas atascadas).
- [ ] Salir con `SALIR`, volver y entrar de nuevo deja un solo bucle (la pelota no va al doble de velocidad), un solo `Image` en uso y sin listeners duplicados.
- [ ] Si el spritesheet tarda en cargar, el juego no lanza errores y los sprites aparecen en cuanto cargan; la Network muestra el PNG con 200.
- [ ] `GUARDAR PUNTUACIÓN` inserta una fila en `scores` con `game_id = 'bloque-buster'`, el nombre de la sesión y el puntaje del modal, y muestra `▸ PUNTUACIÓN GUARDADA_`; `av_scores` también contiene la entrada.
- [ ] Doble clic rápido en `GUARDAR PUNTUACIÓN` inserta una sola fila.
- [ ] `/salon`, pestaña `BLOQUE BUSTER`, muestra la puntuación guardada como `#01` (si es la mejor).
- [ ] `/juegos/serpentina/jugar` (simulador), ROCAS y CAÍDA siguen igual (ROCAS y CAÍDA no necesitan `takePointerX`).
- [ ] A 375 px de ancho `/juegos/bloque-buster/jugar` no tiene scroll horizontal y el canvas conserva la relación 4:3.
- [ ] No hay errores ni advertencias en la consola del navegador en `/juegos/bloque-buster/jugar`, `/salon` y `/juegos`.
- [ ] Al terminar, `scores` no contiene las filas de prueba de este spec.

## Decisiones tomadas y descartadas

- **Sí:** reemplazar el simulador de `bloque-buster` en lugar de crear un juego nuevo. Ya es el juego de ladrillos del catálogo y está en `games`: no hace falta migración ni portada, y no se duplica el catálogo.
- **No:** juego nuevo con id `arkanoid`. Duplicaría BLOQUE BUSTER y exigiría catálogo, portada con `/frontend-design` y migración de siembra.
- **Sí:** `score` = puntaje del original (10 por bloque), `lives` = vidas del original (3 → 0) y `level` = nivel 1–5. Fidelidad al original; el HUD de la plataforma ya tiene los tres campos.
- **Sí:** modal de fin inmediato también en la victoria. No hay animación final que ver (el original congela el juego al ganar) y se evita una fase `won` con temporizador que el original no tiene.
- **No:** retraso de ~0.5 s en la victoria. Añade una fase al motor sin que el original la tenga.
- **No:** que la victoria reinicie en el nivel 1 acumulando puntaje. Cambia la jugabilidad: el original termina al ganar.
- **Sí:** `takePointerX?()` opcional en `ArenaInput`, que consume el último X en coordenadas lógicas. Mantiene el motor puro (la conversión con `getBoundingClientRect()` es del canvas), no rompe ROCAS ni CAÍDA y replica que el `mousemove` original coloca la paleta solo al moverse (con el puntero quieto mandan las flechas).
- **No:** que el motor lea el puntero cada fotograma como posición absoluta. Con el mouse quieto bloquearía las flechas, que en el original sí funcionan.
- **No:** dejar el mouse fuera de alcance. Es un control central del original y la paleta con flechas a 400 px/s resulta mucho más dura.
- **Sí:** sprites del spritesheet, con el PNG copiado a `public/games/bloque-buster/`. Es el aspecto del original y la copia no toca `references/`.
- **Sí:** el motor recibe un `getSheet()` en lugar de la imagen o de una URL. El motor sigue sin tocar `Image`/`document`, el componente decide cuándo hay imagen, y el original ya toleraba dibujar sin spritesheet cargado.
- **No:** modo vectorial sin assets. Cambia el aspecto del original sin necesidad.
- **Sí:** sonido fuera de alcance. Igual que ROCAS y CAÍDA; evita la política de autoplay del navegador y más superficie de prueba.
- **Sí:** solo `←` `→`, mouse y `P`. `P` ya es el estándar de las arenas y `GamePlayer` ya tiene el botón `PAUSA`.
- **No:** `Escape` como pausa. Redundante con `P` y el botón.
- **No:** selector de nivel en la pausa. Es una herramienta de depuración y el HUD y el modal son de `GamePlayer`; `PAUSA` ya no se dibuja en el canvas.
- **Sí:** el HUD de `GamePlayer` manda y el motor no dibuja `Score`, `Nivel`, vidas, `GAME OVER` ni `¡Completaste el juego!`. Un solo HUD coherente con la plataforma.
- **Sí:** canvas 800×600 (4:3) intacto. Cabe en `.crt-screen` sin clase nueva ni cambios al marco CRT.
- **Sí:** `preventDefault` solo en `←` `→`, solo con el juego en marcha y fuera de inputs. El `mousemove` no necesita `preventDefault`.
- **Sí:** conservar los quirks del original (rebote en paleta sin ángulo según el impacto, `vy = -vy` en cualquier colisión de bloque, la pelota arranca sola, una colisión por fotograma, la última explosión de cada nivel se pierde) y anotarlos en Riesgos.
- **Sí:** `dt` con tope 0.05 s (el original no lo limitaba) por consistencia con las demás arenas. Es el único cambio de física y evita atravesar bloques tras una pausa o al volver a la pestaña.
- **Sí:** el guardado y el Salón no cambian: ya son genéricos por `gameId` (SPEC 06).

## Riesgos identificados

| Riesgo                                                                                                                                                                                                                                                             | Mitigación                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GamePlayer.restart()` pone `lives = 3`; si `reset()` del canvas no notifica, el HUD podría quedar desfasado respecto al motor.                                                                                                                                    | `reset()` pone `lastStats = null` antes de `report()`; criterio dedicado (3 `♥` tras `FIN` con 0 puntos y `JUGAR DE NUEVO`).                                                      |
| El `CLAUDE.md` del original dice paleta de 162×14, pero `game.js` usa `w: 81` (el sprite de 162 px se escala a la mitad).                                                                                                                                          | Se porta `w = 81`, que es lo que el juego hace. Anotado para no "corregirlo" por error.                                                                                           |
| `.crt-screen::before`/`::after` (scanlines) o la capa de pausa pueden interceptar el `mousemove`, de modo que la paleta no siga al mouse.                                                                                                                          | El paso 5 verifica que el mouse mueve la paleta; si hay bloqueo, `pointer-events: none` en esas capas y se anota. Criterio de aceptación con el mouse y con el canvas escalado.   |
| El spritesheet es asíncrono: el `onload` puede llegar tras desmontar (Strict Mode monta dos veces, o al salir rápido).                                                                                                                                             | `getSheet()` devuelve `null` hasta que cargó; el `onload` se ignora si el efecto ya se limpió; criterio de sprites con carga lenta y de un solo `Image`.                          |
| El original copiaba el PNG a un `canvas` fuera de pantalla antes de dibujarlo; es posible que lo hiciera por una razón de renderizado.                                                                                                                             | Se usa el `HTMLImageElement` directamente. Si los sprites salieran difusos o con artefactos, el componente (no el motor) puede hacer la misma copia con `document.createElement`. |
| Quirks del original conservados por fidelidad: el rebote en la paleta no depende del punto de impacto (la trayectoria es siempre diagonal fija), todo choque con un bloque invierte `vy` aunque sea lateral, y la pelota arranca sola tras cada vida y cada nivel. | Se conservan y se anotan. Un spec de mejoras de jugabilidad puede cambiarlos.                                                                                                     |
| La pelota puede atravesar un bloque a velocidad alta (la colisión es por posición, sin barrido) y solo se destruye un bloque por fotograma.                                                                                                                        | Se conserva por fidelidad; el tope `dt = 0.05` limita el salto máximo a ~22 px por fotograma a ×1.46.                                                                             |
| Al cambiar de nivel `loadLevel` vacía `explosions`, así que la explosión del último bloque de cada nivel no se ve; al ganar, el motor se congela con esa explosión a medio animar detrás del modal.                                                                | Se conserva por fidelidad; anotado.                                                                                                                                               |
| `dt` sin tope en el original: tras una pausa larga la pelota saltaba.                                                                                                                                                                                              | `dt` con tope 0.05 s y `last = null` al pausar.                                                                                                                                   |
| El puntaje máximo alcanzable es 2080, mientras `best` de BLOQUE BUSTER en `lib/games.ts` es 28 450 (mock): el ranking real tendrá muchos empates en 2080 y el mock parecerá inalcanzable.                                                                          | Comportamiento actual de la plataforma (el ranking real vive en `/salon`); `lib/games.ts` fuera de alcance, anotado para un spec de contenido.                                    |
| Mantener `←`/`→` y mover el mouse a la vez: gana el último que se aplique cada fotograma (primero el puntero, luego las flechas).                                                                                                                                  | Mismo orden que el original; sin cambios.                                                                                                                                         |
| Teclas atascadas al perder foco o pausar (`keyup` nunca llega); posición de puntero vieja al reanudar.                                                                                                                                                             | `held` y `just` se vacían en `blur` y con `running = false`; el X pendiente del puntero se descarta con `running = false` y en `reset()`.                                         |
| Tras `isOver()`, `just` conserva pulsaciones sin consumir.                                                                                                                                                                                                         | `reset()` del canvas vacía `held` y `just`; el motor ignora `update` tras `isOver()`.                                                                                             |
| En desarrollo, React Strict Mode monta el efecto dos veces y duplica el bucle o los listeners.                                                                                                                                                                     | El efecto devuelve una limpieza completa (RAF, `keydown`/`keyup`/`blur`, `mousemove`); criterio de navegar y volver.                                                              |
| Puntaje manipulable (clave pública, sin Auth).                                                                                                                                                                                                                     | Aceptado hasta el spec de Auth; el `CHECK` de `scores` limita el rango (0 a 9 999 999).                                                                                           |
| Las filas de prueba creadas al verificar quedan en producción.                                                                                                                                                                                                     | El paso 6 las borra con `execute_sql` (el rol anónimo no puede) y verifica que `scores` quedó limpio.                                                                             |

## Qué **no** está en este spec

- Controles táctiles y aviso de teclado/mouse en móvil.
- Sonido, `Escape`, selector de nivel, WASD y recoloreo neón.
- HiDPI del canvas.
- Mejoras de jugabilidad (ángulo de rebote, power-ups, saque manual, colisión por lado, bonus de victoria).
- Normalizar los quirks de física del original.
- Cambios a `lib/games.ts`, a la base de datos o a la tabla `games`.
- Motores reales para los otros 5 juegos del catálogo con simulador.
- Tests automatizados.

Cada uno de estos puntos, si se aborda, va en su propio spec.
