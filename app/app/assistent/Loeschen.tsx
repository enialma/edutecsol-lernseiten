"use client";
import { useState } from "react";
import { useFormStatus } from "react-dom";

function Ja() {
  const { pending } = useFormStatus();
  return <button className="btn small ghost as-ja" disabled={pending}>{pending ? "Wird gelöscht …" : "Ja, löschen"}</button>;
}

/** Löschen mit Rückfrage an Ort und Stelle. was: Beschreibung für Bildschirmleser, z. B. «Rabatte» löschen. */
export default function Loeschen({ action, id, text = "Löschen", was }: { action: (fd: FormData) => Promise<void>; id?: number; text?: string; was: string }) {
  const [frage, setFrage] = useState(false);
  if (!frage) return <button type="button" className="btn small ghost" aria-label={was} onClick={() => setFrage(true)}>{text}</button>;
  return (
    <form action={action} className="as-frage" aria-label={was}>
      {id !== undefined && <input type="hidden" name="id" value={id} />}
      <Ja />
      <button type="button" className="btn small ghost" autoFocus onClick={() => setFrage(false)}>Abbrechen</button>
    </form>
  );
}
