# iOS アプリのフォーマット・lint・ビルド・テスト。使い方は README.md を参照。

# xcode-select が Command Line Tools を指していても動くようにする
export DEVELOPER_DIR ?= /Applications/Xcode.app/Contents/Developer

PROJECT := CANSHI/CANSHI.xcodeproj
SCHEME := CANSHI
# GraphQL から生成したものは整えない（生成し直すと戻るため）
SOURCES = $(shell find CANSHI/CANSHI CANSHI/CANSHITests -name '*.swift' -not -path '*/GraphQL/Generated/*')
# 別のシミュレータを使うときは make test DESTINATION='platform=iOS Simulator,name=iPhone Air'
DESTINATION ?= platform=iOS Simulator,name=iPhone 18 Pro

XCODEBUILD := xcodebuild -project $(PROJECT) -scheme $(SCHEME) -destination '$(DESTINATION)'

# GraphQL の型を作るコマンド。版はプロジェクトの Apollo iOS とそろえる（上げ方は README.md）
APOLLO_VERSION := 2.6.0
APOLLO_CLI_SHA256 := b545c83f1fd606fa4e74e45bc243fbb82f31b05bc583ddf7000a287be9062f90
APOLLO_CLI := .build/apollo-ios-cli-$(APOLLO_VERSION)
GENERATED := CANSHI/CANSHI/GraphQL/Generated

.PHONY: format lint build test codegen codegen-check

format:
	xcrun swift-format format --in-place --parallel $(SOURCES)

lint:
	xcrun swift-format lint --strict --parallel $(SOURCES)

build:
	$(XCODEBUILD) build

test:
	$(XCODEBUILD) test

codegen: $(APOLLO_CLI)
	$(APOLLO_CLI) generate

# 生成し直して、コミットしてあるものと違えば失敗する（CI 用）
codegen-check: codegen
	@if [ -n "$$(git status --porcelain -- $(GENERATED))" ]; then \
		git status --short -- $(GENERATED); \
		git --no-pager diff -- $(GENERATED); \
		echo 'GraphQL の型が古くなっています。packages/ios で make codegen を実行して、コミットしてください' >&2; \
		exit 1; \
	fi

$(APOLLO_CLI):
	mkdir -p .build
	curl --fail --silent --show-error --location --output $@.tar.gz \
		https://github.com/apollographql/apollo-ios/releases/download/$(APOLLO_VERSION)/apollo-ios-cli.tar.gz
	echo '$(APOLLO_CLI_SHA256)  $@.tar.gz' | shasum -a 256 --check
	tar -xzf $@.tar.gz -C .build apollo-ios-cli
	mv .build/apollo-ios-cli $@
	rm $@.tar.gz
