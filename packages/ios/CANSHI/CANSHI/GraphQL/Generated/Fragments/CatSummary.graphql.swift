// @generated
// This file was automatically generated and should not be edited.

@_exported import ApolloAPI
@_spi(Execution) @_spi(Unsafe) import ApolloAPI

extension CanshiAPI {
  nonisolated struct CatSummary: CanshiAPI.SelectionSet, Fragment {
    static var fragmentDefinition: StaticString {
      #"fragment CatSummary on Cat { __typename id name coatColor memorialDate }"#
    }

    let __data: DataDict
    init(_dataDict: DataDict) { __data = _dataDict }

    static var __parentType: any ApolloAPI.ParentType { CanshiAPI.Objects.Cat }
    static var __selections: [ApolloAPI.Selection] { [
      .field("__typename", String.self),
      .field("id", CanshiAPI.ID.self),
      .field("name", String.self),
      .field("coatColor", GraphQLEnum<CanshiAPI.CatCoatColor>?.self),
      .field("memorialDate", CanshiAPI.LocalDate?.self),
    ] }
    static var __fulfilledFragments: [any ApolloAPI.SelectionSet.Type] { [
      CatSummary.self
    ] }

    var id: CanshiAPI.ID { __data["id"] }
    var name: String { __data["name"] }
    var coatColor: GraphQLEnum<CanshiAPI.CatCoatColor>? { __data["coatColor"] }
    /// メモリーへ移した日。null でなければ、記録やプロフィールを変更できない
    var memorialDate: CanshiAPI.LocalDate? { __data["memorialDate"] }
  }

}