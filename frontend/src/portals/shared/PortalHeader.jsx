import { Link, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useAuth } from '../../app/AuthContext.jsx';
import { Badge, BrandLogo, Button } from '../../shared/components/ui/index.js';
import NotificationBell from '../../shared/components/feedback/NotificationBell.jsx';

export default function PortalHeader({ portalLabel, badgeTone = 'success' }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <header className="bg-white/95 backdrop-blur border-b border-gray-200/80 sticky top-0 z-20 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link to="/" className="inline-flex items-center shrink-0">
            <BrandLogo size="sm" />
          </Link>
          <Badge tone={badgeTone} className="hidden sm:inline-flex">
            {portalLabel}
          </Badge>
        </div>
        <div className="flex items-center gap-3">
          <NotificationBell />
          <div className="hidden sm:block text-right">
            <p className="text-sm font-semibold text-ink-primary leading-tight">{user?.full_name}</p>
            <p className="text-xs text-ink-muted">{user?.email}</p>
          </div>
          <Button variant="outline" size="sm" onClick={handleLogout}>
            <LogOut className="w-4 h-4 sm:mr-1.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
