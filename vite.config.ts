import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
export default defineConfig({
  plugins: [react(), tailwind()],
  // Preserve MapLibre's import.meta.url so its adjacent worker stays resolvable.
  optimizeDeps: { exclude: ['maplibre-gl'] },
});
