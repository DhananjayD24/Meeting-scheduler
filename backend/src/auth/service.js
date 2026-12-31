import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { db, env, fail } from "../core.js";
export function profile({ username, email, timezone }) {
  return { username, email, timezone };
}
export function session(user) {
  return {
    user: profile(user),
    token: jwt.sign({ id: user.id, v: user.version }, env.JWT_SECRET, {
      expiresIn: "12h",
    }),
  };
}
export async function register({ password, ...data }) {
  return session(
    await db.user.create({
      data: { ...data, passwordHash: await bcrypt.hash(password, 12) },
    }),
  );
}
export async function login({ email, password }) {
  const user = await db.user.findUnique({ where: { email } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash)))
    fail(401, "Invalid email or password");
  return session(user);
}
export async function protect(req, res, next) {
  let claims;
  try {
    claims = jwt.verify(
      req.get("Authorization")?.match(/^Bearer (.+)$/)?.[1],
      env.JWT_SECRET,
      { algorithms: ["HS256"] },
    );
  } catch {
    fail(401, "Please sign in");
  }
  const user = await db.user.findUnique({ where: { id: claims.id } });
  if (!user || claims.v !== user.version) fail(401, "Session expired");
  req.user = user;
  next();
}
