import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CHART_STORIES } from "./allChartStories";

describe.each(CHART_STORIES)("$chart", ({ stories }) => {
  it.each(Object.entries(stories))(
    "%s：図形は読み上げの対象から外す",
    (_name, Story) => {
      const { container } = render(<Story />);

      // 文字のない要素（棒・点など）は、どれも aria-hidden の中にある
      const shapes = [...container.querySelectorAll("*")].filter(
        (element) => element.textContent === "",
      );
      expect(shapes.length).toBeGreaterThan(0);
      for (const shape of shapes) {
        expect(shape.closest('[aria-hidden="true"]'), shape.outerHTML).not.toBe(
          null,
        );
      }
    },
  );
});
