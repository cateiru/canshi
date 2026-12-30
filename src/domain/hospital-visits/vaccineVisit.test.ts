import { describe, expect, it } from "vitest";
import { isVaccineVisitReason } from "./vaccineVisit";

describe("isVaccineVisitReason", () => {
  it.each(["ワクチン接種", "3種混合ワクチン", "健康診断とワクチン"])(
    "「%s」はワクチンの接種とみなす",
    (reason) => {
      expect(isVaccineVisitReason(reason)).toBe(true);
    },
  );

  it.each(["定期検診", "予防接種", ""])(
    "「%s」はワクチンの接種とみなさない",
    (reason) => {
      expect(isVaccineVisitReason(reason)).toBe(false);
    },
  );
});
