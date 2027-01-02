import Foundation
import Testing

@testable import CANSHI

@MainActor
struct GraphqlClientTests {
    private static let cats = """
        {"data":{"households":[{"__typename":"Household","id":"h1","name":"うち","cats":[
          {"__typename":"Cat","id":"c1","name":"こむぎ","coatColor":"DARK_BROWN","memorialDate":null}]}]}}
        """

    private func client(_ session: StubSession, token: String? = "token") -> GraphqlClient {
        GraphqlClient(
            server: .development, session: session, userAgent: "CANSHI/1.2.3 (iPhone; iOS 27.3)",
            accessToken: { token })
    }

    private func error(from reply: StubSession.Reply) async -> RequestError? {
        await #expect(throws: RequestError.self) {
            try await client(StubSession(reply)).fetch(CanshiAPI.CatsQuery())
        }
    }

    @Test("猫の一覧を型付きで読める")
    func fetchCats() async throws {
        let data = try await client(StubSession(.json(Self.cats))).fetch(CanshiAPI.CatsQuery())
        let cat = try #require(data.households.first?.cats.first)
        #expect(cat.name == "こむぎ")
        #expect(cat.coatColor == .case(.darkBrown))
    }

    @Test("User-Agent とトークンを付けて、GraphQL の URL に送る")
    func requestHeaders() async throws {
        let session = StubSession(.json(Self.cats))
        _ = try await client(session).fetch(CanshiAPI.CatsQuery())
        let request = try #require(session.requests.first)
        #expect(request.url?.absoluteString == "http://localhost:3000/api/app/graphql")
        #expect(request.httpMethod == "POST")
        #expect(request.value(forHTTPHeaderField: "User-Agent") == "CANSHI/1.2.3 (iPhone; iOS 27.3)")
        #expect(request.value(forHTTPHeaderField: "Authorization") == "Bearer token")
    }

    @Test("ログインしていなければ、Authorization を付けない")
    func requestWithoutToken() async throws {
        let session = StubSession(.json(Self.cats))
        _ = try await client(session, token: nil).fetch(CanshiAPI.CatsQuery())
        #expect(session.requests.first?.value(forHTTPHeaderField: "Authorization") == nil)
    }

    @Test(
        "エラーの種類を分ける",
        arguments: [
            ("NOT_FOUND", RequestError.Kind.notFound), ("BAD_USER_INPUT", .invalidInput),
            ("UNAUTHENTICATED", .unauthenticated), ("FORBIDDEN", .forbidden), ("CONFLICT", .conflict),
            ("RATE_LIMITED", .rateLimited),
        ])
    func errorKinds(code: String, kind: RequestError.Kind) async {
        let body = #"{"data":null,"errors":[{"message":"文言","extensions":{"code":"\#(code)"}}]}"#
        let error = await error(from: .json(body))
        #expect(error == RequestError(kind: kind, message: "文言"))
    }

    @Test("知らない種類のエラーは、サーバーの不具合として扱い、文言を出さない", arguments: ["INTERNAL_SERVER_ERROR", "GRAPHQL_VALIDATION_FAILED"])
    func unknownError(code: String) async {
        let body = #"{"errors":[{"message":"Cannot query field","extensions":{"code":"\#(code)"}}]}"#
        #expect(await error(from: .json(body, status: 400)) == .server)
    }

    @Test("入力のエラーは、項目ごとの文言を持つ")
    func fieldErrors() async {
        let body = """
            {"data":null,"errors":[{"message":"入力内容を確認してください",
              "extensions":{"code":"BAD_USER_INPUT","fieldErrors":{"items.0.givenAmountG":["量を入力してください"]}}}]}
            """
        let expected = ["items.0.givenAmountG": ["量を入力してください"]]
        #expect(await error(from: .json(body))?.fieldErrors == expected)
        // クエリを実行する前に断られたとき
        #expect(await error(from: .json(body, status: 400))?.fieldErrors == expected)
    }

    @Test("HTTP のステータスで断られても、種類と文言を読む")
    func httpError() async {
        let body = #"{"errors":[{"message":"ログインが必要です","extensions":{"code":"UNAUTHENTICATED"}}]}"#
        let error = await error(from: .json(body, status: 401))
        #expect(error == RequestError(kind: .unauthenticated, message: "ログインが必要です"))
    }

    @Test("GraphQL ではない応答は、サーバーの不具合として扱う", arguments: [200, 502])
    func invalidBody(status: Int) async {
        #expect(await error(from: .json("<html></html>", status: status)) == .server)
    }

    @Test("応答を受け取れなければ、通信のエラーにする")
    func networkError() async {
        #expect(await error(from: .failure(URLError(.notConnectedToInternet))) == .network)
    }

    @Test("取り消しは、失敗にしない")
    func cancellation() async {
        await #expect(throws: CancellationError.self) {
            try await client(StubSession(.failure(URLError(.cancelled)))).fetch(CanshiAPI.CatsQuery())
        }
    }
}
