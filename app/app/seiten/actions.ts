"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { auth } from "@/auth";
import { importBeispiele } from "@/lib/beispiele";
import { deletePage, duplicatePage, getPage, setCoach, setLoesung, setDesign, setFassung, setShare, setVisibility, updateTitle } from "@/lib/pages";
import { setPageGruppen } from "@/lib/gruppen";
import { isSwissOnly } from "@/lib/users";
import { designWaehlbar, istDesign, istSchritte } from "@/lib/designs";
import { entferneAuftrag, nachbessernLaeuft } from "@/lib/auftraege";

/** Zuordnung einer Seite zu Klassen und Gruppen (Checkboxen «gruppe» auf der Detailseite). */
export async function pageGruppenAction(fd: FormData) {
  const { userId, isAdmin } = await who();
  const id = Number(fd.get("id"));
  const page = await getPage(id, userId, isAdmin);
  if (!page || (!isAdmin && page.user_id !== userId)) throw new Error("Keine Berechtigung.");
  const groupIds = fd.getAll("gruppe").map(Number).filter((n) => Number.isInteger(n) && n > 0);
  await setPageGruppen(id, page.user_id, groupIds);
  revalidatePath(`/app/seiten/${id}`);
  revalidatePath("/app/seiten");
  revalidatePath("/app/gruppen");
}

/** KI-Lerncoach einer Seite ein-/ausschalten, Stil und Anbieter setzen. */
export async function coachAction(fd: FormData) {
  const { userId, isAdmin } = await who();
  const id = Number(fd.get("id"));
  const stil = ["streng", "gestuft", "erklaer"].includes(String(fd.get("stil"))) ? String(fd.get("stil")) : "gestuft";
  const provider = fd.get("provider") === "claude" && !(await isSwissOnly(userId)) ? "claude" : "infomaniak";
  const on = fd.get("on") === "1";
  const n = await setCoach(id, userId, isAdmin, { on, stil, provider });
  console.log("coachAction", { id, userId, isAdmin, on, stil, provider, rawOn: fd.get("on"), updated: n });
  revalidatePath(`/app/seiten/${id}`);
}

async function who() {
  const s = await auth();
  if (!s?.user?.id) throw new Error("Nicht angemeldet.");
  return { userId: Number(s.user.id), isAdmin: s.user.role === "admin" };
}

export async function deletePageAction(fd: FormData) {
  const { userId, isAdmin } = await who();
  await deletePage(Number(fd.get("id")), userId, isAdmin);
  redirect("/app/seiten");
}

export async function shareAction(fd: FormData) {
  const { userId, isAdmin } = await who();
  const id = Number(fd.get("id"));
  await setShare(id, userId, isAdmin, fd.get("on") === "1");
  revalidatePath(`/app/seiten/${id}`);
}

/** Lösungen über den Freigabelink zeigen oder ausblenden. */
export async function loesungAction(fd: FormData) {
  const { userId, isAdmin } = await who();
  const id = Number(fd.get("id"));
  await setLoesung(id, userId, isAdmin, fd.get("on") === "1");
  revalidatePath(`/app/seiten/${id}`);
}

/** Design einer Seite wechseln (nur CSS, Inhalt und Fassungen bleiben). */
export async function designAction(fd: FormData) {
  const { userId, isAdmin } = await who();
  const id = Number(fd.get("id"));
  const design = fd.get("design");
  if (!istDesign(design)) throw new Error("Unbekanntes Design.");
  const page = await getPage(id, userId, isAdmin);
  if (!page || !designWaehlbar(page) || istSchritte(design) !== istSchritte(page.design)) throw new Error("Für diese Seite lässt sich das Design nicht wechseln.");
  await setDesign(id, userId, isAdmin, design);
  revalidatePath(`/app/seiten/${id}`);
}

/** Eine ältere oder neuere Fassung wieder aktivieren (Nachbessern). */
export async function fassungAction(fd: FormData) {
  const { userId, isAdmin } = await who();
  const id = Number(fd.get("id"));
  // Während einer Nachbesserung gesperrt (sie würde sonst beim Speichern scheitern)
  if (await nachbessernLaeuft(id)) return;
  await setFassung(id, userId, isAdmin, Number(fd.get("fassung")));
  revalidatePath(`/app/seiten/${id}`);
}

/** Fehlgeschlagenen oder beendeten Hintergrund-Auftrag ausblenden (Sammlung, Karte «Nachbessern»). */
export async function auftragEntfernenAction(fd: FormData) {
  const { userId, isAdmin } = await who();
  await entferneAuftrag(Number(fd.get("auftrag")), userId, isAdmin);
  const page = Number(fd.get("id"));
  if (page) revalidatePath(`/app/seiten/${page}`);
  const bild = Number(fd.get("bild"));
  if (bild) revalidatePath(`/app/bilder/${bild}`);
  revalidatePath("/app/seiten");
  revalidatePath("/app/bilder");
  revalidatePath("/app");
}

export async function visibilityAction(fd: FormData) {
  const { userId, isAdmin } = await who();
  const id = Number(fd.get("id"));
  const v = fd.get("v");
  await setVisibility(id, userId, isAdmin, v === "all" ? "all" : v === "school" ? "school" : "private");
  revalidatePath(`/app/seiten/${id}`);
  revalidatePath("/app/seiten");
}

export async function renameAction(fd: FormData) {
  const { userId, isAdmin } = await who();
  const id = Number(fd.get("id"));
  const title = String(fd.get("title") ?? "").trim();
  if (title) await updateTitle(id, userId, isAdmin, title);
  revalidatePath(`/app/seiten/${id}`);
}

export async function importBeispieleAction() {
  const { userId, isAdmin } = await who();
  if (!isAdmin) throw new Error("Nur für Admins.");
  const h = await headers();
  await importBeispiele(userId, `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`);
  revalidatePath("/app/seiten");
}

export async function copyAction(fd: FormData) {
  const { userId, isAdmin } = await who();
  const newId = await duplicatePage(Number(fd.get("id")), userId, isAdmin);
  if (newId) redirect(`/app/seiten/${newId}`);
}
