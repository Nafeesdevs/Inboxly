import type { NextConfig } from "next";

const config: NextConfig = {
  // Workspace packages ship TypeScript source; Next compiles them.
  transpilePackages: ["@inboxly/core", "@inboxly/db", "@inboxly/llm", "@inboxly/providers", "@inboxly/shared"],
  // Node-only libraries stay out of the bundle.
  serverExternalPackages: ["bullmq", "pino", "postgres", "@aws-sdk/client-s3", "unpdf", "exceljs", "mammoth", "@anthropic-ai/sdk"],
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
        ],
      },
    ];
  },
};

export default config;
