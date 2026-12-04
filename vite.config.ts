import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  base: process.env.KAIRO_BASE || '/kairo-studio/',
  plugins: [react()]
});
