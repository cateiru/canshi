import { describe, expect, it } from "vitest";
import { isVomitVisitReason } from "./vomitVisit";

describe("isVomitVisitReason", () => {
  it.each(["嘔吐", "おう吐と下痢", "吐き気", "ごはんを吐き戻す"])(
    "「%s」は嘔吐に関わるとみなす",
    (reason) => {
      expect(isVomitVisitReason(reason)).toBe(true);
    },
  );

  it.each(["定期検診", "下痢", ""])(
    "「%s」は嘔吐に関わるとみなさない",
    (reason) => {
      expect(isVomitVisitReason(reason)).toBe(false);
    },
  );
});
