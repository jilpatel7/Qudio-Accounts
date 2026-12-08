import type { NextConfig } from "next";
const config: NextConfig = {
  images: { unoptimized: true },
  logging: {
    incomingRequests: {
      ignore: [
        /\/api\/auth\//,
        /\/reset-password/,
        /\/invitations(?:\/|\?|$)/,
        /\/clients(?:\/|\?|$)/,
      ],
    },
  },
};
export default config;
