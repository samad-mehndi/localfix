// Package heartbeat sends collected metric snapshots to LocalFix's
// ingest endpoint.
package heartbeat

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"

	"github.com/samad-mehndi/localfix/agent/internal/metrics"
)

// Payload is the JSON body POST /ingest/heartbeat expects -- must match
// apps/api/src/ingest/dto/heartbeat.schema.ts field-for-field. Pointer
// fields are omitted from the JSON entirely when nil (omitempty), which
// is how a genuinely-missing optional metric is distinguished from a
// real zero reading.
type Payload struct {
	CollectedAt  string   `json:"collectedAt"`
	CPUPercent   *float64 `json:"cpuPct,omitempty"`
	MemPercent   *float64 `json:"memPct,omitempty"`
	DiskPercent  *float64 `json:"diskPct,omitempty"`
	LatencyMs    *float64 `json:"latencyMs,omitempty"`
	UptimeS      *int64   `json:"uptimeS,omitempty"`
	OS           string   `json:"os,omitempty"`
	AgentVersion string   `json:"agentVersion,omitempty"`
}

// NewPayload converts a metrics.Snapshot into the wire format, matching
// the API's field names and the time.RFC3339 datetime format zod's
// z.string().datetime() expects.
func NewPayload(snap metrics.Snapshot) Payload {
	cpu := snap.CPUPercent
	mem := snap.MemPercent
	disk := snap.DiskPercent
	latency := snap.LatencyMs
	uptime := int64(snap.UptimeS)

	return Payload{
		CollectedAt:  snap.CollectedAt.Format("2006-01-02T15:04:05.000Z07:00"),
		CPUPercent:   &cpu,
		MemPercent:   &mem,
		DiskPercent:  &disk,
		LatencyMs:    &latency,
		UptimeS:      &uptime,
		OS:           snap.OS,
		AgentVersion: metrics.AgentVersion,
	}
}

// Response is what a successful heartbeat returns.
type Response struct {
	Status     string `json:"status"`
	ReceivedAt string `json:"receivedAt"`
}

// Client sends heartbeats to a LocalFix API instance, authenticated by a
// single device's API key.
type Client struct {
	baseURL    string
	deviceKey  string
	httpClient *http.Client
}

// NewClient builds a heartbeat client. httpClient may be nil, in which
// case a plain &http.Client{} is used -- pass your own if you want
// shared connection pooling with metrics.Collect's latency ping.
func NewClient(baseURL, deviceKey string, httpClient *http.Client) *Client {
	if httpClient == nil {
		httpClient = &http.Client{}
	}
	return &Client{baseURL: baseURL, deviceKey: deviceKey, httpClient: httpClient}
}

// Send POSTs one heartbeat payload. Send applies no timeout of its own --
// bound the call with context.WithTimeout in the caller (see
// agent/README.md's "Go idioms" section), since how long a single attempt
// is allowed to hang is a decision the retry loop makes, not this client.
func (c *Client) Send(ctx context.Context, payload Payload) (*Response, error) {
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, fmt.Errorf("encoding heartbeat payload: %w", err)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+"/ingest/heartbeat", bytes.NewReader(body))
	if err != nil {
		return nil, fmt.Errorf("building heartbeat request: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+c.deviceKey)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("sending heartbeat: %w", err)
	}
	defer resp.Body.Close()

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("reading heartbeat response: %w", err)
	}

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("heartbeat rejected: %s: %s", resp.Status, string(respBody))
	}

	var result Response
	if err := json.Unmarshal(respBody, &result); err != nil {
		return nil, fmt.Errorf("parsing heartbeat response: %w", err)
	}
	return &result, nil
}
