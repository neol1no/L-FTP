import { describe, expect, it } from "vitest";
import { toCommandError } from "./api";

describe("toCommandError", () => {
  it("keeps the code and message from the backend", () => {
    const error = toCommandError({
      code: "login_failed",
      message: "Login failed. Check the user name and password.",
      certificate: null,
    });
    expect(error.code).toBe("login_failed");
    expect(error.message).toBe(
      "Login failed. Check the user name and password.",
    );
    expect(error.certificate).toBeNull();
  });

  it("carries certificate details for the trust prompt", () => {
    const certificate = {
      host: "files.test",
      port: 21,
      subject: "CN=files.test",
      issuer: "CN=files.test",
      expiresAt: 1_800_000_000,
      fingerprintSha256: "AA:BB",
      reason: "It could not be verified.",
    };
    const error = toCommandError({
      code: "untrusted_certificate",
      message: "The server's certificate is not trusted.",
      certificate,
    });
    expect(error.certificate).toEqual(certificate);
  });

  it("wraps a plain string rejection", () => {
    const error = toCommandError("command not found");
    expect(error.code).toBe("unknown");
    expect(error.message).toBe("command not found");
  });

  it("falls back to a generic message for anything else", () => {
    expect(toCommandError(undefined).message).toBe("Something went wrong.");
    expect(toCommandError({ unexpected: true }).code).toBe("unknown");
  });
});
