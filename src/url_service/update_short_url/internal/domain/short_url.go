package domain

type UpdateShortURLRequest struct {
	LongURL  *string `json:"long_url"`
	Note     *string `json:"note"`
	ExpireAt *string `json:"expire_at"`
	IsActive *bool   `json:"is_active"`
}

type ShortURL struct {
	Code       string  `json:"code" dynamodbav:"short_code"`
	ShortURL   string  `json:"short_url" dynamodbav:"-"`
	LongURL    string  `json:"long_url" dynamodbav:"long_url"`
	CreatedAt  string  `json:"created_at" dynamodbav:"created_at"`
	UpdatedAt  string  `json:"updated_at" dynamodbav:"updated_at"`
	ExpireAt   *string `json:"expire_at" dynamodbav:"expire_at"`
	Owner      string  `json:"owner" dynamodbav:"creator"`
	Note       string  `json:"note" dynamodbav:"notes"`
	IsActive   bool    `json:"is_active" dynamodbav:"is_active"`
	ClickCount int     `json:"click_count" dynamodbav:"click_count"`
}
