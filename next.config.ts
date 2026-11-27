import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@react-pdf/renderer", "@react-pdf/pdfkit", "pdfkit"],
  outputFileTracingIncludes: {
    "/api/**": [
      "./node_modules/pdfkit/js/standard-fonts/**",
      "./node_modules/@react-pdf/pdfkit/**",
    ],
  },
};

export default nextConfig;
