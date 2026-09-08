import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

export default defineConfig({
  integrations: [react()],
  server: {
    port: Number(process.env.DASHBOARD_PORT) || 4321,
  },
});
