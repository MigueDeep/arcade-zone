# SPEC 04 — Infraestructura de Supabase en Next.js

> **Status:** Aprovado
> **Depends on:** SPEC 03
> **Date:** 2026-12-01
> **Objective:** Dejar Supabase conectado a la app Next.js con clientes de servidor y navegador, variables de entorno, proxy de refresco de sesión y tipos generados, sin cambiar el comportamiento de ninguna pantalla.

## Por qué existe este spec

Hoy la sesión (`av_user`) y las puntuaciones (`av_scores`) viven en `localStorage`. Migrarlas a Supabase toca tres áreas (infraestructura, autenticación y puntuaciones). Este spec cubre solo la primera para que los specs de Auth y de Puntuaciones partan de una base ya verificada y no mezclen configuración con lógica de negocio.

## Alcance

**Dentro:**

- Instalar `@supabase/supabase-js` y `@supabase/ssr`.
- Cliente de navegador en `lib/supabase/client.ts` y cliente de servidor en `lib/supabase/server.ts`, ambos tipados con `Database`.
- Proxy de Next.js (`proxy.ts` en la raíz) que solo refresca las cookies de sesión de Supabase en cada petición. No protege ni redirige ninguna ruta.
- Variables de entorno `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, documentadas en `.env.example`.
- Usar el proyecto remoto `qybpcbomtgxjhckpwfnb`, ya enlazado en `.mcp.json`.
- Tipos generados con el MCP de Supabase (`generate_typescript_types`) en `lib/supabase/database.types.ts`.
- Ruta temporal `app/api/supabase-health/route.ts` para comprobar que la app conecta. Se elimina en el último paso.

**Fuera de alcance (para specs futuros):**

- Autenticación con Supabase Auth: reemplazar `session-provider.tsx` y `auth-form.tsx`, proteger rutas, OAuth, recuperación de contraseña.
- Migrar `av_scores` a una tabla `scores` y leer el Salón de la Fama desde la base de datos.
- Crear tablas (`profiles`, `scores`) y políticas RLS. Se crean en la spec que las usa.
- `SUPABASE_SERVICE_ROLE_KEY` y cualquier cliente admin.
- Supabase local (CLI y Docker) y migraciones versionadas en el repositorio.
- Realtime, Storage y Edge Functions.
- Tests automatizados.

## Modelo de datos

Este spec no introduce tablas ni estructuras de datos de negocio. Solo agrega la tipificación y la configuración del cliente.

```ts
// lib/supabase/database.types.ts  (generado, no se edita a mano)
export type Database = {
  public: { Tables: {}; Views: {}; Functions: {} }; /* ... */
};

// lib/supabase/client.ts
export function createClient(): SupabaseClient<Database>;

// lib/supabase/server.ts
export async function createClient(): Promise<SupabaseClient<Database>>;
```

Variables de entorno:

```bash
# .env.example
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
```

Convenciones:

- Se usa la clave `publishable`, no la `anon` legacy ni la `service_role`.
- `NEXT_PUBLIC_*` se expone al navegador; por eso la seguridad de los datos recae en RLS en los specs que creen tablas.
- El cliente de servidor lee las cookies con `cookies()` de `next/headers` y debe esperarse con `await`.
- El proxy usa `createServerClient` de `@supabase/ssr` y llama a `supabase.auth.getUser()` para refrescar la sesión; devuelve la respuesta con las cookies actualizadas.

## Plan de implementación

Antes del paso 1: leer en `node_modules/next/dist/docs/01-app/` las guías de `proxy`, `cookies` y Route Handlers, y las reglas de `cacheComponents` (ver CLAUDE.md y AGENTS.md). Consultar la guía de Supabase para Next.js con `search_docs` del MCP.

Cada paso deja la app ejecutable. Al terminar cada uno, `npm run lint` pasa.

1. Instalar `@supabase/supabase-js` y `@supabase/ssr`. Verificación: `npm run build` pasa.
2. Obtener la URL y la clave publishable con `get_project_url` y `get_publishable_keys` del MCP, ponerlas en `.env.local` y agregar las dos variables vacías a `.env.example`. Confirmar que `.env*.local` está en `.gitignore`. Verificación: `.env.example` no contiene valores reales.
3. Generar los tipos con `generate_typescript_types` y guardarlos en `lib/supabase/database.types.ts`. Verificación: `npm run lint` pasa.
4. Crear `lib/supabase/client.ts` con `createBrowserClient<Database>`. Verificación: `npm run lint` pasa.
5. Crear `lib/supabase/server.ts` con `createServerClient<Database>` y el manejo de cookies de `next/headers`. Verificación: `npm run lint` pasa.
6. Crear `proxy.ts` en la raíz con el refresco de sesión y un `matcher` que excluya `_next/static`, `_next/image`, `favicon.ico` y archivos de imagen. Verificación: `npm run dev` arranca y `/`, `/juegos`, `/salon`, `/acceso` y `/acerca` cargan igual que antes.
7. Crear `app/api/supabase-health/route.ts` que usa el cliente de servidor, llama a `auth.getSession()` y responde `{ ok: true }` con 200, o `{ ok: false }` con 500 sin detalles. Verificación: `GET /api/supabase-health` devuelve 200.
8. Eliminar `app/api/supabase-health/route.ts`. Verificación: `GET /api/supabase-health` devuelve 404 y `npm run build` pasa.

## Criterios de aceptación

- [ ] `npm run lint` termina sin errores.
- [ ] `npm run build` termina sin errores con `cacheComponents` y `partialPrefetching` activos.
- [ ] `package.json` incluye `@supabase/supabase-js` y `@supabase/ssr`.
- [ ] `.env.example` lista `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` sin valores, y `.env.local` no está en el repositorio.
- [ ] `lib/supabase/database.types.ts` existe y `createClient` de cliente y servidor están tipados con `Database`.
- [ ] Antes del paso 8, `GET /api/supabase-health` devuelve 200 con `{ ok: true }` usando el cliente de servidor.
- [ ] Con `NEXT_PUBLIC_SUPABASE_URL` vacía, `/api/supabase-health` devuelve 500 y no muestra la clave ni la URL en la respuesta.
- [ ] Al terminar, la ruta `/api/supabase-health` no existe (404).
- [ ] `/`, `/juegos`, `/juegos/caida`, `/salon`, `/acceso` y `/acerca` se ven y funcionan igual que antes (login mock y puntuaciones en `localStorage` incluidos).
- [ ] `proxy.ts` no redirige ni bloquea ninguna ruta.
- [ ] La clave `service_role` no aparece en el repositorio ni en el código del cliente.
- [ ] No hay errores ni advertencias en la consola del navegador en las rutas anteriores.

## Decisiones tomadas y descartadas

- **Sí:** este spec cubre solo infraestructura. Auth y Puntuaciones van en specs aparte para mantener cada spec en una sola área y verificable por separado.
- **No:** Auth y puntuaciones en la misma spec. Excede las tres áreas del sistema y mezcla configuración con cambios de comportamiento.
- **Sí:** `@supabase/supabase-js` más `@supabase/ssr`. Es el patrón oficial para App Router y permite sesión por cookies en Server Components.
- **No:** solo `@supabase/supabase-js`. Sin cookies, la spec de Auth tendría que rehacer los clientes.
- **Sí:** sin tablas en esta spec. Cada tabla se crea con su RLS en la spec que la consume, para no dejar tablas sin uso ni políticas sin probar.
- **No:** crear `profiles` y `scores` ahora. Se diseñarían sin conocer los requisitos reales de Auth y del Salón de la Fama.
- **Sí:** proyecto remoto `qybpcbomtgxjhckpwfnb` y tipos generados con el MCP. Ya está enlazado y mantiene TypeScript estricto.
- **No:** Supabase local con Docker. Agrega requisitos de entorno que hoy no se necesitan.
- **Sí:** clave `publishable`. Es la clave actual de Supabase; no se usa `service_role` porque no hay uso en esta spec.
- **Sí:** proxy que solo refresca cookies. Deja la base lista para Auth sin cambiar el comportamiento de ninguna ruta.
- **Sí:** ruta temporal `/api/supabase-health` y eliminarla al final. Prueba el cliente de Next de punta a punta sin dejar un endpoint público permanente.
- **Sí:** `auth.getSession()` en el health check. No requiere tablas ni usuario autenticado.

## Riesgos identificados

| Riesgo                                                                                                        | Mitigación                                                                                                               |
| ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| El archivo `proxy.ts` (Next 16, antes `middleware.ts`) choca con `cacheComponents` o rompe páginas estáticas. | Leer la guía de `proxy` en `node_modules/next/dist/docs/` y confirmar con `npm run build` y la carga de las cinco rutas. |
| El `matcher` del proxy intercepta recursos estáticos y ralentiza la app.                                      | Excluir `_next/static`, `_next/image`, `favicon.ico` e imágenes.                                                         |
| La clave publishable queda en el código del cliente.                                                          | Es pública por diseño; los specs que creen tablas deben habilitar RLS antes de usarlas.                                  |
| `.env.example` ya contiene `SUPABASE_DB_PASSWORD=S`, valor que parece real o a medio escribir.                | Revisar en el paso 2 y vaciar el valor; esta spec no usa la contraseña de la base de datos.                              |
| El endpoint temporal queda olvidado en producción.                                                            | El paso 8 lo elimina y un criterio de aceptación verifica el 404.                                                        |
| Los tipos generados quedan desactualizados al cambiar el esquema.                                             | Cada spec que cree tablas debe regenerarlos con `generate_typescript_types`.                                             |

## Qué **no** está en este spec

- Autenticación con Supabase Auth.
- Migración de puntuaciones a la base de datos.
- Tablas, migraciones y políticas RLS.
- Cliente admin con `service_role`.
- Supabase local, Realtime, Storage y Edge Functions.
- Tests automatizados.

Cada uno de estos puntos, si se aborda, va en su propio spec.
