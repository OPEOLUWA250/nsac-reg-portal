import { describe, expect, it } from "vitest";
import {
  endOfDeadlineDay,
  formatDeadline,
  formatDeadlineDay,
  fromDeadlineInput,
  toDeadlineDay,
  toDeadlineInput,
} from "./deadline-time";

// 30 Nov 2026, 23:59 in GMT+1 is 22:59 UTC.
const EARLY_BIRD_END = "2026-11-30T22:59:00.000Z";

describe("deadlines are read and written in GMT+1", () => {
  it("reads what the admin types as GMT+1, whatever this computer's time zone", () => {
    expect(fromDeadlineInput("2026-11-30T23:59")).toBe(EARLY_BIRD_END);
    expect(fromDeadlineInput("2026-11-30T23:59:30")).toBe("2026-11-30T22:59:30.000Z");
    expect(fromDeadlineInput("2026-11-30T23:59:30.500")).toBe("2026-11-30T22:59:30.500Z");
    expect(fromDeadlineInput("2027-01-01T00:00")).toBe("2026-12-31T23:00:00.000Z");
  });

  it("refuses what isn't a date and time", () => {
    expect(fromDeadlineInput("")).toBeNull();
    expect(fromDeadlineInput("30/11/2026 23:59")).toBeNull();
    expect(fromDeadlineInput("2026-11-30")).toBeNull();
  });

  it("shows a saved deadline back in the box as the GMT+1 time it was typed", () => {
    expect(toDeadlineInput(EARLY_BIRD_END)).toBe("2026-11-30T23:59");
    expect(toDeadlineInput("2026-12-31T23:30:00.000Z")).toBe("2027-01-01T00:30");
    expect(toDeadlineInput(null)).toBe("");
    expect(fromDeadlineInput(toDeadlineInput(EARLY_BIRD_END))).toBe(EARLY_BIRD_END);
  });

  it("ends a day at its last second in GMT+1", () => {
    expect(endOfDeadlineDay("2026-11-30")).toBe("2026-11-30T22:59:59.000Z");
    expect(endOfDeadlineDay("tomorrow")).toBeNull();
    expect(toDeadlineDay("2026-11-30T22:59:59.000Z")).toBe("2026-11-30");
    expect(toDeadlineDay("2026-11-30T23:30:00.000Z")).toBe("2026-12-01");
  });

  it("writes the time and the time zone, in both languages", () => {
    expect(formatDeadline(EARLY_BIRD_END)).toBe("30 Nov 2026, 23:59 GMT+1");
    expect(formatDeadline(EARLY_BIRD_END, "fr")).toBe("30 nov. 2026, 23:59 GMT+1");
    expect(formatDeadline("2027-03-01T08:05:00.000Z")).toBe("1 Mar 2027, 09:05 GMT+1");
    expect(formatDeadlineDay(EARLY_BIRD_END)).toBe("30 November 2026");
    expect(formatDeadlineDay(EARLY_BIRD_END, "fr")).toBe("30 novembre 2026");
    expect(formatDeadline("not a date")).toBe("");
  });
});
