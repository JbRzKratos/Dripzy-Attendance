import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import u1webcore from "u1webcore/astro";

const siteUrl =
  process.env.PUBLIC_SITE_URL ||
  "https://dripzy-workforce-test.dripzy-attendance.workers.dev";

export default defineConfig({
  site: siteUrl,
  output: "static",
  trailingSlash: "ignore",
  integrations: [
    react(),
    u1webcore({
      files: true,
      tagsInDev: false,
      editor: false,
      announcements: false,
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
    server: {
      host: "127.0.0.1",
      port: 4321,
    },
  },
  security: {
    checkOrigin: true,
  },
});
