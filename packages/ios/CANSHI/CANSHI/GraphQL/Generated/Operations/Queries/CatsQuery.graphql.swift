// @generated
// This file was automatically generated and should not be edited.

@_exported import ApolloAPI
@_spi(Execution) @_spi(Unsafe) import ApolloAPI

extension CanshiAPI {
  nonisolated struct CatsQuery: GraphQLQuery {
    static let operationName: String = "Cats"
    static let operationDocument: ApolloAPI.OperationDocument = .init(
      definition: .init(
        #"query Cats { households { __typename id name cats { __typename ...CatSummary } } }"#,
        fragments: [CatSummary.self]
      ))

    public init() {}

    nonisolated struct Data: CanshiAPI.SelectionSet {
      let __data: DataDict
      init(_dataDict: DataDict) { __data = _dataDict }

      static var __parentType: any ApolloAPI.ParentType { CanshiAPI.Objects.Query }
      static var __selections: [ApolloAPI.Selection] { [
        .field("households", [Household].self),
      ] }
      static var __fulfilledFragments: [any ApolloAPI.SelectionSet.Type] { [
        CatsQuery.Data.self
      ] }

      /// ログイン中のユーザーが所属する家。参加した順
      var households: [Household] { __data["households"] }

      /// Household
      ///
      /// Parent Type: `Household`
      nonisolated struct Household: CanshiAPI.SelectionSet {
        let __data: DataDict
        init(_dataDict: DataDict) { __data = _dataDict }

        static var __parentType: any ApolloAPI.ParentType { CanshiAPI.Objects.Household }
        static var __selections: [ApolloAPI.Selection] { [
          .field("__typename", String.self),
          .field("id", CanshiAPI.ID.self),
          .field("name", String.self),
          .field("cats", [Cat].self),
        ] }
        static var __fulfilledFragments: [any ApolloAPI.SelectionSet.Type] { [
          CatsQuery.Data.Household.self
        ] }

        var id: CanshiAPI.ID { __data["id"] }
        var name: String { __data["name"] }
        /// この家のねこ。新しく登録した順
        var cats: [Cat] { __data["cats"] }

        /// Household.Cat
        ///
        /// Parent Type: `Cat`
        nonisolated struct Cat: CanshiAPI.SelectionSet {
          let __data: DataDict
          init(_dataDict: DataDict) { __data = _dataDict }

          static var __parentType: any ApolloAPI.ParentType { CanshiAPI.Objects.Cat }
          static var __selections: [ApolloAPI.Selection] { [
            .field("__typename", String.self),
            .fragment(CatSummary.self),
          ] }
          static var __fulfilledFragments: [any ApolloAPI.SelectionSet.Type] { [
            CatsQuery.Data.Household.Cat.self,
            CatSummary.self
          ] }

          var id: CanshiAPI.ID { __data["id"] }
          var name: String { __data["name"] }
          var coatColor: GraphQLEnum<CanshiAPI.CatCoatColor>? { __data["coatColor"] }
          /// メモリーへ移した日。null でなければ、記録やプロフィールを変更できない
          var memorialDate: CanshiAPI.LocalDate? { __data["memorialDate"] }

          struct Fragments: FragmentContainer {
            let __data: DataDict
            init(_dataDict: DataDict) { __data = _dataDict }

            var catSummary: CatSummary { _toFragment() }
          }
        }
      }
    }
  }

}