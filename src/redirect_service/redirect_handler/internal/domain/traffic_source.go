package domain

import (
	"net/url"
	"strings"
)

// Known Traffic Sources
const (
	SourceFacebook  = "Facebook"
	SourceInstagram = "Instagram"
	SourceTwitter   = "Twitter"
	SourceLinkedIn  = "LinkedIn"
	SourceYouTube   = "YouTube"
	SourceLINE      = "LINE"
	SourceSlack     = "Slack"
	SourceDiscord   = "Discord"
)

// ParseTrafficSource determines the traffic source based on Referer and User-Agent.
// It normalizes known platforms to a consistent name.
func ParseTrafficSource(referer string, userAgent string) string {
	// 1. Try to parse from Referer URL
	if referer != "" {
		u, err := url.Parse(referer)
		if err == nil && u.Host != "" {
			host := strings.ToLower(u.Host)
			if strings.Contains(host, "facebook.com") || strings.Contains(host, "fb.me") {
				return SourceFacebook
			}
			if strings.Contains(host, "instagram.com") {
				return SourceInstagram
			}
			if strings.Contains(host, "twitter.com") || strings.Contains(host, "t.co") || strings.Contains(host, "x.com") {
				return SourceTwitter
			}
			if strings.Contains(host, "linkedin.com") || strings.Contains(host, "lnkd.in") {
				return SourceLinkedIn
			}
			if strings.Contains(host, "youtube.com") || strings.Contains(host, "youtu.be") {
				return SourceYouTube
			}
			if strings.Contains(host, "line.me") {
				return SourceLINE
			}
			// Return the clean host for others
			return host
		}
		// If parse fails, return raw string
		return referer
	}

	// 2. Fallback: Infer from User-Agent
	uaLower := strings.ToLower(userAgent)

	if strings.Contains(uaLower, "line/") {
		return SourceLINE
	}
	if strings.Contains(uaLower, "fbav/") || strings.Contains(uaLower, "fban/") || strings.Contains(uaLower, "facebookexternalhit") {
		return SourceFacebook
	}
	if strings.Contains(uaLower, "instagram") {
		return SourceInstagram
	}
	if strings.Contains(uaLower, "linkedinapp") {
		return SourceLinkedIn
	}
	if strings.Contains(uaLower, "twitter") {
		return SourceTwitter
	}
	if strings.Contains(uaLower, "slack") {
		return SourceSlack
	}
	if strings.Contains(uaLower, "discord") {
		return SourceDiscord
	}

	return ""
}
