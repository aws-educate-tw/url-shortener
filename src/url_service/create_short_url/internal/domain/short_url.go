package domain

type ShortURL struct {
	DomainName string `json:"domain_name"`
	ShortCode  string `json:"short_code"`
	LongURL    string `json:"long_url"`
	CreatedAt  string `json:"created_at"`
	ExpireAt   string `json:"expire_at,omitempty"`
	Note       string `json:"note,omitempty"`
}
