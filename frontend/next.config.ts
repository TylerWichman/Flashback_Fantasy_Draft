import type { NextConfig } from "next";

// GitHub Pages serves this as a project site at
// https://tylerwichman.github.io/Flashback_Fantasy_Draft/ -- basePath/
// assetPrefix make asset URLs resolve under that subpath instead of the
// domain root. This MUST match the actual GitHub repo name exactly, or
// every asset URL 404s. Deliberately independent of the Render backend's
// own service name (daily-fantasy-draft-api, see backend/render.yaml) --
// that's a different system with its own URL, unaffected by this repo's name.
// output: "export" is safe here since the whole app is a single client
// component tree with no API routes or server components.
const nextConfig: NextConfig = {
  output: "export",
  basePath: "/Flashback_Fantasy_Draft",
  images: { unoptimized: true },
};

export default nextConfig;
