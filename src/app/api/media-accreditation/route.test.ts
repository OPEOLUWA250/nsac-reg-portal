import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({
  insert: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
}));

vi.mock("@/lib/server/rate-limit", () => ({
  clientIp: () => "203.0.113.1",
  withinLimit: async () => true,
}));
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: async () => true }));
vi.mock("@/lib/supabase-admin", () => ({
  supabaseAdmin: () => ({
    storage: {
      from: () => ({ upload: mocks.upload, remove: mocks.remove }),
    },
    from: () => ({ insert: mocks.insert }),
  }),
}));

const pdf = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55]);
const values: Record<string, string> = {
  email: "press@example.com",
  name: "Ada Example",
  jobTitle: "Reporter",
  organization: "Example News",
  organizationWebsite: "https://example.com",
  professionalAddress: "1 News Street",
  city: "Dakar",
  country: "SN",
  residenceCountry: "SN",
  nationality: "GH",
  passportNumber: "P123456",
  attendedBefore: "no",
  attendanceYear: "",
  coveredSpaceIndustry: "no",
  publishedWorkLinks: "",
  plansToInterview: "yes",
};

function request(overrides: Partial<typeof values> = {}) {
  const form = new FormData();
  for (const [key, value] of Object.entries(values)) form.set(key, overrides[key] ?? value);
  form.set("pressCard", new File([pdf], "press-card.pdf", { type: "application/pdf" }));
  form.set("passport", new File([pdf], "passport.pdf", { type: "application/pdf" }));
  return new NextRequest("https://example.com/api/media-accreditation", { method: "POST", body: form });
}

beforeEach(() => {
  mocks.insert.mockReset().mockResolvedValue({ error: null });
  mocks.upload.mockReset().mockResolvedValue({ error: null });
  mocks.remove.mockReset().mockResolvedValue({ error: null });
});

describe("media accreditation submissions", () => {
  it("stores an application and uploads both documents to private storage paths", async () => {
    const response = await POST(request());
    const json = await response.json();

    expect(response.status).toBe(201);
    expect(json).toEqual({ status: "received" });
    expect(mocks.upload).toHaveBeenCalledTimes(2);
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({
      email: "press@example.com",
      country: "Senegal",
      residence_country: "Senegal",
      nationality: "Ghana",
      attended_before: false,
      attendance_year: null,
      press_card_path: expect.stringMatching(/^[0-9a-f-]+\/press-card\.pdf$/),
      passport_path: expect.stringMatching(/^[0-9a-f-]+\/passport\.pdf$/),
      status: "pending",
    }));
  });

  it("rejects an invalid document signature without storing an application", async () => {
    const form = new FormData();
    for (const [key, value] of Object.entries(values)) form.set(key, value);
    form.set("pressCard", new File(["not a PDF"], "press-card.pdf", { type: "application/pdf" }));
    form.set("passport", new File([pdf], "passport.pdf", { type: "application/pdf" }));
    const response = await POST(new NextRequest("https://example.com/api/media-accreditation", { method: "POST", body: form }));

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ fields: { pressCard: "invalid_file" } });
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("removes uploaded files if saving the application fails", async () => {
    mocks.insert.mockResolvedValue({ error: { message: "database unavailable" } });
    const response = await POST(request());

    expect(response.status).toBe(500);
    expect(mocks.upload).toHaveBeenCalledTimes(2);
    expect(mocks.remove).toHaveBeenCalledWith(expect.arrayContaining([
      expect.stringMatching(/\/press-card\.pdf$/),
      expect.stringMatching(/\/passport\.pdf$/),
    ]));
  });
});
