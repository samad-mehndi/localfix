BINARY_NAME := localfix-agent
VERSION     ?= 0.1.0
LDFLAGS     := -s -w -X github.com/samad-mehndi/localfix/agent/internal/metrics.AgentVersion=$(VERSION)
BUILD_DIR   := bin

.PHONY: build build-all clean windows-amd64 linux-amd64 linux-arm64 darwin-arm64

# Native build for whatever platform you're running make on.
build:
	go build -ldflags "$(LDFLAGS)" -o $(BUILD_DIR)/$(BINARY_NAME) ./cmd/agent

build-all: windows-amd64 linux-amd64 linux-arm64 darwin-arm64

# CGO_ENABLED=0 on every target: gopsutil can use cgo on darwin, but has
# a pure-Go fallback, and forcing it off is what makes single static
# binaries -- cross-compiling FROM this Mac TO linux/windows would
# otherwise need a cross C toolchain we don't have (ARCHITECTURE.md
# §2.3: "single static binary").
windows-amd64:
	GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -ldflags "$(LDFLAGS)" -o $(BUILD_DIR)/$(BINARY_NAME)-windows-amd64.exe ./cmd/agent

linux-amd64:
	GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -ldflags "$(LDFLAGS)" -o $(BUILD_DIR)/$(BINARY_NAME)-linux-amd64 ./cmd/agent

linux-arm64:
	GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go build -ldflags "$(LDFLAGS)" -o $(BUILD_DIR)/$(BINARY_NAME)-linux-arm64 ./cmd/agent

darwin-arm64:
	GOOS=darwin GOARCH=arm64 CGO_ENABLED=0 go build -ldflags "$(LDFLAGS)" -o $(BUILD_DIR)/$(BINARY_NAME)-darwin-arm64 ./cmd/agent

clean:
	rm -rf $(BUILD_DIR)
