import { QueryClient, QueryFunction } from "@tanstack/react-query";
import type { Bill, Lead } from "@shared/schema";

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const text = (await res.text()) || res.statusText;
    throw new Error(`${res.status}: ${text}`);
  }
}

export async function apiRequest(
  method: string,
  url: string,
  data?: unknown | undefined,
): Promise<Response> {
  const res = await fetch(url, {
    method,
    headers: data ? { "Content-Type": "application/json" } : {},
    body: data ? JSON.stringify(data) : undefined,
    credentials: "include",
  });

  await throwIfResNotOk(res);
  return res;
}

type UnauthorizedBehavior = "returnNull" | "throw";
export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey }) => {
    const res = await fetch(queryKey.join("/") as string, {
      credentials: "include",
    });

    if (unauthorizedBehavior === "returnNull" && res.status === 401) {
      return null;
    }

    await throwIfResNotOk(res);
    return await res.json();
  };

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: "throw" }),
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: Infinity,
      retry: false,
    },
    mutations: {
      retry: false,
    },
  },
});

// Patch the already-loaded bill list in place. The full list is ~1 MB, so
// re-downloading it after every payment, edit or new bill made the app slow.
export function updateCachedBills(update: (bills: Bill[]) => Bill[]) {
  queryClient.setQueryData(["/api/bills"], (old: unknown) => {
    if (!old) return old; // Not loaded yet; it will be fetched fresh when first needed
    if (Array.isArray(old)) return update(old);
    const page = old as { data?: Bill[] };
    const data = update(page.data ?? []);
    return { ...page, data, total: data.length };
  });
}

// Same idea for the CRM lead sheet: every cell edit used to refetch the whole
// lead list. Patch the cached list instead so a save costs one small PATCH.
export function updateCachedLeads(update: (leads: Lead[]) => Lead[]) {
  queryClient.setQueryData(["/api/leads"], (old: unknown) => {
    if (!old) return old;
    if (Array.isArray(old)) return update(old);
    const page = old as { data?: Lead[] };
    const data = update(page.data ?? []);
    return { ...page, data, total: data.length };
  });
}
