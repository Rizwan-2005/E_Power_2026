import { useCallback, useEffect, useState } from 'react';
import { MapPin, Plus, Trash2, User } from 'lucide-react';
import CustomerLayout from './CustomerLayout.jsx';
import { useAuth } from '../../app/AuthContext.jsx';
import { apiClient } from '../../shared/api/client.js';
import { ENDPOINTS } from '../../shared/api/endpoints.js';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Input,
  Modal,
} from '../../shared/components/ui/index.js';
import FormField from '../../shared/components/forms/FormField.jsx';
import {
  EmptyState,
  ErrorState,
  LoadingSpinner,
  useToast,
} from '../../shared/components/feedback/index.js';
import LocationPicker from '../../shared/components/maps/LocationPicker.jsx';
import { cn } from '../../shared/utils/cn.js';

export default function CustomerAccountPage() {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState('profile');
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [addresses, setAddresses] = useState([]);
  const [loadingAddr, setLoadingAddr] = useState(false);
  const [addrError, setAddrError] = useState('');
  const [addrModal, setAddrModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [addrForm, setAddrForm] = useState({
    label: 'Home',
    recipient_name: user?.full_name || '',
    phone: user?.phone || '',
    line1: '',
    line2: '',
    landmark: '',
    city: '',
    state: '',
    postal_code: '',
    latitude: '',
    longitude: '',
    is_default: false,
  });

  const loadAddresses = useCallback(async () => {
    setLoadingAddr(true);
    setAddrError('');
    try {
      const res = await apiClient.get(ENDPOINTS.addresses.list);
      setAddresses(res.data?.data?.items ?? []);
    } catch (err) {
      setAddrError(err.message || 'Unable to load addresses.');
    } finally {
      setLoadingAddr(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'addresses') loadAddresses();
  }, [tab, loadAddresses]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await apiClient.patch(ENDPOINTS.auth.me, { full_name: fullName, phone });
      await refreshUser();
      showToast({ message: 'Profile updated.', tone: 'success' });
    } catch (err) {
      showToast({ message: err.message || 'Could not update profile.', tone: 'error' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCreateAddress = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...addrForm,
        latitude: addrForm.latitude === '' ? null : addrForm.latitude,
        longitude: addrForm.longitude === '' ? null : addrForm.longitude,
      };
      await apiClient.post(ENDPOINTS.addresses.list, payload);
      showToast({ message: 'Address saved.', tone: 'success' });
      setAddrModal(false);
      await loadAddresses();
    } catch (err) {
      showToast({ message: err.message || 'Could not save address.', tone: 'error' });
    }
  };

  const handleDeleteAddress = async () => {
    if (!deleteTarget) return;
    try {
      await apiClient.delete(ENDPOINTS.addresses.detail(deleteTarget.id));
      showToast({ message: 'Address deleted.', tone: 'success' });
      setDeleteTarget(null);
      await loadAddresses();
    } catch (err) {
      showToast({ message: err.message || 'Could not delete address.', tone: 'error' });
    }
  };

  const handleSetDefault = async (id) => {
    try {
      await apiClient.post(ENDPOINTS.addresses.setDefault(id));
      showToast({ message: 'Default address updated.', tone: 'success' });
      await loadAddresses();
    } catch (err) {
      showToast({ message: err.message || 'Could not update default address.', tone: 'error' });
    }
  };

  return (
    <CustomerLayout>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <h1 className="text-2xl font-bold text-ink-primary">My Account</h1>

        <div className="flex items-center gap-2 border-b border-gray-200">
          {[
            { key: 'profile', label: 'Profile', Icon: User },
            { key: 'addresses', label: 'Saved Addresses', Icon: MapPin },
          ].map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={cn(
                'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors',
                tab === key
                  ? 'border-brand-800 text-brand-800'
                  : 'border-transparent text-ink-secondary hover:text-ink-primary',
              )}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {tab === 'profile' ? (
          <Card className="p-6 max-w-xl">
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <FormField id="pf-email" label="Email address">
                <Input id="pf-email" value={user?.email || ''} disabled />
              </FormField>
              <FormField id="pf-name" label="Full name" required>
                <Input id="pf-name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
              </FormField>
              <FormField id="pf-phone" label="Phone number">
                <Input id="pf-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </FormField>
              <div className="flex justify-end">
                <Button type="submit" loading={savingProfile}>Save Changes</Button>
              </div>
            </form>
          </Card>
        ) : (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" onClick={() => setAddrModal(true)}>
                <Plus className="w-4 h-4 mr-1.5" />
                Add Address
              </Button>
            </div>
            {loadingAddr ? (
              <LoadingSpinner label="Loading addresses..." />
            ) : addrError ? (
              <Card className="p-6"><ErrorState message={addrError} onRetry={loadAddresses} /></Card>
            ) : addresses.length === 0 ? (
              <Card className="p-6">
                <EmptyState
                  icon={MapPin}
                  title="No saved addresses yet"
                  description="Add a delivery address for faster checkout."
                  actionLabel="Add Address"
                  onAction={() => setAddrModal(true)}
                />
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {addresses.map((addr) => (
                  <Card key={addr.id} className="p-5 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-ink-primary">{addr.label}</span>
                        {addr.is_default && <Badge tone="success">Default</Badge>}
                      </div>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(addr)}
                        className="p-1.5 text-ink-muted hover:text-red-700"
                        aria-label="Delete address"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-sm text-ink-primary">{addr.recipient_name} · {addr.phone}</p>
                    <p className="text-sm text-ink-secondary">
                      {addr.line1}
                      {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.state} {addr.postal_code}
                    </p>
                    {!addr.is_default && (
                      <Button size="sm" variant="outline" onClick={() => handleSetDefault(addr.id)}>
                        Set as Default
                      </Button>
                    )}
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <Modal open={addrModal} onClose={() => setAddrModal(false)} title="Add Delivery Address" className="max-w-xl">
        <form onSubmit={handleCreateAddress} className="space-y-3 max-h-[72vh] overflow-y-auto pr-1">
          <LocationPicker
            lat={addrForm.latitude}
            lon={addrForm.longitude}
            heightClass="h-40"
            onChange={({ lat, lon, address }) => {
              setAddrForm((prev) => ({
                ...prev,
                latitude: lat,
                longitude: lon,
                ...(address?.address_line1 ? { line1: address.address_line1 } : {}),
                ...(address?.city ? { city: address.city } : {}),
                ...(address?.state ? { state: address.state } : {}),
                ...(address?.postcode ? { postal_code: address.postcode } : {}),
              }));
            }}
          />
          <div className="grid grid-cols-2 gap-3">
            <FormField id="a-label" label="Label" required>
              <Input id="a-label" value={addrForm.label} onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })} required />
            </FormField>
            <FormField id="a-phone" label="Phone" required>
              <Input id="a-phone" value={addrForm.phone} onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })} required />
            </FormField>
          </div>
          <FormField id="a-rec" label="Recipient name" required>
            <Input id="a-rec" value={addrForm.recipient_name} onChange={(e) => setAddrForm({ ...addrForm, recipient_name: e.target.value })} required />
          </FormField>
          <FormField id="a-l1" label="Address line 1" required>
            <Input id="a-l1" value={addrForm.line1} onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })} required />
          </FormField>
          <FormField id="a-l2" label="Landmark / line 2">
            <Input id="a-l2" value={addrForm.line2} onChange={(e) => setAddrForm({ ...addrForm, line2: e.target.value })} />
          </FormField>
          <div className="grid grid-cols-3 gap-3">
            <FormField id="a-city" label="City" required>
              <Input id="a-city" value={addrForm.city} onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })} required />
            </FormField>
            <FormField id="a-state" label="State" required>
              <Input id="a-state" value={addrForm.state} onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })} required />
            </FormField>
            <FormField id="a-pin" label="Postal code" required>
              <Input id="a-pin" value={addrForm.postal_code} onChange={(e) => setAddrForm({ ...addrForm, postal_code: e.target.value })} required />
            </FormField>
          </div>
          <label className="inline-flex items-center gap-2 text-sm pt-1">
            <input
              type="checkbox"
              checked={addrForm.is_default}
              onChange={(e) => setAddrForm({ ...addrForm, is_default: e.target.checked })}
              className="rounded border-gray-300 text-brand-800"
            />
            Set as default address
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setAddrModal(false)}>Cancel</Button>
            <Button type="submit" size="sm">Save Address</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteAddress}
        title="Delete this address?"
        description="This saved address will be removed from your account."
        confirmLabel="Delete Address"
      />
    </CustomerLayout>
  );
}
