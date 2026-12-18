import { describe, expect, it } from "vitest";
import { checkImageContentType, checkRemoteUrl, isPublicAddress } from "./remote-image-guard";

describe("isPublicAddress", () => {
  it("accepte les adresses publiques", () => {
    expect(isPublicAddress("8.8.8.8")).toBe(true);
    expect(isPublicAddress("2606:4700:4700::1111")).toBe(true);
  });

  it("refuse les réseaux privés, locaux et spéciaux", () => {
    for (const address of [
      "127.0.0.1",
      "10.1.2.3",
      "172.16.0.1",
      "192.168.1.1",
      "169.254.169.254",
      "100.64.0.1",
      "0.0.0.0",
      "224.0.0.1",
      "::1",
      "fe80::1",
      "fd00::1",
      "::ffff:127.0.0.1",
      "::ffff:10.0.0.1",
      "64:ff9b::7f00:1",
      "pas-une-ip",
    ]) {
      expect(isPublicAddress(address), address).toBe(false);
    }
  });
});

describe("checkRemoteUrl", () => {
  it("accepte une adresse http(s) publique", () => {
    expect(checkRemoteUrl(" https://example.com/a.png ").href).toBe("https://example.com/a.png");
  });

  it("refuse les autres protocoles, les identifiants et les adresses locales", () => {
    expect(() => checkRemoteUrl("pas une url")).toThrow(/invalide/);
    expect(() => checkRemoteUrl("file:///etc/passwd")).toThrow(/http/);
    expect(() => checkRemoteUrl("ftp://example.com/a.png")).toThrow(/http/);
    expect(() => checkRemoteUrl("https://user:pass@example.com/")).toThrow(/identifiants/);
    expect(() => checkRemoteUrl("http://127.0.0.1:3000/")).toThrow(/privé/);
    expect(() => checkRemoteUrl("http://[::1]/")).toThrow(/privé/);
    expect(() => checkRemoteUrl("http://169.254.169.254/latest/meta-data")).toThrow(/privé/);
    expect(() => checkRemoteUrl("http://localhost/")).toThrow(/privé/);
    expect(() => checkRemoteUrl("http://api.internal/")).toThrow(/privé/);
  });

  it("refuse une IP privée écrite sous une forme détournée", () => {
    expect(() => checkRemoteUrl("http://2130706433/")).toThrow(/privé/); // 127.0.0.1 en décimal
    expect(() => checkRemoteUrl("http://0x7f.1/")).toThrow(/privé/);
  });
});

describe("checkImageContentType", () => {
  it("accepte les images matricielles et refuse le reste, SVG compris", () => {
    expect(checkImageContentType("image/png")).toBe("image/png");
    expect(checkImageContentType("image/JPEG; charset=binary")).toBe("image/jpeg");
    expect(() => checkImageContentType("text/html")).toThrow(/pas une image/);
    expect(() => checkImageContentType("image/svg+xml")).toThrow(/pas une image/);
    expect(() => checkImageContentType(null)).toThrow(/pas une image/);
  });
});
