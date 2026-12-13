import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");
const publicDir = path.join(rootDir, "public");
const assetsDir = path.join(rootDir, "assets");
const indexHtmlPath = path.join(distDir, "index.html");

// Copy MapLibre GL JS v6 web worker to dist/maplibre-gl-worker.js (.js guarantees application/javascript MIME)
try {
  const maplibrePkgDir = path.dirname(require.resolve("maplibre-gl/package.json"));
  const workerSrc = path.join(maplibrePkgDir, "dist", "maplibre-gl-worker.mjs");
  if (fs.existsSync(workerSrc)) {
    fs.mkdirSync(publicDir, { recursive: true });
    fs.copyFileSync(workerSrc, path.join(publicDir, "maplibre-gl-worker.js"));
    if (fs.existsSync(distDir)) {
      fs.copyFileSync(workerSrc, path.join(distDir, "maplibre-gl-worker.js"));
    }
    console.log("[inject-pwa-head] Copied MapLibre GL worker -> dist/maplibre-gl-worker.js");
  }
} catch (err) {
  console.warn("[inject-pwa-head] Could not copy maplibre-gl worker:", err?.message || err);
}

// Ensure PWA icons exist in both public/ and dist/
const iconSource = path.join(assetsDir, "icon.png");
if (fs.existsSync(iconSource)) {
  fs.mkdirSync(publicDir, { recursive: true });
  fs.copyFileSync(iconSource, path.join(publicDir, "icon.png"));
  fs.copyFileSync(iconSource, path.join(publicDir, "apple-touch-icon.png"));
  if (fs.existsSync(distDir)) {
    fs.copyFileSync(iconSource, path.join(distDir, "icon.png"));
    fs.copyFileSync(iconSource, path.join(distDir, "apple-touch-icon.png"));
  }
}

if (!fs.existsSync(indexHtmlPath)) {
  console.error("[inject-pwa-head] dist/index.html not found.");
  process.exit(1);
}

let html = fs.readFileSync(indexHtmlPath, "utf8");

// Replace default viewport with iOS safe-area viewport-fit=cover
html = html.replace(
  /<meta\s+name="viewport"[^>]*>/i,
  '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />'
);

const pwaHeadTags = `
  <meta name="application-name" content="Social Travel Booking" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="default" />
  <meta name="apple-mobile-web-app-title" content="Social Travel" />
  <meta name="theme-color" content="#0284C7" />
  <link rel="manifest" href="/manifest.json" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <style id="stb-pwa-ios-reset">
    html, body, #root {
      height: 100%;
      height: 100dvh;
      margin: 0;
      padding: 0;
      background-color: #F1F5F9;
      overscroll-behavior-y: none;
      -webkit-tap-highlight-color: transparent;
      -webkit-text-size-adjust: 100%;
    }
    body {
      padding-top: env(safe-area-inset-top);
      padding-bottom: env(safe-area-inset-bottom);
    }
  </style>
`;

if (!html.includes("apple-mobile-web-app-capable")) {
  html = html.replace("</head>", `${pwaHeadTags}\n</head>`);
}

const swRegisterScript = `
  <script>
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", function () {
        navigator.serviceWorker.register("/sw.js").catch(function () {});
      });
    }
  </script>
`;

if (!html.includes("serviceWorker.register")) {
  html = html.replace("</body>", `${swRegisterScript}\n</body>`);
}

// Set Vietnamese document lang & title
html = html.replace(/<html([^>]*)>/i, (match, attrs) =>
  /lang=/i.test(attrs) ? match.replace(/lang="[^"]*"/i, 'lang="vi"') : `<html lang="vi"${attrs}>`
);
html = html.replace(/<title>[^<]*<\/title>/i, "<title>Social Travel Booking</title>");

fs.writeFileSync(indexHtmlPath, html, "utf8");

// Stamp unique build version into dist/sw.js so iOS PWA always invalidates stale caches on new deploys
const distSwPath = path.join(distDir, "sw.js");
const publicSwPath = path.join(publicDir, "sw.js");
const swSourcePath = fs.existsSync(distSwPath) ? distSwPath : publicSwPath;
if (fs.existsSync(swSourcePath)) {
  const buildVersion = Date.now().toString(36);
  const swContent = fs
    .readFileSync(swSourcePath, "utf8")
    .replace(/const\s+CACHE_NAME\s*=\s*["'][^"']+["']/, `const CACHE_NAME = "stb-pwa-shell-${buildVersion}"`);
  fs.writeFileSync(distSwPath, swContent, "utf8");
  console.log(`[inject-pwa-head] Stamped Service Worker cache version: stb-pwa-shell-${buildVersion}`);
}

console.log("[inject-pwa-head] Injected iOS PWA meta tags, safe-area CSS, icons & SW into dist/index.html");
