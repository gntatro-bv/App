import { describe, expect, it } from "vitest";
import { DecryptError, decryptJson, encryptJson } from "./crypto";

describe("encryptJson / decryptJson", () => {
  it("round-trips an object", async () => {
    const value = { students: [{ id: "a", name: "Ava" }], n: 22 };
    const envelope = await encryptJson("correct horse", value);
    expect(await decryptJson(  "correct horse", envelope)).toEqual(value);
  });

  it("round-trips a photo-sized data URL", async () => {
    const dataUrl = `data:image/jpeg;base64,${"A".repeat(20_000)}`;
    const envelope = await encryptJson("pw", dataUrl);
    expect(await decryptJson<string>("pw", envelope)).toBe(dataUrl);
  });

  it("does not leave the plaintext visible in the envelope", async () => {
    const envelope = await encryptJson("pw", { name: "Mateo" });
    expect(envelope).not.toContain("Mateo");
    const parsed = JSON.parse(envelope);
    expect(parsed.v).toBe(1);
    expect(parsed.kdf).toBe("PBKDF2-SHA256");
    expect(typeof parsed.ct).toBe("string");
  });

  it("uses a fresh salt and iv each time", async () => {
    const a = JSON.parse(await encryptJson("pw", { x: 1 }));
    const b = JSON.parse(await encryptJson("pw", { x: 1 }));
    expect(a.salt).not.toBe(b.salt);
    expect(a.iv).not.toBe(b.iv);
    expect(a.ct).not.toBe(b.ct);
  });

  it("throws on the wrong passphrase rather than returning garbage", async () => {
    const envelope = await encryptJson("right", { secret: true });
    await expect(decryptJson("wrong", envelope)).rejects.toBeInstanceOf(DecryptError);
  });

  it("throws when the ciphertext has been tampered with", async () => {
    const parsed = JSON.parse(await encryptJson("pw", { x: 1 }));
    const flipped = parsed.ct[0] === "A" ? "B" : "A";
    parsed.ct = flipped + parsed.ct.slice(1);
    await expect(decryptJson("pw", JSON.stringify(parsed))).rejects.toBeInstanceOf(
      DecryptError,
    );
  });

  it("rejects data that is not an envelope at all", async () => {
    await expect(decryptJson("pw", "not json")).rejects.toBeInstanceOf(DecryptError);
    await expect(decryptJson("pw", "{}")).rejects.toBeInstanceOf(DecryptError);
  });

  it("refuses to work without a passphrase", async () => {
    await expect(encryptJson("", { x: 1 })).rejects.toThrow(/passphrase/i);
  });
});
