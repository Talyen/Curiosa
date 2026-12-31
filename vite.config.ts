import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { licenses } from './scripts/licenses.mjs';

export default defineConfig({
  plugins: [react(), licenses()],
  // Keep the React runtime reusable across game updates. Vite preloads it with the entry.
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: { groups: [
          { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
          // Styles override each other by order. In one sheet they keep the order they are imported in, whichever screens share them.
          { name: 'styles', test: /\.css$/ },
        ] },
      },
    },
  },
});
