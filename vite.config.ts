import { defineConfig } from 'vite';
import {eventPacks} from './scripts/event-packs.mjs';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [eventPacks(),react()],
  base: './',
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('coastLand.geojson?raw') || id.includes('migrationRivers.json')) return 'coast-land';
          if (id.includes('.geojson?raw')) return 'boundaries';
          if (id.includes('/node_modules/')) return 'vendor';
          if (id.includes('/src/data/') && id.endsWith('.json')) {
            const year=id.match(/\/events\/(\d{4})\//)?.[1];
            return year ? 'events-'+year : 'atlas';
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
