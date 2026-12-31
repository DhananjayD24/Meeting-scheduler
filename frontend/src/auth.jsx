import { createContext, useContext, useState } from "react";
import { api, cache, useRead, useSave } from "./api";
import { Brand, Zone, local, State } from "./ui";
export const Auth = createContext(null);
export function Session({ children }) {
  const [signed, set] = useState(() => {
    const token = sessionStorage.getItem("token");
    if (token === "undefined" || token === "null") {
      sessionStorage.removeItem("token");
      return false;
    }
    return !!token;
  });
  const me = useRead("/me", undefined, { enabled: signed });
  const logout = useSave(
    () => api.post("/auth/logout"),
    () => {
      sessionStorage.removeItem("token");
      cache.clear();
      set(false);
    },
  );
  if (!signed)
    return (
      <SignIn
        done={({ token, user }) => {
          sessionStorage.setItem("token", token);
          cache.setQueryData(["/me", undefined], user);
          set(true);
        }}
      />
    );
  return (
    <State query={me}>
      {(user) => (
        <Auth.Provider value={{ user, logout: () => logout.mutate() }}>
          {children}
        </Auth.Provider>
      )}
    </State>
  );
}
export const useAuth = () => useContext(Auth);
function SignIn({ done }) {
  const [signup, toggle] = useState(false);
  const [timezone, set] = useState(local);
  const save = useSave(
    (fields) => api.post(signup ? "/auth/register" : "/auth/login", fields),
    done,
  );
  return (
    <main className="mx-auto max-w-md px-4 py-[9vh]">
      <Brand />
      <form
        className="panel mt-8"
        onSubmit={(e) => {
          e.preventDefault();
          const data = Object.fromEntries(new FormData(e.currentTarget));
          if (signup) data.timezone = timezone;
          save.mutate(data);
        }}
      >
        <h1>{signup ? "Create your account" : "Welcome back"}</h1>
        {signup && (
          <label>
            Username
            <input
              name="username"
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              maxLength={60}
              required
              placeholder="e.g. mira"
            />
            <small>
              Used on public links. Lowercase letters, numbers and hyphens.
            </small>
          </label>
        )}
        <label>
          Email
          <input type="email" name="email" autoComplete="email" required />
        </label>
        <label>
          Password
          <input
            type="password"
            name="password"
            autoComplete={signup ? "new-password" : "current-password"}
            minLength={8}
            required
            placeholder="At least 8 characters"
          />
        </label>
        {signup && <Zone value={timezone} onChange={set} />}
        <button className="primary" disabled={save.isPending}>
          {signup ? "Create account" : "Sign in"}
        </button>
        <button
          type="button"
          className="border-0 text-teal-800"
          onClick={() => toggle(!signup)}
        >
          {signup ? "Already registered? Sign in" : "Create an account"}
        </button>
      </form>
    </main>
  );
}
