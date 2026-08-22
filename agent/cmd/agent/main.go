// Command agent is the LocalFix monitoring agent: a single static binary
// that reports local machine health to a LocalFix API instance every
// heartbeatInterval.
package main

import (
	"context"
	"flag"
	"log"
	"net/http"
	"time"

	"github.com/samad-mehndi/localfix/agent/internal/config"
	"github.com/samad-mehndi/localfix/agent/internal/heartbeat"
	"github.com/samad-mehndi/localfix/agent/internal/metrics"
)

const (
	heartbeatInterval = 30 * time.Second
	requestTimeout    = 10 * time.Second
	// Last N failed payloads kept in memory so a flaky connection
	// doesn't lose data -- flushed once a send succeeds again.
	maxBufferedFailed = 20
)

func main() {
	configPath := flag.String("config", "config.json", "path to the agent's config file")
	flag.Parse()

	cfg, err := config.Load(*configPath)
	if err != nil {
		log.Fatalf("loading config: %v", err)
	}

	httpClient := &http.Client{}
	client := heartbeat.NewClient(cfg.APIBaseURL, cfg.DeviceAPIKey, httpClient)

	log.Printf("LocalFix agent %s starting, reporting to %s every %s", metrics.AgentVersion, cfg.APIBaseURL, heartbeatInterval)

	if err := run(context.Background(), cfg, httpClient, client); err != nil {
		log.Fatalf("agent exited: %v", err)
	}
}

// run is the agent's core loop -- everything else in this module
// (config, metrics, heartbeat) is fully implemented; this is the one
// piece ROADMAP.md's Day 9 asks you to hand-write yourself.
//
// It needs to, every heartbeatInterval:
//  1. metrics.Collect(ctx, httpClient, cfg.APIBaseURL) a snapshot
//  2. heartbeat.NewPayload(snapshot) to convert it
//  3. client.Send(ctx, payload) it, with a per-attempt timeout
//     (context.WithTimeout, requestTimeout)
//  4. on failure: buffer the payload (bounded to maxBufferedFailed,
//     dropping the oldest when full) and retry with jittered backoff
//  5. on the next successful send: flush anything buffered, oldest first
//
// See "Go idioms you'll need" in agent/README.md for a ticker, a
// context-timeout, and a bounded-buffer example, each a few lines.
//
// TODO(you): implement the loop.
func run(ctx context.Context, cfg *config.Config, httpClient *http.Client, client *heartbeat.Client) error {
	panic("agent loop not implemented yet -- see the TODO above and agent/README.md")
}
