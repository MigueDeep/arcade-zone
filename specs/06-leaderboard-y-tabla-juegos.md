# SPEC 06 — Leaderboard real y tabla de juegos en Supabase

> **Status:** Implementado
> **Depends on:** SPEC 04, SPEC 05
> **Date:** 2026-12-01
> **Objective:** Crear las tablas `games` y `scores` en Supabase, guardar ahí las puntuaciones desde el modal de fin de partida y mostrar el ranking real por juego en el Salón de la Fama.

## Por qué existe este spec

Hoy el Salón de la Fama (`components/hall-of-fame.tsx`) muestra 12 filas falsas generadas por `seededScores`, y las puntuaciones reales viven solo en `localStorage` (`av_scores`), así que nadie ve las de otros jugadores. SPEC 04 dejó Supabase conectado pero sin tablas, y SPEC 05 dejó la decisión de "guardar puntuaciones en Supabase" para este spec.

La autenticación con Supabase Auth sigue sin existir: el "login" es un nombre en `localStorage` (`av_user`). Por eso este spec acepta puntuaciones anónimas con nombre libre y deja la protección real contra falsificación para el spec de Auth.

## Alcance

**Dentro:**

- Tabla `games` en Supabase, sembrada con los 8 juegos de `lib/games.ts` (mismos `id`/slug, título y categoría).
- Tabla `scores` en Supabase con clave foránea a `games`, restricciones de validación y RLS: lectura pública e inserción pública validada; sin `UPDATE` ni `DELETE`.
- Dos funciones SQL de lectura: `leaderboard(p_game, p_limit)` (mejor marca por nombre, top N) y `player_best(p_game, p_name)` (mejor marca y rango de un nombre).
- Migraciones aplicadas con `apply_migration` del MCP de Supabase y tipos regenerados en `lib/supabase/database.types.ts`.
- Helpers tipados en `lib/supabase/scores.ts` que usan el cliente de navegador: `fetchGames`, `fetchLeaderboard`, `fetchPlayerBest` e `insertScore`.
- Guardado desde el modal `FIN DEL JUEGO` de `components/game-player.tsx`: inserta en `scores` y, además, sigue escribiendo en `localStorage` (`saveScore`) como respaldo.
- Salón de la Fama (`/salon`): las pestañas salen de la tabla `games`, el podio y la tabla salen de `leaderboard`, y "tu mejor marca" sale de `player_best`. Estados de carga, error y vacío.
- Los 8 juegos guardan puntuación, incluidos los 7 que siguen con el simulador.

**Fuera de alcance (para specs futuros):**

- Migrar biblioteca, detalle `/juegos/[id]` y home a leer `games` de la base de datos. Siguen con `lib/games.ts` (incluidos `best`, `plays` y el `Leaderboard` mock de `seededScores`).
- Cambiar `PersonalBest` (`Tu mejor` en el detalle): sigue leyendo `localStorage`.
- Supabase Auth, perfiles, y asociar puntuaciones a un `user_id`.
- Anti-trampas: límite de tasa, validación en servidor, firma de partidas, detección de puntajes imposibles.
- Migrar las entradas existentes de `av_scores` a Supabase.
- Paginación, filtros por fecha o ranking global entre juegos.
- Realtime (actualización en vivo del ranking).
- Moderación de nombres ofensivos.
- Contador de partidas (`plays`) en la base de datos.
- Tests automatizados.

## Modelo de datos

```sql
-- Migración 1: create_games_and_scores
create table public.games (
  id         text primary key,          -- slug: "rocas", "caida"...
  title      text not null,
  category   text not null check (category in ('ARCADE','PUZZLE','SHOOTER','VERSUS')),
  sort_order smallint not null unique   -- orden de las pestañas del Salón
);

create table public.scores (
  id         bigint generated always as identity primary key,
  game_id    text not null references public.games(id),
  name       text not null check (char_length(name) between 1 and 10),
  score      integer not null check (score between 0 and 9999999),
  created_at timestamptz not null default now()
);

create index scores_game_score_idx on public.scores (game_id, score desc, created_at);
create index scores_game_name_idx  on public.scores (game_id, name);
```

```sql
-- RLS (ambas tablas con RLS habilitado)
-- games:  policy "games_select_public"  for select to anon, authenticated using (true)
-- scores: policy "scores_select_public" for select to anon, authenticated using (true)
-- scores: policy "scores_insert_public" for insert to anon, authenticated with check (true)
-- Sin policies de insert/update/delete en games; sin update/delete en scores.
-- La validación real la hacen los CHECK y la FK de las tablas.
```

```sql
-- Migración 2: leaderboard_functions  (security invoker, stable, language sql)
-- Una fila por nombre (su mejor marca). Desempate: la marca más antigua gana.
leaderboard(p_game text, p_limit integer default 12)
  returns table (rank bigint, name text, score integer, achieved_at timestamptz)

-- Mejor marca de un nombre y su rango (1 + nombres con mejor marca estrictamente mayor).
-- Sin filas si el nombre no tiene puntuaciones en ese juego.
player_best(p_game text, p_name text)
  returns table (rank bigint, score integer, achieved_at timestamptz)

-- grant execute on both to anon, authenticated
```

```ts
// lib/supabase/scores.ts  (usa createClient de lib/supabase/client.ts, tipado con Database)
export interface GameRow {
  id: string;
  title: string;
  category: string;
}
export interface LeaderboardRow {
  rank: number;
  name: string;
  score: number;
  achievedAt: string; // ISO
}
export interface PlayerBest {
  rank: number;
  score: number;
  achievedAt: string; // ISO
}

export async function fetchGames(): Promise<GameRow[]>; // ordenados por sort_order
export async function fetchLeaderboard(
  gameId: string,
  limit?: number,
): Promise<LeaderboardRow[]>;
export async function fetchPlayerBest(
  gameId: string,
  name: string,
): Promise<PlayerBest | null>;
export async function insertScore(entry: {
  gameId: string;
  name: string;
  score: number;
}): Promise<boolean>;
// Todas lanzan error si Supabase falla, salvo insertScore, que devuelve false.
```

Siembra de `games` (orden = `lib/games.ts`):

| `sort_order` | `id`            | `title`       | `category` |
| ------------ | --------------- | ------------- | ---------- |
| 1            | `bloque-buster` | BLOQUE BUSTER | ARCADE     |
| 2            | `caida`         | CAÍDA         | PUZZLE     |
| 3            | `serpentina`    | SERPENTINA    | ARCADE     |
| 4            | `gloton`        | GLOTÓN        | ARCADE     |
| 5            | `invasores`     | INVASORES     | SHOOTER    |
| 6            | `rocas`         | ROCAS         | SHOOTER    |
| 7            | `ranaria`       | RANARIA       | ARCADE     |
| 8            | `duelo-pixel`   | DUELO PIXEL   | VERSUS     |

Convenciones:

- `games.id` coincide con `Game.id` de `lib/games.ts`; ese es el vínculo entre el catálogo en código y la tabla.
- El nombre se guarda tal como lo entrega `useSession` (máx. 10 caracteres, mayúsculas). Un jugador es su nombre: dos personas con el mismo nombre comparten marca.
- Un invitado (sin sesión) sigue sin poder guardar: el modal ya exige un nombre en `GamePlayer`.
- Los helpers solo se usan desde componentes cliente; no se agrega ninguna ruta de API.
- `SavedScore` y `lib/saved-scores.ts` no cambian.

## Plan de implementación

Antes del paso 1: leer en `node_modules/next/dist/docs/01-app/` las reglas de `cacheComponents` para componentes cliente que leen datos en `useEffect` (ver CLAUDE.md y AGENTS.md), y consultar con `search_docs` del MCP la guía de RLS y de funciones SQL en Supabase. El Salón no cambia de diseño visual: se reutilizan las clases `.av-hall`, `.podium`, `.hall-table`, `.chip` y `.tr`, así que no hace falta `/frontend-design`.

Cada paso deja la app ejecutable. Al terminar cada paso con código, `npm run lint` pasa.

1. Aplicar la migración `create_games_and_scores` con `apply_migration`: las dos tablas, los índices, RLS con las policies de la sección anterior y la siembra de los 8 juegos. Verificación: `list_tables` muestra `games` (8 filas) y `scores` (0 filas) con RLS activo, y `get_advisors` (security) no reporta tablas sin RLS.
2. Aplicar la migración `leaderboard_functions` con `leaderboard` y `player_best` y sus `grant execute`. Verificación: con `execute_sql`, insertar 3 filas de prueba en `scores` de `rocas` (dos con el mismo nombre y distinta marca), comprobar que `leaderboard('rocas')` devuelve una fila por nombre ordenada por marca, y borrar las filas de prueba.
3. Regenerar `lib/supabase/database.types.ts` con `generate_typescript_types`. Verificación: `npm run lint` pasa y el archivo incluye `games`, `scores` y las dos funciones.
4. Crear `lib/supabase/scores.ts` con los cuatro helpers tipados y la conversión de filas (`achieved_at` → `achievedAt`). Aún no se usan. Verificación: `npm run lint` y `npm run build` pasan.
5. Modificar `components/game-player.tsx`: al pulsar `GUARDAR PUNTUACIÓN`, llamar `saveScore` (localStorage, como hoy) e `insertScore`, con el botón desactivado mientras la petición está en curso. El estado `saved` pasa a `"idle" | "ok" | "local" | "fail"`: `ok` si Supabase respondió bien, `local` si solo `localStorage` guardó (texto `▸ GUARDADA SOLO EN ESTE DISPOSITIVO_`), `fail` si ninguno guardó (mensaje de error actual). Verificación: jugar `/juegos/rocas/jugar` hasta el modal, guardar, y ver la fila en `scores` con `execute_sql`; repetirlo en `/juegos/caida/jugar`.
6. Modificar `components/hall-of-fame.tsx`: cargar `fetchGames` al montar para las pestañas; al cambiar de pestaña o de usuario cargar `fetchLeaderboard(tab, 12)` y, con sesión, `fetchPlayerBest(tab, user.name)`. Quitar los imports de `seededScores` y `getBestEntry`. Mostrar estados de carga (`CARGANDO…`), error (`NO SE PUDO CARGAR EL RANKING` con botón `REINTENTAR`) y vacío (`AÚN NO HAY PUNTUACIONES. ¡SÉ EL PRIMERO!`, podio con `—` en los huecos). Ignorar respuestas de una pestaña anterior si el usuario ya cambió de pestaña. Verificación: `/salon` muestra la puntuación guardada en el paso 5 como `#01` de `ROCAS`, y la pestaña `CAÍDA` muestra la suya.
7. Verificación manual completa contra los criterios de aceptación, limpieza de las filas de prueba con `execute_sql` y `npm run build`.

## Criterios de aceptación

- [ ] `npm run lint` termina sin errores.
- [ ] `npm run build` termina sin errores con `cacheComponents` y `partialPrefetching` activos.
- [ ] La tabla `games` tiene exactamente 8 filas con los `id` de `lib/games.ts`, y `scores` tiene RLS habilitado.
- [ ] `get_advisors` de seguridad no reporta tablas públicas sin RLS ni funciones sin `search_path` fijo en `leaderboard` y `player_best`.
- [ ] Con la clave publishable (rol `anon`) se puede hacer `select` en `games` y `scores`, e `insert` válido en `scores`.
- [ ] Con la clave publishable un `update` o `delete` sobre `scores` no modifica ninguna fila.
- [ ] Un `insert` con `score = -1`, `score = 10000000`, `name = ''`, `name` de 11 caracteres o `game_id = 'no-existe'` es rechazado por la base de datos.
- [ ] `leaderboard('rocas', 12)` devuelve como máximo una fila por nombre, ordenada por puntuación descendente, y ante un empate gana la marca más antigua.
- [ ] Al guardar desde el modal de `/juegos/rocas/jugar` aparece una fila nueva en `scores` con `game_id = 'rocas'`, el nombre de la sesión y la puntuación mostrada en el modal, y se ve `▸ PUNTUACIÓN GUARDADA_`.
- [ ] Al guardar desde `/juegos/caida/jugar` (simulador) aparece una fila con `game_id = 'caida'`.
- [ ] Tras guardar, `av_scores` en `localStorage` también contiene la entrada, y `Tu mejor` en `/juegos/rocas` la muestra como hasta ahora.
- [ ] Con la red desconectada, `GUARDAR PUNTUACIÓN` deja la entrada en `av_scores` y muestra `GUARDADA SOLO EN ESTE DISPOSITIVO`, sin errores sin capturar en consola.
- [ ] Pulsar `GUARDAR PUNTUACIÓN` dos veces seguidas rápido inserta una sola fila.
- [ ] `/salon` muestra una pestaña por cada fila de `games`, en orden `sort_order`.
- [ ] `/salon` ya no muestra nombres de `seededScores` (`PX_KAI`, `NEONFOX`, etc.) en ninguna pestaña.
- [ ] En un juego con puntuaciones, el podio y la tabla muestran el top 12 real con rango, nombre, puntuación y fecha `DD/MM/AAAA`.
- [ ] En un juego sin puntuaciones se ve `AÚN NO HAY PUNTUACIONES. ¡SÉ EL PRIMERO!` y el podio muestra `—` en los huecos, sin errores en consola.
- [ ] Con sesión iniciada, `▸ TU MEJOR MARCA EN {JUEGO}` muestra el rango real y la mejor marca del nombre de la sesión; con sesión sin marcas muestra el mensaje `AÚN NO TIENES PUNTUACIONES`.
- [ ] Con `NEXT_PUBLIC_SUPABASE_URL` inválida, `/salon` muestra `NO SE PUDO CARGAR EL RANKING` con `REINTENTAR` y no se rompe la página.
- [ ] Al cambiar de pestaña rápido, el ranking mostrado siempre corresponde a la pestaña activa.
- [ ] Biblioteca, detalle `/juegos/[id]` y home se ven y funcionan igual que antes.
- [ ] A 375 px de ancho `/salon` no tiene scroll horizontal.
- [ ] No hay errores ni advertencias en la consola del navegador en `/salon`, `/juegos/rocas/jugar` y `/juegos/caida/jugar`.
- [ ] La clave `service_role` no aparece en el repositorio ni en el código del cliente.

## Decisiones tomadas y descartadas

- **Sí:** tabla `games` en Supabase con `id` = slug de `lib/games.ts`. Da una clave foránea real a `scores` y una lista de pestañas para el Salón sin duplicar el catálogo completo.
- **No:** solo FK sin tabla, o catálogo completo en base de datos. Lo segundo toca biblioteca, detalle y home y excede las tres áreas de una sola spec.
- **Sí:** `lib/games.ts` sigue siendo la fuente del catálogo visual (textos, portadas, colores). La tabla `games` solo guarda `id`, `title`, `category` y orden. Riesgo de deriva documentado abajo.
- **Sí:** puntuaciones anónimas con nombre libre, validadas por `CHECK` y FK. Sin Auth no hay identidad real, y bloquear el guardado dejaría el leaderboard vacío.
- **No:** Route Handler `/api/scores` con validación en servidor. Es más seguro, pero sin identidad ni firma de partida solo valida rangos, que ya hacen los `CHECK`. Se reconsidera con Auth.
- **No:** esperar a Supabase Auth para guardar. Este spec es el primero que muestra datos reales y se quiere verificar el flujo completo.
- **Sí:** `scores` sin `UPDATE` ni `DELETE` para el rol anónimo. Nadie puede borrar o alterar marcas ajenas con la clave pública.
- **Sí:** tope `score <= 9 999 999` y `name` de 1 a 10 caracteres. 10 caracteres coincide con el límite de `SessionUser`; el tope es un cinturón de seguridad arbitrario, muy por encima de cualquier marca del catálogo (`best` máximo 184 220).
- **Sí:** el ranking es la mejor marca por nombre y el top 12, con desempate por marca más antigua. Evita que un mismo jugador ocupe todo el podio.
- **No:** top 12 de partidas individuales. Un nombre repetiría puestos.
- **Sí:** el ranking se calcula en funciones SQL (`leaderboard`, `player_best`) y no en el cliente. Evita traer todas las filas para agrupar y mantiene el rango consistente.
- **Sí:** guardar en Supabase y en `localStorage` a la vez. Mantiene `Tu mejor` del detalle funcionando sin migrarlo y evita perder la marca si falla la red.
- **No:** solo Supabase con error si falla la red. Pierde la puntuación del usuario por un fallo transitorio.
- **No:** migrar las entradas existentes de `av_scores`. Son datos locales no verificables y la migración arriesga duplicados.
- **Sí:** estado de guardado nuevo `local` con mensaje honesto. Evita decir `PUNTUACIÓN GUARDADA` cuando el ranking global no la incluye.
- **Sí:** estado vacío honesto en el Salón y se elimina `seededScores` de esa pantalla. No se muestran datos falsos como si fueran reales.
- **No:** sembrar filas ficticias en `scores` ni conservar el mock como respaldo. Ensucia la tabla real y confunde el ranking.
- **Sí:** el Salón lee con el cliente de navegador en `useEffect`, como ya hace con `localStorage` y `useSession`. Se mantiene como componente cliente y no cambia su estructura.
- **No:** leer desde un Server Component con `cacheComponents`. Obligaría a reestructurar la pantalla (pestañas y sesión son estado de cliente) para un spec de datos.
- **Sí:** migraciones aplicadas con `apply_migration` del MCP sobre el proyecto remoto `qybpcbomtgxjhckpwfnb`. Es el flujo ya usado en SPEC 04; SPEC 04 dejó fuera las migraciones versionadas en el repositorio y este spec no lo cambia.

## Riesgos identificados

| Riesgo                                                                                             | Mitigación                                                                                                                                  |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Cualquiera puede insertar puntuaciones falsas o suplantar un nombre usando la clave publishable.   | Aceptado para este MVP y documentado. `CHECK` limita el rango; el spec de Auth asociará `scores` a `user_id` y cerrará el `insert` anónimo. |
| Spam de inserciones llena la tabla.                                                                | Fuera de alcance. Si ocurre, se añade límite de tasa o Route Handler en un spec posterior.                                                  |
| Nombres ofensivos en un ranking público.                                                           | Fuera de alcance (sin moderación). Se anota para el spec de Auth/perfiles.                                                                  |
| `games` en la BD y `lib/games.ts` se desincronizan (un juego nuevo en código sin fila en `games`). | Insertar en `scores` falla por la FK y el modal muestra `local`/`fail`. Todo spec que añada un juego debe incluir su migración de siembra.  |
| RLS mal configurado deja `scores` editable o ilegible.                                             | Criterios de aceptación prueban `update`/`delete` rechazados y `get_advisors` de seguridad se ejecuta en el paso 1.                         |
| El mismo nombre aparece en `localStorage` con marcas distintas a las de la base de datos.          | `Tu mejor` (detalle) sigue local y el Salón es global: puede diferir. Se resuelve cuando el spec de puntuaciones unifique ambas lecturas.   |
| Respuestas fuera de orden al cambiar de pestaña rápido muestran el ranking de otro juego.          | El paso 6 ignora respuestas de una pestaña ya abandonada; criterio de aceptación dedicado.                                                  |
| Doble clic en `GUARDAR PUNTUACIÓN` inserta dos filas.                                              | El botón se desactiva mientras la petición está en curso; criterio de aceptación dedicado.                                                  |
| Las filas de prueba de los pasos 2 y 5 quedan en producción.                                       | El paso 7 las borra con `execute_sql` y verifica que `scores` quedó solo con datos legítimos.                                               |

## Qué **no** está en este spec

- Leer biblioteca, detalle y home desde la tabla `games`.
- Cambiar `PersonalBest` o el `Leaderboard` mock del detalle.
- Supabase Auth, perfiles y `user_id` en `scores`.
- Anti-trampas, límite de tasa y moderación de nombres.
- Migrar `av_scores` a Supabase.
- Realtime, paginación y ranking global entre juegos.
- Contador de partidas (`plays`).
- Tests automatizados.

Cada uno de estos puntos, si se aborda, va en su propio spec.
