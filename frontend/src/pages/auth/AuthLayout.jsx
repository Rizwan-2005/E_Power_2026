import { Link } from 'react-router-dom';
import { ShieldCheck, Store, Truck } from 'lucide-react';
import { BrandLogo } from '../../shared/components/ui/index.js';

export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="min-h-screen bg-marketplace-pattern flex flex-col lg:flex-row">
      <div className="hidden lg:flex lg:w-[44%] bg-hero-forest text-white p-12 flex-col justify-between relative overflow-hidden">
        <div
          className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-white/5 pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute top-16 -right-12 w-48 h-48 rounded-full bg-brand-500/10 pointer-events-none"
          aria-hidden="true"
        />
        <div className="relative z-10">
          <Link to="/" className="inline-flex items-center">
            <BrandLogo tone="light" size="lg" showSubtitle />
          </Link>
          <h2 className="text-3xl font-bold tracking-tight mt-14 leading-tight">
            Your neighborhood marketplace, connected in real time.
          </h2>
          <p className="text-green-100 mt-4 text-base max-w-md leading-relaxed">
            One platform uniting local shoppers, verified stores, independent delivery partners, and
            operations teams with secure role-based access.
          </p>
        </div>
        <div className="space-y-4 relative z-10">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
              <Store className="w-4 h-4 text-green-200" />
            </div>
            <div>
              <p className="text-sm font-semibold">Verified neighborhood stores</p>
              <p className="text-xs text-green-100/80">Every vendor is reviewed before going live.</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
              <Truck className="w-4 h-4 text-green-200" />
            </div>
            <div>
              <p className="text-sm font-semibold">Accountable last-mile delivery</p>
              <p className="text-xs text-green-100/80">Verified riders with live status transitions.</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 text-green-200" />
            </div>
            <div>
              <p className="text-sm font-semibold">Backend-enforced security</p>
              <p className="text-xs text-green-100/80">Short-lived JWT tokens &amp; HttpOnly sessions.</p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 flex flex-col justify-center items-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="flex items-center justify-center mb-6">
            <Link to="/" className="inline-flex">
              <BrandLogo tone="dark" layout="stacked" size="lg" />
            </Link>
          </div>
          <div className="bg-white rounded-2xl border border-gray-200/80 shadow-elevated p-6 sm:p-8">
            <div className="mb-6">
              <h1 className="text-2xl font-bold text-ink-primary tracking-tight">{title}</h1>
              {subtitle && <p className="text-sm text-ink-secondary mt-1">{subtitle}</p>}
            </div>
            {children}
          </div>
          {footer && <div className="mt-5 text-center text-sm text-ink-secondary">{footer}</div>}
        </div>
      </div>
    </div>
  );
}
