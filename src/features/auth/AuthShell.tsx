import { CheckCircle2 } from 'lucide-react';
import { BRAND } from '@/constants/brand';
import { BrandLogo } from '@/components/common/BrandLogo';
import { cn } from '@/lib/utils';

const HIGHLIGHTS = [
  { title: 'Quotation to invoice in one flow', text: 'CRM, hire agreements, LPOs and invoices share one quotation number.' },
  { title: 'Fleet you can trust', text: 'Every machine with its TPC certificate, documents, QR and live status.' },
  { title: 'Delivery and return, proven', text: 'Delivery notes, MQD photos and collection notes with QR confirmation.' },
  { title: 'Built for your whole team', text: 'Branches, roles and permissions, from sales to the site supervisor.' },
];

/** Login and sign-up layout: a brand panel with what AxleOps does (large screens) and the form card. */
export function AuthShell({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="flex min-h-screen bg-background">
      <aside
        className="relative hidden w-[44%] max-w-[640px] flex-col justify-between overflow-hidden p-10 text-white lg:flex xl:p-14"
        style={{ background: `linear-gradient(150deg, ${BRAND.colors.primary} 0%, #4338ca 55%, ${BRAND.colors.accent} 100%)` }}
      >
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.12]"
          style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize: '22px 22px' }} />
        <div aria-hidden className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
        <div className="relative">
          <div className="inline-flex rounded-2xl bg-white/95 px-3 py-2 shadow-lg shadow-indigo-950/20">
            <BrandLogo size="md" subtitle={BRAND.tagline} />
          </div>
        </div>
        <div className="relative space-y-8">
          <div>
            <h1 className="text-3xl font-semibold leading-tight tracking-tight xl:text-4xl">
              Run your equipment rental business from one place.
            </h1>
            <p className="mt-3 max-w-md text-base text-indigo-100">
              From the first quotation to the machine coming back to the yard.
            </p>
          </div>
          <ul className="space-y-4">
            {HIGHLIGHTS.map((h) => (
              <li key={h.title} className="flex gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
                <div>
                  <p className="text-sm font-semibold">{h.title}</p>
                  <p className="text-sm text-indigo-100/90">{h.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-indigo-100/70">© {BRAND.year} {BRAND.name}. All rights reserved.</p>
      </aside>
      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
        <div className={cn('w-full', wide ? 'max-w-lg' : 'max-w-md')}>
          <div className="mb-8 flex justify-center lg:hidden">
            <BrandLogo size="lg" subtitle={BRAND.tagline} />
          </div>
          <div className="rounded-2xl border border-border bg-card p-6 shadow-pop sm:p-8">{children}</div>
          <p className="mt-6 text-center text-xs text-muted-foreground/80 lg:hidden">© {BRAND.year} {BRAND.name}. All rights reserved.</p>
        </div>
      </main>
    </div>
  );
}

