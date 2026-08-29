import type { NextConfig } from "next";

// GitHub Pages serves this as a project site at
// https://tylerwichman.github.io/Daily_Fantasy_Draft/ -- basePath/assetPrefix
// make asset URLs resolve under that subpath instead of the domain root.
// output: "export" is safe here since the whole app is a single client
// component tree with no API routes or server components.
const nextConfig: NextConfig = {
  output: "export",
  basePath: "/Daily_Fantasy_Draft",
  images: { unoptimized: true },
};

export default nextConfig;
