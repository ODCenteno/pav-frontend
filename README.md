# Puerto Agua Verde Community Directory / Directorio Comunitario Puerto Agua Verde

[English](#english) | [Español](#español)

---

<a name="english"></a>
## 🇺🇸 English Version

### 1. Project Overview
**Project Name:** Puerto Agua Verde Community Directory
**Type:** Progressive Web Application (PWA) - Offline-First
**Goal:** Provide a reliable, offline-accessible directory for services, shops, and points of interest in Puerto Agua Verde and Rancho San Cosme, Baja California Sur.

**Community Purpose:** This project is designed as a social initiative to boost the local economy and connectivity of the community of Puerto Agua Verde and Rancho San Cosme. By providing a digital presence for local businesses and services, we aim to empower the community in areas where connectivity is often intermittent.

### 2. Technical Architecture

#### 2.1 Core Stack
- **Frontend Framework:** [Astro.js](https://astro.build/) (v7)
    - Utilizing "Islands Architecture" to ensure high performance and minimal JavaScript delivery, ideal for limited data connections.
- **Interactivity:** [React](https://react.dev/)
    - Used within Astro Islands for highly interactive features such as the Map, dynamic filters, and favorite management.
- **CMS (Content Management System):** [Strapi](https://strapi.io/) (integrated — content fetched at build time; a publish triggers a rebuild, see [Deployment](#3-deployment))
    - Headless CMS to manage localized content, listings, and global site settings dynamically.
- **Styling:** Vanilla CSS
    - Focused on lightweight, maintainable styles without the overhead of heavy frameworks.
- **PWA & Offline-First:**
    - Service workers for caching assets and data, ensuring the directory remains functional without internet access.

#### 2.2 Key Features
- **Multi-language Support:** Complete i18n implementation (EN/ES).
- **Offline Mode:** Fully functional directory even in remote areas.
- **Local Favorites:** Browser-based storage for user bookmarks.
- **Dynamic Routing:** Locale-aware navigation system ready for CMS integration.

### 3. Deployment

1. **Publish in Strapi.** Publishing or unpublishing content calls a **Cloudflare Workers Builds deploy hook** configured in Strapi.
2. **Cloudflare builds.** Workers Builds checks out the repository and runs `pnpm build`. Every page is prerendered, so new CMS content goes live only when this build finishes.
3. **Cloudflare deploys** the build output with `wrangler`.

- **Where failures show:** in the Cloudflare dashboard, under the `pav-frontend` Worker's deployments and build logs. GitHub does not report these builds.
- **Build guard:** a production build fails instead of publishing a broken site when the CMS is unreachable or answers errors, returns fewer listings or communities than `CMS_MIN_LISTINGS` / `CMS_MIN_COMMUNITIES` (default 1 per language), or lists a listing whose detail cannot be fetched. A failed build leaves the last good deploy live. Missing optional content, such as an untranslated single type, only logs a warning and uses the local fallback. See `src/lib/cms/http.ts` and `src/lib/buildGuard.ts`.
- **Build variables** (`STRAPI_URL`, `STRAPI_TOKEN`, and the optional `CMS_MIN_*` floors) live in the Worker's Workers Builds settings in the Cloudflare dashboard. Do not set `STRAPI_USE_DEV_FALLBACK=true` there: it turns off the build guard and allows seed data.
- **Pushes to `main`:** whether Workers Builds also builds on every push depends on its branch settings in the dashboard; check them there.
- **Manual fallback:** `.github/workflows/deploy.yml` runs only when started by hand (GitHub → Actions → Deploy → Run workflow). It uses the same strict build and needs the `STRAPI_URL`, `STRAPI_TOKEN`, `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets.

---

<a name="español"></a>
## 🇲🇽 Versión en Español

### 1. Descripción del Proyecto
**Nombre del Proyecto:** Directorio Comunitario Puerto Agua Verde
**Tipo:** Aplicación Web Progresiva (PWA) - Offline-First
**Objetivo:** Proporcionar un directorio confiable y accesible sin conexión para servicios, comercios y puntos de interés en Puerto Agua Verde y Rancho San Cosme, Baja California Sur.

**Propósito Comunitario:** Este proyecto es una iniciativa social que tiene como finalidad primordial **impulsar a la comunidad de Puerto Agua Verde y Rancho San Cosme**. Busca fortalecer la economía local y la conectividad, brindando una plataforma digital a negocios y servicios locales en una zona donde la conexión a internet suele ser intermitente.

### 2. Arquitectura Técnica

#### 2.1 Stack Principal
- **Framework Frontend:** [Astro.js](https://astro.build/) (v7)
    - Implementación de "Arquitectura de Islas" para maximizar el rendimiento y minimizar el envío de JavaScript al cliente.
- **Interactividad:** [React](https://react.dev/)
    - Utilizado específicamente en islas de interactividad como el Mapa, filtros dinámicos y la gestión de favoritos.
- **CMS (Content Management System):** [Strapi](https://strapi.io/) (integrado: el contenido se obtiene en build time; publicar dispara un rebuild, ver [Despliegue](#3-despliegue))
    - CMS Headless para gestionar de forma dinámica el contenido localizado, los sitios y la configuración global.
- **Estilos:** Vanilla CSS
    - Uso de CSS puro para mantener el sitio ligero y fácil de mantener.
- **PWA y Offline-First:**
    - Uso de Service Workers para el almacenamiento en caché de activos y datos, garantizando que el directorio sea útil incluso sin señal.

#### 2.2 Características Principales
- **Soporte Multi-idioma:** Implementación completa de i18n (ES/EN).
- **Modo Offline:** Directorio totalmente funcional en áreas remotas.
- **Favoritos Locales:** Sistema de guardado en el navegador para fácil acceso.
- **Navegación Dinámica:** Sistema de rutas centralizado y consciente del idioma, preparado para la integración con el CMS.

### 3. Despliegue

1. **Publicar en Strapi.** Publicar o despublicar contenido llama a un **deploy hook de Cloudflare Workers Builds** configurado en Strapi.
2. **Cloudflare construye.** Workers Builds descarga el repositorio y ejecuta `pnpm build`. Todas las páginas se prerenderizan, así que el contenido nuevo del CMS se publica solo cuando termina este build.
3. **Cloudflare despliega** el resultado con `wrangler`.

- **Dónde se ven los fallos:** en el panel de Cloudflare, en los despliegues y logs de build del Worker `pav-frontend`. GitHub no muestra estos builds.
- **Build guard:** un build de producción falla en lugar de publicar un sitio roto cuando el CMS no responde o devuelve errores, entrega menos sitios o comunidades que `CMS_MIN_LISTINGS` / `CMS_MIN_COMMUNITIES` (por defecto 1 por idioma), o lista un sitio cuyo detalle no se puede obtener. Un build fallido deja en línea el último despliegue bueno. El contenido opcional que falta, como un single type sin traducir, solo genera una advertencia y usa el respaldo local. Ver `src/lib/cms/http.ts` y `src/lib/buildGuard.ts`.
- **Variables de build** (`STRAPI_URL`, `STRAPI_TOKEN` y los mínimos opcionales `CMS_MIN_*`) se configuran en los ajustes de Workers Builds del Worker, en el panel de Cloudflare. No definas `STRAPI_USE_DEV_FALLBACK=true` ahí: desactiva el build guard y permite datos de prueba.
- **Pushes a `main`:** si Workers Builds también construye en cada push depende de su configuración de ramas en el panel; revísala ahí.
- **Respaldo manual:** `.github/workflows/deploy.yml` solo corre cuando se inicia a mano (GitHub → Actions → Deploy → Run workflow). Usa el mismo build estricto y necesita los secrets `STRAPI_URL`, `STRAPI_TOKEN`, `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID` del repositorio.
