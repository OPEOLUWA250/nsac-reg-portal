import { describe, expect, it } from "vitest";
import { validateMediaAccreditation } from "./media-accreditation";

const validInput = {
  email: "  PRESS@Example.com ",
  name: " Ada Example ",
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

describe("validateMediaAccreditation", () => {
  it("normalizes the applicant and omits conditional answers when not applicable", () => {
    const result = validateMediaAccreditation(validInput);
    expect(result).toEqual({
      ok: true,
      value: expect.objectContaining({
        email: "press@example.com",
        name: "Ada Example",
        country: "Senegal",
        residenceCountry: "Senegal",
        nationality: "Ghana",
        attendedBefore: false,
        attendanceYear: null,
        coveredSpaceIndustry: false,
        publishedWorkLinks: null,
        plansToInterview: true,
      }),
    });
  });

  it("requires follow-up answers only for yes responses", () => {
    const result = validateMediaAccreditation({
      ...validInput,
      attendedBefore: "yes",
      coveredSpaceIndustry: "yes",
    });
    expect(result).toMatchObject({
      ok: false,
      errors: { attendanceYear: "required", publishedWorkLinks: "required" },
    });
  });

  it("accepts web addresses typed without https:// and links separated by commas", () => {
    const result = validateMediaAccreditation({
      ...validInput,
      organizationWebsite: "www.example.com",
      coveredSpaceIndustry: "yes",
      publishedWorkLinks: "example.com/story-1, https://news.example.org/story-2\nexample.net/3",
    });
    expect(result).toMatchObject({
      ok: true,
      value: {
        organizationWebsite: "https://www.example.com",
        publishedWorkLinks: "https://example.com/story-1\nhttps://news.example.org/story-2\nhttps://example.net/3",
      },
    });
  });

  it("rejects malformed links and choices", () => {
    const result = validateMediaAccreditation({
      ...validInput,
      organizationWebsite: "javascript:alert(1)",
      plansToInterview: "maybe",
    });
    expect(result).toMatchObject({
      ok: false,
      errors: { organizationWebsite: "invalid_url", plansToInterview: "invalid_choice" },
    });
  });

  it("rejects values that are not ISO country options", () => {
    const result = validateMediaAccreditation({ ...validInput, country: "Atlantis" });
    expect(result).toMatchObject({ ok: false, errors: { country: "invalid_country" } });
  });
});
