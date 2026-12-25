import { defineConfig } from "vite";

export default defineConfig({
  server: { hmr: false, port: Number(process.env.PORT ?? 5331), strictPort: true },
  build: { target: "es2023", chunkSizeWarningLimit: 2000 },
});
