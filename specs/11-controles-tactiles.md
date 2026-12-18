# SPEC 11 · Controles táctiles para los juegos

> **Status:** Aprovado
> **Depends on:** SPEC 05, SPEC 07, SPEC 08, SPEC 09, SPEC 10
> **Date:** 2026-12-18
> **Objective:** Hacer jugables en un móvil con pantalla táctil los cuatro juegos con motor real, con un gamepad en pantalla idéntico para todos (cruceta a la izquierda, botones A y B a la derecha) ubicado debajo de la pantalla del juego y con el HUD compactado.

## Por qué existe este spec

Hoy los cuatro motores reales (`rocas`, `caida`, `bloque-buster`, `serpentina`) más `charca` solo leen teclado. En un móvil el canvas se ve pero no se puede jugar, y además el HUD ocupa casi la mitad de la pantalla y empuja el canvas hacia abajo (captura `idea-canvas-controls.png`, que marca el HUD y el canvas como las dos zonas a trabajar).

El diseño de los controles es **el mismo en todos los juegos**: un solo gamepad con seis botones posibles. Cada juego declara cuáles usa; los demás se muestran atenuados y no responden. Así el jugador siempre encuentra cada botón en el mismo sitio.

Este spec reemplaza la línea "Controles táctiles y puntero" que SPEC 10 dejó fuera de alcance. SPEC 10 no se modifica.

## Alcance

**Dentro:**

- Gamepad táctil ubicado debajo del marco `.crt`, sin tapar el canvas: cruceta de 4 direcciones a la izquierda y botones `A` y `B` a la derecha. En horizontal, la cruceta queda entre el HUD y el canvas y `A`/`B` a la derecha del canvas.
- Componente cliente `components/touch-controls.tsx` y datos en `lib/touch-controls.ts` con el mapeo de botones por juego.
- Los botones emiten `KeyboardEvent` sintéticos (`keydown`/`keyup`) en `window` con los mismos `code` que el teclado. Los canvas existentes no cambian su lógica de entrada.
- Mapeo: `A` = `Space`, `B` = `KeyX`, cruceta = `ArrowUp`/`ArrowDown`/`ArrowLeft`/`ArrowRight`.
- Botones por juego:
  - ROCAS: `←` `→` giran, `↑` impulso, `A` dispara. `↓` y `B` atenuados.
  - CAÍDA: `←` `→` `↓` mueven, `↑` y `B` rotan, `A` caída directa.
  - SERPENTINA y CHARCA: solo cruceta; `A` y `B` atenuados.
  - BLOQUE BUSTER: `←` `→`; el resto atenuado.
- BLOQUE BUSTER además acepta arrastrar el dedo sobre el canvas para mover la pala, usando `takePointerX` (hoy ligado a `mousemove`, pasa a eventos de puntero).
- Visibilidad solo en dispositivos táctiles (`@media (pointer: coarse)`); en escritorio no aparece nada y no cambia nada.
- Juegos con simulador de puntaje (sin motor real): no muestran gamepad.
- HUD compacto en táctil (una o dos filas) para que HUD + canvas quepan en el alto del móvil.
- Orientación vertical y horizontal: el canvas conserva 4:3 y nunca sale de la pantalla.
- Soporte multitoque (por ejemplo `←` y `A` a la vez) y prevención de scroll, zoom, selección y menú contextual sobre los botones y el canvas.
- Pausa en el botón `PAUSA` del HUD (la tecla `P` no existe en táctil).
- Diseño visual del gamepad y del HUD compacto con `/frontend-design`, coherente con el tema neón del sitio.

**Fuera de alcance (para specs futuros):**

- Gestos (deslizar para mover, tocar para rotar) como alternativa al gamepad.
- Personalizar, mover, escalar u ocultar los botones.
- Vibración háptica y sonido.
- Joystick analógico.
- Convertir juegos simulados en reales.
- Rediseñar el resto de páginas para móvil (landing, `/juegos`, `/salon`, cabecera).
- Instalación como PWA y bloqueo de orientación.
- HiDPI del canvas.
- Tests automatizados (no hay runner configurado).

## Modelo de datos

No hay datos persistentes nuevos. Solo una tabla estática de mapeo en `lib/touch-controls.ts`:

```ts
export type TouchButton = "up" | "down" | "left" | "right" | "a" | "b";

export const TOUCH_KEY: Record<TouchButton, string> = {
  up: "ArrowUp",
  down: "ArrowDown",
  left: "ArrowLeft",
  right: "ArrowRight",
  a: "Space",
  b: "KeyX",
};

export const TOUCH_LAYOUTS: Record<string, readonly TouchButton[]> = {
  rocas: ["left", "right", "up", "a"],
  caida: ["left", "right", "down", "up", "a", "b"],
  serpentina: ["up", "down", "left", "right"],
  charca: ["up", "down", "left", "right"],
  "bloque-buster": ["left", "right"],
};
```

Props de `TouchControls`:

```ts
interface TouchControlsProps {
  buttons: readonly TouchButton[];
  running: boolean;
}
```

Convenciones:

- Los seis botones se dibujan siempre en las mismas posiciones; los que no están en `buttons` llevan `aria-disabled="true"`, opacidad reducida y no emiten eventos.
- Cada botón usa `pointerdown` (con `setPointerCapture`) para emitir `keydown` y `pointerup`/`pointercancel`/`lostpointercapture` para emitir `keyup`. Un botón pulsado emite un solo `keydown` (sin repetición), igual que una pulsación de teclado.
- Si `running` pasa a `false` o la pestaña pierde foco (`blur`, `visibilitychange`), se emite `keyup` de todo lo que siga pulsado.
- Los `KeyboardEvent` sintéticos se crean con `new KeyboardEvent(type, { code, key, bubbles: true })`. Los canvas ya ignoran eventos cuyo `target` es un campo de texto; los sintéticos se emiten sobre `window`.
- Un juego nuevo con motor real que no esté en `TOUCH_LAYOUTS` no muestra gamepad hasta que se añada su entrada.

## Plan de implementación

Antes del paso 1: leer en `node_modules/next/dist/docs/01-app/` las guías de componentes cliente (ver CLAUDE.md y AGENTS.md).

Cada paso deja la app ejecutable. Al terminar cada uno, `npm run lint` pasa.

1. Crear `lib/touch-controls.ts` con `TouchButton`, `TOUCH_KEY` y `TOUCH_LAYOUTS` según el modelo de datos. Verificación: `npm run lint` y `npm run build` pasan; el archivo no contiene `document`, `window` ni React.
2. Crear `components/touch-controls.tsx` (`"use client"`): seis botones (cruceta y `A`/`B`), emisión de `KeyboardEvent` por pointer events, liberación en `running = false`, `blur` y `visibilitychange`, y limpieza de listeners. Añadir sus clases (`.touch-pad`, `.touch-dpad`, `.touch-actions`, `.touch-btn`) a `app/globals.css` con `/frontend-design`, ocultas por defecto y visibles con `@media (pointer: coarse)`; incluir `touch-action: none`, `user-select: none` y `-webkit-touch-callout: none`. Aún no está montado. Verificación: `npm run lint` pasa.
3. Montar `<TouchControls buttons={TOUCH_LAYOUTS[game.id]} running={!paused && !over} />` como hermano posterior de `.crt` en `components/game-player.tsx`, solo cuando `Arena` existe y el juego tiene layout. Verificación: en escritorio `/juegos/rocas/jugar` se ve igual que antes; con emulación táctil del navegador aparece el gamepad y `←` `→` `↑` y `A` controlan ROCAS; `/juegos/gloton/jugar` (simulador) no muestra gamepad.
4. En `components/bloque-buster-canvas.tsx`, sustituir `mousemove` por eventos de puntero (`pointermove` y `pointerdown`) sobre el canvas, con `touch-action: none` en `.game-canvas`, para que arrastrar el dedo alimente `takePointerX`. Verificación: el ratón sigue moviendo la pala en escritorio; con emulación táctil, arrastrar mueve la pala y no hace scroll.
5. Compactar el HUD en táctil con `@media (pointer: coarse)` sobre `.player-hud`, `.hud-stat`, `.hud-actions` y `.crt-bottom`, y ajustar `.crt` para que HUD + canvas quepan en `100dvh` conservando 4:3, en vertical y en horizontal. Diseño con `/frontend-design`. Verificación: a 390×844 y a 844×390 el HUD y el canvas completo se ven a la vez, sin scroll horizontal.
6. Verificación manual completa contra los criterios, con emulación táctil (Playwright o devtools) y en un móvil real contra el servidor de desarrollo en la red local, y `npm run build`.

## Criterios de aceptación

- [ ] `npm run lint` termina sin errores en el código de la app.
- [ ] `npm run build` termina sin errores con `cacheComponents` y `partialPrefetching` activos.
- [ ] `lib/touch-controls.ts` no contiene `document`, `window` ni imports de React.
- [ ] En un dispositivo con `pointer: fine` (escritorio con ratón) no se renderiza ni se ve ningún gamepad en ningún juego.
- [ ] En un dispositivo táctil, `/juegos/rocas/jugar`, `/juegos/caida/jugar`, `/juegos/bloque-buster/jugar`, `/juegos/serpentina/jugar` y `/juegos/charca/jugar` muestran la cruceta a la izquierda y `A`/`B` a la derecha, debajo del marco `.crt` y sin cubrir el canvas, en las mismas posiciones en los cinco.
- [ ] En un dispositivo táctil, `/juegos/gloton/jugar` y los demás juegos con simulador no muestran gamepad.
- [ ] ROCAS: mantener `←` o `→` gira la nave, mantener `↑` aplica impulso y `A` dispara una vez por pulsación.
- [ ] CAÍDA: `←` `→` mueven la pieza, `↓` la baja, `↑` y `B` la rotan y `A` la deja caer.
- [ ] SERPENTINA y CHARCA: cada toque en la cruceta gira la serpiente o salta la rana una celda; en CHARCA mantener pulsado no repite el salto.
- [ ] BLOQUE BUSTER: `←` `→` mueven la pala y arrastrar el dedo sobre el canvas también, sin hacer scroll de la página.
- [ ] Los botones que el juego no usa aparecen atenuados y tocarlos no tiene efecto.
- [ ] Se puede mantener `←` y pulsar `A` a la vez (multitoque) en ROCAS y ambos responden.
- [ ] Soltar un botón fuera de él, o que el sistema cancele el toque, libera la tecla: la nave deja de girar y la pieza deja de moverse.
- [ ] Al pulsar `PAUSA`, abrir el modal de fin de partida o cambiar de pestaña no queda ninguna tecla atascada al reanudar.
- [ ] Tocar y mantener un botón o el canvas no abre el menú contextual, no selecciona texto ni hace zoom.
- [ ] Con el modal `FIN DEL JUEGO` abierto, el gamepad no mueve el juego y el campo de iniciales sigue siendo editable con el teclado del móvil.
- [ ] Salir con `SALIR`, volver y entrar de nuevo deja un solo conjunto de listeners (un toque = una acción).
- [ ] A 390×844 (vertical) el HUD y el canvas completo se ven a la vez al llegar al bloque del juego, sin scroll horizontal y con el canvas en 4:3.
- [ ] A 844×390 (horizontal) el canvas completo se ve dentro de la pantalla con el HUD compacto, sin scroll horizontal y en 4:3.
- [ ] En táctil, `PAUSA`, `FIN` y `SALIR` siguen visibles y funcionan.
- [ ] En escritorio el HUD y el marco `.crt` se ven igual que antes de este spec.
- [ ] Sin errores ni advertencias en la consola en `/juegos/<id>/jugar` de los cinco juegos con motor real.
- [ ] En un móvil real contra el servidor de desarrollo, se completa una partida de cada uno de los cinco juegos con motor real y se puede guardar la puntuación.

## Decisiones tomadas y descartadas

- **Sí:** un solo gamepad universal (cruceta + `A` + `B`) idéntico en todos los juegos, tal como pidió el usuario. **No:** un layout distinto por juego.
- **Sí:** cruceta a la izquierda y acciones a la derecha, como en la imagen. **No:** invertirlos.
- **Sí:** controles debajo de la pantalla del juego, sin cubrir el canvas (corrección pedida por el usuario tras probar la primera versión). **No:** superponerlos al canvas: tapaban buena parte del tablero y se veían mal.
- **Sí:** emitir `KeyboardEvent` sintéticos en `window`. Los cinco canvas ya leen `code`, así que no hace falta tocar su lógica de entrada ni el contrato `ArenaProps`. **No:** añadir una prop de entrada táctil a cada canvas, que multiplica cambios.
- **Sí:** `A` = `Space` y `B` = `KeyX`. Es lo que ya usan ROCAS y CAÍDA. **No:** inventar teclas nuevas.
- **Sí:** mostrar los botones no usados atenuados para que la posición de cada botón nunca cambie. **No:** ocultarlos, porque reordenaría el pad entre juegos.
- **Sí:** solo en `(pointer: coarse)`. Escritorio queda intacto. **No:** mostrarlo por ancho de pantalla, que molestaría a quien juega con teclado en una ventana estrecha.
- **Sí:** BLOQUE BUSTER acepta arrastre además de la cruceta; `takePointerX` ya existe y es el control natural de una pala. **No:** dejarlo solo con cruceta.
- **Sí:** compactar el HUD en táctil dentro de este spec; sin eso el canvas queda fuera de la pantalla. **No:** rediseñar otras páginas.
- **Sí:** vertical y horizontal. **No:** bloquear la orientación.
- **Sí:** la pausa vive en el botón `PAUSA` del HUD. **No:** un tercer botón de pausa en el gamepad.
- **No:** juegos simulados con gamepad: no hay nada que controlar.
- **No:** vibración, sonido y gestos. Quedan para otro spec.

## Riesgos identificados

| Riesgo                                                                                              | Mitigación                                                                                                                             |
| --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Teclas atascadas si el toque se cancela fuera del botón o la pestaña pierde foco.                   | `setPointerCapture`, manejo de `pointercancel` y `lostpointercapture`, y liberación en `running = false`, `blur` y `visibilitychange`. |
| Dispositivos híbridos (portátil con pantalla táctil) donde `pointer: coarse` no coincide.           | Aceptado: se decide por el puntero principal. Ajustar el criterio es un cambio de una media query.                                     |
| El gamepad debajo del canvas alarga la página en móviles bajos.                                     | HUD compacto y botones de 44–60 px; en horizontal el pad se coloca a los lados del canvas.                                             |
| Strict Mode monta efectos dos veces y duplica listeners (un toque se volvería doble).               | Limpieza completa del efecto de `TouchControls` y criterio de salir y volver.                                                          |
| Cambiar `mousemove` por pointer events rompe el control con ratón de BLOQUE BUSTER.                 | Verificación explícita en escritorio en el paso 4 y criterio de aceptación.                                                            |
| El servidor de desarrollo en la red local puede bloquear recursos por origen (`allowedDevOrigins`). | Si la prueba en móvil real falla por eso, se añade el origen en `next.config.ts` dentro del paso 6; no afecta a producción.            |
| Navegadores móviles con la barra de direcciones cambian `100vh` y recortan el canvas.               | Usar `100dvh` en el ajuste de alto del paso 5 y comprobarlo en un móvil real.                                                          |

## Qué **no** está en este spec

- Gestos como alternativa al gamepad.
- Personalizar, mover, escalar u ocultar los botones.
- Vibración háptica y sonido.
- Joystick analógico.
- Conversión de juegos simulados a motor real.
- Rediseño móvil de landing, `/juegos`, `/salon` o la cabecera.
- PWA y bloqueo de orientación.
- HiDPI del canvas.
- Tests automatizados.
- Cambios a SPEC 10 u otros specs ya implementados.

Cada uno de estos puntos, si se aborda, va en su propio spec.
