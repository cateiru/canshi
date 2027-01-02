//
//  CANSHIApp.swift
//  CANSHI
//
//  Created by Cateiru on 2027/01/02.
//

import SwiftUI

@main
struct CANSHIApp: App {
    private let api: AppAPI
    @State private var authentication: Authentication

    init() {
        let api = AppAPI()
        self.api = api
        _authentication = State(
            initialValue: Authentication(api: api, storage: KeychainTokenStorage(server: api.server)))
    }

    var body: some Scene {
        WindowGroup {
            RootView(api: api)
                .environment(authentication)
                .accentTheme(.orange)
        }
    }
}
