package handler

import "testing"

func TestOnlyMeasuredMetricsAreAccepted(t *testing.T) {
	for _, metric := range []string{"clicks", "ctr", ""} {
		err := validateViewRules(Query{Metric: metric, View: View{Type: "SCALAR"}})
		if (err == nil) != (metric == "clicks") {
			t.Errorf("unexpected validation result for %q", metric)
		}
	}
}
