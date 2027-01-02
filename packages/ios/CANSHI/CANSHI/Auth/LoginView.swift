import AuthenticationServices
import SwiftUI

/// ログインしていないときの画面
struct LoginView: View {
    /// ログインが切れて、し直しが要る
    let isExpired: Bool

    @Environment(Authentication.self) private var authentication
    @Environment(\.webAuthenticationSession) private var webAuthenticationSession
    @State private var isLoggingIn = false
    @State private var error: RequestError?

    var body: some View {
        GeometryReader { geometry in
            ScrollView {
                VStack(spacing: 16) {
                    title
                        .frame(maxHeight: .infinity)
                    if let message {
                        Text(message)
                            .font(.subheadline)
                            .foregroundStyle(.destructiveText)
                    }
                    Text(
                        "続けると、[利用規約](https://canshi.app/terms)と[プライバシーポリシー](https://canshi.app/privacy)に同意したものとみなします。"
                    )
                    .font(.footnote)
                    .foregroundStyle(.inkMuted)
                    Button {
                        Task { await logIn() }
                    } label: {
                        if isLoggingIn {
                            ProgressView().accessibilityLabel("ログインしています")
                        } else {
                            Text("ログイン")
                        }
                    }
                    .buttonStyle(.action(.primary))
                    .disabled(isLoggingIn)
                }
                .multilineTextAlignment(.center)
                .padding(24)
                .frame(maxWidth: 480)
                .frame(maxWidth: .infinity, minHeight: geometry.size.height)
            }
            .scrollBounceBehavior(.basedOnSize)
        }
        .background(.screenBackground)
    }

    private var title: some View {
        VStack(spacing: 10) {
            IllustrationIcon(.catFace, size: 128)
            Text(verbatim: "CANSHI")
                .font(.title.bold())
                .foregroundStyle(.ink)
                .accessibilityAddTraits(.isHeader)
            Text("愛猫との毎日を、記録に。")
                .font(.callout)
                .foregroundStyle(.inkMuted)
        }
    }

    private var message: String? {
        error?.message ?? (isExpired && !isLoggingIn ? RequestError.loginExpired.message : nil)
    }

    private func logIn() async {
        isLoggingIn = true
        error = nil
        defer { isLoggingIn = false }
        do {
            try await authentication.logIn(authenticate: openBrowser)
        } catch let error as RequestError {
            self.error = error
            AccessibilityNotification.Announcement(error.message).post()
        } catch {
            // ログインをやめただけなので、何も出さない
        }
    }

    private func openBrowser(_ url: URL) async throws -> URL {
        do {
            // ブラウザにログインを残さない。残しても、次のログインではコードの入力からやり直すため使われない
            return try await webAuthenticationSession.authenticate(
                using: url, callback: .customScheme(LoginRequest.callbackScheme),
                preferredBrowserSession: .ephemeral, additionalHeaderFields: [:])
        } catch let error as ASWebAuthenticationSessionError where error.code == .canceledLogin {
            throw CancellationError()
        } catch {
            throw RequestError.loginFailed
        }
    }
}

#Preview("ログイン") {
    LoginView(isExpired: false)
        .environment(Authentication(api: AppAPI(), storage: KeychainTokenStorage(server: .current)))
        .accentTheme(.orange)
}

#Preview("ログインが切れたとき") {
    LoginView(isExpired: true)
        .environment(Authentication(api: AppAPI(), storage: KeychainTokenStorage(server: .current)))
        .accentTheme(.orange)
}
