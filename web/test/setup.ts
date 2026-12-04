import "@testing-library/jest-dom/vitest";

// jsdom has no matchMedia; vaul (the Drawer) calls it on mount.
window.matchMedia ??= ((query: string) => ({
  matches: false, media: query, onchange: null,
  addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
})) as typeof window.matchMedia;
