import { apiClient } from "@/core/http/axios";

export interface ShortUrl {
  short_code: string;
  domain: string;
  short_url?: string;
  long_url: string;
  created_at: string;
  updated_at?: string;
  expire_at?: string | null;
  click_count?: number;
  creator?: string;
  note?: string;
  is_active?: boolean;
}

export interface CreateShortUrlRequest {
  long_url: string;
  domain_name: string;
  short_code?: string;
  note?: string;
  expire_at?: string;
}

export interface UpdateShortUrlRequest {
  long_url?: string;
  note?: string;
  expire_at?: string | null;
  is_active?: boolean;
}

export interface ListShortUrlsResponse {
  data: ShortUrl[];
  next_last_evaluated_key?: string;
}

export const listShortUrls = async (
  domain?: string,
  limit = 20,
  nextToken?: string,
  sortOrder?: "ASC" | "DESC",
  signal?: AbortSignal
): Promise<ListShortUrlsResponse> => {
  const params = new URLSearchParams();
  params.append("limit", limit.toString());
  if (sortOrder) params.append("sort_order", sortOrder);
  if (domain) {
    params.append("domain", domain);
  }
  if (nextToken) {
    params.append("next_token", nextToken);
  }
  const response = await apiClient.get<ListShortUrlsResponse>(
    `/short-urls?${params.toString()}`,
    { signal }
  );
  if (response.data.data === null) return { ...response.data, data: [] };
  if (!Array.isArray(response.data.data)) throw new Error("Invalid link list");
  return response.data;
};

export const createShortUrl = async (
  data: CreateShortUrlRequest
): Promise<ShortUrl> => {
  const response = await apiClient.post<ShortUrl>("/short-urls", data);
  return response.data;
};

export const getShortUrl = async (code: string, domain: string) => {
  const response = await apiClient.get<Omit<ShortUrl, "short_code" | "domain"> & { code: string }>(
    `/short-urls/${encodeURIComponent(code)}`,
    { params: { domain } }
  );
  return response.data;
};

export const deleteShortUrl = async (
  code: string,
  domain?: string
): Promise<void> => {
  const params = new URLSearchParams();
  if (domain) {
    params.append("domain", domain);
  }
  await apiClient.delete(
    `/short-urls/${encodeURIComponent(code)}?${params.toString()}`
  );
};

export const updateShortUrl = async (
  code: string,
  data: UpdateShortUrlRequest,
  domain?: string
): Promise<ShortUrl> => {
  const params = new URLSearchParams();
  if (domain) {
    params.append("domain", domain);
  }
  const response = await apiClient.patch<ShortUrl>(
    `/short-urls/${encodeURIComponent(code)}?${params.toString()}`,
    data
  );
  return response.data;
};
