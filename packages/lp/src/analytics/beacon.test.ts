import { describe, expect, it } from "vitest";
import { beaconConfig } from "./beacon";

describe("beaconConfig", () => {
  it("サイトのトークンを渡し、ページ内リンクの移動を数えないようにする", () => {
    expect(JSON.parse(beaconConfig("token"))).toEqual({
      token: "token",
      spa: false,
    });
  });
});
