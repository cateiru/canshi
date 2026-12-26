/** 受け取ったリクエストを、本番の canshi-image にそのまま渡す（canshi-image は URL を持たないため） */
export default {
  fetch: (request: Request, env: { IMAGE: Fetcher }) =>
    env.IMAGE.fetch(request),
};
