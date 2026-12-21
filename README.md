# Babel Assets

Liquid Glass PWA & static JSON API hosting shared wallpapers and media assets for **BabelHub**, **BabelFlickr**, and **BabelEcho**.

- **Live PWA & API**: `https://patrice-dardoize.github.io/babel-assets/`
- **Stack**: Zero-build Vanilla HTML, CSS (Babel Liquid Glass), ES Modules JS, PWA (`manifest.webmanifest` + `sw.js`).
- **Format**: WebP (`4k`, `fullhd`, `thumbnail`).

## Static JSON API (Multilingual)

All endpoints are publicly readable with CORS enabled via GitHub Pages.

### AI & Machine-Readable Documentation

- **OpenAPI 3.1 spec**: `GET https://patrice-dardoize.github.io/babel-assets/api/openapi.json`
- **LLM Markdown guide**: `GET https://patrice-dardoize.github.io/babel-assets/llms.txt`

### Supported Languages

```
GET https://patrice-dardoize.github.io/babel-assets/api/languages.json
```

Returns `defaultLanguage` (`"en"`) and the list of supported languages (`code`, `name`, `nativeName`, `default`, `categoriesEndpoint`) so API consumers can check whether their preferred language is available or fall back cleanly.

### Default Endpoints (all translations included in `names`)

```
GET https://patrice-dardoize.github.io/babel-assets/api/categories.json
GET https://patrice-dardoize.github.io/babel-assets/api/categories/wallpapers.json
```

### Language-Specific Endpoints (`en`, `fr`, extensible)

API consumers can request a specific language directly via the URL path:

```
GET https://patrice-dardoize.github.io/babel-assets/api/fr/categories.json
GET https://patrice-dardoize.github.io/babel-assets/api/fr/categories/wallpapers.json

GET https://patrice-dardoize.github.io/babel-assets/api/en/categories.json
GET https://patrice-dardoize.github.io/babel-assets/api/en/categories/wallpapers.json
```

Each item exposes:
- `id`: URL-safe slug (e.g. `"seaside"`)
- `name`: Display name resolved in the requested language (defaults to English on `/api/categories/...`)
- `names`: Map of all available translations (e.g. `{ "en": "Seaside", "fr": "Bord de mer" }`)
- `createdAt`: ISO-8601 timestamp
- `dimensions`: Object keyed by `4k`, `fullhd`, and `thumbnail`, each containing `width`, `height`, `format` (`"webp"`), `sizeBytes`, and `url`.
