import ApolloAPI

extension CatCoat {
    /// GraphQL の毛色から作る。アプリの知らない毛色は nil にする（毛色を決めていない猫と同じ見た目になる）
    init?(_ coatColor: GraphQLEnum<CanshiAPI.CatCoatColor>?) {
        guard let coatColor else { return nil }
        self.init(rawValue: coatColor.rawValue)
    }
}
