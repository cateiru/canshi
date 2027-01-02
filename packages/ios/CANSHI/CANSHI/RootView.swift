import SwiftUI

/// ログインしているか、アップデートが要るかで、見せる画面を分ける
struct RootView: View {
    let api: AppAPI

    @Environment(Authentication.self) private var authentication
    @Environment(\.scenePhase) private var scenePhase
    @State private var needsUpdate = false

    var body: some View {
        content
            .task(id: scenePhase) {
                guard scenePhase == .active else { return }
                authentication.restore()
                // 読めなければ、そのまま使い続けてもらう
                guard let minimum = try? await api.minimumVersion(), let current = AppVersion.current else { return }
                needsUpdate = current < minimum
            }
    }

    @ViewBuilder private var content: some View {
        if needsUpdate {
            UpdateRequiredView()
        } else {
            switch authentication.state {
            case .unknown:
                Color.screenBackground.ignoresSafeArea()
            case .loggedOut(let isExpired):
                LoginView(isExpired: isExpired)
            case .loggedIn(let session):
                LoggedInView(session: session)
                    .id(ObjectIdentifier(session))
            }
        }
    }
}

/// ログイン中の画面。読んだデータが次にログインした人に残らないよう、`GraphqlClient` はログインごとに作る
private struct LoggedInView: View {
    let session: LoginSession
    @State private var client: GraphqlClient

    init(session: LoginSession) {
        self.session = session
        _client = State(initialValue: GraphqlClient(accessTokens: session))
    }

    var body: some View {
        ContentView(session: session)
            .environment(client)
    }
}
