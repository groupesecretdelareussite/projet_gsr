"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Phone, ArrowRight, LogOut } from "lucide-react";
import { verifierTelephoneParent, deconnexionParent } from "@/actions/auth-parent";
import { genererLienWhatsAppSupport } from "@/lib/constants";

/** Formulaire de vérification unique du numéro du parent (audit sécurité 2026-11-30, E2). */
export function VerifierTelephoneForm({ indice }: { indice: string | null }) {
  const [telephone, setTelephone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  if (!indice) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Aucun numéro de parent n&apos;est enregistré pour cet élève. Contactez l&apos;école pour le faire ajouter.
        </p>
        <a
          href={genererLienWhatsAppSupport("Bonjour Support GSR, aucun numéro de parent n'est enregistré pour mon enfant, je ne peux pas accéder au portail parents.")}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary hover:underline font-medium text-sm"
        >
          Contacter l&apos;école sur WhatsApp
        </a>
      </div>
    );
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await verifierTelephoneParent(telephone);
      if (result.error) {
        setError(result.error);
        return;
      }
      router.push("/portail-parents/dashboard");
      router.refresh();
    });
  }

  function handleDeconnexion() {
    startTransition(async () => {
      await deconnexionParent();
      router.push("/portail-parents");
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <label htmlFor="telephone" className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
          Numéro de téléphone du parent
        </label>
        <div className="relative">
          <input
            id="telephone"
            name="telephone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            value={telephone}
            onChange={(e) => setTelephone(e.target.value)}
            placeholder={indice}
            className="w-full pl-4 pr-11 py-3 border border-gray-200 rounded-lg text-sm text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition"
          />
          <Phone className="w-4 h-4 text-gray-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
        </div>
        <p className="text-xs text-gray-400 mt-1.5">
          Le numéro enregistré commence par <span className="font-semibold text-gray-600">{indice.replace(/[ •]+$/, "")}</span>.
          Saisissez-le en entier, avec ou sans +229.
        </p>
      </div>

      {error && <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{error}</p>}

      <button
        type="submit"
        disabled={isPending}
        className="w-full flex items-center justify-center gap-2 text-white font-semibold py-3.5 rounded-lg shadow-sm hover:shadow-md transition-all disabled:opacity-60 disabled:pointer-events-none bg-primary-gradient"
      >
        {isPending ? "Vérification..." : "Confirmer et accéder"}
        <ArrowRight className="w-4 h-4" />
      </button>

      <button
        type="button"
        onClick={handleDeconnexion}
        disabled={isPending}
        className="w-full inline-flex items-center justify-center gap-2 text-sm text-gray-500 hover:text-gray-700 transition-colors"
      >
        <LogOut className="w-4 h-4" /> Se déconnecter
      </button>
    </form>
  );
}
