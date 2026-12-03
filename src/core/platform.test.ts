import { afterEach, describe, expect, it, vi } from "vitest";
import { isDesktopLinux, isOpenRefusedError } from "./platform";

describe("isOpenRefusedError", () => {
  it("matches Chrome's refusal to open the device", () => {
    expect(isOpenRefusedError(new DOMException("Failed to open the device.", "NotAllowedError"))).toBe(true);
    expect(isOpenRefusedError(new Error("Failed to open the device."))).toBe(true);
  });

  it("ignores other connect failures", () => {
    expect(isOpenRefusedError(new Error("No device selected."))).toBe(false);
    expect(isOpenRefusedError(new Error("Failed to write the feature report."))).toBe(false);
  });
});

describe("isDesktopLinux", () => {
  afterEach(() => vi.unstubAllGlobals());

  const as = (userAgent: string, platform: string) =>
    vi.stubGlobal("navigator", { userAgent, platform });

  it("is true on desktop Linux", () => {
    as("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/142.0 Safari/537.36", "Linux x86_64");
    expect(isDesktopLinux()).toBe(true);
  });

  it("is false on ChromeOS, Android, macOS and Windows", () => {
    as("Mozilla/5.0 (X11; CrOS x86_64 16002.0.0) AppleWebKit/537.36 Chrome/142.0 Safari/537.36", "Linux x86_64");
    expect(isDesktopLinux()).toBe(false);
    as("Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/142.0 Mobile Safari/537.36", "Linux armv8l");
    expect(isDesktopLinux()).toBe(false);
    as("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/142.0 Safari/537.36", "MacIntel");
    expect(isDesktopLinux()).toBe(false);
    as("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/142.0 Safari/537.36", "Win32");
    expect(isDesktopLinux()).toBe(false);
  });
});
