import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
};

// Lets Sentry show our own code instead of the compressed version. Only
// production has the token; other builds have nothing to send.
const uploadSourceMaps = Boolean(process.env.SENTRY_AUTH_TOKEN);

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  // `delete` keeps the source maps off the public site.
  sourcemaps: { upload: uploadSourceMaps, delete: true },
  // Would send the names and email addresses in the git history. Source maps
  // are matched to errors without it.
  release: { create: false, setCommits: false },
  // Only for performance numbers, which Stark doesn't collect
  buildTimeInstrumentation: false,
  routeManifestInjection: false,
  telemetry: false,
  silent: true,
});
