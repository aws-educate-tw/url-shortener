package domain

import (
	"encoding/json"
	"testing"

	"github.com/aws/aws-sdk-go-v2/feature/dynamodb/attributevalue"
)

func TestListDistinguishesMissingValues(t *testing.T) {
	for _, item := range []map[string]any{{}, {"is_active": false, "click_count": 0}, {"is_active": true, "click_count": 12}} {
		attrs, err := attributevalue.MarshalMap(item)
		if err != nil {
			t.Fatal(err)
		}
		var link ShortURL
		if err := attributevalue.UnmarshalMap(attrs, &link); err != nil {
			t.Fatal(err)
		}
		encoded, err := json.Marshal(link)
		if err != nil {
			t.Fatal(err)
		}
		var got struct {
			Active *bool `json:"is_active"`
			Clicks *int  `json:"click_count"`
		}
		if err := json.Unmarshal(encoded, &got); err != nil {
			t.Fatal(err)
		}
		if len(item) == 0 {
			if got.Clicks != nil || (got.Active != nil && !*got.Active) {
				t.Fatal("missing data reported as zero or inactive")
			}
		} else if got.Clicks == nil || *got.Clicks != item["click_count"] || got.Active == nil || *got.Active != item["is_active"] {
			t.Fatal("stored status or count lost")
		}
	}
}
