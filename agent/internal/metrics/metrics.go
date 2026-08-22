// Package metrics collects one heartbeat's worth of local-machine health
// data (ARCHITECTURE.md §2.3: cpu_pct, mem_pct, disk_pct, latency_ms,
// uptime_s, os, agent_version).
package metrics

import (
	"context"
	"fmt"
	"net/http"
	"runtime"
	"time"

	"github.com/shirou/gopsutil/v4/cpu"
	"github.com/shirou/gopsutil/v4/disk"
	"github.com/shirou/gopsutil/v4/host"
	"github.com/shirou/gopsutil/v4/mem"
)

// AgentVersion is overridden at build time via
// -ldflags "-X .../internal/metrics.AgentVersion=0.1.0" (see the
// Makefile). Defaults to "dev" for plain `go run`/`go build`.
var AgentVersion = "dev"

// Snapshot is one collection cycle's readings.
type Snapshot struct {
	CollectedAt time.Time
	CPUPercent  float64
	MemPercent  float64
	DiskPercent float64
	LatencyMs   float64
	UptimeS     uint64
	OS          string
}

// Collect gathers CPU/memory/disk/uptime from the local machine and
// measures latency as a round trip to the API's own health endpoint --
// ARCHITECTURE.md §2.3 specifically says "latency_ms (ping to API)", not
// an external ping target, since round-trip time to LocalFix itself is
// what's actually meaningful here.
func Collect(ctx context.Context, httpClient *http.Client, apiBaseURL string) (Snapshot, error) {
	snap := Snapshot{
		CollectedAt: time.Now().UTC(),
		OS:          runtime.GOOS,
	}

	// interval=0 asks gopsutil for CPU usage since its OWN last call,
	// non-blocking -- exactly right for a value collected once per
	// heartbeat tick. The very first call in the process's lifetime has
	// nothing to compare against, so it reports usage since boot (a bit
	// noisy) -- every call after that is a clean delta since the previous
	// tick. The alternative (a nonzero interval) blocks for that whole
	// duration on EVERY call, which would stall the heartbeat loop each
	// time, not just once.
	cpuPercents, err := cpu.PercentWithContext(ctx, 0, false)
	if err != nil {
		return Snapshot{}, fmt.Errorf("collecting cpu percent: %w", err)
	}
	if len(cpuPercents) > 0 {
		snap.CPUPercent = cpuPercents[0]
	}

	vmStat, err := mem.VirtualMemoryWithContext(ctx)
	if err != nil {
		return Snapshot{}, fmt.Errorf("collecting memory: %w", err)
	}
	snap.MemPercent = vmStat.UsedPercent

	diskStat, err := disk.UsageWithContext(ctx, rootPath())
	if err != nil {
		return Snapshot{}, fmt.Errorf("collecting disk usage: %w", err)
	}
	snap.DiskPercent = diskStat.UsedPercent

	uptime, err := host.UptimeWithContext(ctx)
	if err != nil {
		return Snapshot{}, fmt.Errorf("collecting uptime: %w", err)
	}
	snap.UptimeS = uptime

	// Latency is best-effort: heartbeat.schema.ts declares latencyMs
	// optional, so a failed ping shouldn't fail the whole snapshot, just
	// report a zero.
	if latency, err := measureLatency(ctx, httpClient, apiBaseURL); err == nil {
		snap.LatencyMs = latency
	}

	return snap, nil
}

func rootPath() string {
	if runtime.GOOS == "windows" {
		return `C:\`
	}
	return "/"
}

func measureLatency(ctx context.Context, httpClient *http.Client, apiBaseURL string) (float64, error) {
	start := time.Now()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, apiBaseURL+"/health", nil)
	if err != nil {
		return 0, err
	}
	resp, err := httpClient.Do(req)
	if err != nil {
		return 0, err
	}
	defer resp.Body.Close()
	return float64(time.Since(start).Milliseconds()), nil
}
