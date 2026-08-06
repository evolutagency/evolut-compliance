import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The frontend is a Vite SPA. In local dev, `/api/*` requests are proxied to
// `vercel dev` (run it alongside `npm run dev`), which serves the serverless
// functions in /api. In production, Vercel serves both from the same domain.
export default defineConfig({
  plugins: [react()],
  server: {
    port: Number(process.env.PORT) || 5173,
    proxy: {
      "/api": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "dist",
    sourcemap: false,
  },
});
