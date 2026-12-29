import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.js",
      registerType: "autoUpdate",
      injectRegister: false,
      includeAssets: [
        "favicon.png",
        "apple-touch-icon.png",
        "pwa-192x192.png",
        "pwa-512x512.png",
        "pwa-maskable-512x512.png",
      ],
      manifest: {
        name: "Nova",
        short_name: "Nova",
        description: "A quieter place to be loud. Share moments, find your people.",
        theme_color: "#08061A",
        background_color: "#08061A",
        display: "standalone",
        orientation: "portrait-primary",
        scope: "/",
        start_url: "/",
        categories: ["social", "photo", "lifestyle"],
        icons: [
          {
            src: "/pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/pwa-maskable-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
        shortcuts: [
          {
            name: "Messages",
            short_name: "Chat",
            url: "/chat",
            icons: [{ src: "/pwa-192x192.png", sizes: "192x192" }],
          },
          {
            name: "Explore",
            short_name: "Explore",
            url: "/explore",
            icons: [{ src: "/pwa-192x192.png", sizes: "192x192" }],
          },
          {
            name: "Notifications",
            short_name: "Alerts",
            url: "/notifications",
            icons: [{ src: "/pwa-192x192.png", sizes: "192x192" }],
          },
        ],
      },
      injectManifest: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    host: true, // expose to local network
  },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            if (
              id.includes("react-router-dom") ||
              id.includes("react-dom") ||
              id.includes("/react/") ||
              id.includes("\\react\\")
            ) {
              return "vendor-react";
            }
            if (
              id.includes("@reduxjs") ||
              id.includes("react-redux") ||
              id.includes("redux-persist")
            ) {
              return "vendor-redux";
            }
            if (
              id.includes("lucide-react") ||
              id.includes("react-icons") ||
              id.includes("@animateicons")
            ) {
              return "vendor-icons";
            }
            if (id.includes("@radix-ui") || id.includes("cmdk")) {
              return "vendor-ui";
            }
            if (
              id.includes("framer-motion") ||
              id.includes("motion-dom") ||
              id.includes("motion-utils")
            ) {
              return "vendor-motion";
            }
            if (id.includes("qrcode")) {
              return "vendor-qr";
            }
            if (
              id.includes("axios") ||
              id.includes("date-fns") ||
              id.includes("sonner") ||
              id.includes("react-hot-toast") ||
              id.includes("next-themes") ||
              id.includes("tailwind-merge") ||
              id.includes("class-variance-authority") ||
              id.includes("clsx")
            ) {
              return "vendor-utils";
            }
            if (id.includes("socket.io-client")) {
              return "vendor-socket";
            }
          }
        },
      },
    },
  },
});

