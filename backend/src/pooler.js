import { randomBytes } from "node:crypto";

// Convert the direct URL in .env for Docker networks without IPv6.
// Never log the URL or send the credentials to an arbitrary host.
const url = new URL(process.env.DATABASE_URL);
const pooler = process.env.SUPABASE_POOLER_HOST;
const direct = /^db\.([a-z0-9]+)\.supabase\.co$/.exec(url.hostname);
const isPooler = (host) => /^[a-z0-9-]+\.pooler\.supabase\.com$/.test(host);
if (direct && pooler && isPooler(pooler)) {
  url.username += "." + direct[1];
  url.hostname = pooler;
  url.port = "5432";
}
if (!isPooler(url.hostname) || url.port !== "5432")
  throw Error(
    "Set SUPABASE_POOLER_HOST or use the Supabase session pooler URL with port 5432.",
  );
url.searchParams.set("sslmode", "require");
process.env.DATABASE_URL = url.href;
process.env.JWT_SECRET = randomBytes(32).toString("hex");
await import("./server.js");
