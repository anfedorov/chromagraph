# Chromagraph

Interactive 3D RGB scatter plot of liquid samples measured from a photograph. Static site, no server.

Photographs in this repo are stored as base64 (`public/*.b64`). GitHub Actions decodes them before the build.

## Publish

Pages source must be **GitHub Actions** (Settings → Pages). Pushes to `main` run `.github/workflows/pages.yml`.

The site will be at https://anfedorov.github.io/chromagraph/
