import Link from "next/link";

export default function NotFound() {
  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden px-6">
      <div className="app-backdrop">
        <div className="app-grid" />
        <div className="app-noise" />
      </div>
      <section className="anim-rise relative z-10 max-w-lg text-center">
        <p className="font-mono text-[11px] uppercase tracking-[0.24em] text-amber-brand">
          erreur 404
        </p>
        <h1 className="mt-4 font-display text-[clamp(2.2rem,7vw,3.6rem)] font-extrabold leading-[1.02] tracking-[-0.03em] text-white">
          Cette route n’existe pas
        </h1>
        <p className="mt-4 text-[14.5px] leading-relaxed text-mist-400">
          La page demandée ne fait pas partie du périmètre fonctionnel de la plateforme. Revenez au
          chat, au comparateur ou au tableau de bord des métriques.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
          <Link href="/" className="btn-primary rounded-xl px-5 py-2.5 text-[13.5px]">
            Retour au chat
          </Link>
          <Link href="/comparateur" className="btn-ghost rounded-xl px-5 py-2.5 text-[13.5px] text-mist-200">
            Comparateur
          </Link>
          <Link href="/metriques" className="btn-ghost rounded-xl px-5 py-2.5 text-[13.5px] text-mist-200">
            Métriques
          </Link>
        </div>
      </section>
    </main>
  );
}
