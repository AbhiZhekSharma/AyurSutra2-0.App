import { defineConfig, type ProxyOptions } from "vite";
import { ServerResponse } from "node:http";
import react from "@vitejs/plugin-react-swc";
import path from "path";

const apiProxy: ProxyOptions = {
  target: 'http://127.0.0.1:3000',
  changeOrigin: true,
  configure(proxy) {
    proxy.on('error', (_error, _request, response) => {
      if (response instanceof ServerResponse && !response.headersSent && !response.writableEnded) {
        response.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        response.end(JSON.stringify({ statusCode: 503, message: 'Care services are temporarily unavailable.' }));
      }
    });
  },
};
export default defineConfig(() => ({
  server: {
    host: "127.0.0.1",
    port: 8080,
    strictPort: true,
    proxy: { "/api": apiProxy },
  },
  plugins: [react()],
  preview: { host: '127.0.0.1', port: 8080, strictPort: true, proxy: { '/api': apiProxy } },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
