const tags = ["source", "medium", "campaign", "term", "content"] as const;

export type CampaignTags = Record<(typeof tags)[number], string>;

export function trackingLink(raw: string, values: Partial<CampaignTags>) {
  const url = new URL(raw.trim());
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password
  ) {
    throw new Error("Enter an HTTP or HTTPS URL without credentials.");
  }
  let tagged = false;
  for (const key of tags) {
    const value = values[key]?.trim();
    if (!value) continue;
    url.searchParams.set("utm_" + key, value);
    tagged = true;
  }
  return tagged ? url.href : raw.trim();
}
