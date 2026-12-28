import { describe, expect, it, vi } from "vitest";

// Durable Object の土台は Workers の中にしかない
vi.mock("cloudflare:workers", () => ({ DurableObject: class {} }));

const { default: worker } = await import("./index");

function setup() {
  const fetch = vi.fn(async (_: Request) => new Response("画像"));
  const getByName = vi.fn(() => ({ fetch }));
  const env = { IMAGE_CONTAINER: { getByName } } as unknown as Env;
  const send = (path: string, init?: RequestInit) =>
    worker.fetch(
      new Request(`https://image${path}`, init) as Parameters<
        typeof worker.fetch
      >[0],
      env,
    );
  return { send, fetch, getByName };
}

describe("canshi-image", () => {
  it.each(["/thumbnail", "/square", "/jpeg"])(
    "%s をコンテナに渡す",
    async (path) => {
      const { send, getByName } = setup();
      const response = await send(path, { method: "POST", body: "画像" });
      expect(response.status).toBe(200);
      expect(getByName).toHaveBeenCalledWith("processor", {
        locationHint: "apac",
      });
    },
  );

  it.each([
    ["/healthz", "GET"],
    ["/thumbnail", "GET"],
    ["/", "POST"],
  ])("%s（%s）は、コンテナを起動せずに断る", async (path, method) => {
    const { send, fetch } = setup();
    expect((await send(path, { method })).status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("大きすぎるファイルは、コンテナを起動せずに断る", async () => {
    const { send, fetch } = setup();
    const response = await send("/thumbnail", {
      method: "POST",
      headers: { "Content-Length": String(20 * 1024 * 1024 + 1) },
    });
    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toEqual({
      error: { code: "too_large" },
    });
    expect(fetch).not.toHaveBeenCalled();
  });
});
