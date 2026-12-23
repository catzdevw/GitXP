import { fileURLToPath } from "node:url";
import tailwind from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

const root = fileURLToPath(new URL("../../", import.meta.url));
const { PORT } = loadEnv("development", root, "PORT");
export default defineConfig({
  plugins: [react(), tailwind()],
  build: { assetsInlineLimit: 0 },
  server: {
    host: "127.0.0.1",
    strictPort: true,
    proxy: { "^/(api|health)/": `http://127.0.0.1:${process.env.PORT ?? PORT ?? 3000}` },
  },
});
