import { cpSync } from "node:fs";
import type { NextConfig } from "next";

// PDF를 읽는 부품입니다. 브라우저가 직접 받아 가므로 public에 둡니다.
for (const name of ["cmaps", "standard_fonts", "wasm", "build/pdf.worker.min.mjs"]) {
  cpSync(`node_modules/pdfjs-dist/${name}`, `public/pdf/${name.split("/").pop()}`, {
    recursive: true,
  });
}

const config: NextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false },
  // 내 컴퓨터용 묶음(scripts/pack.mjs)이 설치 없이 켜지도록 필요한 파일만 모읍니다.
  output: process.env.ALL_AI_PACK ? "standalone" : undefined,
};

export default config;
