package domain

import (
	"fmt"
	"time"
)

// TimeRange is a Value Object representing a valid time interval.
// It guarantees that Start is before or equal to End.
type TimeRange struct {
	start time.Time
	end   time.Time
}

// NewTimeRange creates a new TimeRange from ISO8601 strings.
// It performs validation to ensure the range is logically valid.
func NewTimeRange(startStr, endStr string) (*TimeRange, error) {
	var start, end time.Time
	var err error

	if startStr != "" {
		start, err = time.Parse(time.RFC3339, startStr)
		if err != nil {
			return nil, fmt.Errorf("invalid start time format. Expected ISO8601 (e.g., 2023-01-01T00:00:00Z)")
		}
	}

	if endStr != "" {
		end, err = time.Parse(time.RFC3339, endStr)
		if err != nil {
			return nil, fmt.Errorf("invalid end time format. Expected ISO8601 (e.g., 2023-01-01T00:00:00Z)")
		}
	}

	// If both are set, validate order
	if !start.IsZero() && !end.IsZero() {
		if end.Before(start) {
			return nil, fmt.Errorf("end time cannot be before start time")
		}
	}

	return &TimeRange{
		start: start,
		end:   end,
	}, nil
}

// Start returns the start time.
func (tr *TimeRange) Start() time.Time {
	return tr.start
}

// End returns the end time.
func (tr *TimeRange) End() time.Time {
	return tr.end
}

// StartString returns the ISO8601 string representation of start time.
func (tr *TimeRange) StartString() string {
	if tr.start.IsZero() {
		return ""
	}
	return tr.start.Format(time.RFC3339)
}

// EndString returns the ISO8601 string representation of end time.
func (tr *TimeRange) EndString() string {
	if tr.end.IsZero() {
		return ""
	}
	return tr.end.Format(time.RFC3339)
}
