import { afterEach, expect, it, vi } from "vitest";
import { checkPassword } from "../lib/auth";

const req = (password?: string) =>
  new Request("http://x", {
    headers: password ? { "x-app-password": encodeURIComponent(password) } : {},
  });

afterEach(() => vi.unstubAllEnvs());

it("비밀번호가 없거나 짧으면 요청을 받지 않는다", () => {
  vi.stubEnv("APP_PASSWORD", "");
  expect(checkPassword(req())?.status).toBe(503);
  vi.stubEnv("APP_PASSWORD", "short");
  expect(checkPassword(req("short"))?.status).toBe(503);
});

it("맞는 비밀번호만 통과시킨다", () => {
  vi.stubEnv("APP_PASSWORD", "한글도-되는-긴-비밀번호");
  expect(checkPassword(req())?.status).toBe(401);
  expect(checkPassword(req("틀린-비밀번호"))?.status).toBe(401);
  expect(checkPassword(req("한글도-되는-긴-비밀번호"))).toBeNull();
});
