@_spi(Execution) @_spi(Unsafe) import ApolloAPI
import Foundation
import Testing

@testable import CANSHI

@MainActor
struct GraphqlQueryTests {
    private static func cats(_ names: String...) -> StubSession.Reply {
        let cats = names.map {
            #"{"__typename":"Cat","id":"\#($0)","name":"\#($0)","coatColor":null,"memorialDate":null}"#
        }
        return .json(
            """
            {"data":{"households":[{"__typename":"Household","id":"h1","name":"うち",
              "cats":[\(cats.joined(separator: ","))]}]}}
            """)
    }

    private let cats = GraphqlQuery(CanshiAPI.CatsQuery())

    private var names: [String]? { cats.data?.households.flatMap(\.cats).map(\.name) }

    /// 画面が見えているあいだと同じように読みながら、`body` を動かす
    private func reading(_ session: StubSession, _ body: (GraphqlClient) async throws -> Void) async throws {
        let client = GraphqlClient(server: .development, session: session, accessTokens: StubAccessTokens())
        let task = Task { await cats.run(with: client) }
        defer { task.cancel() }
        try await body(client)
    }

    /// 条件を満たすまで待つ
    private func wait(until condition: () -> Bool) async throws {
        for _ in 0..<500 where !condition() {
            try await Task.sleep(for: .milliseconds(10))
        }
        try #require(condition())
    }

    @Test("読み終わるまでは、データもエラーもない")
    func load() async throws {
        #expect(cats.data == nil && cats.error == nil)
        try await reading(StubSession(Self.cats("こむぎ"))) { _ in
            try await wait { names == ["こむぎ"] }
            #expect(cats.error == nil)
        }
    }

    @Test("書き込みの後に、追加したものが一覧に出る")
    func reloadAfterMutation() async throws {
        let session = StubSession(
            Self.cats("こむぎ"), .json(#"{"data":{"__typename":"Mutation"}}"#), Self.cats("くろまめ", "こむぎ"))
        try await reading(session) { client in
            try await wait { names == ["こむぎ"] }
            _ = try await client.perform(StubMutation())
            try await wait { names == ["くろまめ", "こむぎ"] }
        }
    }

    @Test("読み直しに失敗しても、読めていたものを残す。次に読めたらエラーを消す")
    func reloadFailure() async throws {
        let session = StubSession(
            Self.cats("こむぎ"), .failure(URLError(.timedOut)), Self.cats("こむぎ", "くろまめ"))
        try await reading(session) { _ in
            try await wait { names == ["こむぎ"] }
            await cats.reload()
            #expect(cats.error == .network)
            #expect(names == ["こむぎ"])
            await cats.reload()
            #expect(cats.error == nil)
            #expect(names == ["こむぎ", "くろまめ"])
        }
    }

    @Test("もう一度見えたときは、前に読んだものを出したまま読み直す")
    func readAgain() async throws {
        let session = StubSession(Self.cats("こむぎ"), Self.cats("くろまめ"))
        let client = GraphqlClient(server: .development, session: session, accessTokens: StubAccessTokens())
        for name in ["こむぎ", "くろまめ"] {
            let task = Task { await cats.run(with: client) }
            try await wait { names == [name] }
            task.cancel()
            await task.value
        }
        #expect(session.requests.count == 2)
    }

    @Test("見えていない画面の読み直しは、何もせずに終わる")
    func reloadWithoutReading() async {
        await cats.reload()
        #expect(cats.data == nil && cats.error == nil)
    }
}

/// 中身のない書き込み。アプリの書き込みに左右されないよう、テスト用に持つ
private nonisolated struct StubMutation: GraphQLMutation {
    static let operationName = "Stub"
    static let operationDocument = OperationDocument(definition: .init("mutation Stub { __typename }"))

    struct Data: CanshiAPI.SelectionSet {
        static let __parentType: any ParentType = Object(typename: "Mutation", implementedInterfaces: [])
        static let __selections: [Selection] = [.field("__typename", String.self)]
        static let __fulfilledFragments: [any ApolloAPI.SelectionSet.Type] = [Self.self]

        let __data: DataDict

        init(_dataDict: DataDict) { __data = _dataDict }
    }
}
