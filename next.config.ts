import type { NextConfig } from "next";

const config: NextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false },
  // 내 컴퓨터용 묶음(scripts/pack.mjs)이 설치 없이 켜지도록 필요한 파일만 모읍니다.
  output: process.env.ALL_AI_PACK ? "standalone" : undefined,
};

export default config;
