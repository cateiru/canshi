import SwiftUI

/// ねこの一覧。タブと画面を作る（#1231）までの、通信を確かめるための仮の画面
struct ContentView: View {
    let session: LoginSession

    @Environment(Authentication.self) private var authentication
    @Environment(GraphqlClient.self) private var client
    @State private var logoutError: RequestError?
    @State private var cats = GraphqlQuery(CanshiAPI.CatsQuery())

    var body: some View {
        NavigationStack {
            content
                .navigationTitle("ねこ")
                .toolbar {
                    // 設定の画面を作るまでの、仮の置き場所
                    Button("ログアウト") { Task { await logOut() } }
                }
        }
        .reading(cats)
        .alert(
            "ログアウトできませんでした",
            isPresented: Binding(get: { logoutError != nil }, set: { if !$0 { logoutError = nil } })
        ) {
        } message: {
            Text(logoutError?.message ?? "")
        }
    }

    private func logOut() async {
        do {
            try await authentication.logOut(session, using: client)
        } catch {
            logoutError = error as? RequestError
        }
    }

    @ViewBuilder private var content: some View {
        if let data = cats.data {
            List(data.households, id: \.id) { household in
                Section {
                    ForEach(household.cats, id: \.id) { cat in
                        ItemRow(Text(cat.name)) {
                            CatAvatar(size: 48).catCoat(CatCoat(cat.coatColor))
                        } trailing: {
                            EmptyView()
                        }
                    }
                } header: {
                    Text(household.name)
                }
            }
            .refreshable { await cats.reload() }
        } else if let error = cats.error {
            MessageView("表示できませんでした", message: "\(error.message)", illustration: .catFace) {
                Button("もう一度試す") { Task { await cats.reload() } }
                    .buttonStyle(.action(.primary))
            }
            .padding()
        } else {
            ProgressView()
        }
    }
}
