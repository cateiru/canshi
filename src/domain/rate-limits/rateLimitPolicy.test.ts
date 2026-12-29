import { describe, expect, it } from "vitest";
import {
  MEDIA_UPLOAD_COST_UNIT_BYTES,
  mediaUploadCost,
  normalizeIpAddress,
  rateLimitKey,
} from "./rateLimitPolicy";

describe("rateLimitKey", () => {
  it("ユーザーごとのキーにスコープとユーザー ID を含める", () => {
    expect(rateLimitKey("media-upload", { userId: "user-1" })).toBe(
      "media-upload:user:user-1",
    );
  });

  it("同じバインディングでも、スコープが違えば別のキーにする", () => {
    expect(rateLimitKey("api", { userId: "user-1" })).not.toBe(
      rateLimitKey("mcp", { userId: "user-1" }),
    );
  });

  it("IP アドレスごとのキーは、そろえた IP アドレスを含める", () => {
    expect(rateLimitKey("oauth-register", { ip: "192.0.2.1" })).toBe(
      "oauth-register:ip:192.0.2.1",
    );
    expect(rateLimitKey("oauth-register", { ip: "2001:db8:1:2:3:4:5:6" })).toBe(
      "oauth-register:ip:2001:db8:1:2::/64",
    );
  });
});

describe("normalizeIpAddress", () => {
  it("IPv4 はそのまま使う", () => {
    expect(normalizeIpAddress("203.0.113.5")).toBe("203.0.113.5");
  });

  it("IPv6 は先頭の 64 ビットでまとめる", () => {
    expect(normalizeIpAddress("2001:db8:abcd:12:1:2:3:4")).toBe(
      "2001:db8:abcd:12::/64",
    );
    expect(normalizeIpAddress("2001:db8:abcd:12:ffff::1")).toBe(
      "2001:db8:abcd:12::/64",
    );
  });

  it("IPv6 の省略・大文字・先頭の 0 があっても同じ値にする", () => {
    expect(normalizeIpAddress("2001:DB8::1")).toBe("2001:db8:0:0::/64");
    expect(normalizeIpAddress("2001:0db8:0000:0000::1")).toBe(
      "2001:db8:0:0::/64",
    );
    expect(normalizeIpAddress("::1")).toBe("0:0:0:0::/64");
  });

  it("IPv4 射影アドレスは IPv4 として扱う", () => {
    expect(normalizeIpAddress("::ffff:198.51.100.7")).toBe("198.51.100.7");
  });

  it("末尾に IPv4 の形を含む IPv6 も読む", () => {
    expect(normalizeIpAddress("64:ff9b::192.0.2.1")).toBe("64:ff9b:0:0::/64");
  });

  it("ゾーン ID は除く", () => {
    expect(normalizeIpAddress("fe80::1%eth0")).toBe("fe80:0:0:0::/64");
  });

  it("読めない IPv6 は、そのままの値を使う", () => {
    expect(normalizeIpAddress("1::2::3")).toBe("1::2::3");
    expect(normalizeIpAddress("1:2:3:4:5:6:7")).toBe("1:2:3:4:5:6:7");
    expect(normalizeIpAddress("1:2:3:4:5:6:7:8::")).toBe("1:2:3:4:5:6:7:8::");
    expect(normalizeIpAddress("gggg::1")).toBe("gggg::1");
  });

  it("送信元が分からなければ 1 つにまとめる", () => {
    expect(normalizeIpAddress(null)).toBe("unknown");
    expect(normalizeIpAddress(" ")).toBe("unknown");
  });
});

describe("mediaUploadCost", () => {
  it("5 MiB ごとに 1 と数える", () => {
    expect(mediaUploadCost(MEDIA_UPLOAD_COST_UNIT_BYTES)).toBe(1);
    expect(mediaUploadCost(MEDIA_UPLOAD_COST_UNIT_BYTES + 1)).toBe(2);
    expect(mediaUploadCost(100 * 1024 * 1024)).toBe(20);
  });

  it("小さいファイルや空のファイルも 1 と数える", () => {
    expect(mediaUploadCost(1)).toBe(1);
    expect(mediaUploadCost(0)).toBe(1);
  });
});
