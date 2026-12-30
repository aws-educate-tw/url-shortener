export function trackingLink(raw, values) {
  const url = new URL(raw.trim());
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("Enter an HTTP or HTTPS URL without credentials.");
  }
  let tagged = false;
  for (const key of ["source", "medium", "campaign", "term", "content"]) {
    const value = values[key]?.trim();
    if (!value) continue;
    url.searchParams.set("utm_" + key, value);
    tagged = true;
  }
  return tagged ? url.href : raw.trim();
}
