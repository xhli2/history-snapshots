import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('.geojson?raw')) return 'boundaries';
          if (id.includes('/node_modules/')) return 'vendor';
          if (id.includes('/src/data/') && id.endsWith('.json')) {
            return id.includes('/events/') ? 'events' : 'atlas';
          }
        },
      },
    },
  },
  server: {
    port: 5173,
    open: true,
  },
});
