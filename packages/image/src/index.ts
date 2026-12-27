import { ImageError } from "./errors";

export { ImageContainer } from "./imageContainer";

/** 受け取るファイルの大きさの上限。Go のサーバー（`container/server.go` の maxBodyBytes）と揃える */
const MAX_BODY_BYTES = 20 * 1024 * 1024;

const OPERATIONS = new Set(["/thumbnail", "/square", "/jpeg"]);

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (request.method !== "POST" || !OPERATIONS.has(pathname)) {
      return new ImageError(404, "not_found").toResponse();
    }
    // 大きすぎるものは、コンテナを起動する前に断る
    if (Number(request.headers.get("Content-Length")) > MAX_BODY_BYTES) {
      return new ImageError(413, "too_large").toResponse();
    }
    // 名前を 1 つにして、コンテナを 1 つだけ動かす（費用と、同時に使うメモリを抑える）
    const container = env.IMAGE_CONTAINER.getByName("processor", {
      locationHint: "apac",
    });
    return container.fetch(request);
  },
} satisfies ExportedHandler<Env>;
