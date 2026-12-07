# SPEC 05 — Primer juego real: ROCAS (Asteroids)

> **Status:** Implemented
> **Depends on:** SPEC 01
> **Date:** 2026-12-01
> **Objective:** Portar el juego `references/started-games/02-asteroids` a TypeScript como motor puro más un componente de canvas, y montarlo en `/juegos/rocas/jugar` dentro del `GamePlayer` existente, con puntaje real guardado en `localStorage`.

## Por qué existe este spec

Hoy `GamePlayer` es un simulador: suma puntos al azar con un `setInterval` y dibuja una arena decorativa para todos los juegos. El catálogo ya tiene `rocas` ("Pulveriza asteroides en gravedad cero"), pero no hay juego detrás. `references/started-games/02-asteroids` es un juego completo en JS plano (`game.js`, ~510 líneas, globals y `document.getElementById`) que no se puede usar tal cual en Next.js con TypeScript estricto.

Este spec es el primero que enchufa un motor real a la plataforma. Define el contrato entre `GamePlayer` y un juego (`ArenaProps`), para que los siguientes juegos del catálogo se conecten igual.

## Alcance

**Dentro:**

- Motor del juego en `lib/rocas/engine.ts`: TypeScript puro, sin `document`, `window` ni React. Clases `Bullet`, `Asteroid`, `PowerUp`, `Ship`, `Particle` y estado de partida (`score`, `lives`, `level`, fase), con la misma jugabilidad y constantes que `game.js`.
- Componente cliente `components/rocas-canvas.tsx`: crea el `<canvas>` 800×600, corre el bucle `requestAnimationFrame`, captura el teclado y notifica a `GamePlayer`. Limpia listeners y `requestAnimationFrame` al desmontar.
- Contrato `ArenaProps` y un mapa `id → componente` en `components/game-player.tsx`. Solo `rocas` tiene entrada; el resto de juegos conserva el simulador actual sin cambios.
- Cuando el juego tiene arena real, `GamePlayer` toma de ella `score`, `lives` y `level` para su HUD, y deja de ejecutar el `setInterval` aleatorio.
- `PAUSA`/`REANUDAR` y `FIN` controlan el motor; la tecla `P` también pausa. `JUGAR DE NUEVO` reinicia el motor.
- Al perder la última vida se abre solo el modal `FIN DEL JUEGO` con el puntaje real (con retraso de 1 s para ver la explosión). `FIN` también abre el modal. El guardado sigue siendo `saveScore` en `localStorage` con `game: "rocas"`.
- Canvas escalado por CSS manteniendo 4:3 (resolución lógica 800×600 intacta) dentro de `.crt-screen`.
- Estilo vectorial fiel al original: trazos blancos sobre negro, power-up cian, llama naranja. El marco CRT, los LEDs y el modal son los de la plataforma.
- Power-up de triple disparo (`3x`: 15 % de drop, garantizado a la 5.ª roca destruida, 5 s de duración, 12 s en pantalla).
- Controles: `←` `→` giran, `↑` propulsa, `Espacio` dispara, `P` pausa.

**Fuera de alcance (para specs futuros):**

- Controles táctiles en pantalla. En móvil el canvas se ve pero no es jugable con teclado ausente.
- Aviso `REQUIERE TECLADO` en pantallas táctiles.
- Efectos de sonido y música.
- OVNIs (la descripción del catálogo los menciona, pero `game.js` no los tiene).
- Recolorear con la paleta neón de la plataforma.
- Teclas alternativas (WASD).
- Soporte HiDPI/retina del canvas.
- Guardar puntuaciones en Supabase y leer el Salón de la Fama desde la base de datos.
- Conectar los otros 7 juegos del catálogo a motores reales.
- Modificar o borrar `references/started-games/02-asteroids`.
- Tests automatizados (no hay runner configurado).

## Modelo de datos

El spec no agrega tablas ni cambia `SavedScore`. Introduce el contrato del motor y de la arena.

> **Nota (posterior):** el contrato genérico (`ArenaStats`, `ArenaInput`, `ArenaEngine`, `ArenaProps`) vive ahora en `lib/arena.ts` y `lives` puede ser `null` para juegos sin vidas. Los tipos `Rocas*` de abajo son alias de esos. Los nuevos juegos se crean con `/nuevo-juego`.

```ts
// lib/rocas/engine.ts  (sin DOM, sin React)
export type RocasPhase = "playing" | "dead" | "gameover";

export interface RocasStats {
  score: number;
  lives: number; // 3 al empezar
  level: number; // 1 al empezar
}

export interface RocasInput {
  /** Teclas mantenidas, por `KeyboardEvent.code` (p. ej. "ArrowLeft"). */
  held: ReadonlySet<string>;
  /** true una sola vez por pulsación; consume el evento. */
  pressed(code: string): boolean;
}

export interface RocasEngine {
  update(dt: number): void; // dt en segundos, tope 0.05
  draw(ctx: CanvasRenderingContext2D): void; // solo dibuja nave, rocas, balas, partículas, power-up y el contador 3x
  stats(): RocasStats;
  isOver(): boolean; // true 1 s después de perder la última vida
  reset(): void; // nueva partida
}

export const WIDTH = 800;
export const HEIGHT = 600;
export function createRocasEngine(): RocasEngine;
```

```ts
// components/game-player.tsx
export interface ArenaProps {
  /** Cambia en cada partida nueva; el motor se reinicia cuando cambia. */
  runId: number;
  /** false con pausa o con el modal abierto: el motor no avanza. */
  running: boolean;
  onStats(stats: RocasStats): void; // solo cuando score, lives o level cambian
  onGameOver(): void; // una vez por partida
  onTogglePause(): void; // tecla P
}

const ARENAS: Partial<Record<string, ComponentType<ArenaProps>>> = {
  rocas: RocasCanvas,
};
```

Constantes copiadas tal cual de `game.js`:

| Constante                                     | Valor                                                                            |
| --------------------------------------------- | -------------------------------------------------------------------------------- |
| `RADII` / `SPEEDS` / `POINTS` (tamaños 1·2·3) | `16·30·50` / `85·55·32` / `100·50·20`                                            |
| Bala                                          | velocidad 520, vida 1.1 s, radio 2, enfriamiento 0.2 s                           |
| Nave                                          | giro 3.5 rad/s, empuje 260, `DRAG` 0.987, radio 12, invencible 3 s al reaparecer |
| Partida                                       | 3 vidas, 4 rocas al inicio, `3 + level` rocas por nivel, distancia segura 130 px |
| Power-up                                      | drop 0.15, duración 5 s, vida 12 s, apertura ±0.18 rad                           |
| Muerte                                        | 2 s de espera antes de reaparecer; colisión de nave con `radius * 0.82`          |

Convenciones:

- `engine.ts` no importa nada de React ni toca `window`/`document`. Todo lo del navegador vive en `rocas-canvas.tsx`.
- El motor no dibuja `SCORE`, `NIVEL`, vidas ni `GAME OVER`: eso es del HUD y el modal de `GamePlayer`. Solo conserva el contador `3x  N.Ns` dentro del canvas, porque es información de la mecánica.
- `rocas-canvas.tsx` no hace `setState` por fotograma; llama `onStats` solo si cambió algún valor.
- Un reinicio (`runId`) crea estado nuevo sin recrear el canvas ni los listeners.

## Plan de implementación

Antes del paso 1: leer en `node_modules/next/dist/docs/01-app/` las guías de componentes de servidor y cliente y las reglas de `cacheComponents` (ver CLAUDE.md y AGENTS.md). No hay diseño visual nuevo: se reutilizan `.crt`, `.crt-screen` y el modal existentes, así que no hace falta `/frontend-design`.

Cada paso deja la app ejecutable. Al terminar cada uno, `npm run lint` pasa.

1. Crear `lib/rocas/engine.ts`: utilidades (`wrap`, `dist`, `rand`, `randInt`), constantes, clases del juego, `createRocasEngine`, `update`, `draw(ctx)`, `stats`, `isOver` y `reset`, portando la lógica de `game.js` sin cambios de jugabilidad. Se elimina el reinicio con `Espacio` en `gameover` y se quita el dibujo del HUD y del overlay. Verificación: `npm run lint` y `npm run build` pasan; `grep -E "document|window|react" lib/rocas/engine.ts` no devuelve nada.
2. Crear `components/rocas-canvas.tsx` (`"use client"`): `<canvas width={800} height={600}>`, un `useEffect` que crea el motor, registra `keydown`/`keyup`/`blur` y corre el bucle con `requestAnimationFrame` (dt máx. 0.05 s, `lastTime` se reinicia al reanudar). Cumple `ArenaProps`. `preventDefault` en `←` `→` `↑` `Espacio` solo con `running` y sin foco en un `input`/`textarea`; `P` llama `onTogglePause`. Al cambiar `runId` se llama a `engine.reset()`. Al desmontar cancela `requestAnimationFrame` y quita todos los listeners. Aún no está montado. Verificación: `npm run lint` pasa.
3. Agregar a `app/globals.css` la regla `.game-canvas { display:block; width:100%; height:100%; }` para que el canvas llene `.crt-screen` (que ya es 4:3). Verificación: `npm run build` pasa y `/juegos` se ve igual que antes.
4. Modificar `components/game-player.tsx`: agregar `ARENAS` y el tipo `ArenaProps`; si `ARENAS[game.id]` existe, renderizarla en lugar de `.game-arena`, guardar `runId`, `lives` y `level` en estado, tomar `score` de `onStats`, derivar `running = !paused && !over`, abrir el modal en `onGameOver`, cablear `onTogglePause`, y no iniciar el `setInterval` aleatorio. `restart()` incrementa `runId`. Si no hay arena, el componente se comporta exactamente como hoy. Verificación: `/juegos/rocas/jugar` muestra el juego real; `/juegos/caida/jugar` sigue con el simulador.
5. Verificación manual completa en `/juegos/rocas/jugar` contra los criterios de aceptación (jugabilidad, pausa, fin, guardado, escalado a 375 px, consola limpia, navegar y volver sin duplicar el bucle) y `npm run build`.

## Criterios de aceptación

- [ ] `npm run lint` termina sin errores.
- [ ] `npm run build` termina sin errores con `cacheComponents` y `partialPrefetching` activos.
- [ ] `lib/rocas/engine.ts` no contiene `document`, `window` ni imports de React.
- [ ] `/juegos/rocas/jugar` muestra un canvas con la nave en el centro, parpadeando 3 s por invencibilidad, y 4 rocas grandes alejadas al menos 130 px del centro.
- [ ] `←` `→` rotan, `↑` propulsa con llama naranja visible y `Espacio` dispara una bala por pulsación con enfriamiento de 0.2 s. La nave y las balas cruzan los bordes y reaparecen por el lado opuesto.
- [ ] Una roca grande destruida suma 20, una mediana 50 y una pequeña 100, y se divide en dos del tamaño inmediato inferior (las pequeñas no se dividen). El HUD `Puntuación` lo refleja.
- [ ] Chocar con una roca fuera de la invencibilidad descuenta una vida (`Vidas` muestra un `♥` menos), explota la nave, y reaparece a los 2 s en el centro.
- [ ] Destruir todas las rocas sube el `Nivel` en 1 y genera `3 + nivel` rocas nuevas.
- [ ] El power-up `3x` aparece como un cuadrado cian con `3x`; al recogerlo, el disparo es triple durante 5 s y se ve el contador `3x  N.Ns` en el canvas. Garantizado a la 5.ª roca destruida si no ha aparecido antes.
- [ ] Al perder la tercera vida, 1 s después se abre el modal `FIN DEL JUEGO` con el puntaje real y la partida queda detenida.
- [ ] `FIN` abre el modal con el puntaje actual y detiene el motor.
- [ ] `GUARDAR PUNTUACIÓN` guarda en `av_scores` una entrada `{ game: "rocas", score, name, at }`, y `Tu mejor` en `/juegos/rocas` la muestra.
- [ ] `JUGAR DE NUEVO` reinicia puntaje, vidas, nivel y rocas con una partida nueva, y `Espacio` no reinicia nada por sí mismo.
- [ ] `PAUSA` (y la tecla `P`) congela el juego; `REANUDAR` continúa sin salto de movimiento. En pausa, las flechas y `Espacio` vuelven a hacer scroll normal.
- [ ] Con el modal abierto se pueden escribir las iniciales en el input sin que el juego dispare ni cambie el scroll de la página.
- [ ] Al salir con `SALIR`, volver y entrar de nuevo, solo hay un bucle corriendo (sin aceleración ni disparos duplicados), y no quedan listeners de teclado del juego.
- [ ] `/juegos/caida/jugar` y los otros 6 juegos sin motor siguen con el simulador de puntaje sin cambios.
- [ ] A 375 px de ancho `/juegos/rocas/jugar` no tiene scroll horizontal y el canvas conserva la relación 4:3.
- [ ] No hay errores ni advertencias en la consola del navegador en `/juegos/rocas/jugar`, `/juegos/rocas`, `/juegos` y `/juegos/caida/jugar`.

## Decisiones tomadas y descartadas

- **Sí:** motor TS puro más wrapper de React. Tipado estricto, sin globals, y el mismo patrón sirve para los siguientes juegos.
- **No:** copiar `game.js` casi tal cual en un componente. Archivo cliente enorme con globals de módulo y riesgo de listeners filtrados al navegar.
- **No:** `<iframe>` con el `index.html` original. No expone el puntaje ni se integra con el modal.
- **Sí:** solo `rocas` usa motor real y el resto conserva el simulador. No rompe lo que ya funciona; cada juego se enchufa con una entrada en `ARENAS`.
- **No:** reemplazar el simulador para todos los juegos ni una ruta aparte solo para `rocas`. Lo primero deja 7 juegos sin nada; lo segundo duplica HUD, modal y guardado.
- **Sí:** el HUD de `GamePlayer` manda y el motor no dibuja `SCORE`, `NIVEL`, vidas ni `GAME OVER`. Un solo HUD coherente con la plataforma, y el modal existente recibe el puntaje real.
- **Sí:** el canvas conserva solo el contador `3x`. No tiene un hueco equivalente en el HUD de la plataforma y es feedback directo de una mecánica.
- **Sí:** el modal de fin se abre 1 s después de perder la última vida. Permite ver la explosión final; con aparición inmediata se congelaba a mitad de la explosión. (Detalle técnico decidido en la spec; ajustable.)
- **Sí:** `Espacio` ya no reinicia la partida. El reinicio es `JUGAR DE NUEVO`; evita reinicios accidentales al disparar mientras el modal está abierto.
- **Sí:** escalar el canvas por CSS manteniendo 800×600 lógicos. La física y las colisiones quedan idénticas y cumple el criterio de 375 px de las specs previas.
- **No:** controles táctiles ni aviso `REQUIERE TECLADO`. Fueron descartados para mantener el alcance en portar el juego; en móvil el canvas se ve pero no se juega.
- **Sí:** estilo vectorial fiel al original. Cambio de menor riesgo; el marco CRT ya aporta el tono de la plataforma.
- **No:** recolorear con la paleta neón. Sería diseño nuevo.
- **Sí:** `←` `→` `↑` `Espacio` y `P`, con `preventDefault` solo con el juego en marcha y fuera de inputs. Evita el scroll de página al jugar sin romper el input de iniciales.
- **No:** WASD. Diseño nuevo que no se pidió.
- **Sí:** `localStorage` con `saveScore` sin cambios. Cuando Supabase reciba los puntajes, solo cambia `lib/saved-scores.ts`.
- **Sí:** mantener `DRAG` por fotograma, no por tiempo, tal como el original. Fidelidad al comportamiento de referencia (ver riesgos).

## Riesgos identificados

| Riesgo                                                                                                                                                         | Mitigación                                                                                                                                            |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DRAG = 0.987` se aplica por fotograma, no por `dt`: a 144 Hz la nave frena más rápido que a 60 Hz.                                                            | Se conserva por fidelidad al original. Si se nota, un spec posterior lo normaliza con `Math.pow(0.987, dt * 60)`.                                     |
| En desarrollo, React Strict Mode monta y desmonta el efecto dos veces y duplica el bucle o los listeners.                                                      | El efecto devuelve una función de limpieza que cancela `requestAnimationFrame` y quita los listeners; se verifica en el criterio de navegar y volver. |
| Teclas atascadas al perder el foco o al pausar (`keyup` nunca llega).                                                                                          | `held` se vacía en `blur` y al pasar a `running = false`.                                                                                             |
| Muchas actualizaciones de React por fotograma degradan el rendimiento.                                                                                         | `onStats` solo se llama si cambian `score`, `lives` o `level`.                                                                                        |
| Tras una pausa larga, el primer `dt` es enorme y la nave "salta".                                                                                              | `lastTime` se reinicia al reanudar y `dt` tiene tope de 0.05 s.                                                                                       |
| `.crt-screen::after`/`::before` (scanlines) intercepta eventos o tapa el canvas.                                                                               | Verificar en el paso 4 que el canvas es visible y que las capas del CRT no bloquean los botones de HUD.                                               |
| La descripción de `rocas` en el catálogo menciona OVNIs y la etiqueta de `/juegos/rocas` dice `TECLADO / TÁCTIL`, pero el juego no tiene ni lo uno ni lo otro. | Se deja el copy tal cual: fuera de alcance. Documentado para un spec futuro de contenido o de controles táctiles.                                     |
| `PersonalBest` y el ranking de `/juegos/rocas` usan datos mock; el puntaje real solo aparece en `Tu mejor`.                                                    | Es el comportamiento actual de la plataforma y lo resuelve el spec de puntuaciones con Supabase.                                                      |

## Qué **no** está en este spec

- Controles táctiles y aviso de teclado en móvil.
- Audio, OVNIs, WASD y recoloreo neón.
- HiDPI del canvas.
- Puntuaciones y Salón de la Fama en Supabase.
- Motores reales para los otros 7 juegos.
- Tests automatizados.

Cada uno de estos puntos, si se aborda, va en su propio spec.
