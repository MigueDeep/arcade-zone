# SPEC GAME-JAM charca · Variante C — CHARCA (ascenso con marea y lengua)

> **Status:** Borrador
> **Depends on:** SPEC 05, SPEC 06
> **Date:** 2026-12-09
> **Objective:** Crear desde cero CHARCA como un ascenso infinito por una charca generada fila a fila, con una marea que sube y una lengua de recurso limitado para saltos largos, como motor TypeScript puro más un componente de canvas, y montarlo en `/juegos/charca/jugar` con puntaje real guardado en `scores`.

## Por qué existe este spec

Tema de la jam: "ranaria". El id `ranaria` ya está en el catálogo como simulado y la jam no convierte juegos existentes, así que CHARCA es un juego **nuevo** (id `charca`). `ranaria` sigue intacto.

La variante C es el **giro creativo**: no hay vidas ni niveles de diseño. La rana trepa por una charca infinita mientras el agua sube desde abajo, y cada error es definitivo. El recurso especial es la **lengua**: tres cargas como máximo, que se gastan para saltar un hueco de agua de hasta dos celdas y se recuperan comiendo moscas. La tensión es de riesgo contra ahorro: usar la lengua ahora o guardarla para un hueco peor.

Es más barata en datos que la B (no hay `levels.ts`) pero pide un generador de filas con garantía de camino. Alcance M.

## Alcance

**Dentro:**

- Motor en `lib/charca/engine.ts`: TypeScript puro, sin `document`, `window` ni React. Generador de filas, rana, nenúfares normales y frágiles, moscas, lengua, marea, cámara y dibujo, exportando `createCharcaEngine(input)`, `WIDTH` y `HEIGHT`.
- Componente cliente `components/charca-canvas.tsx` con el patrón de `rocas-canvas.tsx`: canvas 800×600, bucle `requestAnimationFrame`, teclado, limpieza de listeners.
- Registro `charca: CharcaCanvas` en `ARENAS` de `components/game-player.tsx`.
- Entrada nueva en `lib/games.ts`, portada `cover-charca` en `app/globals.css` (diseño con `/frontend-design`) y migración `seed_game_charca`.
- Canvas 800×600 (4:3): encaja en `.crt-screen` sin CSS nuevo. Se ven 8 columnas × 6 filas de 100 px.
- Mapeo a `ArenaStats`: `score` = 10 por fila nueva alcanzada + 50 por mosca; `lives` = `null` (el HUD muestra `—`); `level` = `1 + floor(filaMáxima / 20)`.
- En el canvas el motor dibuja solo información propia de la mecánica: las cargas de lengua (`LENGUA ●●○`).
- Fin de partida: `isOver()` es `true` 0.8 s después de que la rana se ahoga (marea, salto al agua o nenúfar frágil hundido); el modal se retrasa esos 0.8 s.
- Controles: `←` `↑` `↓` `→` saltan; `Espacio` mantenido + flecha = salto de lengua; `P` pausa.

**Fuera de alcance (para specs futuros):**

- Vidas, reloj de nivel, trazados diseñados a mano y enemigos.
- Otros tipos de nenúfar (móviles, con corriente) y power-ups distintos de la lengua.
- Controles táctiles y puntero. En móvil el canvas se ve pero no es jugable sin teclado.
- Sonido.
- Teclas alternativas (WASD).
- HiDPI/retina del canvas.
- Semilla fija o partidas reproducibles.
- Cambios en el juego `ranaria` del catálogo.
- Tests automatizados (no hay runner configurado).

## Modelo de datos

`lib/arena.ts` no cambia (`takePointerX` no se usa; `held` ya expone `Space`). El juego es nuevo: hay catálogo, portada y migración de siembra.

```ts
// lib/charca/engine.ts  (sin DOM, sin React)
import type { ArenaEngine, ArenaInput } from "@/lib/arena";

export const WIDTH = 800;
export const HEIGHT = 600;
export const COLS = 8;
export const VISIBLE_ROWS = 6;
export const CELL = 100;

type PadKind = "none" | "normal" | "fragile";

interface Row {
  pads: PadKind[]; // 8 elementos
  fly: number | null; // columna de la mosca, o null
}

// Filas del mundo: índice r = 0 es la inferior y r crece hacia arriba.
export function createCharcaEngine(input: ArenaInput): ArenaEngine;
// stats(): { score, lives: null, level }
// isOver(): true 0.8 s después de ahogarse
```

Constantes y reglas (todas decididas aquí):

| Constante / regla  | Valor                                                                                                                                                                                                                                                                                                                      |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mundo              | 8 columnas; las filas se generan al subir (siempre hasta `camRow + 8`); se descartan las filas por debajo de `camRow − 2`                                                                                                                                                                                                  |
| Inicio             | filas 0 y 1 con los 8 nenúfares normales y sin moscas; rana en (col 3, fila 0); `tide = 0`; 1 carga de lengua; `camRow = 0`                                                                                                                                                                                                |
| Cámara             | la fila inferior visible es `camRow`; `camRow = max(camRow, frogRow − 2)` (nunca baja). Fila `r` en pantalla: `y = (5 − (r − camRow)) × 100`                                                                                                                                                                               |
| Salto normal       | a la celda vecina ortogonal si es nenúfar; `HOP_ANIM = 0.10` s de interpolación; un salto por pulsación (`pressed`), primero en el orden `↑` `↓` `←` `→`                                                                                                                                                                   |
| Límites            | no se puede saltar fuera de las columnas 0..7 ni a una fila menor que `camRow` (no hace nada)                                                                                                                                                                                                                              |
| Salto al agua      | saltar a una celda sin nenúfar dentro de los límites ahoga a la rana (`isOver` a los 0.8 s)                                                                                                                                                                                                                                |
| Camino garantizado | `pc[r] = clamp(pc[r − 1] + elegir([−1, 0, 0, 1]), 0, 7)` con `pc[1] = 3`; en la fila `r` son nenúfares normales (nunca frágiles) las columnas entre `min(pc[r − 1], pc[r])` y `max(pc[r − 1], pc[r])`                                                                                                                      |
| Resto de la fila   | cada otra celda es nenúfar con probabilidad `PAD_P = max(0.30, 0.60 − 0.03·(nivel − 1))`; cada nenúfar así generado es frágil con probabilidad `FRAGILE_P = 0.30`                                                                                                                                                          |
| Frágil             | al aterrizar en él empieza un contador `FRAGILE_DELAY = 0.7` s; si la rana sigue encima al llegar a 0, el nenúfar se hunde y la rana se ahoga; si ya se fue, solo desaparece                                                                                                                                               |
| Mosca              | desde la fila 3, cada fila tiene probabilidad `FLY_P = 0.12` de llevar una mosca sobre uno de sus nenúfares; se come al aterrizar en esa celda                                                                                                                                                                             |
| Lengua             | `TONGUE_MAX = 3`, empieza con 1; comer una mosca da +1 (tope 3). Con `Espacio` mantenido y una flecha: si el vecino inmediato es nenúfar, salto normal sin gastar; si no, salta al primer nenúfar a distancia 2 o 3 en esa dirección (pasa sobre el agua) y gasta 1 carga; si no hay destino o no hay cargas, no hace nada |
| Marea              | `tide` (en filas) sube `TIDE_RATE = min(2.0, 0.5 + 0.06·(nivel − 1))` filas/s; si `tide < filaMáxima − TIDE_LEAD` se fija en `filaMáxima − TIDE_LEAD` con `TIDE_LEAD = 6`; la fila `r` está inundada si `r < floor(tide)`                                                                                                  |
| Ahogada por marea  | si `frogRow < floor(tide)` la rana se ahoga                                                                                                                                                                                                                                                                                |
| Puntaje            | `+10` por cada fila que supera la `filaMáxima` anterior (un salto de lengua de 3 filas suma 30); `+50` por mosca                                                                                                                                                                                                           |
| Nivel              | `1 + floor(filaMáxima / 20)`; los parámetros de `PAD_P` y `TIDE_RATE` usan el nivel vigente                                                                                                                                                                                                                                |
| Colores            | agua `#0a2a43`; marea `#0e7490` al 70 % con borde de ola `#67e8f9`; nenúfar normal `#4ade80` borde `#166534`; frágil `#fbbf24` borde `#92400e`; rana `#bef264`; mosca `#fde047`; carga de lengua llena `#f472b6`, vacía `#475569`                                                                                          |

Convenciones:

- Coordenadas del mundo: columna `c` 0..7 hacia la derecha y fila `r` hacia arriba; en pantalla el origen es arriba a la izquierda y la fila `camRow` se dibuja abajo.
- `filaMáxima` es la fila más alta alcanzada en la partida; bajar no resta puntaje.
- El motor no dibuja `SCORE`, nivel ni `GAME OVER`. Sí dibuja `LENGUA ●●○` (esquina superior izquierda) y la marea.
- La lógica de salto es por pulsación; la marea, los frágiles y la animación usan `dt`. El comportamiento es el mismo a 60 y a 144 Hz.
- `Math.random` es aceptable en el motor.
- `charca-canvas.tsx` no hace `setState` por fotograma; llama `onStats` solo si cambió `score` o `level`.
- Un reinicio (`runId`) llama a `engine.reset()` sin recrear canvas ni listeners.

## Plan de implementación

Antes del paso 1: leer en `node_modules/next/dist/docs/01-app/` las guías de componentes cliente y las reglas de `cacheComponents` (ver CLAUDE.md y AGENTS.md).

Cada paso deja la app ejecutable. Al terminar cada uno, `npm run lint` pasa.

1. Crear `lib/charca/engine.ts` con el mundo y el generador de filas (camino garantizado, frágiles, moscas), la rana con salto normal y la cámara. Aún sin marea ni lengua. Verificación: `npm run lint` y `npm run build` pasan; `grep -E "document|window|react" lib/charca/engine.ts` no devuelve nada.
2. Ampliar el motor con la marea, el ahogamiento, el retardo de 0.8 s de `isOver`, los nenúfares frágiles, el puntaje y el nivel. Verificación: `npm run lint` y `npm run build` pasan; el `grep` de pureza sigue vacío.
3. Ampliar el motor con la lengua (`Espacio` + flecha), las cargas y el dibujo de `LENGUA ●●○`. Verificación: igual que el paso 2.
4. Crear `components/charca-canvas.tsx` (`"use client"`) siguiendo el patrón de `checklist.md` §2: `<canvas width={800} height={600} className="game-canvas" role="img" aria-label="Juego Charca">`, un único `useEffect([])`, `keydown`/`keyup`/`blur` y limpieza completa. `preventDefault` en las flechas y `Espacio` solo con `running` y fuera de `input`/`textarea`/`select`/`contentEditable`; `P` llama `onTogglePause` (ignora `e.repeat`). Aún no está montado. Verificación: `npm run lint` pasa.
5. Añadir la entrada `charca` a `lib/games.ts` (`title: "CHARCA"`, `cat: "PUZZLE"`, `color: "cyan"`, `cover: "cover-charca"`, `short: "Trepa por la charca más rápido que la marea."`, `long: "Una rana sube sin parar por una charca de nenúfares mientras el agua crece tras ella. Planea tu ruta, atrapa moscas para cargar la lengua y salta los huecos justo a tiempo."`, `best: 2400`, `plays: "0.8K"`) y la clase `cover-charca` en `app/globals.css` con `/frontend-design` (franjas de agua con ola turquesa subiendo y una rana sobre un nenúfar). Verificación: `/juegos` muestra la tarjeta y `/juegos/charca` carga.
6. Aplicar la migración `seed_game_charca` con `apply_migration`: `insert into public.games (id, title, category, sort_order) values ('charca', 'CHARCA', 'PUZZLE', (select max(sort_order)+1 from public.games));`. Verificación: `/salon` muestra la pestaña CHARCA.
7. Registrar `charca: CharcaCanvas` en `ARENAS` de `components/game-player.tsx`. Verificación: `/juegos/charca/jugar` muestra el juego real; `/juegos/ranaria/jugar` y `/juegos/gloton/jugar` siguen con simulador.
8. Verificación manual completa contra los criterios, borrado de las filas de prueba en `scores` con `execute_sql` y `npm run build`.

## Criterios de aceptación

- [ ] `npm run lint` termina sin errores en el código de la app.
- [ ] `npm run build` termina sin errores con `cacheComponents` y `partialPrefetching` activos.
- [ ] `lib/charca/engine.ts` no contiene `document`, `window` ni imports de React.
- [ ] `/juegos/charca/jugar` muestra un canvas 800×600 con 6 filas visibles de 8 celdas, las dos inferiores con 8 nenúfares, la rana en la columna 3 de la fila inferior, `LENGUA ●○○` y ninguna marea visible.
- [ ] `←` `↑` `↓` `→` mueven la rana una celda hacia un nenúfar vecino con animación de 0.10 s; mantener la flecha no repite el salto.
- [ ] La rana no puede saltar fuera de las columnas 0..7 ni por debajo de la fila inferior visible; en ambos casos no pasa nada.
- [ ] Saltar a una celda de agua dentro de los límites ahoga a la rana.
- [ ] Alcanzar por primera vez una fila suma 10; volver abajo y subir de nuevo no suma.
- [ ] La cámara sube cuando la rana supera la tercera fila visible y nunca baja.
- [ ] Para cualquier fila `r ≥ 2` generada, las columnas entre `pc[r − 1]` y `pc[r]` son nenúfares normales (nunca frágiles), de modo que siempre existe una ruta sin lengua.
- [ ] La marea cubre las filas desde abajo a 0.5 filas/s en el nivel 1 y a 0.56 filas/s en el nivel 2; con la rana muy por encima, la marea nunca queda más de 6 filas por debajo de la fila máxima.
- [ ] Si la marea alcanza la fila de la rana, esta se ahoga con animación y 0.8 s después se abre `FIN DEL JUEGO`.
- [ ] Un nenúfar frágil se hunde 0.7 s después de aterrizar; con la rana encima la ahoga y, si ya saltó, no pasa nada.
- [ ] Comer una mosca suma 50 y da 1 carga de lengua (máximo 3).
- [ ] `Espacio` + flecha con un hueco de agua de 1 o 2 celdas aterriza en el primer nenúfar a distancia 2 o 3, gasta 1 carga y se ve `LENGUA` con una carga menos; un salto de lengua hacia arriba de 3 filas suma 30.
- [ ] `Espacio` + flecha con un nenúfar vecino salta normal y no gasta carga; sin cargas o sin destino en distancia 2..3 no hace nada.
- [ ] El `Nivel` del HUD es `1 + floor(filaMáxima / 20)`: pasa a 2 al llegar a la fila 20.
- [ ] `Vidas` muestra `—`.
- [ ] Tras ahogarse, `FIN DEL JUEGO` se abre 0.8 s después con el puntaje real; la partida queda detenida y el último fotograma congelado.
- [ ] `FIN` abre el modal de inmediato con el puntaje actual y detiene el motor.
- [ ] `JUGAR DE NUEVO` reinicia puntaje, nivel, filas generadas, marea, cámara y cargas; ninguna tecla de juego reinicia por sí sola.
- [ ] `PAUSA` y la tecla `P` congelan el juego (marea incluida); `REANUDAR` continúa sin saltos. En pausa las flechas y `Espacio` vuelven a hacer scroll.
- [ ] Con el modal abierto se escriben las iniciales sin que la rana salte ni se mueva el scroll.
- [ ] Salir con `SALIR`, volver y entrar de nuevo deja un solo bucle (la marea no sube al doble) y sin listeners duplicados.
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
- **Sí:** ascenso infinito con marea en lugar de niveles fijos. La partida acaba por presión, no por un tablero agotado, y el puntaje crece sin tope. **No:** trazados diseñados a mano (variante B).
- **Sí:** `lives = null`; un error es definitivo. La lengua es el margen de error. **No:** vidas, que diluirían la decisión de gastar o guardar carga.
- **Sí:** la lengua salta huecos de 1 o 2 celdas de agua (destino a distancia 2 o 3) y cuesta una carga; el tope de 3 obliga a gastarla. **No:** lengua ilimitada ni con enfriamiento.
- **Sí:** camino garantizado por fila (`pc[r]`) con nenúfares normales. Asegura que la partida nunca es imposible sin lengua. **No:** generación puramente aleatoria.
- **Sí:** nenúfares frágiles fuera del camino garantizado. Son un atajo arriesgado, no una trampa obligatoria. **No:** frágiles en el camino garantizado.
- **Sí:** la marea tiene un `TIDE_LEAD` de 6 filas: nadie puede alejarse indefinidamente de la presión. **No:** marea de velocidad fija sin tope de distancia.
- **Sí:** la cámara nunca baja y no se puede saltar por debajo de la fila inferior visible. Evita retrocesos que rompan la presión. **No:** cámara que sigue a la rana en ambos sentidos.
- **Sí:** modal retrasado 0.8 s para ver el ahogamiento. **No:** modal inmediato.
- **Sí:** `Espacio` mantenido + flecha para la lengua; `ArenaInput.held` ya trae `Space`. **No:** tecla propia de disparo ni cambio de `lib/arena.ts`.
- **Sí:** el motor dibuja `LENGUA ●●○` porque el HUD de `GamePlayer` no tiene un campo para recursos. **No:** ampliar `ArenaStats`.
- **Sí:** 800×600 con celdas de 100 px; sin CSS nuevo ni assets externos.
- **No:** táctil, sonido, WASD, HiDPI y semilla fija. Quedan en "Fuera de alcance".

## Riesgos identificados

| Riesgo                                                                                                     | Mitigación                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| El camino garantizado hace la partida demasiado fácil (siempre hay ruta) o los huecos exigen mucha lengua. | `PAD_P`, `FRAGILE_P`, `TIDE_RATE` y `TONGUE_MAX` son constantes con nombre y se ajustan sin cambiar la estructura.          |
| Un salto al agua por error de tecla termina la partida sin aviso.                                          | Se acepta como regla arcade; el nenúfar y el agua tienen contraste fuerte y la lengua da margen en huecos.                  |
| La marea con `TIDE_LEAD` empuja demasiado cuando el jugador se detiene a planear.                          | Con `TIDE_RATE` de 0.5 filas/s hay unos 2 s por fila de margen; la regla no castiga la lectura corta.                       |
| Generar y descartar filas con `Map`/arreglo causa fugas o índices erróneos al reiniciar.                   | Estado reconstruido en `reset()` y descarte por debajo de `camRow − 2`; criterio de reinicio completo.                      |
| El salto de lengua hacia abajo a una fila ya descartada.                                                   | Los límites prohíben filas menores que `camRow` y el descarte deja 2 filas de colchón.                                      |
| `Espacio` hace scroll de la página.                                                                        | `preventDefault` para `Space` solo con `running` y fuera de campos de texto; en pausa y con modal abierto el scroll vuelve. |
| Strict Mode monta el efecto dos veces y duplica el bucle o los listeners.                                  | Limpieza completa del efecto y criterio de navegar y volver.                                                                |
| Teclas atascadas al perder foco o pausar.                                                                  | `held` y las pulsaciones pendientes se vacían en `blur` y con `running = false`.                                            |
| `dt` enorme tras una pausa.                                                                                | `last = null` al pausar y tope de 0.05 s; la marea avanza como máximo 0.1 filas por fotograma.                              |
| `games` en BD desincronizada de `lib/games.ts`.                                                            | El paso 6 aplica la migración `seed_game_charca`.                                                                           |
| La categoría PUZZLE puede sentirse arcade con marea y tiempo real.                                         | Se acepta: la decisión central sigue siendo de ruta. Cambiarla a ARCADE es una línea en `lib/games.ts` y en la migración.   |
| Puntaje manipulable (clave pública, sin Auth).                                                             | Aceptado hasta el spec de Auth; el `CHECK` de `scores` limita el rango.                                                     |
| Filas de prueba en producción.                                                                             | Se borran con `execute_sql` al final del paso 8.                                                                            |

## Qué **no** está en este spec

- Vidas, reloj de nivel y enemigos.
- Trazados diseñados a mano.
- Nenúfares móviles, corrientes y otros power-ups.
- Controles táctiles y puntero.
- Sonido.
- WASD.
- HiDPI del canvas.
- Semilla fija y partidas reproducibles.
- Cambios al juego `ranaria` o a su simulador.
- Tests automatizados.

Cada uno de estos puntos, si se aborda, va en su propio spec.
