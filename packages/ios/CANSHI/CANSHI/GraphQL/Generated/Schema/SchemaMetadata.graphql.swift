// @generated
// This file was automatically generated and should not be edited.

import ApolloAPI

nonisolated protocol CanshiAPI_SelectionSet: ApolloAPI.SelectionSet & ApolloAPI.RootSelectionSet & Swift.CustomDebugStringConvertible
where Schema == CanshiAPI.SchemaMetadata {}

nonisolated protocol CanshiAPI_InlineFragment: ApolloAPI.SelectionSet & ApolloAPI.InlineFragment & Swift.CustomDebugStringConvertible
where Schema == CanshiAPI.SchemaMetadata {}

nonisolated protocol CanshiAPI_MutableSelectionSet: ApolloAPI.MutableRootSelectionSet & Swift.CustomDebugStringConvertible
where Schema == CanshiAPI.SchemaMetadata {}

nonisolated protocol CanshiAPI_MutableInlineFragment: ApolloAPI.MutableSelectionSet & ApolloAPI.InlineFragment & Swift.CustomDebugStringConvertible
where Schema == CanshiAPI.SchemaMetadata {}

extension CanshiAPI {
  typealias SelectionSet = CanshiAPI_SelectionSet

  typealias InlineFragment = CanshiAPI_InlineFragment

  typealias MutableSelectionSet = CanshiAPI_MutableSelectionSet

  typealias MutableInlineFragment = CanshiAPI_MutableInlineFragment

  nonisolated enum SchemaMetadata: ApolloAPI.SchemaMetadata {
    static let configuration: any ApolloAPI.SchemaConfiguration.Type = SchemaConfiguration.self

    private static let objectTypeMap: [String: ApolloAPI.Object] = [
      "Cat": CanshiAPI.Objects.Cat,
      "Household": CanshiAPI.Objects.Household,
      "LogoutPayload": CanshiAPI.Objects.LogoutPayload,
      "Mutation": CanshiAPI.Objects.Mutation,
      "Query": CanshiAPI.Objects.Query
    ]

    static func objectType(forTypename typename: String) -> ApolloAPI.Object? {
      objectTypeMap[typename]
    }
  }

  nonisolated enum Objects {}
  nonisolated enum Interfaces {}
  nonisolated enum Unions {}

}