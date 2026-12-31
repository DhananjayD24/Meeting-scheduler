import axios from "axios";
import { QueryClient, useQuery, useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
export const cache = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
const endpoint = (import.meta.env.VITE_API_URL || "")
  .trim()
  .replace(/\/+$/, "");
export const apiBase = endpoint.endsWith("/api") ? endpoint : endpoint + "/api";
export const api = axios.create({ baseURL: apiBase, timeout: 15000 });
const routingError =
  "Unexpected API response. Check the backend URL and /api routing.";
function readResponse({ data, status, config }) {
  if (status === 204) return;
  // Static hosts sometimes return the SPA document with HTTP 200 for unknown API paths.
  if (!data || typeof data !== "object") throw new Error(routingError);
  if (
    ["/auth/login", "/auth/register"].includes(config.url) &&
    (!data.token || !data.user?.username)
  )
    throw new Error(routingError);
  if (config.url === "/me" && !data.username) throw new Error(routingError);
  if (
    config.method === "get" &&
    (["/events", "/bookings"].includes(config.url) ||
      /^\/book\/[^/]+\/[^/]+\/slots$/.test(config.url)) &&
    !Array.isArray(data)
  )
    throw new Error(routingError);
  return data;
}
api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem("token");
  if (token && !config.url.startsWith("/book/"))
    config.headers.Authorization = "Bearer " + token;
  return config;
});
api.interceptors.response.use(readResponse, (e) => {
  if (e.response?.status === 401 && e.config.headers.Authorization) {
    sessionStorage.removeItem("token");
    location.replace("/");
  }
  // Hosting providers may return { error: { code, message } }. React needs text.
  const detail = e.response?.data?.error;
  if (typeof detail === "string" && detail) e.message = detail;
  else if (e.response?.status === 404) e.message = routingError;
  else if (typeof detail?.message === "string") e.message = detail.message;
  else e.message = "Could not reach the server. Please try again.";
  return Promise.reject(e);
});
export function useRead(url, params, options) {
  return useQuery({
    queryKey: [url, params],
    queryFn: () => api.get(url, { params }),
    ...options,
  });
}
export function useSave(fn, done, onError) {
  return useMutation({
    mutationFn: fn,
    onSuccess: done,
    onError: (e) => {
      toast.error(e.message);
      onError?.(e);
    },
  });
}
