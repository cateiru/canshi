import { describe, expect, it } from "vitest";
import { createHighlightClock } from "./clock";

const at = (time: string) => new Date(`2026-12-${time}Z`);
const NOW = at("22T08:30:00");

describe("ハイライトをいつまで使えるか", () => {
  it("時刻で変わるカードがなければ、日付が変わるまで", () => {
    expect(createHighlightClock(NOW).validUntil()).toEqual(at("23T00:00:00"));
    expect(createHighlightClock(at("22T00:00:00")).validUntil()).toEqual(
      at("23T00:00:00"),
    );
  });

  it("まだ来ていない時刻に左右されるカードがあれば、そのうちいちばん早い時刻まで", () => {
    const clock = createHighlightClock(NOW);

    expect(clock.hasPassed(at("22T08:29:59"))).toBe(true);
    expect(clock.hasPassed(NOW)).toBe(true);
    expect(clock.validUntil()).toEqual(at("23T00:00:00"));

    expect(clock.hasPassed(at("22T19:00:00"))).toBe(false);
    expect(clock.hasPassed(at("22T12:00:00"))).toBe(false);
    expect(clock.hasPassed(at("24T12:00:00"))).toBe(false);
    expect(clock.validUntil()).toEqual(at("22T12:00:00"));
  });

  it("たった時間を伝えるカードがあれば、次の 1 時間になるまで", () => {
    const clock = createHighlightClock(NOW);

    expect(clock.hoursSince(at("21T07:45:00"))).toBe(24);
    expect(clock.validUntil()).toEqual(at("22T08:45:00"));
  });

  it("ちょうど 1 時間たったときは、その次の 1 時間になるまで", () => {
    const clock = createHighlightClock(NOW);

    expect(clock.hoursSince(at("22T07:30:00"))).toBe(1);
    expect(clock.validUntil()).toEqual(at("22T09:30:00"));
  });
});
