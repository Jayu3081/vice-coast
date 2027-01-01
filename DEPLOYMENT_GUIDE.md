# VICE COAST — Permanent Public Hosting & Custom Domain Deployment Guide

Because **VICE COAST** builds into a pure static bundle (`dist/` with zero backend, zero login, and zero database), any modern global static host can serve it over **HTTPS** directly in browsers on PC, Android, iPhone, and iPad.

> **Important honesty note:** Hosting accounts, domain purchases, and DNS changes require **your own account authorization**. No public URL is invented or deployed from this VM while no hosting provider or GitHub plugin is connected.

## Recommended Long-Term Hosting Option: Cloudflare Pages + Your Custom Domain

| Item | Provider | Typical Cost | Renewal |
| --- | --- | --- | --- |
| Global HTTPS static hosting & CDN | **Cloudflare Pages** (Free tier: unlimited bandwidth for static sites) | **\$0/mo** within Free plan terms (paid plans optional for extra build minutes/features) | Check terms annually; free host subdomains can change policies, so attach your own domain |
| Custom Domain (e.g. `vicecoastgame.com`) | **Cloudflare Registrar**, **Porkbun**, or **Namecheap** | **~\$10–\$15/year** (`.com`, `.game`/`.io` cost more) | **Must be renewed yearly** (enable auto-renew in your registrar!) |
| HTTPS / SSL Certificate | Cloudflare Automatic Universal SSL | **\$0** (auto-renewed) | Automatic |

Alternatives already pre-configured in this repo:
- **Netlify** (`netlify.toml`) — Free tier generous for static sites; supports custom domain + auto HTTPS + Git auto-deploy.
- **Vercel** (`vercel.json`) — Free Hobby tier (non-commercial) / Pro plan for commercial sites.
- **GitHub Pages** (`.github/workflows/deploy-pages.yml`) — Free for public repos; supports custom domains + HTTPS.

## Step-by-Step Deployment (One-Time Setup)

### 1. Push this project to your own GitHub repository
```bash
cd vice-coast
git init
git add .
git commit -m "VICE COAST production web build"
git branch -M main
git remote add origin https://github.com/<YOUR-USERNAME>/vice-coast.git
git push -u origin main
```
*(Every future `git push` automatically rebuilds & updates your live site at the exact same URL!)*

### 2. Connect to Cloudflare Pages (recommended)
1. Sign in to https://dash.cloudflare.com with your own account.
2. Go to **Workers & Pages → Create → Pages → Connect to Git**.
3. Select your `vice-coast` GitHub repository.
4. Build settings:
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
5. Click **Save and Deploy**. Cloudflare assigns a live HTTPS preview/project URL (e.g., `vice-coast.pages.dev`) and auto-deploys every future push to `main`.

### 3. Attach Your Permanent Custom Domain & Configure DNS + HTTPS
1. Purchase a domain you own (recommended via Cloudflare Registrar so DNS is pre-wired at wholesale cost, ~\$10–\$11/yr for `.com`).
2. In your Pages project, open **Custom domains → Set up a custom domain**.
3. Enter your domain (e.g. `vicecoastgame.com` or `play.yourdomain.com`).
4. If your domain DNS is elsewhere, add the exact `CNAME` record Cloudflare shows:
   - `Type`: `CNAME`
   - `Name`: `@` (root flattening) or `play`
   - `Target`: `<your-project>.pages.dev`
   - `Proxy status`: **Proxied (orange cloud)**
5. Cloudflare automatically provisions and renews the **HTTPS/SSL certificate** (usually within 2–10 minutes).

### 4. Verify After Deployment
- Open your HTTPS domain on **Windows PC**, **Mac**, **Android Chrome**, and **iPhone/iPad Safari**.
- Confirm the **Welcome / Device Selection Screen** opens first (before 3D downloads).
- Confirm pressing **PLAY GAME** loads the 4×4 KM world with the proper PC or Mobile controls.
- Confirm you can switch between **PC** and **Mobile** control modes live inside **Settings**.
