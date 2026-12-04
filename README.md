# Kairo Studio

An early local-first generative graphics workspace. FORM and WAVE are partial implementations; see [PROJECT_STATUS.md](PROJECT_STATUS.md) before relying on them.

In PowerShell with a current Node.js LTS installed:

```powershell
npm install
npm run dev
```

Open the local address printed by Vite. `npm run build` produces static files in `dist`; `npm run preview` serves that build. The current composition autosaves to IndexedDB in this browser and may be erased when browser data is cleared. SVG contains vector geometry; PNG export rasterizes it at 2000 × 2000.
