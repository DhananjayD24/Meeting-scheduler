import { app } from "./app.js";
import { env, db } from "./core.js";
const server = app.listen(env.PORT, () =>
  console.log("Listening on", env.PORT),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => server.close(() => db.$disconnect()));
