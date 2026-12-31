import axios from "axios";
import { QueryClient, useQuery, useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
export const cache = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
export const api = axios.create({ baseURL: "/api", timeout: 15000 });
api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem("token");
  if (token && !config.url.startsWith("/book/"))
    config.headers.Authorization = "Bearer " + token;
  return config;
});
api.interceptors.response.use(
  (r) => r.data,
  (e) => {
    if (e.response?.status === 401 && e.config.headers.Authorization) {
      sessionStorage.removeItem("token");
      location.replace("/");
    }
    e.message =
      e.response?.data?.error ||
      "Could not reach the server. Please try again.";
    return Promise.reject(e);
  },
);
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
