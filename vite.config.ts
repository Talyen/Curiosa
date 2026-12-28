import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Keep the React runtime reusable across game updates. Vite preloads it with the entry.
  build: {
    rollupOptions: {
      output: { manualChunks: { react: ['react', 'react-dom/client', 'react/jsx-runtime'] } },
    },
  },
});
