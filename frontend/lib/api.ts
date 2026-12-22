const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, data.error || "Request failed");
  }
  return data as T;
}

export function fileUrl(id: string) {
  return `${API}/v1/files/${id}/content`;
}

export function mcpUrl() {
  return `${API.replace(/\/$/, "")}/mcp`;
}

export type Me = {
  userid: string;
  is_admin: boolean;
  actor_type: string;
  full_name?: string;
  email?: string;
  phone?: string;
  job_title?: string;
  location?: string;
};

export type Space = {
  id: string;
  name: string;
  page_count: number;
  database_count: number;
  file_count: number;
};

export type Hit = {
  object_type: string;
  id: string;
  title: string;
  snippet: string;
  space_id: string;
  space_name: string;
  score: number;
  section: string | null;
  heading_anchor: string | null;
  file_page: number | null;
  parent_path: string[];
  actor_type: string;
  actor_name: string;
  updated_at: string;
};

export type SearchResponse = {
  rewritten_query: string;
  rewrite_failed: boolean;
  hits: Hit[];
  answer?: {
    spans: {
      text: string;
      citation: {
        object_type: string;
        id: string;
        title: string;
        parent_path: string[];
        section: string | null;
        heading_anchor: string | null;
        file_page: number | null;
      };
    }[];
  };
};

export function objectHref(type: string, id: string, anchor?: string | null) {
  const base =
    type === "page" ? `/pages/${id}` :
    type === "record" ? `/records/${id}` :
    type === "database" ? `/databases/${id}` :
    `/files/${id}`;
  return anchor ? `${base}#${anchor}` : base;
}
