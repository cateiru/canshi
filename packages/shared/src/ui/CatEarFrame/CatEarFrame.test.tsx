import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CatEarFrame } from "./CatEarFrame";

describe("CatEarFrame", () => {
  it("children を表示する", () => {
    render(<CatEarFrame>猫耳フレーム</CatEarFrame>);
    expect(screen.getByText("猫耳フレーム")).toBeInTheDocument();
  });

  it("渡した className もあわせて反映される", () => {
    render(<CatEarFrame className="extra">内容</CatEarFrame>);
    expect(screen.getByText("内容").className).toMatch(/extra/);
  });

  it("見た目は既定で outlined、variant に elevated を渡すと elevated になる", () => {
    render(
      <>
        <CatEarFrame>既定</CatEarFrame>
        <CatEarFrame variant="elevated">浮かせる面</CatEarFrame>
      </>,
    );
    expect(screen.getByText("既定").className).toMatch(/outlined/);
    expect(screen.getByText("浮かせる面").className).toMatch(/elevated/);
    expect(screen.getByText("浮かせる面").className).not.toMatch(/outlined/);
  });

  it("elevated の猫耳は、耳ごとに塗りと線の 2 つの path で描く", () => {
    const { container } = render(
      <CatEarFrame variant="elevated">内容</CatEarFrame>,
    );
    expect(container.querySelectorAll("svg path")).toHaveLength(4);
    expect(container.querySelector("polyline")).toBeNull();
  });
});
