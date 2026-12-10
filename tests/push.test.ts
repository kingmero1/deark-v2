import { describe, expect, it } from "vitest";
import { generateKeyPairSync, createVerify } from "node:crypto";
import { jwt } from "../src/lib/push";

const verify = (token: string, pub: string, ec: boolean) => {
  const [h, c, s] = token.split(".");
  const v = createVerify("SHA256"); v.update(`${h}.${c}`);
  return v.verify(ec ? { key: pub, dsaEncoding: "ieee-p1363" } : pub, Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64"));
};

describe("push signing", () => {
  it("signs Firebase (RS256) and Apple (ES256) tokens that verify", () => {
    const rsa = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
    const t1 = jwt({ alg: "RS256", typ: "JWT" }, { iss: "x" }, rsa.privateKey, "RS256");
    expect(verify(t1, rsa.publicKey, false)).toBe(true);
    const ec = generateKeyPairSync("ec", { namedCurve: "P-256", privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
    const t2 = jwt({ alg: "ES256", kid: "K" }, { iss: "TEAM" }, ec.privateKey, "ES256");
    expect(verify(t2, ec.publicKey, true)).toBe(true);
    expect(JSON.parse(Buffer.from(t2.split(".")[0], "base64").toString())).toEqual({ alg: "ES256", kid: "K" });
  });
});
