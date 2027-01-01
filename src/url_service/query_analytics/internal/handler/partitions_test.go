package handler

import (
	"database/sql"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/aws-educate-tw/url-shortener/src/url_service/query_analytics/internal/domain"
)

func TestAnalyticsPartitions(t *testing.T) {
	db, err := sql.Open("duckdb", "")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()

	root := t.TempDir()
	// Delivery batches can straddle midnight or arrive after the event date.
	for date, rows := range map[string]string{
		"year=2025/month=10/day=01": "('2025-10-01T00:00:00Z', 'link')",
		"year=2025/month=12/day=31": "('2026-01-01T00:00:01Z', 'link'), ('2026-01-01T00:00:00Z', 'link')",
		"year=2026/month=01/day=02": "('2026-01-01T23:59:59Z', 'link'), ('2026-01-02T00:00:00Z', 'link'), ('2026-01-01T12:00:00Z', 'other')",
	} {
		dir := filepath.Join(root, "analytics/domain=go.example.org", date, "hour=00")
		if err := os.MkdirAll(dir, 0700); err != nil {
			t.Fatal(err)
		}
		path := filepath.Join(dir, "events.parquet")
		if _, err := db.Exec("COPY (SELECT * FROM (VALUES " + rows + ") AS events(timestamp, short_code)) TO '" + path + "' (FORMAT PARQUET)"); err != nil {
			t.Fatal(err)
		}
	}

	q := Query{Metric: "clicks", View: View{Type: "SCALAR"}, Filters: map[string]string{"domain": "go.example.org", "short_code": "link"}}
	for _, tc := range []struct {
		name, start, end string
		want             int
	}{
		{"midnight and missing day", "2026-01-01T08:00:01+08:00", "2026-01-02T07:59:59+08:00", 2},
		{"inclusive offset boundary", "2026-01-01T08:00:01+08:00", "2026-01-01T08:00:01+08:00", 1},
		{"no recent events", "2026-02-01T00:00:00Z", "", 0},
		{"unbounded start", "", "2026-01-01T00:00:00Z", 2},
	} {
		t.Run(tc.name, func(t *testing.T) {
			window, err := domain.NewTimeRange(tc.start, tc.end)
			if err != nil {
				t.Fatal(err)
			}
			query, args, err := buildSQL("test", window, q)
			if err != nil {
				t.Fatal(err)
			}
			query = strings.Replace(query, "s3://test/", root+"/", 1)
			var count int
			var metric string
			if err := db.QueryRow(query, args...).Scan(&count, &metric); err != nil {
				t.Fatal(err)
			}
			if count != tc.want || metric != "clicks" {
				t.Fatalf("got %d %s, want %d clicks", count, metric, tc.want)
			}
			if tc.start != "" && tc.end != "" {
				var key, plan string
				if err := db.QueryRow("EXPLAIN "+query, args...).Scan(&key, &plan); err != nil {
					t.Fatal(err)
				}
				if !strings.Contains(plan, "File Filters") {
					t.Error("expected DuckDB to prune historical files before reading events")
				}
			}
		})
	}
}
