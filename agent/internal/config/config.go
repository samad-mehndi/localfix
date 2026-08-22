// Package config loads the agent's on-disk configuration.
package config

import (
	"encoding/json"
	"fmt"
	"os"
)

// Config is everything the agent needs to talk to LocalFix: the API's
// base URL and the device API key an org owner issued for this machine
// (see ARCHITECTURE.md §5 -- these keys are shown once and never
// recoverable, so this file is the only copy).
type Config struct {
	APIBaseURL   string `json:"api_base_url"`
	DeviceAPIKey string `json:"device_api_key"`
}

// Load reads and validates a config file at path. See config.example.json
// for the expected shape.
func Load(path string) (*Config, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("reading config file %q: %w", path, err)
	}

	var cfg Config
	if err := json.Unmarshal(data, &cfg); err != nil {
		return nil, fmt.Errorf("parsing config file %q: %w", path, err)
	}

	if cfg.APIBaseURL == "" {
		return nil, fmt.Errorf("config: api_base_url is required")
	}
	if cfg.DeviceAPIKey == "" {
		return nil, fmt.Errorf("config: device_api_key is required")
	}

	return &cfg, nil
}
