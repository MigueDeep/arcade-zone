# SPEC GAME-JAM charca · Variante A — CHARCA (puzzle de saltos)

> **Status:** Borrador
> **Depends on:** SPEC 05, SPEC 06
> **Date:** 2026-12-09
> **Objective:** Crear desde cero CHARCA, un puzzle por turnos en el que una rana salta de nenúfar en nenúfar y cada nenúfar abandonado se hunde, como motor TypeScript puro más un componente de canvas, y montarlo en `/juegos/charca/jugar` con puntaje real guardado en `scores`.

## Por qué existe este spec

Tema de la jam: "ranaria" (una rana que cruza). El id `ranaria` ya está en el catálogo con simulador de puntaje, y las reglas de la jam prohíben convertir un juego existente. Por eso CHARCA es un juego **nuevo** (id `charca`) que toma la imagen de la rana y la lleva a otro género: en lugar de esquivar coches, la rana recorre una charca de nenúfares que se hunden en cuanto los deja atrás. No copia el cruce de carriles; `ranaria` sigue intacto en el catálogo.

El catálogo tiene un solo PUZZLE real (`caida`). CHARCA aporta un segundo puzzle, de ruta en lugar de piezas, con id y color (`cyan`) distintos.

La variante A es la **esencial**: tablero fijo, sin reloj, sin enemigos y sin niveles de diseño. Por turnos: la lógica no depende de `dt`, que solo anima el salto. Es la más cercana al patrón de `serpentina` (sin vidas, fin por quedar atrapado) y la más barata (alcance S).

## Alcance

**Dentro:**

- Motor en `lib/charca/engine.ts`: TypeScript puro, sin `document`, `window` ni React. Tablero, rana, mosca, hundimiento, rebrote, detección de atrapada y dibujo, exportando `createCharcaEngine(input)`, `WIDTH` y `HEIGHT`.
- Componente cliente `components/charca-canvas.tsx` con el patrón de `rocas-canvas.tsx`: canvas 800×600, bucle `requestAnimationFrame`, teclado, limpieza de listeners.
- Registro `charca: CharcaCanvas` en `ARENAS` de `components/game-player.tsx`.
- Entrada nueva en `lib/games.ts`, portada `cover-charca` en `app/globals.css` (diseño con `/frontend-design`) y migración `seed_game_charca`.
- Canvas 800×600 (4:3): encaja en `.crt-screen` sin CSS nuevo ni cambios al marco.
- Mapeo a `ArenaStats`: `score` = 1 por salto + 10 por mosca; `lives` = `null` (el HUD muestra `—`); `level` = `1 + floor(moscas / 5)`.
- Fin de partida: `isOver()` es `true` cuando la rana no tiene ningún nenúfar vecino. El modal `FIN DEL JUEGO` se abre de inmediato.
- Controles: `←` `↑` `↓` `→` saltan, `P` pausa.
- Todo el arte se dibuja con formas en el canvas (sin imágenes).

**Fuera de alcance (para specs futuros):**

- Reloj, vidas, enemigos, niveles con trazados distintos y tablero que cambie por nivel.
- Controles táctiles y puntero. En móvil el canvas se ve pero no es jugable sin teclado.
- Sonido.
- Teclas alternativas (WASD).
- HiDPI/retina del canvas.
- Deshacer un salto y modo "pista".
- Cambios en el juego `ranaria` del catálogo.
- Tests automatizados (no hay runner configurado).

## Modelo de datos

`lib/arena.ts` no cambia: el contrato actual basta (`takePointerX` no se usa). El juego es nuevo, así que sí hay catálogo, portada y migración de siembra.

```ts
// lib/charca/engine.ts  (sin DOM, sin React)
import type { ArenaEngine, ArenaInput } from "@/lib/arena";

export const WIDTH = 800;
export const HEIGHT = 600;
export const COLS = 8;
export const ROWS = 6;
export const CELL = 100;

type Pad = boolean; // true = nenúfar, false = agua

interface Pos {
  c: number;
  r: number;
}

export function createCharcaEngine(input: ArenaInput): ArenaEngine;
// stats(): { score, lives: null, level }
// isOver(): true cuando ningún vecino ortogonal de la rana es nenúfar
```

Constantes y reglas (todas decididas aquí):

| Constante / regla | Valor                                                                                                                                                          |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tablero           | 8 columnas × 6 filas, `CELL = 100`, origen (0, 0), sin márgenes; `c` crece a la derecha y `r` hacia abajo                                                      |
| Inicio            | los 48 nenúfares presentes; rana en (4, 3); una mosca en un nenúfar libre al azar distinto de la rana                                                          |
| Salto             | un nenúfar vecino ortogonal; la posición lógica cambia al instante y el dibujo la interpola `HOP_ANIM = 0.10` s                                                |
| Hundimiento       | la celda que la rana abandona pasa a agua en el mismo salto                                                                                                    |
| Salto inválido    | hacia agua o fuera del tablero: no hace nada, no suma y no se pierde nada                                                                                      |
| Entrada           | se consumen `pressed` de las cuatro flechas cada fotograma y se aplica la primera en el orden `↑` `↓` `←` `→`; un salto por fotograma como máximo              |
| Puntaje           | `+1` por salto válido; `+10` extra si la celda destino tiene la mosca                                                                                          |
| Mosca             | una por vez, en un nenúfar al azar (no la celda de la rana); al comerla aparece otra                                                                           |
| Nivel             | `1 + floor(moscas / 5)`                                                                                                                                        |
| Rebrote           | al comer una mosca, `max(1, 4 − nivel)` celdas de agua al azar (excepto la de la rana) vuelven a ser nenúfar, usando el nivel vigente antes de comer           |
| Orden al comer    | 1) salto y hundimiento, 2) puntaje, 3) rebrote, 4) mosca nueva, 5) comprobación de atrapada                                                                    |
| Atrapada          | tras cada salto: sin nenúfar en las 4 celdas vecinas (los bordes cuentan como agua) → `isOver()` = `true`                                                      |
| Colores           | agua `#0a2a43` y `#0c3350` alternas; nenúfar `#4ade80` con borde `#166534`; rana `#bef264`, ojos `#052e16`; mosca `#fde047` con alas `#e0f2fe`; onda `#67e8f9` |

Convenciones:

- Coordenadas: origen arriba a la izquierda, `(c, r)` de celda; el centro de una celda es `(c·100 + 50, r·100 + 50)`.
- El motor no dibuja puntaje, nivel ni `GAME OVER`: eso es del HUD y del modal de `GamePlayer`. Al terminar, el último fotograma queda congelado.
- `dt` solo mueve la interpolación del salto y las ondas del agua; ninguna regla depende del tiempo.
- `Math.random` es aceptable en el motor.
- `charca-canvas.tsx` no hace `setState` por fotograma; llama `onStats` solo si cambió `score` o `level`.
- Un reinicio (`runId`) llama a `engine.reset()` sin recrear canvas ni listeners.

## Plan de implementación

Antes del paso 1: leer en `node_modules/next/dist/docs/01-app/` las guías de componentes cliente y las reglas de `cacheComponents` (ver CLAUDE.md y AGENTS.md).

Cada paso deja la app ejecutable. Al terminar cada uno, `npm run lint` pasa.

1. Crear `lib/charca/engine.ts`: constantes, estado (rejilla, rana, mosca, moscas, puntaje), `update(dt)`, `draw(ctx)`, `stats`, `isOver` y `reset`, según la tabla anterior. Verificación: `npm run lint` y `npm run build` pasan; `grep -E "document|window|react" lib/charca/engine.ts` no devuelve nada.
2. Crear `components/charca-canvas.tsx` (`"use client"`) siguiendo el patrón de `checklist.md` §2: `<canvas width={800} height={600} className="game-canvas" role="img" aria-label="Juego Charca">`, un único `useEffect([])` con el bucle, `keydown`/`keyup`/`blur` y limpieza completa. `preventDefault` en `←` `↑` `↓` `→` solo con `running` y fuera de `input`/`textarea`/`select`/`contentEditable`; `P` llama `onTogglePause` (ignora `e.repeat`). Aún no está montado. Verificación: `npm run lint` pasa.
3. Añadir la entrada `charca` a `lib/games.ts` (`title: "CHARCA"`, `cat: "PUZZLE"`, `color: "cyan"`, `cover: "cover-charca"`, `short: "Salta de nenúfar en nenúfar antes de que se hundan."`, `long: "Una rana diminuta recorre una charca de nenúfares que se hunden en cuanto los dejas atrás. Atrapa moscas para hacer brotar nuevos nenúfares y no te quedes sin un sitio al que saltar."`, `best: 640`, `plays: "0.8K"`) y la clase `cover-charca` en `app/globals.css` con `/frontend-design` (agua azul oscuro con nenúfares verdes y una rana de pixeles, coherente con `cover-rana` y `cover-snake`). Verificación: `/juegos` muestra la tarjeta con su portada y `/juegos/charca` carga.
4. Aplicar la migración `seed_game_charca` con `apply_migration`: `insert into public.games (id, title, category, sort_order) values ('charca', 'CHARCA', 'PUZZLE', (select max(sort_order)+1 from public.games));`. No cambia el esquema, así que `database.types.ts` no se regenera. Verificación: `/salon` muestra la pestaña CHARCA.
5. Registrar `charca: CharcaCanvas` en `ARENAS` de `components/game-player.tsx`. Verificación: `/juegos/charca/jugar` muestra el juego real; `/juegos/ranaria/jugar` y `/juegos/gloton/jugar` (con simulador) siguen igual.
6. Verificación manual completa contra los criterios, borrado de las filas de prueba en `scores` con `execute_sql` y `npm run build`.

## Criterios de aceptación

- [ ] `npm run lint` termina sin errores en el código de la app.
- [ ] `npm run build` termina sin errores con `cacheComponents` y `partialPrefetching` activos.
- [ ] `lib/charca/engine.ts` no contiene `document`, `window` ni imports de React.
- [ ] `/juegos/charca/jugar` muestra un canvas 800×600 con una rejilla de 8×6 celdas de 100 px, 48 nenúfares, la rana en la celda (4, 3) y una mosca sobre un nenúfar distinto.
- [ ] `←` `↑` `↓` `→` mueven la rana una celda hacia un nenúfar vecino; el salto se anima en 0.10 s y suma 1 al `Puntuación`.
- [ ] La celda que la rana abandona pasa a agua en ese mismo salto y ya no admite saltos.
- [ ] Saltar hacia agua o fuera del tablero no mueve la rana ni cambia el puntaje.
- [ ] Mantener una flecha pulsada no repite el salto (un salto por pulsación).
- [ ] Saltar a la celda de la mosca suma 11 en total (1 del salto y 10 de la mosca) y hace aparecer otra mosca en un nenúfar que no es el de la rana.
- [ ] Al comer una mosca en el nivel 1 vuelven 3 celdas de agua a ser nenúfar; en el nivel 2, 2; desde el nivel 3, 1 (o todas las disponibles si hay menos celdas de agua).
- [ ] El `Nivel` del HUD es `1 + floor(moscas / 5)`: pasa a 2 al comer la 5.ª mosca.
- [ ] `Vidas` muestra `—`.
- [ ] Cuando la rana queda sin ningún nenúfar vecino se abre de inmediato el modal `FIN DEL JUEGO` con el puntaje real y la partida queda detenida.
- [ ] Si la mosca comida hace brotar un nenúfar vecino a la rana, la partida continúa (el rebrote ocurre antes de la comprobación de atrapada).
- [ ] `FIN` abre el modal con el puntaje actual y detiene el motor.
- [ ] `JUGAR DE NUEVO` reinicia puntaje, nivel, tablero, rana y mosca; ninguna tecla de juego reinicia por sí sola.
- [ ] `PAUSA` y la tecla `P` congelan el juego; `REANUDAR` continúa sin saltos. En pausa las flechas vuelven a hacer scroll.
- [ ] Con el modal abierto se escriben las iniciales sin que la rana salte ni se mueva el scroll.
- [ ] Salir con `SALIR`, volver y entrar de nuevo deja un solo bucle y sin listeners duplicados (una pulsación = un salto).
- [ ] `GUARDAR PUNTUACIÓN` inserta una fila en `scores` con `game_id = 'charca'`, el nombre de la sesión y el puntaje del modal, y muestra `▸ PUNTUACIÓN GUARDADA_`; `av_scores` también contiene la entrada.
- [ ] Doble clic rápido en `GUARDAR PUNTUACIÓN` inserta una sola fila.
- [ ] `/salon`, pestaña CHARCA, muestra la puntuación guardada como `#01` (si es la mejor).
- [ ] Los demás juegos siguen igual, incluido `ranaria`, que conserva su simulador.
- [ ] A 375 px de ancho no hay scroll horizontal y el canvas conserva la relación 4:3.
- [ ] Sin errores ni advertencias en la consola en `/juegos/charca/jugar`, `/salon` y `/juegos`.
- [ ] Aparece en `/juegos` con la portada `cover-charca`, la pestaña existe en `/salon` y la fila de `games` tiene el `sort_order` siguiente al máximo previo.
- [ ] Las filas de prueba creadas en `scores` se borran al terminar.

## Decisiones tomadas y descartadas

- **Sí:** juego nuevo `charca` con tema de rana. `ranaria` ya existe como simulado y la jam no convierte juegos existentes. **No:** reemplazar el simulador de `ranaria` (eso es trabajo de `/nuevo-juego`).
- **Sí:** género puzzle de ruta con nenúfares que se hunden. Equilibra el catálogo (un solo PUZZLE) y se aleja de un cruce de carriles. **No:** clon de cruce de calles y ríos.
- **Sí:** por turnos, sin reloj. La plataforma no tiene pantalla de "listo" y el puzzle se disfruta sin presión; mantiene la variante en alcance S. **No:** reloj de nivel (variante B).
- **Sí:** `lives = null`; el fin es quedar atrapada, como en `serpentina`. **No:** vidas (lo explora la variante B).
- **Sí:** el rebrote al comer mosca (`max(1, 4 − nivel)`) es el único recurso y da el nivel como progresión visible. **No:** nivel sin efecto.
- **Sí:** saltar al agua no hace nada. En un puzzle por turnos castigar un error de tecla sería injusto. **No:** ahogarse al saltar al agua (variantes B y C).
- **Sí:** 800×600 con celdas de 100 px (8×6). Es 4:3 exacto y encaja en `.crt-screen` sin CSS nuevo.
- **Sí:** modal inmediato; no hay animación final que proteger.
- **Sí:** todo dibujado con formas, sin assets externos (`references/source-assets/` solo contiene frutas de serpiente).
- **Sí:** `Math.random` directo en el motor. Sin partidas reproducibles.
- **No:** táctil, sonido, WASD y HiDPI. Quedan en "Fuera de alcance".

## Riesgos identificados

| Riesgo                                                                                                               | Mitigación                                                                                                                              |
| -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| El puzzle puede resultar demasiado corto o demasiado generoso (el rebrote de 3 al inicio alarga mucho la partida).   | `max(1, 4 − nivel)` y `FLIES_PER_LEVEL = 5` son constantes con nombre; ajustarlas es un cambio de una línea.                            |
| La partida podría no terminar nunca si el jugador es muy hábil.                                                      | A partir del nivel 3 el rebrote es 1 y cada salto hunde 1, así que el tablero solo se mantiene si se come una mosca cada salto o menos. |
| Atrapada falsa: no contar un nenúfar rebrotado.                                                                      | El orden fijo de la tabla (rebrote antes de la comprobación) y un criterio que lo verifica.                                             |
| La mosca podría aparecer sin ruta posible.                                                                           | Se acepta: es parte del puzzle; la atrapada ocurre por la regla general.                                                                |
| Strict Mode monta el efecto dos veces y duplica el bucle o los listeners (un salto por pulsación se volvería doble). | Limpieza completa del efecto y criterio de navegar y volver.                                                                            |
| Teclas atascadas al perder foco o pausar.                                                                            | `held` y las pulsaciones pendientes se vacían en `blur` y con `running = false`.                                                        |
| `dt` enorme tras una pausa.                                                                                          | `last = null` al pausar y tope de 0.05 s; el único uso de `dt` es la animación.                                                         |
| `games` en BD desincronizada de `lib/games.ts`.                                                                      | El paso 4 aplica la migración `seed_game_charca`.                                                                                       |
| Puntaje manipulable (clave pública, sin Auth).                                                                       | Aceptado hasta el spec de Auth; el `CHECK` de `scores` limita el rango.                                                                 |
| Filas de prueba en producción.                                                                                       | Se borran con `execute_sql` al final del paso 6.                                                                                        |

## Qué **no** está en este spec

- Reloj, vidas, enemigos y niveles con trazados distintos.
- Controles táctiles y puntero.
- Sonido.
- WASD.
- HiDPI del canvas.
- Deshacer y pistas.
- Cambios al juego `ranaria` o a su simulador.
- Tests automatizados.

Cada uno de estos puntos, si se aborda, va en su propio spec.
