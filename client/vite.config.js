import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Kūrimo metu Socket.IO ir /api užklausos persiunčiamos į Express serverį
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true, // leidžia prisijungti iš telefono per vietinį tinklą
    proxy: {
      '/socket.io': { target: 'http://localhost:4000', ws: true },
      '/api': 'http://localhost:4000',
    },
  },
});
