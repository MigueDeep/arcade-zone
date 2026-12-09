# SPEC GAME-JAM enjambre · Variante A — ENJAMBRE (shooter de formación)

> **Status:** Borrador
> **Depends on:** SPEC 05, SPEC 06
> **Date:** 2026-12-09
> **Objective:** Crear desde cero ENJAMBRE, un shooter de formación con cañón fijo en el suelo y una malla de insectos mecánicos que desciende, como motor TypeScript puro más un componente de canvas, y montarlo en `/juegos/enjambre/jugar` con puntaje real guardado en `scores`.

## Por qué existe este spec

Tema de la jam: "invasores". ENJAMBRE es un juego **nuevo** (id `enjambre`) que toma el género de los shooters de formación y le da identidad propia: un cañón-aguijón defiende una colmena y un enjambre de zánganos mecánicos de 8×4 desciende en zigzag.

El catálogo ya tiene `invasores` (con simulador de puntaje) y `rocas` (SHOOTER real). Este juego convive con ambos: no reemplaza ni modifica a `invasores`. Aporta un segundo shooter real con mecánica de formación y un id y un color (`magenta`) distintos.

La variante A es la **esencial**: lo mínimo para que sea jugable y tenga fin de partida. Una sola especie de enemigo, sin escudos, sin bonus. Es la más cercana al patrón de `rocas` (vidas, disparo, bombas) y la más barata de implementar (alcance S).

## Alcance

**Dentro:**

- Motor en `lib/enjambre/engine.ts`: TypeScript puro, sin `document`, `window` ni React. Cañón, bala, formación, bombas, vidas, oleadas y dibujo, exportando `createEnjambreEngine(input)`, `WIDTH` y `HEIGHT`.
- Sprites en `lib/enjambre/sprites.ts`: dos fotogramas del zángano como matrices de texto (sin imágenes externas).
- Componente cliente `components/enjambre-canvas.tsx` con el patrón de `rocas-canvas.tsx`: canvas 800×600, bucle `requestAnimationFrame`, teclado, limpieza de listeners.
- Registro `enjambre: EnjambreCanvas` en `ARENAS` de `components/game-player.tsx`.
- Entrada nueva en `lib/games.ts`, portada `cover-enjambre` en `app/globals.css` (diseño con `/frontend-design`) y migración `seed_game_enjambre`.
- Canvas 800×600 (4:3): encaja en `.crt-screen` sin CSS nuevo ni cambios al marco.
- Mapeo a `ArenaStats`: `score` = 10 por zángano, `lives` = vidas restantes (empieza en 3), `level` = número de oleada.
- Fin de partida: `isOver()` es `true` al llegar a 0 vidas **o** cuando un zángano toca la línea de invasión. El modal `FIN DEL JUEGO` se abre de inmediato.
- Controles: `←` `→` mover, `Espacio` disparar (mantener repite), `P` pausa.

**Fuera de alcance (para specs futuros):**

- Escudos destructibles, nave nodriza o bonus, varias especies y puntos distintos por fila.
- Controles táctiles y puntero. En móvil el canvas se ve pero no es jugable sin teclado.
- Sonido.
- Teclas alternativas (WASD).
- HiDPI/retina del canvas.
- Vida extra, mejoras de arma y disparo doble.
- Cambios en el juego `invasores` del catálogo.
- Tests automatizados (no hay runner configurado).

## Modelo de datos

`lib/arena.ts` no cambia: el contrato actual basta (`takePointerX` no se usa). El juego es nuevo, así que sí hay catálogo, portada y migración de siembra.

```ts
// lib/enjambre/sprites.ts  (sin DOM)
/** Matriz de texto: "#" = píxel encendido, "." = apagado. 10 columnas × 8 filas. */
export const DRONE_FRAMES: readonly [readonly string[], readonly string[]];
export const SPRITE_SCALE = 4; // 10×8 píxeles lógicos → 40×32 px

// lib/enjambre/engine.ts  (sin DOM, sin React)
import type { ArenaEngine, ArenaInput } from "@/lib/arena";

export const WIDTH = 800;
export const HEIGHT = 600;

export function createEnjambreEngine(input: ArenaInput): ArenaEngine;
// stats(): { score, lives, level }
// isOver(): true con lives === 0 o con un zángano en la línea de invasión
```

Entrada de catálogo (`lib/games.ts`):

```ts
{
  id: "enjambre",
  title: "ENJAMBRE",
  short: "Frena al enjambre antes de que toque tierra.",
  long: "Una colmena mecánica desciende en formación sobre tu cañón-aguijón. Dispara con precisión, esquiva las bombas de polen y limpia cada oleada antes de que el enjambre llegue al suelo.",
  cat: "SHOOTER",
  cover: "cover-enjambre",
  color: "magenta",
  best: 0,
  plays: "0",
}
```

Constantes y reglas del motor:

| Constante / regla | Valor                                                                                                                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Lienzo            | 800×600, origen arriba a la izquierda, píxeles lógicos                                                                                         |
| Cañón             | 48×24 px, borde superior en y = 548, centro inicial x = 400, velocidad 360 px/s, centro limitado a 24..776                                     |
| Bala              | 4×14 px, 560 px/s hacia arriba, **una a la vez**; con `Espacio` mantenida dispara en cuanto no hay bala; colisión por trayecto del fotograma   |
| Formación         | 8 columnas × 4 filas = 32 zánganos de 40×32 px, paso entre celdas 70×48 px, esquina izquierda en x = 135                                       |
| Altura inicial    | `startY = min(80 + 16·(oleada − 1), 176)`                                                                                                      |
| Movimiento        | por pasos: cada `tick` segundos todo el bloque se mueve 14 px en su dirección; fotograma de animación alterna en cada paso                     |
| Borde             | si el paso dejaría a un zángano con `left < 20` o `right > 780`, el bloque baja 20 px y cambia de dirección en lugar de moverse                |
| `tick`            | `max(0.04, (0.05 + 0.45·vivos/32) · 0.92^(oleada − 1))` s; con 32 vivos y oleada 1 vale 0.50 s; se evalúa con `while (acc ≥ tick)`             |
| Línea de invasión | y = 540: si el borde inferior de un zángano vivo llega a 540, `isOver()` es `true` (aunque queden vidas)                                       |
| Bombas            | 6×12 px, velocidad `200 + 12·(oleada − 1)` px/s, máximo 3 a la vez; intervalo aleatorio entre 0.7 y 1.5 s                                      |
| Quién dispara     | un zángano al azar entre los más bajos de cada columna                                                                                         |
| Golpe al cañón    | `lives −= 1`, se borran las bombas, el cañón vuelve a x = 400 y es inmune 1.5 s (parpadea); sigue pudiendo moverse y disparar                  |
| Vidas             | 3 al empezar; sin vidas extra                                                                                                                  |
| Puntaje           | 10 por zángano; sin bonus por oleada                                                                                                           |
| Oleada            | al morir el último zángano hay 1.0 s de respiro (sin bombas) y aparece la oleada siguiente; `level` sube en 1                                  |
| Colores           | fondo `#0a0a18`, suelo `#3b0764`, cañón `#e879f9`, bala `#fdf4ff`, zángano `#a3e635` con ojos `#0a0a18`, bombas `#facc15`, estrellas `#312e81` |

Convenciones:

- El motor no dibuja `SCORE`, nivel, vidas ni `GAME OVER`: eso es del HUD y del modal de `GamePlayer`. Al terminar, el último fotograma queda congelado.
- Dibuja solo el juego: fondo con estrellas fijas, línea de suelo en y = 580, cañón, zánganos, bala y bombas.
- Todo el movimiento va por `dt`, nunca por fotograma. El paso de la formación usa un acumulador de `dt`.
- `engine.ts` no importa nada de React ni toca `window`/`document`/`Image`.
- `Math.random` es aceptable en el motor.
- `enjambre-canvas.tsx` no hace `setState` por fotograma; llama `onStats` solo si cambió `score`, `lives` o `level`.
- Un reinicio (`runId`) llama a `engine.reset()` sin recrear canvas ni listeners.

## Plan de implementación

Antes del paso 1: leer en `node_modules/next/dist/docs/01-app/` las guías de componentes cliente y las reglas de `cacheComponents` (ver CLAUDE.md y AGENTS.md).

Cada paso deja la app ejecutable. Al terminar cada uno, `npm run lint` pasa.

1. Crear `lib/enjambre/sprites.ts` con `DRONE_FRAMES` (dos matrices 10×8, diseño propio) y `SPRITE_SCALE`. Verificación: lint y `grep -E "document|window|react" lib/enjambre/sprites.ts` sin resultados.
2. Crear `lib/enjambre/engine.ts` (parte 1): constantes, estado, cañón, bala, formación con paso por acumulador, bordes, colisión bala-zángano, puntaje, `draw`, `stats`, `isOver` y `reset`. Sin bombas ni vidas todavía (`lives` fijo en 3). Verificación: lint, build y `grep` de pureza.
3. Ampliar el motor (parte 2): bombas, golpe al cañón con inmunidad, vidas, línea de invasión, oleadas y respiro. Verificación: lint, build y `grep` de pureza.
4. Crear `components/enjambre-canvas.tsx` (`"use client"`) siguiendo `checklist.md` §2: `<canvas width={800} height={600} className="game-canvas" role="img" aria-label="Juego Enjambre">`, un único `useEffect([])` con el bucle, `keydown`/`keyup`/`blur`, `GAME_KEYS = ArrowLeft, ArrowRight, Space`, `P` con `onTogglePause` (ignora `e.repeat`) y limpieza completa. Aún no está montado. Verificación: lint.
5. Catálogo y datos: añadir la entrada de `enjambre` a `lib/games.ts`, crear la clase `cover-enjambre` en `app/globals.css` (diseño con `/frontend-design`, tono magenta sobre fondo oscuro, sin tocar las demás portadas) y aplicar la migración `seed_game_enjambre` con `apply_migration`:

   ```sql
   insert into public.games (id, title, category, sort_order)
   values ('enjambre', 'ENJAMBRE', 'SHOOTER', (select max(sort_order) + 1 from public.games));
   ```

   Verificación: `/juegos` muestra la tarjeta con su portada, `/salon` tiene la pestaña ENJAMBRE y `/juegos/enjambre/jugar` aún usa el simulador.

6. Registrar `enjambre: EnjambreCanvas` en `ARENAS` de `components/game-player.tsx`. Verificación: `/juegos/enjambre/jugar` muestra el juego real; `/juegos/invasores/jugar` y `/juegos/gloton/jugar` siguen con simulador.
7. Verificación manual contra los criterios, borrado de las filas de prueba en `scores` con `execute_sql` y `npm run build`.

## Criterios de aceptación

Base:

- [ ] `npm run lint` termina sin errores en el código de la app.
- [ ] `npm run build` termina sin errores con `cacheComponents` y `partialPrefetching` activos.
- [ ] `lib/enjambre/engine.ts` y `lib/enjambre/sprites.ts` no contienen `document`, `window` ni imports de React.
- [ ] `/juegos/enjambre/jugar` muestra un canvas 800×600 con 32 zánganos en 8 columnas × 4 filas, el cañón centrado en x = 400 y la línea de suelo en y = 580.
- [ ] `←` y `→` mueven el cañón a 360 px/s (±5 %) sin salir de x = 24..776.
- [ ] `Espacio` dispara una bala; no puede haber dos balas a la vez; con `Espacio` mantenida se dispara de nuevo en cuanto la bala anterior desaparece.
- [ ] El HUD (`Puntuación`, `Vidas`, `Nivel`) refleja el estado real: empieza en `0`, `3` y `1`.
- [ ] Al terminar la partida se abre `FIN DEL JUEGO` de inmediato con el puntaje real y la partida queda detenida.
- [ ] `FIN` abre el modal con el puntaje actual y detiene el motor.
- [ ] `JUGAR DE NUEVO` reinicia puntaje, vidas, nivel y formación; ninguna tecla de juego reinicia por sí sola.
- [ ] `PAUSA` y la tecla `P` congelan el juego; `REANUDAR` continúa sin saltos. En pausa las flechas y `Espacio` vuelven a hacer scroll.
- [ ] Con el modal abierto se escriben las iniciales sin que el cañón se mueva ni dispare, y sin scroll de página.
- [ ] Salir con `SALIR`, volver y entrar de nuevo deja un solo bucle (la formación no se acelera) y sin listeners duplicados.
- [ ] `GUARDAR PUNTUACIÓN` inserta una fila en `scores` con `game_id = 'enjambre'`, el nombre de la sesión y el puntaje del modal, y muestra `▸ PUNTUACIÓN GUARDADA_`; `av_scores` también contiene la entrada.
- [ ] Doble clic rápido en `GUARDAR PUNTUACIÓN` inserta una sola fila.
- [ ] `/salon`, pestaña ENJAMBRE, muestra la puntuación guardada como `#01` (si es la mejor).
- [ ] Los demás juegos siguen igual (los que usan simulador, incluido `invasores`, conservan el simulador).
- [ ] A 375 px de ancho no hay scroll horizontal y el canvas conserva la relación 4:3.
- [ ] Sin errores ni advertencias en consola en `/juegos/enjambre/jugar`, `/salon` y `/juegos`.
- [ ] Las filas de prueba creadas en `scores` se borran al terminar.

Juego nuevo:

- [ ] `/juegos` lista ENJAMBRE con la portada `cover-enjambre`, categoría SHOOTER y color magenta.
- [ ] La fila `enjambre` existe en `games` con `category = 'SHOOTER'` y `sort_order` igual al máximo anterior más 1.
- [ ] `lib/supabase/database.types.ts` no cambia (la siembra no altera el esquema).

Propios de la variante:

- [ ] Matar un zángano suma exactamente 10 al `Puntuación`.
- [ ] Con 32 vivos en la oleada 1 la formación se mueve 14 px cada 0.50 s (±1 fotograma); con 1 vivo el intervalo es de 0.09 s o menos.
- [ ] Cuando un zángano llegaría a `left < 20` o `right > 780`, el bloque baja 20 px, invierte la dirección y no se mueve en horizontal en ese paso.
- [ ] Nunca hay más de 3 bombas en pantalla.
- [ ] Una bomba que toca el cañón resta 1 vida, borra las demás bombas, devuelve el cañón a x = 400 y lo hace inmune 1.5 s (una bomba que lo cruce en ese tiempo no resta vida).
- [ ] Con `Vidas` en 0, `isOver()` pasa a `true` en ese mismo fotograma y el modal se abre sin retraso.
- [ ] Si el borde inferior de un zángano llega a y = 540 con vidas restantes, el modal `FIN DEL JUEGO` se abre igualmente.
- [ ] Al matar el último zángano, 1.0 s después aparece la oleada 2 con 32 zánganos, el `Nivel` pasa a `2` y empieza en `startY = 96`.
- [ ] En la oleada 2 el `tick` con 32 vivos es de 0.46 s (±1 fotograma).

## Decisiones tomadas y descartadas

- **Sí:** juego nuevo `enjambre` en vez de convertir `invasores`. La jam siempre inventa un juego nuevo y así el simulador de `invasores` queda intacto para una conversión posterior. **No:** reutilizar el id `invasores`.
- **Sí:** categoría SHOOTER y color `magenta`. El tema lo pide y `magenta` solo lo usa CAÍDA, así que mejora el reparto de colores. **No:** ARCADE o PUZZLE, que no encajan con un shooter de formación.
- **Sí:** formación de 8×4 con una sola especie. Es el mínimo jugable y deja las especies para la variante B. **No:** 11×5 ni puntos por fila en esta variante.
- **Sí:** paso discreto de la formación con acumulador de `dt` y `tick` que se acorta con los vivos. Da el ritmo clásico a cualquier tasa de refresco. **No:** movimiento continuo por fotograma.
- **Sí:** una sola bala a la vez. Fija la dificultad por puntería y simplifica la colisión. **No:** ráfaga o cadencia libre.
- **Sí:** 3 vidas con inmunidad de 1.5 s tras el golpe. Evita perder varias vidas seguidas por una racha de bombas. **No:** muerte instantánea.
- **Sí:** modal inmediato. No hay animación final que proteger en la variante esencial.
- **Sí:** sprites como matrices de texto en `sprites.ts`. No hay assets, no hay carga de imagen y el motor sigue puro. **No:** PNG en `public/`.
- **Sí:** `Espacio` mantenida repite el disparo (con `held`). **No:** exigir una pulsación por disparo; cansa y no aporta.
- **No:** escudos, bonus, vidas extra, sonido, táctil y WASD. Quedan para otras variantes u otros specs.

## Riesgos identificados

| Riesgo                                                                                     | Mitigación                                                                                            |
| ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Con `dt` de 0.05 s la bala (560 px/s) avanza 28 px y puede atravesar un zángano de 32 px.  | Colisión por trayecto: se comprueba el rectángulo barrido entre la y anterior y la actual.            |
| `tick` mínimo (0.04 s) menor que el `dt` máximo (0.05 s): dos pasos en un fotograma.       | Acumulador con `while (acc ≥ tick)`; el tope de 0.05 s limita el máximo a 2 pasos por fotograma.      |
| Balance inventado (sin original): puede sentirse lento al inicio o injusto al final.       | Todas las cifras son constantes con nombre en `engine.ts`; ajustarlas es un cambio de una línea.      |
| Strict Mode monta el efecto dos veces y duplica el bucle o los listeners.                  | Limpieza completa del efecto y criterio de navegar y volver.                                          |
| Teclas atascadas al perder foco o pausar (`Espacio` mantenida seguiría disparando).        | `held` y `just` se vacían en `blur` y con `running = false`.                                          |
| Tras una pausa larga el primer `dt` es enorme.                                             | `last = null` al pausar y tope de 0.05 s.                                                             |
| El copy y la portada de `invasores` se parecen a ENJAMBRE y pueden confundir en `/juegos`. | Portada `cover-enjambre` en magenta y copy propio; la conversión de `invasores` queda para otro spec. |
| La fila `games` no existe si se olvida la migración: el guardado falla por la FK.          | El paso 5 la incluye y un criterio verifica la fila y el `sort_order`.                                |
| Puntaje manipulable (clave pública, sin Auth).                                             | Aceptado hasta el spec de Auth; el `CHECK` de `scores` limita el rango.                               |
| Filas de prueba en producción.                                                             | Se borran con `execute_sql` al final del paso 7.                                                      |

## Qué **no** está en este spec

- Escudos, nave nodriza, especies y vidas extra (variante B).
- Mecánicas de color o de recursos (variante C).
- Conversión del juego `invasores` del catálogo.
- Controles táctiles y puntero.
- Sonido.
- WASD.
- HiDPI del canvas.
- Tests automatizados.

Cada uno de estos puntos, si se aborda, va en su propio spec.
