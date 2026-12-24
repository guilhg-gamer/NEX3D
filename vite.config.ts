import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // pasta só dos arquivos com código no nome: o navegador guarda para sempre (public/_headers)
  build: {
    assetsDir: 'app',
    rollupOptions: {
      output: {
        // o React quase nunca muda: em arquivo próprio, continua guardado quando a loja é atualizada
        manualChunks: { react: ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client'] },
      },
    },
  },
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
      '/webhook-infinitepay': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
    },
  },
});
