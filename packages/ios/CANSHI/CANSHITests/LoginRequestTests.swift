import Foundation
import Testing

@testable import CANSHI

struct LoginRequestTests {
    @Test("PKCE の code_challenge は、RFC 7636 の例と同じになる")
    func codeChallenge() {
        let request = LoginRequest(codeVerifier: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")
        #expect(request.codeChallenge == "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM")
    }

    @Test("ログインのたびに、サーバーが受け付ける形の値を作る")
    func loginURL() throws {
        let request = LoginRequest()
        #expect(request.codeVerifier.wholeMatch(of: /[A-Za-z0-9_-]{43}/) != nil)
        #expect(request.codeVerifier != LoginRequest().codeVerifier)
        #expect(request.state != LoginRequest().state)
        let components = try #require(
            URLComponents(url: request.url(server: .production), resolvingAgainstBaseURL: false))
        #expect(components.host == "canshi.app" && components.path == "/login/app")
        let items = components.queryItems?.reduce(into: [:]) { $0[$1.name] = $1.value }
        #expect(
            items == [
                "redirect_uri": "app.canshi:/login/callback", "code_challenge": request.codeChallenge,
                "code_challenge_method": "S256", "state": request.state,
            ])
    }

    @Test(
        "断られたときと、自分が始めたログインの戻りでないときは、交換しない",
        arguments: [
            "app.canshi:/login/callback?error=access_denied&state=s", "app.canshi:/login/callback?code=c&state=x",
            "app.canshi:/login/callback?code=c", "app.canshi:/other?code=c&state=s",
            "other:/login/callback?code=c&state=s",
        ])
    func invalidCallback(url: String) throws {
        let callback = try #require(URL(string: url))
        #expect(throws: RequestError.loginFailed) { try LoginRequest(state: "s").code(from: callback) }
    }
}
