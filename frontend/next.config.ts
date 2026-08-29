import type { NextConfig } from "next";

// GitHub Pages serves this as a project site at
// https://tylerwichman.github.io/Daily_Fantasy_Draft/ -- basePath/assetPrefix
// make asset URLs resolve under that subpath instead of the domain root.
// This MUST match the actual GitHub repo name exactly, or every asset URL
// 404s after a rename. Kept as the original repo name deliberately -- the
// in-app display name ("Flashback Fantasy Draft") and the repo/URL are
// intentionally decoupled so renaming the former never breaks a live link.
// output: "export" is safe here since the whole app is a single client
// component tree with no API routes or server components.
const nextConfig: NextConfig = {
  output: "export",
  basePath: "/Daily_Fantasy_Draft",
  images: { unoptimized: true },
};

export default nextConfig;
