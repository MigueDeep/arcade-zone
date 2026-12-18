# Game jam · tema "ranaria" · CHARCA

**Tema:** ranaria (una rana que cruza).
**Juego:** CHARCA (`charca`), PUZZLE, color `cyan`. Una rana salta por una charca de nenúfares que se hunden.
**Fecha:** 2026-12-09. Las tres variantes están en `Borrador`.

## Nota sobre el id

`ranaria` ya existe en `lib/games.ts` con simulador de puntaje, y las reglas de la jam no permiten convertir un juego existente. Por eso se inventó un juego **nuevo** sobre el tema, con id `charca`, que no copia el cruce de carriles y deja `ranaria` intacto. En `references/` no hay material para ranaria (solo `started-games/` de rocas, caída y bloque buster, y frutas de serpiente en `source-assets/`), así que todo el arte se dibuja con formas. Si lo que se quiere es convertir `ranaria` en motor real, ese trabajo va por `game-planner` y `/nuevo-juego`, no por la jam.

## Variantes

| Variante             | Archivo         | Mecánica                                                                                         | Stats                                                           | Controles                                | Complejidad | Riesgo principal                                                         |
| -------------------- | --------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- | ---------------------------------------- | ----------- | ------------------------------------------------------------------------ |
| A — Esencial         | `a-esencial.md` | Por turnos en una rejilla 8×6; el nenúfar abandonado se hunde; las moscas hacen brotar nenúfares | `score` por saltos y moscas, `lives` `null`, `level` por moscas | `←` `↑` `↓` `→`, `P`                     | S           | Balance del rebrote: partida demasiado corta o interminable              |
| B — Clásica completa | `b-clasica.md`  | Tiempo real, 5 trazados, hundimiento con retardo y rebrote, reloj, libélula y racha              | `score` con racha y bonus, `lives` 3, `level` = nivel           | `←` `↑` `↓` `→`, `P`                     | M           | Trazados 3 y 4 demasiado duros; más contenido que mantener (`levels.ts`) |
| C — Giro creativo    | `c-marea.md`    | Ascenso infinito generado por filas, marea que sube y lengua de 3 cargas para saltos largos      | `score` por filas y moscas, `lives` `null`, `level` por altura  | `←` `↑` `↓` `→`, `Espacio` + flecha, `P` | M           | Equilibrio del generador y de la marea                                   |

Las tres comparten id `charca`, título, categoría PUZZLE, canvas 800×600 (4:3, sin CSS nuevo), portada `cover-charca` y migración `seed_game_charca`.

## Recomendación

La variante **C**. Es la más distintiva (sin vidas, recurso de lengua, marea), no necesita archivo de datos de niveles y su puntaje crece sin tope, lo que alimenta bien el Salón. La A es la opción segura si se quiere un primer corte barato; la B es la más cercana a un arcade clásico pero la más cargada de contenido.

## Cómo seguir

1. Elegir una variante.
2. Copiarla a `specs/NN-juego-charca.md`, con `NN` el siguiente número libre en `specs/` (hoy el 10: `specs/10-juego-charca.md`).
3. Cambiar `Status` a `Aprobado`.
4. Correr `/spec-impl NN-juego-charca`.
