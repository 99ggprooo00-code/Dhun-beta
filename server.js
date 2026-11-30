/**
 * Production entry point written by scripts/build_release.py.
 *
 * Sets NODE_ENV before the server module is loaded, so `npm start` from an
 * extracted release bundle always serves dist/ and never imports Vite, and
 * loads the server through tsx explicitly instead of relying on a node
 * loader flag the operator may forget.
 */

process.env.NODE_ENV = "production";
await import("tsx/esm/api").then(({ tsImport }) => tsImport("./server.ts", import.meta.url));
