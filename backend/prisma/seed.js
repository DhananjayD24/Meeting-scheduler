import { PrismaClient } from "@prisma/client";
import { randomBytes } from "node:crypto";
import bcrypt from "bcrypt";
const db = new PrismaClient();
try {
  const password = randomBytes(15).toString("base64url");
  const username = "mira";
  if (await db.user.findUnique({ where: { username } }))
    console.log("Existing mira account left unchanged.");
  else {
    await db.user.create({
      data: {
        username,
        email: "mira@example.test",
        timezone: "Asia/Kolkata",
        passwordHash: await bcrypt.hash(password, 12),
        hours: {
          create: [1, 2, 3, 4, 5].flatMap((weekday) => [
            { weekday, start: 540, end: 720 },
            { weekday, start: 840, end: 1020 },
          ]),
        },
        events: {
          create: [
            {
              title: "Intro call",
              description:
                "A short conversation to get to know each other and discuss next steps.",
              slug: "intro",
              duration: 30,
            },
            { title: "Design review", slug: "review", duration: 45 },
          ],
        },
      },
    });
    console.log("Demo sign-in: mira@example.test", password);
  }
} finally {
  await db.$disconnect();
}
