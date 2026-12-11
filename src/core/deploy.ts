/** Path the app is served from on GitHub Pages. Vite `base` uses it. */
export const BASE_PATH = '/music-tools/';

/** Service-worker scope. Must equal the Vite base so the SW controls the whole app. */
export const SW_SCOPE = BASE_PATH;

/** URL of the service-worker script, relative to the base path. */
export const SW_URL = `${BASE_PATH}sw.js`;
