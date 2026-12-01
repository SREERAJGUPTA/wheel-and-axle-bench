import { defineConfig } from "vite";

export default defineConfig({
  base: process.env.WHEEL_BASE || "./",
  build: { target: "es2022", outDir: "dist" },
});
