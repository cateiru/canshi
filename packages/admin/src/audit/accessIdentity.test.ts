import {
  createLocalJWKSet,
  errors,
  exportJWK,
  generateKeyPair,
  type JWTVerifyGetKey,
  SignJWT,
} from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type AccessConfig,
  readAccessConfig,
  verifyAccessIdentity,
} from "./accessIdentity";

const ISSUER = "https://canshi-test.cloudflareaccess.com";
const CONFIG: AccessConfig = { issuer: ISSUER, audiences: ["aud-1", "aud-2"] };

let privateKey: CryptoKey;
let otherPrivateKey: CryptoKey;
let jwks: JWTVerifyGetKey;

beforeAll(async () => {
  const keyPair = await generateKeyPair("RS256");
  privateKey = keyPair.privateKey;
  otherPrivateKey = (await generateKeyPair("RS256")).privateKey;
  jwks = createLocalJWKSet({
    keys: [
      { ...(await exportJWK(keyPair.publicKey)), kid: "k1", alg: "RS256" },
    ],
  });
});

function sign(
  claims: Record<string, unknown> = { email: "admin@example.com" },
  {
    issuer = ISSUER,
    audience = "aud-1",
    expiresAt = "10m" as string | number | null,
    key = privateKey,
  } = {},
) {
  const jwt = new SignJWT(claims)
    .setProtectedHeader({ alg: "RS256", kid: "k1" })
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt();
  if (expiresAt !== null) {
    jwt.setExpirationTime(expiresAt);
  }
  return jwt.sign(key);
}

describe("readAccessConfig", () => {
  it("チームのドメインを発行者の形にし、AUD のタグをカンマで分ける", () => {
    expect(
      readAccessConfig({
        ACCESS_TEAM_DOMAIN: " canshi-test.cloudflareaccess.com ",
        ACCESS_AUD: "aud-1, aud-2,",
      }),
    ).toEqual({ issuer: ISSUER, audiences: ["aud-1", "aud-2"] });
  });

  it("https:// やパスが付いていても発行者の形にする", () => {
    expect(
      readAccessConfig({
        ACCESS_TEAM_DOMAIN: "https://canshi-test.cloudflareaccess.com/",
        ACCESS_AUD: "aud-1",
      }),
    ).toEqual({ issuer: ISSUER, audiences: ["aud-1"] });
  });

  it("どちらかが未設定・誤りなら null", () => {
    expect(readAccessConfig({})).toBeNull();
    expect(
      readAccessConfig({
        ACCESS_TEAM_DOMAIN: "canshi-test.cloudflareaccess.com",
      }),
    ).toBeNull();
    expect(readAccessConfig({ ACCESS_AUD: "aud-1" })).toBeNull();
    expect(
      readAccessConfig({
        ACCESS_TEAM_DOMAIN: "canshi-test.cloudflareaccess.com",
        ACCESS_AUD: " , ",
      }),
    ).toBeNull();
    expect(
      readAccessConfig({
        ACCESS_TEAM_DOMAIN: "http://canshi-test.cloudflareaccess.com",
        ACCESS_AUD: "aud-1",
      }),
    ).toBeNull();
  });
});

describe("verifyAccessIdentity", () => {
  it("正しい JWT から、認証した人のメールアドレスを返す", async () => {
    expect(await verifyAccessIdentity(await sign(), CONFIG, jwks)).toEqual({
      ok: true,
      email: "admin@example.com",
      serviceTokenClientId: null,
    });
  });

  it("設定したどの AUD 宛ての JWT でも受け付ける", async () => {
    expect(
      await verifyAccessIdentity(
        await sign(undefined, { audience: "aud-2" }),
        CONFIG,
        jwks,
      ),
    ).toMatchObject({ ok: true, email: "admin@example.com" });
  });

  it("サービストークンの JWT からは Client ID を返す", async () => {
    expect(
      await verifyAccessIdentity(
        await sign({ common_name: "client-id.access" }),
        CONFIG,
        jwks,
      ),
    ).toEqual({
      ok: true,
      email: null,
      serviceTokenClientId: "client-id.access",
    });
  });

  it("設定がなければ not-configured、JWT がなければ missing", async () => {
    expect(await verifyAccessIdentity(await sign(), null, jwks)).toEqual({
      ok: false,
      reason: "not-configured",
    });
    expect(await verifyAccessIdentity(undefined, CONFIG, jwks)).toEqual({
      ok: false,
      reason: "missing",
    });
    expect(await verifyAccessIdentity("", CONFIG, jwks)).toEqual({
      ok: false,
      reason: "missing",
    });
  });

  it.each([
    [
      "宛先がほかのアプリケーション",
      () => sign(undefined, { audience: "other-app" }),
      "ERR_JWT_CLAIM_VALIDATION_FAILED",
    ],
    [
      "発行者がほかのチーム",
      () => sign(undefined, { issuer: "https://evil.cloudflareaccess.com" }),
      "ERR_JWT_CLAIM_VALIDATION_FAILED",
    ],
    [
      "期限切れ",
      () =>
        sign(undefined, { expiresAt: Math.floor(Date.now() / 1000) - 3600 }),
      "ERR_JWT_EXPIRED",
    ],
    [
      "期限がない",
      () => sign(undefined, { expiresAt: null }),
      "ERR_JWT_CLAIM_VALIDATION_FAILED",
    ],
    [
      "ほかの鍵で署名",
      () => sign(undefined, { key: otherPrivateKey }),
      "ERR_JWS_SIGNATURE_VERIFICATION_FAILED",
    ],
    [
      "RS256 以外",
      () =>
        new SignJWT({ email: "admin@example.com" })
          .setProtectedHeader({ alg: "HS256" })
          .setIssuer(ISSUER)
          .setAudience("aud-1")
          .setExpirationTime("10m")
          .sign(new TextEncoder().encode("x".repeat(32))),
      "ERR_JOSE_ALG_NOT_ALLOWED",
    ],
    ["JWT の形ではない", async () => "not-a-jwt", "ERR_JWS_INVALID"],
  ])("%s JWT は invalid にする", async (_, token, detail) => {
    expect(await verifyAccessIdentity(await token(), CONFIG, jwks)).toEqual({
      ok: false,
      reason: "invalid",
      detail,
    });
  });

  it("メールアドレスもサービストークンの Client ID もない JWT は invalid にする", async () => {
    expect(
      await verifyAccessIdentity(await sign({ sub: "x" }), CONFIG, jwks),
    ).toEqual({ ok: false, reason: "invalid", detail: "no-identity" });
  });

  it.each([
    ["時間切れ", new errors.JWKSTimeout()],
    ["200 以外の応答", new errors.JOSEError("Expected 200 OK")],
    ["通信の失敗", new TypeError("network error")],
  ])(
    "公開鍵を取得できなかったとき（%s）は unverifiable にする",
    async (_, error) => {
      const unavailable: JWTVerifyGetKey = async () => {
        throw error;
      };
      expect(
        await verifyAccessIdentity(await sign(), CONFIG, unavailable),
      ).toMatchObject({ ok: false, reason: "unverifiable" });
    },
  );
});
