import { describe, expect, it } from "vitest";
import { isPrivateOrReservedIp, validatePublicUrl, validateUrlSync } from "../server/security/ssrf.js";

describe("SSRF guard — blocks private, local, metadata, and non-HTTP targets", () => {
  const blockedUrls = [
    "http://localhost:3001/api/health",
    "http://sub.localhost/test",
    "http://127.0.0.1/secret",
    "http://127.1/secret",
    "http://2130706433/secret",
    "http://0x7f000001/secret",
    "http://0177.0.0.1/secret",
    "http://0.0.0.0:8080/",
    "http://10.0.0.1/internal",
    "http://172.16.5.4/admin",
    "http://192.168.1.1/router",
    "http://169.254.169.254/latest/meta-data/",
    "http://100.64.0.1/cgnat",
    "http://[::1]/loopback",
    "http://[fc00::1]/ula",
    "http://[fe80::1]/link-local",
    "http://[::ffff:127.0.0.1]/v4mapped",
    "http://printer.local/status",
    "http://vault.internal/keys",
    "http://metadata.google.internal/computeMetadata/v1/",
    "file:///etc/passwd",
    "ftp://files.example.com/archive.zip",
    "https://user:pass@example.com/report",
    "http://intranet-service/dashboard",
  ];

  it("synchronously blocks every private/reserved/local/scheme vector", () => {
    for (const url of blockedUrls) {
      const result = validateUrlSync(url);
      expect(result.ok, `Expected ${url} to be blocked`).toBe(false);
    }
  });

  it("blocks public-looking hostnames whose DNS resolves to a private IP (DNS rebinding)", async () => {
    const result = await validatePublicUrl("https://rebind.attacker.example/data", async () => [
      { address: "10.1.2.3", family: 4 },
    ]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain("10.1.2.3");
    }
  });

  it("allows valid public HTTPS URLs resolving to public IPs", async () => {
    const result = await validatePublicUrl("https://www.iea.org/reports/batteries", async () => [
      { address: "93.184.216.34", family: 4 },
    ]);
    expect(result.ok).toBe(true);
    expect(isPrivateOrReservedIp("93.184.216.34")).toBe(false);
  });
});
