// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentUser } = vi.hoisted(() => ({ getCurrentUser: vi.fn() }));
vi.mock("@/features/auth/presentation/session", () => ({ getCurrentUser }));
const { isRateLimited } = vi.hoisted(() => ({ isRateLimited: vi.fn() }));
vi.mock("@/features/rate-limits/infrastructure/rateLimiter", () => ({
  isRateLimited,
}));
const { storePendingMediaAsset, deleteStalePendingMediaAssets } = vi.hoisted(
  () => ({
    storePendingMediaAsset: vi.fn(),
    deleteStalePendingMediaAssets: vi.fn(async () => {}),
  }),
);
vi.mock("@/features/media/infrastructure/storage", () => ({
  storePendingMediaAsset,
  deleteStalePendingMediaAssets,
  MediaUploadError: class extends Error {},
}));

const { POST } = await import("./route");

function upload(sizeBytes: number) {
  const formData = new FormData();
  formData.set("file", new Blob([new Uint8Array(sizeBytes)]), "photo.jpg");
  return new Request("https://canshi.test/api/media/uploads", {
    method: "POST",
    body: formData,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  getCurrentUser.mockResolvedValue({ id: "user-1" });
  isRateLimited.mockResolvedValue(false);
  storePendingMediaAsset.mockResolvedValue({
    id: "asset-1",
    recordType: "pending",
    recordId: "asset-1",
    mimeType: "image/jpeg",
    width: 1,
    height: 1,
    sizeBytes: 1,
    sortOrder: 0,
  });
});

describe("POST /api/media/uploads", () => {
  it("ログイン中のユーザーごとに、ファイルの大きさで重みを付けて数える", async () => {
    const response = await POST(upload(12 * 1024 * 1024));

    expect(response.status).toBe(201);
    expect(isRateLimited).toHaveBeenCalledWith(
      "media-upload",
      { userId: "user-1" },
      { cost: 3 },
    );
  });

  it("短い時間にアップロードしすぎたら、保存せずに 429 で断る", async () => {
    isRateLimited.mockResolvedValue(true);

    const response = await POST(upload(1024));

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("60");
    const body = (await response.json()) as { error: string };
    expect(body.error).toContain("1 分ほど待ってから");
    expect(storePendingMediaAsset).not.toHaveBeenCalled();
    expect(deleteStalePendingMediaAssets).not.toHaveBeenCalled();
  });

  it("ログインしていなければ数えない", async () => {
    getCurrentUser.mockResolvedValue(null);

    const response = await POST(upload(1024));

    expect(response.status).toBe(401);
    expect(isRateLimited).not.toHaveBeenCalled();
  });
});
