import { execFileSync } from "node:child_process";
import { crc32, deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";

/**
 * `wrangler dev` で動かした Worker に画像を送り、Durable Object とコンテナを通しで確かめる（README.md の
 * 「通しのテスト」）。Docker が要るため、URL を渡したときだけ動く。
 */
const url = process.env.IMAGE_WORKER_URL;

/** 単色の PNG */
function flatPng(width: number, height: number): Buffer {
  const chunk = (name: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(name), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2], 8);
  return Buffer.concat([
    Buffer.from("\x89PNG\r\n\x1a\n", "latin1"),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.alloc((1 + width * 3) * height))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const post = (path: string, body: Buffer) =>
  fetch(`${url}${path}`, { method: "POST", body: new Uint8Array(body) });

/** `wrangler dev` が動かしている、画像処理のコンテナ（補助のコンテナを除く） */
function containerNames(): string[] {
  return execFileSync("docker", ["ps", "--format", "{{.Names}}"], {
    encoding: "utf8",
  })
    .split("\n")
    .filter(
      (name) => name.includes("ImageContainer") && !name.endsWith("-proxy"),
    );
}

describe.skipIf(!url)("canshi-image（通し）", () => {
  const photo = flatPng(4000, 3000);

  it("止まっているコンテナを起動して、サムネイルを返す", async () => {
    const response = await post("/thumbnail?orientation=6", photo);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/webp");
    expect(response.headers.get("X-Image-Width")).toBe("384");
    expect(response.headers.get("X-Image-Height")).toBe("512");
    expect(response.headers.get("Server-Timing")).toContain("decode");
  }, 60_000);

  it("同時に送っても、1 つのコンテナで順に処理する", async () => {
    const responses = await Promise.all(
      Array.from({ length: 4 }, () => post("/square", photo)),
    );
    expect(responses.map((response) => response.status)).toEqual([
      200, 200, 200, 200,
    ]);
    expect(containerNames()).toHaveLength(1);
  }, 60_000);

  it("処理できない画像の理由を返す", async () => {
    const response = await post("/thumbnail", photo.subarray(0, 200));
    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toEqual({
      error: { code: "invalid_image" },
    });
  }, 60_000);

  it("コンテナが落ちても、次の画像で起動し直す", async () => {
    execFileSync("docker", ["kill", ...containerNames()]);
    await expect.poll(containerNames, { timeout: 10_000 }).toHaveLength(0);
    expect((await post("/thumbnail", photo)).status).toBe(200);
  }, 60_000);

  it("使わないでいると、コンテナが止まる", async () => {
    expect(containerNames()).toHaveLength(1);
    await expect
      .poll(containerNames, { timeout: 240_000, interval: 5_000 })
      .toHaveLength(0);
  }, 250_000);
});
