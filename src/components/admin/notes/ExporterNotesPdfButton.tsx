"use client";

import { useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/**
 * Téléchargement du relevé PDF des notes (`/api/notes/export-pdf`). Le PDF
 * est généré côté serveur ; ce bouton ne fait que le récupérer. Désactivé
 * tant que le site et la classe ne sont pas choisis (le semestre a toujours
 * une valeur sur la page Notes).
 */
export function ExporterNotesPdfButton({
  siteId,
  classeId,
  semestre,
  option,
}: {
  siteId: number | null;
  classeId: number | null;
  semestre: 1 | 2;
  option: string | null;
}) {
  const [chargement, setChargement] = useState(false);
  const pret = siteId !== null && classeId !== null;

  async function telecharger() {
    if (!pret || chargement) return;
    setChargement(true);
    try {
      const params = new URLSearchParams({ site: String(siteId), classe: String(classeId), semestre: String(semestre) });
      if (option) params.set("option", option);
      const res = await fetch(`/api/notes/export-pdf?${params}`);

      if (!res.ok) {
        toast.error((await res.text()) || "Impossible de générer le PDF des notes.");
        return;
      }

      const disposition = res.headers.get("Content-Disposition") ?? "";
      const nomFichier = disposition.match(/filename="?([^"]+)"?/)?.[1] ?? "Notes.pdf";

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const lien = document.createElement("a");
      lien.href = url;
      lien.download = nomFichier;
      document.body.appendChild(lien);
      lien.click();
      lien.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast.success("Relevé des notes téléchargé.");
    } catch {
      toast.error("Erreur réseau lors du téléchargement.");
    } finally {
      setChargement(false);
    }
  }

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={telecharger}
      disabled={!pret || chargement}
      title={pret ? "Télécharger le relevé des notes en PDF" : "Choisissez un site et une classe pour exporter"}
    >
      {chargement ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
      {chargement ? "Génération…" : "Exporter PDF"}
    </Button>
  );
}
