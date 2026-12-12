import { redirect } from "next/navigation";
import { getParentSession } from "@/lib/session-parent";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { contactReference, indiceTelephone } from "@/lib/parent-telephone";
import { ParentsAuthPanel } from "@/components/parents/ParentsAuthPanel";
import { VerifierTelephoneForm } from "@/components/parents/VerifierTelephoneForm";

/**
 * Vérification unique du numéro du parent (audit sécurité 2026-11-30, E2) —
 * pour les comptes créés avant la correction avec le seul matricule. Le
 * tableau de bord redirige ici tant que la session n'est pas vérifiée.
 */
export default async function VerifierTelephoneParentPage() {
  const session = await getParentSession();
  if (!session.matricule) redirect("/portail-parents");
  if (session.telephoneVerifie) redirect("/portail-parents/dashboard");

  const supabaseAdmin = createServiceRoleClient();
  const { data: eleve } = await supabaseAdmin
    .from("eleves")
    .select("contact_parent, contact_parent_2")
    .eq("matricule", session.matricule)
    .maybeSingle();
  const indice = indiceTelephone(contactReference(eleve?.contact_parent, eleve?.contact_parent_2));

  return (
    <div className="min-h-screen flex">
      <ParentsAuthPanel />
      <div className="w-full lg:w-1/2 flex items-center justify-center px-6 py-12 bg-surface">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-gray-100 p-8 sm:p-10">
          <p className="text-primary text-xs font-bold uppercase tracking-widest mb-2">Vérification de sécurité</p>
          <h1 className="text-3xl font-bold text-gray-900 mb-3">Confirmez votre numéro</h1>
          <p className="text-gray-500 text-sm mb-8 leading-relaxed">
            Pour protéger les informations de votre enfant, saisissez le numéro de téléphone que vous avez donné à
            l&apos;école lors de l&apos;inscription. Cette vérification n&apos;est demandée qu&apos;une seule fois.
          </p>
          <VerifierTelephoneForm indice={indice} />
        </div>
      </div>
    </div>
  );
}
