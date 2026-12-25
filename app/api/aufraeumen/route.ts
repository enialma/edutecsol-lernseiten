// Tägliches Aufräumen (Zeitplan in vercel.json): löscht Assistent-Gespräche nach Ablauf der Aufbewahrungsfrist.
// Durch den Auslöser «schedule/v1beta» in vercel.json hat diese Funktion auf Vercel keine öffentliche Adresse.
import { handleSchedule } from "@vercel/schedules";
import { loescheAbgelaufene } from "@/lib/assistent";

export const POST = handleSchedule(async () => {
  console.log("aufraeumen: abgelaufene Gespräche gelöscht:", await loescheAbgelaufene());
});
