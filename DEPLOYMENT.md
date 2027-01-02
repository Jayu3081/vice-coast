# VICE COAST: Billionaire Underground — Deployment & Custom Domain Guide

This project is a **100% static browser application** (React + Vite + Babylon.js + WebGL2/WebGPU + local Draco WASM + static `.glb`/`.gltf`/`.hdr`/`.jpg`/`.png` assets + `localStorage` progression). It requires **no backend server, no database, and no pixel-streaming GPU servers**.

## Build & Local Verification

```bash
npm ci
npm run build   # outputs static bundle to ./dist
```

Because `vite.config.ts` sets `base: './'` and `src/game/assetUrl.ts` resolves assets dynamically against `import.meta.env.BASE_URL`, the exact same `./dist` build works on both:
- Root custom domains (`https://yourgame.com/`)
- Subpath hosts like GitHub Pages (`https://<username>.github.io/<repo>/`)

## Updating the Live Site (Same URL Forever)

Every push to `main` automatically triggers `.github/workflows/deploy-pages.yml`:
1. Checks out the repository.
2. Runs `npm ci && npm run build`.
3. Uploads `./dist` as a Pages artifact.
4. Deploys atomically to the same public HTTPS URL.

## Connecting a Custom Domain (GitHub Pages)

1. Purchase a domain from any registrar (Cloudflare, Namecheap, Porkbun, GoDaddy).
2. In your GitHub repository: **Settings → Pages → Custom domain** → enter your domain (e.g., `play.jayugaming.com`) → **Save**.
3. Configure DNS at your registrar:
   - **Subdomain** (recommended, e.g., `play.jayugaming.com`): add a `CNAME` record pointing `play` → `<username>.github.io`.
   - **Apex domain** (e.g., `jayugaming.com`): add `A` records pointing to GitHub Pages IPs (`185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`).
4. Check **Enforce HTTPS** once DNS propagates (GitHub provisions the TLS certificate automatically at $0 cost).
5. Commit the generated `CNAME` file into `public/CNAME` (so future Actions builds preserve it automatically).

## Alternative Static Hosts (Optional CDN Upgrade)

If traffic grows beyond GitHub Pages' soft bandwidth limits (100 GB/month soft cap), you can connect the exact same GitHub repository to **Cloudflare Pages** (unlimited bandwidth free tier, Brotli compression, global edge CDN) or **Vercel / Netlify**:
- Build command: `npm run build`
- Output directory: `dist`
- Node version: `22`
