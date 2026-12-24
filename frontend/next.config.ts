import type { NextConfig } from "next";

// GitHub Pages serves this as a project site at
// https://tylerwichman.github.io/Flashback_Fantasy_Draft/ -- basePath/
// assetPrefix make asset URLs resolve under that subpath instead of the
// domain root. This MUST match the actual GitHub repo name exactly, or
// every asset URL 404s.
// output: "export" is safe here since the whole app is a single client
// component tree with no API routes or server components.
const basePath = "/Flashback_Fantasy_Draft";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  // Exposed so the client can build URLs for the static season bundles
  // under public/data (fetch() does not apply basePath automatically).
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  images: { unoptimized: true },
};

export default nextConfig;
