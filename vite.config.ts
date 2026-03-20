import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // In GitHub Actions, VITE_BASE is set to /<repo-name>/ automatically.
  // Locally it stays '/' so `npm run dev` works without changes.
  base: process.env.VITE_BASE ?? '/',
})
