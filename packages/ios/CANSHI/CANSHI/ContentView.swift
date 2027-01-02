import SwiftUI

/// ねこの一覧。タブと画面を作る（#1231）までの、通信を確かめるための仮の画面
struct ContentView: View {
    @State private var cats = GraphqlQuery(CanshiAPI.CatsQuery())

    var body: some View {
        NavigationStack {
            content
                .navigationTitle("ねこ")
        }
        .reading(cats)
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
