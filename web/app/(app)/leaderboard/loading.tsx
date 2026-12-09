// Why (STO-216): Next prefetches a dynamic route only down to its loading.tsx. This screen needs no server data, so
// its loading state is the screen itself: a tap on Leaders paints the finished screen at once.
export { default } from "./page";
