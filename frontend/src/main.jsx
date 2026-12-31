import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "react-hot-toast";
import { cache } from "./api";
import { Session } from "./auth";
import Book from "./guest/Book";
import Dashboard from "./host/Dashboard";
import "./style.css";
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
