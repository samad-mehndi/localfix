// Command agent is the LocalFix monitoring agent: a single static binary
// that reports local machine health to a LocalFix API instance every
// heartbeatInterval.
package main

import (
	"context"
	"errors"
	"flag"
	"log"
	"math/rand"
	"net/http"
	"os"
	"os/signal"
	"syscall"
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

	// signal.NotifyContext gives us a context that cancels itself the
	// moment SIGINT/SIGTERM arrives (Ctrl+C, or a service manager asking
	// us to stop) -- this is what makes run's ctx.Done() case real
	// instead of dead code that nothing ever triggers.
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	// A canceled context here means we were asked to stop (Ctrl+C, or
	// systemd's `systemctl stop`) -- that's a clean exit, not a failure.
	// Without this check, `systemctl stop` would look like a crash to
	// systemd (exit status 1), which affects real deployment: a restart
	// policy could fight a deliberate stop.
	if err := run(ctx, cfg, httpClient, client); err != nil && !errors.Is(err, context.Canceled) {
		log.Fatalf("agent exited: %v", err)
	}
	log.Println("agent stopped")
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
func run(ctx context.Context, cfg *config.Config, httpClient *http.Client, client *heartbeat.Client) error {
	ticker := time.NewTicker(heartbeatInterval)
	defer ticker.Stop()

	// Last N payloads that failed even after retrying -- flushed once a
	// send succeeds again. A plain slice is the idiomatic bounded FIFO
	// for something this small (see agent/README.md).
	var failed []heartbeat.Payload

	for {
		select {
		case <-ticker.C:
			snap, err := metrics.Collect(ctx, httpClient, cfg.APIBaseURL)
			if err != nil {
				log.Printf("collecting metrics: %v", err)
				continue
			}
			payload := heartbeat.NewPayload(snap)

			if err := sendWithRetry(ctx, client, payload); err != nil {
				log.Printf("heartbeat failed after retries, buffering: %v", err)
				failed = append(failed, payload)
				if len(failed) > maxBufferedFailed {
					failed = failed[1:] // drop the oldest
				}
				continue
			}
			log.Printf("heartbeat sent: cpu=%.1f%% mem=%.1f%% disk=%.1f%%", snap.CPUPercent, snap.MemPercent, snap.DiskPercent)

			// We're reachable again -- flush anything buffered, oldest
			// first. Stop at the first failure; whatever's left tries
			// again next tick.
			for len(failed) > 0 {
				if err := sendOnce(ctx, client, failed[0]); err != nil {
					break
				}
				log.Printf("flushed 1 buffered heartbeat (%d remaining)", len(failed)-1)
				failed = failed[1:]
			}

		case <-ctx.Done():
			return ctx.Err()
		}
	}
}

// sendWithRetry attempts one heartbeat, retrying with jittered
// exponential backoff (1s, 2s, 4s, +/- jitter each time) before giving
// up for this tick. This blocks the loop while retrying -- ctx.Done()
// and the next ticker.C both wait -- which is the trade-off for keeping
// this single-threaded; a version that retried in a background
// goroutine wouldn't block, but would need a mutex around `failed` since
// two goroutines would touch it.
func sendWithRetry(ctx context.Context, client *heartbeat.Client, payload heartbeat.Payload) error {
	const maxAttempts = 3
	backoff := time.Second

	var lastErr error
	for attempt := 1; attempt <= maxAttempts; attempt++ {
		lastErr = sendOnce(ctx, client, payload)
		if lastErr == nil {
			return nil
		}
		if attempt < maxAttempts {
			jitter := time.Duration(rand.Int63n(int64(backoff)))
			time.Sleep(backoff + jitter)
			backoff *= 2
		}
	}
	return lastErr
}

// sendOnce bounds a single attempt with requestTimeout. This is its own
// function specifically so `defer cancel()` scopes to one call, not to
// run()'s entire lifetime -- see the note above about defer inside a
// loop.
func sendOnce(ctx context.Context, client *heartbeat.Client, payload heartbeat.Payload) error {
	attemptCtx, cancel := context.WithTimeout(ctx, requestTimeout)
	defer cancel()
	_, err := client.Send(attemptCtx, payload)
	return err
}
