# iOS アプリのフォーマット・lint・ビルド・テスト。使い方は README.md を参照。

# xcode-select が Command Line Tools を指していても動くようにする
export DEVELOPER_DIR ?= /Applications/Xcode.app/Contents/Developer

PROJECT := CANSHI/CANSHI.xcodeproj
SCHEME := CANSHI
SOURCES := CANSHI/CANSHI CANSHI/CANSHITests
# 別のシミュレータを使うときは make test DESTINATION='platform=iOS Simulator,name=iPhone Air'
DESTINATION ?= platform=iOS Simulator,name=iPhone 18 Pro

XCODEBUILD := xcodebuild -project $(PROJECT) -scheme $(SCHEME) -destination '$(DESTINATION)'

.PHONY: format lint build test

format:
	xcrun swift-format format --in-place --parallel --recursive $(SOURCES)

lint:
	xcrun swift-format lint --strict --parallel --recursive $(SOURCES)

build:
	$(XCODEBUILD) build

test:
	$(XCODEBUILD) test
