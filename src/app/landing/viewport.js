/** Browser chrome in the page's own colour. Hex of `--background` in globals.css, which CSS variables cannot reach. */
export const THEME_LIGHT = "#ffffff";
export const THEME_DARK = "#0d0d0d";

/** Public pages are dark whatever the device prefers. */
export const publicViewport = { themeColor: THEME_DARK };
