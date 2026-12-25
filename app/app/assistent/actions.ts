"use server";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { loescheAlleGespraeche, loescheGespraech } from "@/lib/assistent";

async function who(): Promise<number> {
  const s = await auth();
  if (!s?.user?.id) throw new Error("Nicht angemeldet.");
  return Number(s.user.id);
}

export async function loescheGespraechAction(fd: FormData) {
  const userId = await who();
  const id = Number(fd.get("id"));
  if (Number.isInteger(id) && id > 0) await loescheGespraech(id, userId);
  redirect("/app/assistent");
}

export async function loescheAlleAction() {
  await loescheAlleGespraeche(await who());
  redirect("/app/assistent");
}
