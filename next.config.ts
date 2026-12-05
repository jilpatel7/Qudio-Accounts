import type { NextConfig } from "next";
const config: NextConfig = {
  images: { unoptimized: true },
  logging: {
    incomingRequests: {
      ignore: [/\/api\/auth\//, /\/reset-password/, /\/clients(?:\/|\?|$)/],
    },
  },
};
export default config;
