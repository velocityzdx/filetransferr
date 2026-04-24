# FileVault — Secure File Transfer

A secure, expiring file-sharing service built on Cloudflare's edge network.

## Stack
- **Frontend**: Static HTML/CSS/JS on Cloudflare Pages
- **API**: Cloudflare Pages Functions (Workers)
- **Storage**: Cloudflare R2 (files) + KV (metadata)

## Features
- Drag & drop file uploads (up to 100 MB)
- Expiring links (1 hour, 24 hours, 7 days)
- Optional password protection (PBKDF2 hashed)
- Unguessable UUID-based download URLs
- Real-time upload progress
- File gallery with expiry countdown
- Dark glassmorphism UI

## Local Development
```bash
npm run dev
```

## Deployment
Connected to Cloudflare Pages via GitHub — auto-deploys on push.

## Setup
1. Create a KV namespace: `npx wrangler kv namespace create FILE_META`
2. Create an R2 bucket: `npx wrangler r2 bucket create file-transfer-store`
3. Update `wrangler.toml` with the KV namespace ID
4. Connect repo to Cloudflare Pages and add bindings
