interface ImportMetaEnv {
  readonly STRAPI_URL: string;
  readonly STRAPI_TOKEN?: string;
  readonly STRAPI_USE_DEV_FALLBACK?: string;
  /** Minimum published listings per built locale before a production build fails (default 1). */
  readonly CMS_MIN_LISTINGS?: string;
  /** Minimum communities per built locale before a production build fails (default 1). */
  readonly CMS_MIN_COMMUNITIES?: string;
  readonly REVALIDATE_WEBHOOK_SECRET?: string;
  readonly REVALIDATE_GITHUB_TOKEN?: string;
  readonly REVALIDATE_REPO?: string;
}
