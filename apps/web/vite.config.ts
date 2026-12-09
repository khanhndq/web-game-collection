import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // Asset đã cắt (assets/<game>/...) được phục vụ ở gốc: /caro/board.webp, /common/logo.svg, ...
  publicDir: '../../assets',
  worker: { format: 'es' },
});
