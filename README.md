# Babel Assets

Liquid Glass PWA & static JSON API hosting shared wallpapers and media assets for **BabelHub**, **BabelFlickr**, and **BabelEcho**.

- **Live PWA & API**: `https://patrice-dardoize.github.io/babel-assets/`
- **Stack**: Zero-build Vanilla HTML, CSS (Babel Liquid Glass), ES Modules JS, PWA (`manifest.webmanifest` + `sw.js`).
- **Format**: WebP (`4k`, `fullhd`, `thumbnail`).

## Static JSON API

All endpoints are publicly readable with CORS enabled via GitHub Pages.

### List Categories

```
GET https://patrice-dardoize.github.io/babel-assets/api/categories.json
```

### List Items in a Category

```
GET https://patrice-dardoize.github.io/babel-assets/api/categories/wallpapers.json
```

Each item exposes:
- `id`: URL-safe slug
- `name`: Display name
- `createdAt`: ISO-8601 timestamp
- `dimensions`: Object keyed by `4k`, `fullhd`, and `thumbnail`, each containing `width`, `height`, `format` (`"webp"`), `sizeBytes`, and `url`.

## Managing Assets from the PWA

1. Open the PWA and click **Read-only** in the top-right header.
2. Enter a GitHub Fine-Grained Personal Access Token scoped to `patrice-dardoize/babel-assets` with **Contents: Read and write**.
3. Create new categories or drop images to automatically generate `4k`, `fullhd`, and `thumbnail` WebP variants in the browser and publish them in a single atomic commit.
