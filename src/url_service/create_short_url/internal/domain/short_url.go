package domain

type ShortURL struct {
	ShortCode string `json:"short_code"`
	LongURL   string `json:"long_url"`
	CreatedAt string `json:"created_at"`
	ExpireAt  string `json:"expire_at,omitempty"`
	Notes     string `json:"notes,omitempty"`
}
