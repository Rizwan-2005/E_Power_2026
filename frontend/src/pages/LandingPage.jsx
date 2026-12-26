import { Link, Navigate } from 'react-router-dom';
import { Activity, ArrowRight, Bike, ShoppingBag, Store, ShieldCheck } from 'lucide-react';
import { useAuth, getHomeRouteForUser } from '../app/AuthContext.jsx';
import { Button, BrandLogo, Card } from '../shared/components/ui/index.js';
import { LoadingSpinner } from '../shared/components/feedback/index.js';

export default function LandingPage() {
  const { user, isAuthenticated, initializing } = useAuth();

  if (initializing) {
    return (
      <div className="min-h-screen bg-surface-canvas flex items-center justify-center">
        <LoadingSpinner label="Loading localEpower..." />
      </div>
    );
  }

  if (isAuthenticated && user) {
    return <Navigate to={getHomeRouteForUser(user)} replace />;
  }

  return (
    <div className="min-h-screen bg-surface-canvas flex flex-col">
      <header className="bg-white/95 backdrop-blur border-b border-gray-200/80 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="inline-flex items-center">
            <BrandLogo size="md" />
          </Link>
          <div className="flex items-center gap-2.5">
            <Link
              to="/status"
              className="hidden sm:inline-flex items-center text-sm font-medium text-ink-secondary hover:text-ink-primary px-2.5"
            >
              <Activity className="w-4 h-4 mr-1.5" />
              System Status
            </Link>
            <Link to="/login">
              <Button variant="outline" size="sm">
                Sign In
              </Button>
            </Link>
            <Link to="/register">
              <Button size="sm">Get Started</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-12 flex-1 space-y-10">
        <Card className="p-8 sm:p-12 bg-brand-800 border-brand-900 text-white">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight max-w-2xl leading-tight">
            Neighborhood stores &amp; fast local delivery, unified on one secure platform.
          </h1>
          <p className="text-green-100 mt-4 max-w-xl text-base">
            Sign in or register as a customer, store owner, or delivery partner. Every role runs on
            its own protected dashboard backed by Django REST Framework &amp; JWT security.
          </p>
          <div className="flex flex-wrap gap-3 mt-7">
            <Link to="/register">
              <Button variant="secondary" size="lg" className="bg-white text-brand-900 hover:bg-green-50">
                Create Account
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </Link>
            <Link to="/login">
              <Button
                variant="outline"
                size="lg"
                className="bg-transparent border-white/30 text-white hover:bg-white/10"
              >
                Sign In
              </Button>
            </Link>
          </div>
        </Card>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { Icon: ShoppingBag, title: 'Customers', desc: 'Browse nearby stores, order fast, track live.' },
            { Icon: Store, title: 'Vendors', desc: 'Manage inventory, pricing, and incoming orders.' },
            { Icon: Bike, title: 'Delivery Partners', desc: 'Accept verified pickups and track earnings.' },
            { Icon: ShieldCheck, title: 'Administrators', desc: 'Approve partners, monitor orders, audit logs.' },
          ].map(({ Icon, title, desc }) => (
            <Card key={title} className="p-5">
              <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-800 flex items-center justify-center mb-3">
                <Icon className="w-5 h-5" />
              </div>
              <h2 className="text-[15px] font-semibold text-ink-primary">{title}</h2>
              <p className="text-sm text-ink-secondary mt-1">{desc}</p>
            </Card>
          ))}
        </div>
      </main>
    </div>
  );
}
