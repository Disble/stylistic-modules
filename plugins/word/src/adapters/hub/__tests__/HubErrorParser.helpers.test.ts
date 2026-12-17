import { describe, expect, it } from "vitest";
import { readHubErrorDetail, readHubErrorStatus } from "../HubErrorParser.helpers";

describe("readHubErrorDetail", () => {
  it("reads the trimmed message of an error", () => {
    expect(readHubErrorDetail(new Error("  real cause  "))).toBe("real cause");
  });

  it("falls back to a plain phrase for a blank message", () => {
    expect(readHubErrorDetail(new Error("   "))).toBe("error desconocido");
  });

  it("falls back to a plain phrase for a value that is not an error", () => {
    expect(readHubErrorDetail("boom")).toBe("error desconocido");
    expect(readHubErrorDetail(null)).toBe("error desconocido");
  });
});

describe("readHubErrorStatus", () => {
  it("reads the HTTP status of an error that carries one", () => {
    expect(readHubErrorStatus(Object.assign(new Error("x"), { status: 409 }))).toBe(409);
  });

  it("is undefined for an error without a status or with one that is not a whole number", () => {
    expect(readHubErrorStatus(new TypeError("Failed to fetch"))).toBeUndefined();
    expect(readHubErrorStatus(Object.assign(new Error("x"), { status: "409" }))).toBeUndefined();
    expect(readHubErrorStatus(Object.assign(new Error("x"), { status: 4.5 }))).toBeUndefined();
  });

  it("is undefined for a value that is not an object", () => {
    expect(readHubErrorStatus("boom")).toBeUndefined();
    expect(readHubErrorStatus(null)).toBeUndefined();
  });
});
