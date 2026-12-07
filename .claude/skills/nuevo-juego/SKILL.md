---
name: nuevo-juego
description: Diseña el spec para integrar un juego nuevo (desde references/started-games o desde cero) en la plataforma, con motor TypeScript puro, arena en canvas, leaderboard en Supabase y Salón de la Fama. Úsalo antes de escribir código de un juego.
disable-model-invocation: true
argument-hint: "carpeta de referencia (p. ej. 03-tetris) o descripción corta del juego"
allowed-tools: Read, Glob, Grep, Write, AskUserQuestion, Bash(ls:*), Bash(cat:*), Bash(date:*)
---

# /nuevo-juego — Spec para integrar un juego

## Contexto de sesión

Fecha de hoy (úsala en la cabecera del spec, nunca la adivines):
!`date +%F`

Specs existentes:
!`ls specs/ 2>/dev/null || echo "La carpeta specs/ no existe"`

Juegos de referencia disponibles:
!`ls references/started-games/ 2>/dev/null | grep -v MACOSX || echo "Sin carpeta de referencia"`

Juegos que ya tienen motor real (entradas de `ARENAS`):
!`grep -n -A6 "const ARENAS" components/game-player.tsx`

---

Este skill produce **un spec** (`specs/NN-juego-<id>.md`) que sigue el patrón probado en SPEC 05 (primer motor real) y SPEC 06 (leaderboard en Supabase). **No escribes código aquí.** Después el usuario aprueba el spec y corre `/spec-impl NN-juego-<id>`.

Lee `checklist.md` (misma carpeta) antes de empezar: contiene el contrato, el patrón del componente, el catálogo, el plan estándar y los criterios base que el spec debe reflejar.

Responde en el mismo idioma del prompt inicial (normalmente español).

## Flujo

### Fase 1 — Contexto

1. Lee `CLAUDE.md` (y `AGENTS.md` si existe). Recuerda: Next.js con `cacheComponents`; TypeScript estricto.
2. Lee `specs/05-juego-rocas.md` y `specs/06-leaderboard-y-tabla-juegos.md` para copiar su estilo, idioma y encabezados. El estado de un spec nuevo es `Borrador`.
3. Lee `lib/arena.ts` (contrato), `components/rocas-canvas.tsx` (patrón de arena), `components/game-player.tsx` y `lib/games.ts`.
4. Determina el origen a partir de `$ARGUMENTS`:
   - **Coincide con una carpeta de `references/started-games/`:** lee su `CLAUDE.md`, `README.md`, `index.html` y `game.js` (y `levels.js`, `style.css` si existen). Extrae: resolución del canvas, constantes y valores de balance, controles, estados de partida, qué dibuja como HUD/overlay (`SCORE`, `GAME OVER`…), audio, uso de mouse, módulos extra. **Nunca modifiques `references/`.**
   - **Es una descripción o está vacío:** juego desde cero. Pide una descripción en una frase; si no cabe en una frase, propón dividirlo en varios specs.
5. Si el juego a integrar ya tiene entrada en `ARENAS`, detente y avisa.

### Fase 2 — Preguntas

Usa `AskUserQuestion`, en bloques de 3 a 4, con tu recomendación primero. Nunca preguntes algo que ya puedas leer del código de referencia: propón el valor leído como recomendación. Cubre:

1. **Destino en el catálogo:** reemplazar un juego existente que hoy usa el simulador (`id` de `lib/games.ts`) o añadir uno nuevo (id/slug, título, categoría, color, portada). Un juego nuevo implica diseño de portada: indica que ese paso usa `/frontend-design`.
2. **Mapeo a `ArenaStats`:** qué cuenta como `score`, si hay `lives` (o `null`) y qué es `level`; cuándo `isOver()` y si el modal se retrasa para ver una animación final.
3. **Controles:** teclas por `KeyboardEvent.code`, `P` para pausa, puntero/mouse si el original lo usa, y cuáles se eliminan (reinicio con tecla, pausas propias, saltos de nivel de depuración).
4. **Pantalla:** resolución lógica y relación de aspecto. Si no es 4:3, el spec debe resolver el encuadre dentro de `.crt-screen` sin cambiar el marco.
5. **Lo que se elimina del original:** HUD, overlays de game over/pausa, audio, ranking local. El HUD y el modal son de `GamePlayer`.
6. **Fuera de alcance:** táctil, sonido, HiDPI, teclas alternativas (WASD), mejoras de jugabilidad. Lo que se pregunte y no entre va a "Fuera de alcance".

Para cuando puedas responder sin suponer: qué archivos cambian, cuál es el primer y el último paso, y cómo se verifica.

### Fase 3 — Escribir el spec

Si ya tienes todo, escribe el spec completo sin pedir confirmación por secciones. Estructura (como SPEC 05/06): Cabecera (`Status: Borrador`, `Depends on: SPEC 05, SPEC 06`, fecha, objetivo en una frase), Por qué existe, Alcance (dentro / fuera), Modelo de datos, Plan de implementación, Criterios de aceptación, Decisiones tomadas y descartadas, Riesgos identificados, Qué no está en este spec.

Reglas de contenido:

- Usa el plan estándar y los criterios base de `checklist.md`, **adaptados** al juego (constantes reales del original, controles, mapeo de stats).
- El leaderboard siempre está incluido: criterios de guardado en `scores` y de aparición en `/salon`.
- Cada criterio debe ser verificable (booleano), nunca "funciona bien".
- No metas en el plan nada que no esté en el alcance.

### Fase 4 — Guardar

1. Número siguiente = mayor número existente en `specs/` + 1, con dos dígitos. Slug: `juego-<id>`.
2. Escribe `specs/NN-juego-<id>.md` directamente, sin pedir permiso. Solo pregunta si el archivo ya existe.
3. Verifica que cada spec citado en `Depends on` existe en `specs/`.
4. Confirma: ruta del archivo, estado `Borrador`, que debe pasarlo a `Aprobado` tras revisarlo, y que el siguiente paso es `/spec-impl NN-juego-<id>`. **Detente ahí.**

## Reglas duras

- Nunca escribas código, migraciones ni toques `references/`; solo el `.md` del spec final.
- Nunca propongas implementar el spec después de guardarlo.
- No supongas decisiones sin confirmar (mapeo de stats, controles, id del catálogo).
- No re-preguntes en la Fase 3 lo ya respondido.
- Si el usuario pide varios juegos a la vez, un spec por juego.
