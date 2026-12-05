import { readFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig(({ command, isPreview }) => {
  const certDir =
    command === "serve" && !isPreview ? join(process.env.LOCALAPPDATA, "dev-certs") : undefined;
  return {
    plugins: [react()],
    server: {
      port: 8100,
      strictPort: true,
      host: true,
      https: certDir && {
        cert: readFileSync(join(certDir, "dev-server.pem")),
        key: readFileSync(join(certDir, "dev-server-key.pem")),
      },
    },
    preview: {
      port: 8100,
      host: true,
    },
  };
});
