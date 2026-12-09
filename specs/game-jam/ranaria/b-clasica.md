# SPEC GAME-JAM charca · Variante B — CHARCA (puzzle de saltos con niveles)

> **Status:** Borrador
> **Depends on:** SPEC 05, SPEC 06
> **Date:** 2026-12-09
> **Objective:** Crear desde cero CHARCA con cinco trazados de charca, reloj por nivel, libélula, vidas y puntuación con racha, como motor TypeScript puro más un componente de canvas, y montarlo en `/juegos/charca/jugar` con puntaje real guardado en `scores`.

## Por qué existe este spec

Tema de la jam: "ranaria". El id `ranaria` ya está en el catálogo como simulado y la jam no convierte juegos existentes, así que CHARCA es un juego **nuevo** (id `charca`): una rana salta por una charca cuyos nenúfares se hunden tras ella. `ranaria` sigue intacto.

La variante B es la **clásica completa**: trazados de diseño por nivel (`lib/charca/levels.ts`), cuota de moscas para pasar de nivel, reloj, tres vidas, un enemigo (la libélula) y puntuación con racha y bonus de tiempo. Pasa de turnos a tiempo real: los nenúfares se hunden con retardo y vuelven a brotar. Alcance M.

## Alcance

**Dentro:**

- Motor en `lib/charca/engine.ts`: TypeScript puro, sin `document`, `window` ni React. Tablero, rana, nenúfares con estados, mosca, libélula, reloj, vidas, niveles y dibujo, exportando `createCharcaEngine(input)`, `WIDTH` y `HEIGHT`.
- Trazados en `lib/charca/levels.ts`: 5 trazados de 8×6 como matrices de texto (sin DOM, sin imágenes).
- Componente cliente `components/charca-canvas.tsx` con el patrón de `rocas-canvas.tsx`: canvas 800×600, bucle `requestAnimationFrame`, teclado, limpieza de listeners.
- Registro `charca: CharcaCanvas` en `ARENAS` de `components/game-player.tsx`.
- Entrada nueva en `lib/games.ts`, portada `cover-charca` en `app/globals.css` (diseño con `/frontend-design`) y migración `seed_game_charca`.
- Canvas 800×600 (4:3): encaja en `.crt-screen` sin CSS nuevo ni cambios al marco.
- Mapeo a `ArenaStats`: `score` = puntos por moscas, racha, bonus de nivel y de tiempo; `lives` = vidas restantes (empieza en 3); `level` = número de nivel.
- En el canvas el motor dibuja solo información propia de la mecánica: barra de tiempo, `MOSCAS n/cuota` y el multiplicador `xN` de la racha.
- Fin de partida: `isOver()` es `true` 0.8 s después de perder la última vida (animación de hundimiento); el modal se retrasa esos 0.8 s.
- Controles: `←` `↑` `↓` `→` saltan, `P` pausa.

**Fuera de alcance (para specs futuros):**

- Rana con lengua, saltos largos, mareas y generación procedural (variante C).
- Vida extra por puntos, segunda libélula, otros enemigos y power-ups.
- Controles táctiles y puntero. En móvil el canvas se ve pero no es jugable sin teclado.
- Sonido.
- Teclas alternativas (WASD).
- HiDPI/retina del canvas.
- Cambios en el juego `ranaria` del catálogo.
- Tests automatizados (no hay runner configurado).

## Modelo de datos

`lib/arena.ts` no cambia (`takePointerX` no se usa). El juego es nuevo: hay catálogo, portada y migración de siembra.

```ts
// lib/charca/levels.ts  (sin DOM)
/** Leyenda: "#" nenúfar, "." agua fija, "S" nenúfar de inicio de la rana. */
export interface Layout {
  name: string;
  rows: readonly string[]; // 6 cadenas de 8 caracteres
  dragonflyRow: number; // fila de la libélula (activa desde el nivel 2)
}
export const LAYOUTS: readonly Layout[]; // 5 trazados, el nivel n usa LAYOUTS[(n - 1) % 5]

// lib/charca/engine.ts  (sin DOM, sin React)
import type { ArenaEngine, ArenaInput } from "@/lib/arena";

export const WIDTH = 800;
export const HEIGHT = 600;
export const COLS = 8;
export const ROWS = 6;
export const CELL = 100;

type PadState = "fixed-water" | "alive" | "sinking" | "sunk";

export function createCharcaEngine(input: ArenaInput): ArenaEngine;
// stats(): { score, lives, level }
// isOver(): true 0.8 s después de perder la última vida
```

Trazados (`#` nenúfar, `.` agua fija, `S` inicio; cada trazado cumple que todos sus nenúfares forman un único grupo conectado ortogonalmente):

| Nivel | Nombre      | Filas (de arriba abajo)                                           | `dragonflyRow` |
| ----- | ----------- | ----------------------------------------------------------------- | -------------- |
| 1     | Abierta     | `########` `#.####.#` `########` `###S####` `#.####.#` `########` | 2              |
| 2     | Dos orillas | `###..###` `###..###` `########` `###S####` `###..###` `###..###` | 2              |
| 3     | Anillo      | `########` `#......#` `#......#` `#......#` `#......#` `###S####` | 2              |
| 4     | Zigzag      | `#####...` `...####.` `.....###` `..####..` `###.....` `#S##....` | 3              |
| 5     | Cruz        | `...##...` `...##...` `########` `########` `...##...` `...S#...` | 3              |

Constantes y reglas (todas decididas aquí):

| Constante / regla | Valor                                                                                                                                                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Salto             | un nenúfar o celda vecina ortogonal; posición lógica instantánea y dibujo interpolado `HOP_ANIM = 0.10` s; un salto por pulsación (`pressed`), el primero en el orden `↑` `↓` `←` `→` por fotograma          |
| Hundimiento       | al saltar, el nenúfar abandonado pasa a `sinking`; tras `SINK_DELAY = max(0.8, 2.2 − 0.2·(nivel − 1))` s pasa a `sunk` (agua) aunque la rana esté encima                                                     |
| Rebrote           | un nenúfar `sunk` vuelve a `alive` tras `REGROW_DELAY = 6.0` s; el agua fija del trazado no rebrota                                                                                                          |
| Caída             | saltar a agua (fija o `sunk`) o estar sobre un nenúfar cuando pasa a `sunk` cuesta 1 vida                                                                                                                    |
| Fuera del tablero | saltar fuera de los bordes no hace nada                                                                                                                                                                      |
| Tras perder vida  | el trazado se restaura entero, la rana vuelve a `S`, la racha se reinicia y hay `INVULN = 1.0` s de inmunidad a la libélula; el reloj sigue corriendo                                                        |
| Mosca             | una por vez, en un nenúfar `alive` al azar distinto de la rana; si no se come en `FLY_TTL = 8` s se mueve a otra                                                                                             |
| Cuota             | `QUOTA = min(8, 3 + nivel)` moscas por nivel (4, 5, 6, 7, 8, 8, …)                                                                                                                                           |
| Reloj             | `TIME_LIMIT = max(25, 50 − 3·(nivel − 1))` s por nivel; al llegar a 0 se pierde 1 vida, se restaura el trazado y el reloj vuelve a `TIME_LIMIT`                                                              |
| Libélula          | desde el nivel 2; recorre la fila `dragonflyRow` de lado a lado a `DRAGON_SPEED = min(260, 140 + 15·(nivel − 2))` px/s, rebotando en x = 0 y x = 800; toca a la rana si está en esa fila y `abs(dx) < 44` px |
| Puntaje por mosca | `100 × racha`; la racha empieza en 1, sube 1 por cada mosca comida en menos de `COMBO_WINDOW = 5` s desde la anterior (máximo 3) y vuelve a 1 si pasa ese tiempo o se pierde una vida                        |
| Fin de nivel      | al comer la mosca de cuota: `+100 × nivel` y `+10` por cada segundo entero sobrante del reloj; pausa de 1.0 s con el último fotograma congelado, luego trazado siguiente y reloj nuevo                       |
| Ciclo de trazados | tras el nivel 5 se repiten los trazados en orden; la dificultad sigue escalando con el nivel (cotas de las fórmulas)                                                                                         |
| Colores           | agua `#0a2a43` y `#0c3350`; nenúfar `#4ade80` borde `#166534`; `sinking` `#facc15` con vaivén; rana `#bef264`; mosca `#fde047`; libélula `#f472b6` con alas `#e0f2fe`; barra de tiempo `#22d3ee`             |

Convenciones:

- Coordenadas: origen arriba a la izquierda, `(c, r)` de celda; centro de celda `(c·100 + 50, r·100 + 50)`.
- El motor no dibuja `SCORE`, nivel, vidas ni `GAME OVER`. Sí dibuja la barra de tiempo (arriba, 8 px de alto), `MOSCAS n/cuota` y `xN`.
- Todos los tiempos usan `dt`; con 60 Hz y 144 Hz el comportamiento es el mismo.
- `Math.random` es aceptable en el motor.
- `charca-canvas.tsx` no hace `setState` por fotograma; llama `onStats` solo si cambió `score`, `lives` o `level`.
- Un reinicio (`runId`) llama a `engine.reset()` sin recrear canvas ni listeners.

## Plan de implementación

Antes del paso 1: leer en `node_modules/next/dist/docs/01-app/` las guías de componentes cliente y las reglas de `cacheComponents` (ver CLAUDE.md y AGENTS.md).

Cada paso deja la app ejecutable. Al terminar cada uno, `npm run lint` pasa.

1. Crear `lib/charca/levels.ts` con `LAYOUTS` según la tabla. Verificación: `npm run lint` pasa y el archivo no contiene `window` ni `document`.
2. Crear `lib/charca/engine.ts`: constantes, estado de nenúfares, rana, mosca, libélula, reloj, racha, vidas, `update(dt)`, `draw(ctx)`, `stats`, `isOver` y `reset`, según las tablas. Verificación: `npm run lint` y `npm run build` pasan; `grep -E "document|window|react" lib/charca/engine.ts lib/charca/levels.ts` no devuelve nada.
3. Crear `components/charca-canvas.tsx` (`"use client"`) siguiendo el patrón de `checklist.md` §2: `<canvas width={800} height={600} className="game-canvas" role="img" aria-label="Juego Charca">`, un único `useEffect([])`, `keydown`/`keyup`/`blur` y limpieza completa. `preventDefault` en las flechas solo con `running` y fuera de `input`/`textarea`/`select`/`contentEditable`; `P` llama `onTogglePause` (ignora `e.repeat`). Aún no está montado. Verificación: `npm run lint` pasa.
4. Añadir la entrada `charca` a `lib/games.ts` (`title: "CHARCA"`, `cat: "PUZZLE"`, `color: "cyan"`, `cover: "cover-charca"`, `short: "Cruza la charca antes de que se hunda bajo tus patas."`, `long: "Una rana salta por charcas cuyos nenúfares se hunden en cuanto los pisas. Atrapa las moscas de cada nivel, esquiva a la libélula y llega antes de que se acabe el tiempo."`, `best: 4800`, `plays: "0.8K"`) y la clase `cover-charca` en `app/globals.css` con `/frontend-design`. Verificación: `/juegos` muestra la tarjeta con su portada y `/juegos/charca` carga.
5. Aplicar la migración `seed_game_charca` con `apply_migration`: `insert into public.games (id, title, category, sort_order) values ('charca', 'CHARCA', 'PUZZLE', (select max(sort_order)+1 from public.games));`. Verificación: `/salon` muestra la pestaña CHARCA.
6. Registrar `charca: CharcaCanvas` en `ARENAS` de `components/game-player.tsx`. Verificación: `/juegos/charca/jugar` muestra el juego real; `/juegos/ranaria/jugar` y `/juegos/gloton/jugar` siguen con simulador.
7. Verificación manual completa contra los criterios, borrado de las filas de prueba en `scores` con `execute_sql` y `npm run build`.

## Criterios de aceptación

- [ ] `npm run lint` termina sin errores en el código de la app.
- [ ] `npm run build` termina sin errores con `cacheComponents` y `partialPrefetching` activos.
- [ ] `lib/charca/engine.ts` y `lib/charca/levels.ts` no contienen `document`, `window` ni imports de React.
- [ ] `/juegos/charca/jugar` muestra un canvas 800×600 con el trazado 1 (rejilla 8×6 de 100 px, 44 nenúfares, 4 celdas de agua fija), la rana en (3, 3), una mosca y la barra de tiempo llena (50 s).
- [ ] Cada una de las 5 matrices de `LAYOUTS` tiene 6 filas de 8 caracteres, exactamente una `S` y todos sus nenúfares forman un grupo conectado ortogonalmente.
- [ ] Las flechas saltan una celda; el salto se anima en 0.10 s y mantener la flecha no repite el salto.
- [ ] Al dejar un nenúfar se pone amarillo con vaivén y pasa a agua `SINK_DELAY` s después (2.2 s en el nivel 1, 2.0 s en el 2, mínimo 0.8 s desde el nivel 8).
- [ ] Un nenúfar hundido vuelve a ser nenúfar 6.0 s después; el agua fija del trazado nunca rebrota.
- [ ] Saltar al agua, o que el nenúfar de la rana se hunda con ella encima, resta 1 vida; el trazado se restaura, la rana vuelve a `S` y la libélula no la afecta durante 1.0 s.
- [ ] Saltar fuera de los bordes no hace nada.
- [ ] En el nivel 1 hay que comer 4 moscas; el contador `MOSCAS n/4` se ve en el canvas y la cuota es 5 en el nivel 2 y 8 desde el nivel 5.
- [ ] Una mosca no comida en 8 s cambia de nenúfar.
- [ ] La primera mosca vale 100; una segunda comida en menos de 5 s vale 200 y una tercera 300; la cuarta seguida sigue valiendo 300; si pasan más de 5 s la racha vuelve a `x1`.
- [ ] Completar el nivel 1 con 20 s sobrantes suma `100 × 1 + 10 × 20 = 300` extra, congela el fotograma 1.0 s y carga el trazado 2 con reloj de 47 s.
- [ ] Desde el nivel 2 una libélula recorre la fila `dragonflyRow` a 140 px/s; tocarla en su fila (`abs(dx) < 44`) resta 1 vida.
- [ ] Al llegar el reloj a 0 se pierde 1 vida, se restaura el trazado y el reloj vuelve a su límite.
- [ ] Tras el nivel 5 el trazado 1 reaparece como nivel 6 con la libélula, el reloj y el retardo de hundimiento escalados.
- [ ] El HUD muestra `Vidas` 3 al inicio, `Nivel` 1 y `Puntuación` 0.
- [ ] Al perder la tercera vida la rana se hunde con animación y 0.8 s después se abre `FIN DEL JUEGO` con el puntaje real; la partida queda detenida y el último fotograma congelado.
- [ ] `FIN` abre el modal de inmediato con el puntaje actual y detiene el motor.
- [ ] `JUGAR DE NUEVO` reinicia puntaje, vidas, nivel, trazado, reloj y racha; ninguna tecla de juego reinicia por sí sola.
- [ ] `PAUSA` y la tecla `P` congelan el juego (reloj, hundimientos y libélula); `REANUDAR` continúa sin saltos. En pausa las flechas vuelven a hacer scroll.
- [ ] Con el modal abierto se escriben las iniciales sin que la rana salte ni se mueva el scroll.
- [ ] Salir con `SALIR`, volver y entrar de nuevo deja un solo bucle (el reloj no corre al doble) y sin listeners duplicados.
- [ ] `GUARDAR PUNTUACIÓN` inserta una fila en `scores` con `game_id = 'charca'`, el nombre de la sesión y el puntaje del modal, y muestra `▸ PUNTUACIÓN GUARDADA_`; `av_scores` también contiene la entrada.
- [ ] Doble clic rápido en `GUARDAR PUNTUACIÓN` inserta una sola fila.
- [ ] `/salon`, pestaña CHARCA, muestra la puntuación guardada como `#01` (si es la mejor).
- [ ] Los demás juegos siguen igual, incluido `ranaria`, que conserva su simulador.
- [ ] A 375 px de ancho no hay scroll horizontal y el canvas conserva la relación 4:3.
- [ ] Sin errores ni advertencias en la consola en `/juegos/charca/jugar`, `/salon` y `/juegos`.
- [ ] Aparece en `/juegos` con la portada `cover-charca`, la pestaña existe en `/salon` y la fila de `games` tiene el `sort_order` siguiente al máximo previo.
- [ ] Las filas de prueba creadas en `scores` se borran al terminar.

## Decisiones tomadas y descartadas

- **Sí:** juego nuevo `charca`. `ranaria` ya existe como simulado y la jam no convierte juegos existentes. **No:** reemplazar su simulador.
- **Sí:** cinco trazados de diseño en `levels.ts` con la regla de conectividad. Dan niveles con identidad sin generación procedural (esa es la variante C). **No:** trazado único con solo más velocidad.
- **Sí:** hundimiento con retardo y rebrote de 6 s en lugar de hundimiento inmediato. En tiempo real evita atrapadas sin salida: la rana siempre puede esperar el rebrote. **No:** fin de partida por quedar atrapada (variante A).
- **Sí:** tres vidas; caer al agua restaura el trazado entero para que perder una vida no deje un tablero irrecuperable. **No:** conservar el estado del tablero tras la caída.
- **Sí:** reloj por nivel con castigo de una vida. Da presión y un bonus de tiempo con sentido. **No:** reloj global de partida.
- **Sí:** una sola libélula desde el nivel 2 en una fila fija por trazado. Un enemigo previsible basta para variar el ritmo. **No:** enemigos con IA ni varios a la vez.
- **Sí:** racha de moscas con tope x3 y ventana de 5 s. Da profundidad a la puntuación sin otro recurso. **No:** multiplicadores ilimitados.
- **Sí:** modal retrasado 0.8 s para mostrar el hundimiento de la rana. **No:** modal inmediato, que cortaría la animación.
- **Sí:** el motor dibuja la barra de tiempo, la cuota y `xN`, porque no están en el HUD de `GamePlayer`. Puntaje, vidas y nivel siguen siendo del HUD.
- **Sí:** 800×600 con celdas de 100 px; sin CSS nuevo. Sin assets externos.
- **No:** táctil, sonido, WASD y HiDPI. Quedan en "Fuera de alcance".

## Riesgos identificados

| Riesgo                                                                                                     | Mitigación                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Los trazados 3 (anillo, 24 nenúfares) y 4 (zigzag) pueden ser demasiado duros con el hundimiento de 2.2 s. | Los valores son constantes con nombre; el rebrote de 6 s permite recuperarse y el ajuste no cambia los criterios de forma. |
| Un trazado nuevo con nenúfares desconectados haría el nivel imposible.                                     | Criterio de conectividad sobre `LAYOUTS` verificable por inspección y regla escrita en el modelo de datos.                 |
| La libélula atraviesa a la rana a mucha velocidad entre fotogramas.                                        | `dt` limitado a 0.05 s: a 260 px/s avanza como máximo 13 px por fotograma, menor que el radio de 44 px.                    |
| Pérdida de vida repetida en cascada (libélula + reloj en el mismo fotograma).                              | Inmunidad de 1.0 s tras perder vida y una sola pérdida por fotograma.                                                      |
| El reloj sigue corriendo tras perder una vida, y puede acumular castigos en cadena.                        | Es intencional; el reinicio del reloj solo ocurre al agotarse. Se ajusta con `TIME_LIMIT` si resulta duro.                 |
| La racha por tiempo depende de `dt` y no de fotogramas.                                                    | Contador en segundos acumulados con `dt`; verificado a 60 y 144 Hz.                                                        |
| Strict Mode monta el efecto dos veces y duplica el bucle o los listeners.                                  | Limpieza completa del efecto y criterio de navegar y volver.                                                               |
| Teclas atascadas al perder foco o pausar.                                                                  | `held` y las pulsaciones pendientes se vacían en `blur` y con `running = false`.                                           |
| `dt` enorme tras una pausa.                                                                                | `last = null` al pausar y tope de 0.05 s.                                                                                  |
| `games` en BD desincronizada de `lib/games.ts`.                                                            | El paso 5 aplica la migración `seed_game_charca`.                                                                          |
| Puntaje manipulable (clave pública, sin Auth).                                                             | Aceptado hasta el spec de Auth; el `CHECK` de `scores` limita el rango.                                                    |
| Filas de prueba en producción.                                                                             | Se borran con `execute_sql` al final del paso 7.                                                                           |

## Qué **no** está en este spec

- Lengua, saltos largos, mareas y generación procedural.
- Vida extra, más enemigos y power-ups.
- Controles táctiles y puntero.
- Sonido.
- WASD.
- HiDPI del canvas.
- Cambios al juego `ranaria` o a su simulador.
- Tests automatizados.

Cada uno de estos puntos, si se aborda, va en su propio spec.
