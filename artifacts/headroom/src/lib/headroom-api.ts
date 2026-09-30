export interface HeadroomUser {
  id: string;
  email: string | null;
  user_metadata: {
    full_name?: string;
    name?: string;
    avatar_url?: string;
    picture?: string;
  };
}

interface Session {
  user: HeadroomUser;
  access_token: string;
}

interface AuthResult {
  data: { session: Session | null };
  error: Error | null;
}

function toUser(value: Record<string, unknown>): HeadroomUser {
  return {
    id: String(value.id),
    email: typeof value.email === "string" ? value.email : null,
    user_metadata: {
      full_name: typeof value.firstName === "string" && typeof value.lastName === "string"
        ? `${value.firstName} ${value.lastName}`.trim()
        : typeof value.firstName === "string" ? value.firstName : undefined,
      avatar_url: typeof value.profileImageUrl === "string" ? value.profileImageUrl : undefined,
    },
  };
}

async function request<T>(path: string, init: RequestInit = {}): Promise<{ data: T | null; error: Error | null }> {
  try {
    const response = await fetch(path, { credentials: "include", ...init });
    const data = (await response.json().catch(() => null)) as T | null;
    if (!response.ok) {
      const message = data && typeof data === "object" && "error" in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${response.status})`;
      return { data: null, error: new Error(message) };
    }
    return { data, error: null };
  } catch (error) {
    return { data: null, error: error instanceof Error ? error : new Error("Network request failed") };
  }
}

const getAuth = async (): Promise<AuthResult> => {
  const result = await request<{ user: Record<string, unknown> | null }>("/api/auth/user");
  return {
    data: { session: result.data?.user ? { user: toUser(result.data.user), access_token: "native-session" } : null },
    error: result.error,
  };
};

const auth = {
  getSession: getAuth,
  onAuthStateChange(callback: (event: string, session: Session | null) => void) {
    let active = true;
    void getAuth().then((result) => {
      if (active) callback("INITIAL_SESSION", result.data.session);
    });
    return { data: { subscription: { unsubscribe: () => { active = false; } } } };
  },
  async signOut() {
    await fetch("/api/logout?returnTo=/", { credentials: "include" });
    try {
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const key = sessionStorage.key(i);
        if (key?.startsWith("headroom:coach-pending:")) sessionStorage.removeItem(key);
      }
    } catch {
      // Signing out must still work when browser storage is disabled.
    }
    window.dispatchEvent(new Event("headroom:auth"));
    return { error: null };
  },
};

const emailAuth = {
  request(email: string, name?: string) {
    return request<{ sent: true }>("/api/email-auth/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, ...(name ? { name } : {}) }),
    });
  },
  verify(email: string, code: string) {
    return request<{ user: Record<string, unknown> }>("/api/email-auth/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, code }),
    });
  },
  reviewerSession(code: string) {
    return request<{ user: Record<string, unknown> }>("/api/reviewer/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
  },
};

const functions = {
  async invoke(name: string, options: { body?: Record<string, unknown> } = {}): Promise<{ data: any; error: Error | null }> {
    return request<any>(`/api/headroom/functions/${name}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(options.body ?? {}),
    });
  },
};

function table(name: string): any {
  let operation: "select" | "insert" | "update" = "select";
  let payload: unknown;
  const filters: Record<string, unknown> = {};
  let sort: { column: string; ascending: boolean } | null = null;
  let limitValue: number | null = null;
  const builder = {
    select(selection?: string) {
      operation = "select";
      void selection;
      return builder;
    },
    insert(value: unknown) {
      operation = "insert";
      payload = value;
      return builder;
    },
    update(value: unknown) {
      operation = "update";
      payload = value;
      return builder;
    },
    eq(column: string, value: unknown) {
      filters[column] = value;
      return builder;
    },
    order(column: string, options?: { ascending?: boolean }) {
      sort = { column, ascending: options?.ascending ?? true };
      return builder;
    },
    limit(value: number) {
      limitValue = value;
      return builder;
    },
    async maybeSingle() {
      const result = await run();
      return { data: Array.isArray(result.data) ? result.data[0] ?? null : result.data, error: result.error };
    },
    then(resolve: (value: { data: unknown; error: Error | null }) => unknown) {
      return run().then(resolve);
    },
  };
  async function run() {
    if (operation === "insert") {
      return request(`/api/headroom/table/${name}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    }
    if (operation === "update") {
      const id = filters.id;
      const updatePath = name === "interventions"
        ? `/api/headroom/interventions/${encodeURIComponent(String(id))}`
        : `/api/headroom/table/${name}/${encodeURIComponent(String(id))}`;
      return request(updatePath, {
        method: name === "interventions" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(payload && typeof payload === "object" ? payload : {}),
          ...filters,
        }),
      });
    }
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) query.set(key, String(value));
    if (sort) {
      query.set("order", sort.column);
      query.set("ascending", String(sort.ascending));
    }
    if (limitValue !== null) query.set("limit", String(limitValue));
    return request(`/api/headroom/table/${name}?${query}`);
  }
  return builder;
}

export const headroomApi = { auth, emailAuth, functions, from: table };

export async function login(returnTo = "/") {
  window.location.href = `/api/google/login?returnTo=${encodeURIComponent(returnTo)}`;
}