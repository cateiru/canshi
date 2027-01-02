// @generated
// This file was automatically generated and should not be edited.

@_exported import ApolloAPI
@_spi(Execution) @_spi(Unsafe) import ApolloAPI

extension CanshiAPI {
  nonisolated struct LogoutMutation: GraphQLMutation {
    static let operationName: String = "Logout"
    static let operationDocument: ApolloAPI.OperationDocument = .init(
      definition: .init(
        #"mutation Logout { logout { __typename isCurrent } }"#
      ))

    public init() {}

    nonisolated struct Data: CanshiAPI.SelectionSet {
      let __data: DataDict
      init(_dataDict: DataDict) { __data = _dataDict }

      static var __parentType: any ApolloAPI.ParentType { CanshiAPI.Objects.Mutation }
      static var __selections: [ApolloAPI.Selection] { [
        .field("logout", Logout.self),
      ] }
      static var __fulfilledFragments: [any ApolloAPI.SelectionSet.Type] { [
        LogoutMutation.Data.self
      ] }

      /// このリクエストを送った端末をログアウトする
      var logout: Logout { __data["logout"] }

      /// Logout
      ///
      /// Parent Type: `LogoutPayload`
      nonisolated struct Logout: CanshiAPI.SelectionSet {
        let __data: DataDict
        init(_dataDict: DataDict) { __data = _dataDict }

        static var __parentType: any ApolloAPI.ParentType { CanshiAPI.Objects.LogoutPayload }
        static var __selections: [ApolloAPI.Selection] { [
          .field("__typename", String.self),
          .field("isCurrent", Bool.self),
        ] }
        static var __fulfilledFragments: [any ApolloAPI.SelectionSet.Type] { [
          LogoutMutation.Data.Logout.self
        ] }

        /// このリクエストを送った端末をログアウトしたか。true なら、この後のリクエストは UNAUTHENTICATED になる
        var isCurrent: Bool { __data["isCurrent"] }
      }
    }
  }

}