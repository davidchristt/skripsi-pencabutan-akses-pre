import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true, // tetap di 5173 agar sesuai setelan CORS Kubo; gagal bila port terpakai
    fs: { allow: ['..'] }, // izinkan membaca modul ../shared (K16)
  },
})