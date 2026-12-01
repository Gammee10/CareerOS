import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Keep `next dev` from rewriting AGENTS.md on every startup.
  agentRules: false,
  reactStrictMode: true,
};

export default nextConfig;
