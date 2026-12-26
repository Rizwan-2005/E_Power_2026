import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, RefreshCw, ShieldAlert, XCircle } from 'lucide-react';
import PortalHeader from './PortalHeader.jsx';
import { Badge, Button, Card } from '../../shared/components/ui/index.js';
import { InlineAlert, useToast } from '../../shared/components/feedback/index.js';
import { useAuth, getHomeRouteForUser } from '../../app/AuthContext.jsx';

export default function PendingGatePage({ roleType }) {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [checking, setChecking] = useState(false);

  const isVendor = roleType === 'VENDOR';
  const profile = isVendor ? user?.vendor_profile : user?.delivery_profile;
  const status = isVendor ? profile?.approval_status : profile?.verification_status;
  const approvedLabel = isVendor ? 'APPROVED' : 'VERIFIED';

  const handleRefresh = async () => {
    setChecking(true);
    try {
      const updated = await refreshUser();
      const nextRoute = getHomeRouteForUser(updated);
      const nextStatus = isVendor
        ? updated?.vendor_profile?.approval_status
        : updated?.delivery_profile?.verification_status;
      if (nextStatus === approvedLabel) {
        showToast({ message: 'Your account has been approved!', tone: 'success' });
        navigate(nextRoute, { replace: true });
      } else {
        showToast({ message: `Current status: ${nextStatus || 'PENDING'}`, tone: 'info' });
      }
    } catch (err) {
      showToast({ message: err.message || 'Could not refresh status.', tone: 'error' });
    } finally {
      setChecking(false);
    }
  };

  const isRejected = status === 'REJECTED';
  const isSuspended = status === 'SUSPENDED';
  const Icon = isRejected ? XCircle : isSuspended ? ShieldAlert : Clock;
  const tone = isRejected || isSuspended ? 'danger' : 'warning';

  return (
    <div className="min-h-screen bg-surface-canvas flex flex-col">
      <PortalHeader portalLabel={isVendor ? 'Vendor Portal' : 'Delivery App'} badgeTone={tone} />
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <Card className="max-w-lg w-full p-8 text-center">
          <div
            className={`mx-auto w-14 h-14 rounded-2xl flex items-center justify-center mb-4 ${
              tone === 'danger' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'
            }`}
          >
            <Icon className="w-7 h-7" strokeWidth={1.75} />
          </div>
          <Badge tone={tone} className="mb-3">
            {status || 'PENDING'}
          </Badge>
          <h1 className="text-2xl font-bold text-ink-primary">
            {isSuspended
              ? 'Account Suspended'
              : isRejected
                ? 'Application Rejected'
                : isVendor
                  ? 'Store Approval Pending'
                  : 'Verification Pending'}
          </h1>
          <p className="text-sm text-ink-secondary mt-2">
            {isSuspended
              ? 'Your access has been temporarily suspended by an administrator.'
              : isRejected
                ? 'Your registration was reviewed and could not be approved at this time.'
                : isVendor
                  ? 'An administrator is reviewing your vendor profile. Your dashboard will unlock as soon as you are approved.'
                  : 'An administrator is verifying your delivery partner details before you can accept deliveries.'}
          </p>

          {profile?.rejection_reason && (
            <InlineAlert tone="error" title="Administrator note" className="mt-5 text-left">
              {profile.rejection_reason}
            </InlineAlert>
          )}

          <div className="mt-6 text-left bg-surface-canvas rounded-xl border border-gray-200 p-4 text-sm space-y-1.5">
            <p>
              <span className="text-ink-muted">Name:</span>{' '}
              <span className="font-medium text-ink-primary">{user?.full_name}</span>
            </p>
            <p>
              <span className="text-ink-muted">Email:</span>{' '}
              <span className="font-medium text-ink-primary">{user?.email}</span>
            </p>
            {isVendor ? (
              <p>
                <span className="text-ink-muted">Business:</span>{' '}
                <span className="font-medium text-ink-primary">{profile?.business_name}</span>
              </p>
            ) : (
              <p>
                <span className="text-ink-muted">Vehicle:</span>{' '}
                <span className="font-medium text-ink-primary">{profile?.vehicle_type}</span>
              </p>
            )}
          </div>

          <Button onClick={handleRefresh} loading={checking} className="w-full mt-6">
            <RefreshCw className="w-4 h-4 mr-2" />
            Check Approval Status
          </Button>
        </Card>
      </main>
    </div>
  );
}
