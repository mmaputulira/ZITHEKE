// vite.config.js
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { fileURLToPath } from "node:url";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
import postcssNesting from "postcss-nesting";
import tailwindcss from "tailwindcss";
import autoprefixer from "autoprefixer";

// Adds Google Search Console verification and Google Analytics 4 to the page
// head at build time, only when the IDs are set in frontend/.env:
//   VITE_GA_MEASUREMENT_ID=G-XXXXXXXXXX
//   VITE_GOOGLE_SITE_VERIFICATION=<code from Search Console "HTML tag" method>
const googleTags = (env) => ({
  name: "zitheke-google-tags",
  transformIndexHtml() {
    const tags = [];
    const verification = String(env.VITE_GOOGLE_SITE_VERIFICATION || "").trim();
    const gaId = String(env.VITE_GA_MEASUREMENT_ID || "").trim();
    if (/^[\w-]{10,100}$/.test(verification)) {
      tags.push({ tag: "meta", attrs: { name: "google-site-verification", content: verification }, injectTo: "head" });
    }
    if (/^G-[A-Z0-9]{4,20}$/.test(gaId)) {
      tags.push({ tag: "script", attrs: { async: true, src: `https://www.googletagmanager.com/gtag/js?id=${gaId}` }, injectTo: "head" });
      tags.push({
        tag: "script",
        // Page views are sent by the app on every route change (src/utils/analytics.js).
        children: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag("js",new Date());gtag("config","${gaId}",{send_page_view:false});`,
        injectTo: "head",
      });
    }
    return tags;
  },
});

export default defineConfig(({ mode }) => ({
  plugins: [react(), googleTags(loadEnv(mode, process.cwd(), "VITE_"))],
  server: {
    proxy: {
      "/api": {
        target: "http://127.0.0.1:5000",
        changeOrigin: true,
      },
      "/socket.io": {
        target: "http://127.0.0.1:5000",
        changeOrigin: true,
        ws: true,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"), // ✅ this enables "@/..." imports
    },
  },
  css: {
    postcss: {
      plugins: [
        postcssNesting(), // ✅ correct ESM import
        tailwindcss(),
        autoprefixer(),
      ],
    },
  },
}));
