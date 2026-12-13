import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Stop `next dev` from writing AGENTS.md (agent rules and upgrade reminders) into the app.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
