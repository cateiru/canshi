import { renderTestEmail } from "@canshi/email";
import { takeSnapshot, test } from "../vrt-snapshot";
import { LINKS, openEmail, VIEWPORTS } from "./email";

for (const { name, viewport } of VIEWPORTS) {
  test.describe(name, () => {
    test.use({ viewport });

    test("テストメール", async ({ page }, testInfo) => {
      await openEmail(page, renderTestEmail(LINKS));
      await takeSnapshot(page, testInfo);
    });
  });
}
