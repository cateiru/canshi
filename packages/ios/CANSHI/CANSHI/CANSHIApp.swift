//
//  CANSHIApp.swift
//  CANSHI
//
//  Created by Cateiru on 2027/01/02.
//

import SwiftUI

@main
struct CANSHIApp: App {
    @State private var graphqlClient = GraphqlClient(accessToken: { Self.accessToken })

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environment(graphqlClient)
        }
    }

    /// ログインを作る（#1230）までは、デバッグビルドだけ、環境変数で渡したトークンを使う
    private nonisolated static var accessToken: String? {
        #if DEBUG
            ProcessInfo.processInfo.environment["CANSHI_ACCESS_TOKEN"]
        #else
            nil
        #endif
    }
}
