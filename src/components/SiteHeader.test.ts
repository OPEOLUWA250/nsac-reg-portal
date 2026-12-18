import { describe, expect, it } from "vitest";
import { homePath } from "@/components/SiteHeader";

describe("homePath", () => {
  it("counts Vercel's cached /index render as the home page", () => {
    expect(homePath("/index")).toBe("/");
  });

  it("leaves every other path alone", () => {
    for (const path of ["/", "/privacy", "/register/success", "/index/more", "/admin"]) {
      expect(homePath(path)).toBe(path);
    }
  });
});
