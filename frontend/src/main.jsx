import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "react-hot-toast";
import { cache, apiBase } from "./api";
import { Session } from "./auth";
import Book from "./guest/Book";
import Dashboard from "./host/Dashboard";
import "./style.css";

// Warm the API and its database connection without blocking the first render.
fetch(apiBase + "/health", {
  cache: "no-store",
  credentials: "omit",
  signal: AbortSignal.timeout?.(10000),
}).catch(() => {
  // A failed warm-up should not interrupt real requests.
});

createRoot(document.getElementById("root")).render(
  <QueryClientProvider client={cache}>
    <BrowserRouter>
      <Routes>
        <Route path="/book/:username/:slug" element={<Book />} />
        <Route
          path="*"
          element={
            <Session>
              <Dashboard />
            </Session>
          }
        />
      </Routes>
      <Toaster />
    </BrowserRouter>
  </QueryClientProvider>,
);
