# SPEC 09 — Cuarto juego real: SERPENTINA (Snake)

> **Status:** Aprobado
> **Depends on:** SPEC 05, SPEC 06, SPEC 08
> **Date:** 2026-12-07
> **Objective:** Crear desde cero un motor de Snake en TypeScript puro más un componente de canvas con frutas en sprites, y montarlo en `/juegos/serpentina/jugar` dentro del `GamePlayer`, con puntaje real guardado en `scores` y visible en `/salon`.

## Por qué existe este spec

`serpentina` ("Crece sin morder tu propia cola") ya está en el catálogo (`lib/games.ts`, portada `cover-snake`, color verde) y sembrada en la tabla `games` (SPEC 06), pero hoy `/juegos/serpentina/jugar` usa el simulador de puntaje al azar. A diferencia de ROCAS, CAÍDA y BLOQUE BUSTER, **no existe código de referencia**: el motor se diseña aquí. Lo único que viene de fuera es un atlas de frutas en `references/source-assets/snake-assets/` (`fruits.png` 3790×442 y `sprites.js`, un mapa `{ x, y, w, h }` por fruta para la fila pixel-art central, `y = 136`, `h = 160`).

SPEC 05 definió el contrato `ArenaProps`, SPEC 06 hizo el guardado y el Salón genéricos por `gameId`, y SPEC 08 resolvió cómo un motor puro recibe una imagen (`SheetGetter`: el componente carga la imagen y se la da al motor). Este spec reutiliza todo eso: la plataforma solo recibe una línea en `ARENAS`.

Dos puntos que el original (inexistente) no resuelve y que este spec fija:

- **Tiempo:** el movimiento es por celda con un acumulador de `dt`, no por fotograma, para que la velocidad sea igual a 60 Hz y a 144 Hz.
- **Atlas:** `sprites.js` asigna `window.SPRITE_ATLAS`; el motor no puede tocar `window`, así que las coordenadas se convierten a una constante tipada.

## Alcance

**Dentro:**

- Motor en `lib/serpentina/engine.ts`: TypeScript puro, sin `document`, `window` ni React. Tablero, serpiente, fruta, cola de giros, aceleración por nivel, colisiones y dibujo, exportando `createSerpentinaEngine(input, getSheet)`, `WIDTH` y `HEIGHT`.
- Atlas en `lib/serpentina/sprites.ts`: constante `FRUITS` con las 22 frutas de `sprites.js` (`banana`, `orange`, `grape`, `garlic`, `eggplant`, `strawberry`, `cherry`, `carrot`, `mushroom`, `broccoli`, `watermelon`, `pepper`, `kiwi`, `lemon`, `peach`, `peanut`, `apple`, `tomato`, `berries`, `grapes2`, `pineapple`, `melon`) con las mismas coordenadas.
- Imagen copiada a `public/games/serpentina/fruits.png` (copia; `references/` no se toca).
- Componente cliente `components/serpentina-canvas.tsx` con el patrón de `rocas-canvas.tsx` y la carga de imagen de `bloque-buster-canvas.tsx`: canvas 800×600, bucle `requestAnimationFrame`, teclado, limpieza de listeners.
- Registro `serpentina: SerpentinaCanvas` en `ARENAS` de `components/game-player.tsx`.
- Canvas 800×600 (4:3): encaja en `.crt-screen` sin CSS nuevo ni cambios al marco.
- Tablero de **20×15 celdas de 40 px**.
- Mapeo a `ArenaStats`: `score` = 10 por fruta; `lives` = `null` (el HUD muestra `—`); `level` = `1 + floor(frutas / 5)`.
- Ritmo: un paso cada **150 ms** en el nivel 1, **−10 ms por nivel**, mínimo **70 ms** (se alcanza en el nivel 9).
- Serpiente de largo inicial 3, con la cabeza en la celda (10, 7), avanzando a la derecha desde el primer paso. Cada fruta añade 1 segmento.
- Fruta: una por vez, en una celda libre al azar; el sprite se elige al azar entre las 22 frutas del atlas en cada aparición. Todas valen 10.
- Fin de partida: `isOver()` es `true` al chocar con una pared o con el propio cuerpo, **o** al llenar las 300 celdas (victoria). El modal `FIN DEL JUEGO` se abre de inmediato en ambos casos.
- Guardado en `scores` con `game_id = 'serpentina'` (infraestructura de SPEC 06, sin cambios) y aparición en `/salon`.
- Controles: `←` `↑` `↓` `→` cambian la dirección, `P` pausa.
- Estilo: tablero a cuadros verde oscuro, serpiente dibujada con formas (segmentos redondeados, cabeza con ojos orientados según la dirección) y frutas con sprite.

**Fuera de alcance (para specs futuros):**

- Controles táctiles y swipe. En móvil el canvas se ve pero no es jugable sin teclado.
- Sonido.
- Teclas alternativas (WASD).
- HiDPI/retina del canvas.
- Frutas especiales, puntos distintos por fruta, obstáculos, muros que se atraviesan, modos de juego.
- Selector de velocidad o de nivel.
- Cambios en `lib/games.ts` (texto, portada, `best`, `plays`), en la base de datos o en `SavedScore`.
- Tests automatizados (no hay runner configurado).
- Modificar o borrar `references/source-assets/snake-assets`.

## Modelo de datos

El spec no agrega tablas ni migraciones: `serpentina` ya existe en `lib/games.ts` y en la tabla `games`. Tampoco cambia `lib/arena.ts`: el contrato actual basta (`takePointerX` no se usa).

```ts
// lib/serpentina/sprites.ts  (sin DOM)
export interface SpriteRect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export const FRUITS: Readonly<Record<string, SpriteRect>>; // 22 entradas, copiadas de sprites.js

// lib/serpentina/engine.ts  (sin DOM, sin React)
import type { ArenaEngine, ArenaInput } from "@/lib/arena";

export const WIDTH = 800;
export const HEIGHT = 600;
export const COLS = 20;
export const ROWS = 15;
export const CELL = 40;

/** Devuelve la imagen de frutas cuando ya cargó, o null mientras no. */
export type SheetGetter = () => CanvasImageSource | null;

export function createSerpentinaEngine(
  input: ArenaInput,
  getSheet: SheetGetter,
): ArenaEngine;
```

Constantes y reglas del motor (todas decididas aquí; no hay original):

| Constante / regla    | Valor                                                                                                                                                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tablero              | 20×15 celdas, `CELL = 40`, origen (0, 0), sin márgenes                                                                                                                                                                          |
| Inicio               | cabeza (10, 7), cuerpo (9, 7) y (8, 7), dirección derecha                                                                                                                                                                       |
| Paso                 | `tick = max(70, 150 − 10·(level − 1))` ms; acumulador `acc += dt`, `while (acc ≥ tick) { step(); acc -= tick }`                                                                                                                 |
| Nivel                | `1 + floor(frutas / 5)`; el `tick` nuevo rige desde el paso siguiente                                                                                                                                                           |
| Puntaje              | 10 por fruta                                                                                                                                                                                                                    |
| Giros                | cola de hasta 2 direcciones por `pressed("Arrow…")`; un giro se consume por paso; se ignora el giro de 180° y repetir la dirección vigente (evaluado contra el último elemento de la cola, o la dirección actual si está vacía) |
| Colisión             | pared (fuera de 0..19 × 0..14) o cuerpo. La celda de la cola **no** cuenta si en ese paso la cola se mueve (no se comió fruta)                                                                                                  |
| Fruta                | celda libre uniforme al azar (no ocupada por la serpiente); sprite al azar de `FRUITS`                                                                                                                                          |
| Victoria             | la serpiente ocupa las 300 celdas → `isOver()` = `true`                                                                                                                                                                         |
| Sprite en el tablero | ajustado a una caja de 36×36 px centrada en la celda, conservando la relación de aspecto del recorte                                                                                                                            |
| Sin imagen           | mientras `getSheet()` devuelve `null` la fruta se dibuja como círculo rojo; la partida no espera a la carga                                                                                                                     |
| Colores              | casillas `#14301a` / `#112a16` alternas; cuerpo `#4ade80`; cabeza `#bbf7d0`; ojos `#052e16`                                                                                                                                     |

Convenciones:

- `engine.ts` y `sprites.ts` no importan nada de React ni tocan `window`/`document`/`Image`. El componente carga la imagen y se la entrega mediante `getSheet`.
- El motor no dibuja `SCORE`, nivel ni `GAME OVER`: eso es del HUD y del modal de `GamePlayer`. Al terminar, el último fotograma queda congelado tal cual.
- `Math.random` es aceptable en el motor (no hay requisito de determinismo).
- `serpentina-canvas.tsx` no hace `setState` por fotograma; llama `onStats` solo si cambió `score` o `level`.
- Un reinicio (`runId`) llama a `engine.reset()` sin recrear canvas ni listeners.

## Plan de implementación

Antes del paso 1: leer en `node_modules/next/dist/docs/01-app/` las guías de componentes cliente y las reglas de `cacheComponents` (ver CLAUDE.md y AGENTS.md). No hay diseño visual nuevo (se reutilizan `.crt`, `.crt-screen`, el HUD y el modal), así que no hace falta `/frontend-design`.

Cada paso deja la app ejecutable. Al terminar cada uno, `npm run lint` pasa.

1. Copiar `references/source-assets/snake-assets/fruits.png` a `public/games/serpentina/fruits.png` y crear `lib/serpentina/sprites.ts` con `FRUITS` (convertido de `sprites.js`, sin `window`). Verificación: `npm run lint` pasa y el archivo no contiene `window`.
2. Crear `lib/serpentina/engine.ts`: constantes, estado (serpiente, dirección, cola de giros, fruta, acumulador, puntaje, frutas), `update(dt)`, `draw(ctx)`, `stats`, `isOver` y `reset`, según la tabla anterior. Verificación: `npm run lint` y `npm run build` pasan; `grep -E "document|window|react" lib/serpentina/engine.ts lib/serpentina/sprites.ts` no devuelve nada.
3. Crear `components/serpentina-canvas.tsx` (`"use client"`) siguiendo el patrón de `checklist.md` §2: `<canvas width={800} height={600} className="game-canvas" role="img" aria-label="Juego Serpentina">`, un único `useEffect([])` con el bucle, `keydown`/`keyup`/`blur`, carga de `/games/serpentina/fruits.png` (se ignora si el efecto ya se limpió) y limpieza completa. `preventDefault` en `←` `↑` `↓` `→` solo con `running` y fuera de `input`/`textarea`/`select`/`contentEditable`; `P` llama `onTogglePause` (ignora `e.repeat`). Aún no está montado. Verificación: `npm run lint` pasa.
4. Registrar `serpentina: SerpentinaCanvas` en `ARENAS` de `components/game-player.tsx`. Verificación: `/juegos/serpentina/jugar` muestra el juego real; `/juegos/gloton/jugar` (otro juego con simulador) sigue igual.
5. Verificación manual completa en `/juegos/serpentina/jugar` contra los criterios de aceptación, inspección visual de las 22 frutas (que ningún recorte salga cortado o con vecinos), borrado de las filas de prueba en `scores` con `execute_sql` y `npm run build`.

## Criterios de aceptación

- [ ] `npm run lint` termina sin errores en el código de la app.
- [ ] `npm run build` termina sin errores con `cacheComponents` y `partialPrefetching` activos.
- [ ] `lib/serpentina/engine.ts` y `lib/serpentina/sprites.ts` no contienen `document`, `window` ni imports de React.
- [ ] `/juegos/serpentina/jugar` muestra un canvas 800×600 con tablero de 20×15 casillas alternas, una serpiente de 3 segmentos con la cabeza en la celda (10, 7) y una fruta con sprite en una celda libre.
- [ ] Sin pulsar nada, la serpiente avanza a la derecha una celda cada 150 ms (±1 fotograma) en el nivel 1.
- [ ] `←` `↑` `↓` `→` cambian la dirección; pulsar la dirección contraria a la actual no tiene efecto; dos giros pulsados dentro del mismo paso se aplican en pasos consecutivos (máximo 2 en cola).
- [ ] Comer una fruta suma 10 al `Puntuación`, alarga la serpiente 1 segmento y aparece una fruta nueva en una celda libre.
- [ ] El `Nivel` del HUD es `1 + floor(frutas / 5)`: pasa a 2 al comer la 5.ª fruta y el paso se acorta a 140 ms; desde el nivel 9 el paso es de 70 ms y no baja de ahí.
- [ ] `Vidas` muestra `—`.
- [ ] Chocar con una pared o con el propio cuerpo abre de inmediato el modal `FIN DEL JUEGO` con el puntaje real y la partida queda detenida. Moverse a la celda que la cola libera en ese mismo paso no cuenta como choque.
- [ ] Llenar las 300 celdas abre el modal `FIN DEL JUEGO` (verificable en pruebas con una constante temporal de tablero reducido, que se revierte antes de terminar).
- [ ] `FIN` abre el modal con el puntaje actual y detiene el motor.
- [ ] `JUGAR DE NUEVO` reinicia puntaje, nivel, serpiente y fruta; ninguna tecla de juego reinicia por sí sola.
- [ ] `PAUSA` y la tecla `P` congelan el juego; `REANUDAR` continúa sin que la serpiente salte varias celdas. En pausa las flechas vuelven a hacer scroll.
- [ ] Con el modal abierto se escriben las iniciales sin que la serpiente gire ni se mueva el scroll.
- [ ] Salir con `SALIR`, volver y entrar de nuevo deja un solo bucle (la velocidad no se duplica) y sin listeners duplicados.
- [ ] Durante unos 10 s de juego la fruta cambia de sprite entre apariciones y cada una se ve completa (sin recortes de fruta vecina). Si la imagen aún no cargó, se ve un círculo rojo y el juego sigue funcionando.
- [ ] `GUARDAR PUNTUACIÓN` inserta una fila en `scores` con `game_id = 'serpentina'`, el nombre de la sesión y el puntaje del modal, y muestra `▸ PUNTUACIÓN GUARDADA_`; `av_scores` también contiene la entrada.
- [ ] Doble clic rápido en `GUARDAR PUNTUACIÓN` inserta una sola fila.
- [ ] `/salon`, pestaña SERPENTINA, muestra la puntuación guardada como `#01` (si es la mejor).
- [ ] Los demás juegos siguen igual (los que usan simulador conservan el simulador).
- [ ] A 375 px de ancho no hay scroll horizontal y el canvas conserva la relación 4:3.
- [ ] Sin errores ni advertencias en la consola en `/juegos/serpentina/jugar`, `/salon` y `/juegos`.
- [ ] Las filas de prueba creadas en `scores` se borran al terminar.

## Decisiones tomadas y descartadas

- **Sí:** reemplazar el simulador de `serpentina`, no añadir un juego `snake`. El id ya está en el catálogo y en `games`, así que no hay migración, portada ni cambios de leaderboard. **No:** juego nuevo; duplicaría el título y exigiría diseño de portada.
- **Sí:** `lives = null` y `level = 1 + floor(frutas / 5)`. Snake no tiene vidas y el nivel da progresión visible en el HUD. **No:** nivel fijo en 1 (sin progresión) ni puntos distintos por fruta (diseño nuevo sin pedir).
- **Sí:** modal inmediato al terminar. No hay animación final que proteger, a diferencia de ROCAS.
- **Sí:** flechas y `P`, con arranque inmediato hacia la derecha. Evita una pantalla de espera que el HUD de `GamePlayer` no representa. **No:** arranque quieto hasta la primera flecha.
- **Sí:** cola de giros de 2 y prohibición del giro de 180°. Sin la cola se pierden giros rápidos entre pasos; sin la prohibición, un giro doble mataba a la serpiente de forma injusta.
- **Sí:** 800×600 con celdas de 40 px (20×15). Es 4:3 exacto y encaja en `.crt-screen` sin CSS nuevo. **No:** 17×15 estilo Google (no es 4:3, exigiría `object-fit: contain`) ni 24×18 (celdas no enteras).
- **Sí:** paso por acumulador de `dt` (150 ms, −10 ms por nivel, mínimo 70 ms). Misma velocidad a cualquier tasa de refresco. **No:** paso por fotograma, como el `DRAG` por fotograma de ROCAS.
- **Sí:** fruta aleatoria por aparición con el mismo valor (10) y solo la fila pixel-art mapeada en `sprites.js`. **No:** una fruta fija ni una por nivel.
- **Sí:** serpiente y tablero dibujados con formas en el canvas; solo las frutas usan imagen. Un único PNG y sin assets nuevos. **No:** fondo negro con serpiente neón.
- **Sí:** copiar `fruits.png` a `public/games/serpentina/` y convertir `sprites.js` a `sprites.ts` tipado. `references/` no se toca y el motor no necesita `window`.
- **Sí:** `Math.random` directo en el motor. Sin requisito de partidas reproducibles.
- **No:** táctil/swipe, sonido, WASD, HiDPI, frutas especiales y obstáculos. Todo queda en "Fuera de alcance" y cada uno, si se aborda, va en su propio spec.

## Riesgos identificados

| Riesgo                                                                                                                                                                              | Mitigación                                                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Las coordenadas de `sprites.js` se detectaron por análisis de píxeles; alguna fruta podría salir cortada o con parte de la vecina.                                                  | Paso 5 inspecciona las 22 frutas. Si alguna falla, se corrige su rectángulo en `sprites.ts`; no se cambia la lógica del motor.                |
| `fruits.png` pesa ~586 KB y contiene 3 filas de las que se usa una.                                                                                                                 | Se acepta para este spec (se cachea y se sirve estático). Recortar la imagen a la fila usada queda para un spec posterior si el peso importa. |
| El ritmo (150 ms, −10 ms por nivel, mínimo 70 ms) es una elección sin original: puede sentirse lento o demasiado rápido.                                                            | Los valores son constantes con nombre en `engine.ts`; ajustarlos es un cambio de una línea y no afecta a los criterios de estructura.         |
| Giros rápidos entre pasos se pierden o provocan muertes injustas.                                                                                                                   | Cola de 2 giros y rechazo del giro de 180° evaluado contra el último giro en cola; se verifica en los criterios.                              |
| Con el tablero casi lleno, elegir una celda libre al azar por reintento puede tardar.                                                                                               | Elegir el índice entre la lista de celdas libres (no reintentar); con 300 celdas el coste es despreciable.                                    |
| Strict Mode monta el efecto dos veces y duplica el bucle o los listeners (la serpiente iría al doble de velocidad).                                                                 | Limpieza completa del efecto y criterio de navegar y volver.                                                                                  |
| Teclas atascadas al perder foco o pausar.                                                                                                                                           | `held` y la cola de pulsaciones se vacían en `blur` y con `running = false`.                                                                  |
| Tras una pausa larga el primer `dt` es enorme y la serpiente avanza varias celdas.                                                                                                  | `last = null` al pausar, tope de 0.05 s por fotograma y, como el tick mínimo es 70 ms, como máximo un paso por fotograma.                     |
| El copy del catálogo ("núcleos magenta", "una serpiente de luz") no coincide con frutas de colores sobre tablero verde, y la etiqueta de `/juegos/serpentina` puede decir `TÁCTIL`. | Se deja el copy tal cual: fuera de alcance. Documentado para un spec futuro de contenido o de controles táctiles.                             |
| Puntaje manipulable (clave pública, sin Auth).                                                                                                                                      | Aceptado hasta el spec de Auth; el `CHECK` de `scores` limita el rango.                                                                       |
| Filas de prueba en producción.                                                                                                                                                      | Se borran con `execute_sql` al final del paso 5.                                                                                              |

## Qué **no** está en este spec

- Controles táctiles y swipe.
- Sonido.
- WASD.
- HiDPI del canvas.
- Frutas especiales, puntos variables, obstáculos y modos de juego.
- Cambios al catálogo, portada o base de datos.
- Tests automatizados.

Cada uno de estos puntos, si se aborda, va en su propio spec.
