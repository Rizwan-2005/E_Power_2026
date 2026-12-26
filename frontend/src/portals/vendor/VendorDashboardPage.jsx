import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Boxes,
  Building2,
  ClipboardList,
  Clock,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Package,
  Plus,
  Store as StoreIcon,
  Trash2,
  X,
} from 'lucide-react';
import { VendorInventoryPanel, VendorProductsPanel } from './VendorCatalogPanels.jsx';
import VendorOrdersPanel from './VendorOrdersPanel.jsx';
import LocationPicker from '../../shared/components/maps/LocationPicker.jsx';
import { useAuth } from '../../app/AuthContext.jsx';
import { apiClient } from '../../shared/api/client.js';
import { ENDPOINTS } from '../../shared/api/endpoints.js';
import { mapServerErrorsToForm } from '../../shared/schemas/auth.js';
import { storeFormSchema, vendorProfileSchema } from '../../shared/schemas/store.js';
import {
  Badge,
  BrandLogo,
  Button,
  Card,
  ConfirmDialog,
  Input,
  Modal,
  Select,
  Textarea,
} from '../../shared/components/ui/index.js';
import FormField from '../../shared/components/forms/FormField.jsx';
import {
  EmptyState,
  ErrorState,
  InlineAlert,
  LoadingSpinner,
  useToast,
} from '../../shared/components/feedback/index.js';
import { formatCurrency } from '../../shared/utils/format.js';
import { cn } from '../../shared/utils/cn.js';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function statusTone(status) {
  if (status === 'APPROVED') return 'success';
  if (status === 'PENDING') return 'warning';
  return 'danger';
}

const NAV_ITEMS = [
  { key: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { key: 'orders', label: 'Orders', Icon: ClipboardList },
  { key: 'stores', label: 'My Stores', Icon: StoreIcon },
  { key: 'products', label: 'Products', Icon: Package },
  { key: 'inventory', label: 'Inventory', Icon: Boxes },
  { key: 'hours', label: 'Operating Hours', Icon: Clock },
  { key: 'profile', label: 'Vendor Profile', Icon: Building2 },
];

export default function VendorDashboardPage() {
  const { user, logout, refreshUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [section, setSection] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [stores, setStores] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedStoreId, setSelectedStoreId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [storeModalOpen, setStoreModalOpen] = useState(false);
  const [editingStore, setEditingStore] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [hoursDraft, setHoursDraft] = useState([]);
  const [savingHours, setSavingHours] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [storesRes, catsRes] = await Promise.all([
        apiClient.get(ENDPOINTS.vendor.stores),
        apiClient.get(`${ENDPOINTS.public.categories}?type=STORE`),
      ]);
      const loadedStores = storesRes.data?.data?.items ?? [];
      setStores(loadedStores);
      setCategories(catsRes.data?.data?.items ?? []);
      setSelectedStoreId((prev) =>
        prev && loadedStores.some((s) => s.id === prev) ? prev : loadedStores[0]?.id || '',
      );
    } catch (err) {
      setError(err.message || 'Unable to load vendor dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeStore = stores.find((s) => s.id === selectedStoreId) || stores[0] || null;

  useEffect(() => {
    if (!activeStore) {
      setHoursDraft([]);
      return;
    }
    const existingByDay = new Map(
      (activeStore.operating_hours || []).map((h) => [h.day_of_week, h]),
    );
    setHoursDraft(
      DAYS.map((_, dayIdx) => {
        const entry = existingByDay.get(dayIdx);
        return {
          day_of_week: dayIdx,
          open_time: (entry?.open_time || '08:00').slice(0, 5),
          close_time: (entry?.close_time || '22:00').slice(0, 5),
          is_closed: Boolean(entry?.is_closed),
        };
      }),
    );
  }, [activeStore]);

  const storeForm = useForm({
    resolver: zodResolver(storeFormSchema),
    defaultValues: {
      name: '',
      category: '',
      description: '',
      phone: '',
      email: '',
      address_line: '',
      city: '',
      state: '',
      postal_code: '',
      latitude: 12.9716,
      longitude: 77.5946,
      delivery_radius_km: 5,
      min_order_amount: 0,
    },
  });

  const profileForm = useForm({
    resolver: zodResolver(vendorProfileSchema),
    values: {
      business_name: user?.vendor_profile?.business_name || '',
      business_license_no: user?.vendor_profile?.business_license_no || '',
      tax_id: user?.vendor_profile?.tax_id || '',
    },
  });

  const openCreateStore = () => {
    setEditingStore(null);
    storeForm.reset({
      name: '',
      category: categories[0]?.id || '',
      description: '',
      phone: '',
      email: '',
      address_line: '',
      city: '',
      state: '',
      postal_code: '',
      latitude: 12.9716,
      longitude: 77.5946,
      delivery_radius_km: 5,
      min_order_amount: 0,
    });
    setStoreModalOpen(true);
  };

  const openEditStore = (store) => {
    setEditingStore(store);
    storeForm.reset({
      name: store.name,
      category: store.category || '',
      description: store.description || '',
      phone: store.phone || '',
      email: store.email || '',
      address_line: store.address_line,
      city: store.city,
      state: store.state,
      postal_code: store.postal_code,
      latitude: Number(store.latitude),
      longitude: Number(store.longitude),
      delivery_radius_km: Number(store.delivery_radius_km),
      min_order_amount: Number(store.min_order_amount),
    });
    setStoreModalOpen(true);
  };

  const onSaveStore = async (values) => {
    try {
      const payload = { ...values, category: values.category || null };
      if (editingStore) {
        await apiClient.patch(ENDPOINTS.vendor.storeDetail(editingStore.id), payload);
        showToast({ message: 'Store updated successfully.', tone: 'success' });
      } else {
        await apiClient.post(ENDPOINTS.vendor.stores, payload);
        showToast({
          message: 'Store registered and submitted for administrator approval.',
          tone: 'success',
        });
      }
      setStoreModalOpen(false);
      await loadData();
    } catch (err) {
      mapServerErrorsToForm(err.errors, storeForm.setError);
      showToast({ message: err.message || 'Could not save store.', tone: 'error' });
    }
  };

  const handleToggleOpen = async (store) => {
    try {
      const res = await apiClient.patch(ENDPOINTS.vendor.storeStatus(store.id), {
        is_open: !store.is_open,
      });
      showToast({ message: res.data?.message || 'Store status updated.', tone: 'success' });
      await loadData();
    } catch (err) {
      showToast({ message: err.message || 'Cannot change store status.', tone: 'error' });
    }
  };

  const handleDeleteStore = async () => {
    if (!deleteTarget) return;
    try {
      await apiClient.delete(ENDPOINTS.vendor.storeDetail(deleteTarget.id));
      showToast({ message: 'Store deleted.', tone: 'success' });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast({ message: err.message || 'Could not delete store.', tone: 'error' });
    }
  };

  const handleSaveHours = async () => {
    if (!activeStore) return;
    setSavingHours(true);
    try {
      await apiClient.put(ENDPOINTS.vendor.storeHours(activeStore.id), { hours: hoursDraft });
      showToast({ message: 'Operating hours saved.', tone: 'success' });
      await loadData();
    } catch (err) {
      showToast({ message: err.message || 'Could not save operating hours.', tone: 'error' });
    } finally {
      setSavingHours(false);
    }
  };

  const onSaveProfile = async (values) => {
    try {
      await apiClient.patch(ENDPOINTS.vendor.profile, values);
      await refreshUser();
      showToast({ message: 'Vendor profile updated.', tone: 'success' });
    } catch (err) {
      mapServerErrorsToForm(err.errors, profileForm.setError);
      showToast({ message: err.message || 'Could not update profile.', tone: 'error' });
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const approvedCount = stores.filter((s) => s.approval_status === 'APPROVED').length;
  const openCount = stores.filter((s) => s.approval_status === 'APPROVED' && s.is_open).length;
  const pendingCount = stores.filter((s) => s.approval_status === 'PENDING').length;

  return (
    <div className="min-h-screen bg-surface-canvas flex">
      {/* Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-30 w-60 bg-white border-r border-gray-200 flex flex-col transition-transform lg:static lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="h-16 px-4 border-b border-gray-200 flex items-center justify-between">
          <div className="flex flex-col leading-none">
            <BrandLogo size="sm" />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-brand-800 pl-9 -mt-0.5">
              Vendor Portal
            </span>
          </div>
          <button
            type="button"
            className="lg:hidden p-1.5 rounded-lg text-ink-muted hover:bg-gray-100"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setSection(key);
                setSidebarOpen(false);
              }}
              className={cn(
                'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                section === key
                  ? 'bg-brand-50 text-brand-800'
                  : 'text-ink-secondary hover:bg-gray-50 hover:text-ink-primary',
              )}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-gray-200 space-y-3">
          <div className="text-xs">
            <p className="font-semibold text-ink-primary truncate">
              {user?.vendor_profile?.business_name}
            </p>
            <p className="text-ink-muted truncate">{user?.email}</p>
          </div>
          <Button variant="outline" size="sm" className="w-full" onClick={handleLogout}>
            <LogOut className="w-4 h-4 mr-1.5" />
            Sign Out
          </Button>
        </div>
      </aside>

      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/30 z-20 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-gray-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="lg:hidden p-2 rounded-lg text-ink-secondary hover:bg-gray-100"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-lg font-semibold text-ink-primary capitalize">{section}</h1>
          </div>
          <Button size="sm" onClick={openCreateStore}>
            <Plus className="w-4 h-4 mr-1.5" />
            Register Store
          </Button>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-6xl w-full mx-auto space-y-6">
          {loading ? (
            <LoadingSpinner label="Loading your stores..." />
          ) : error ? (
            <ErrorState message={error} onRetry={loadData} />
          ) : section === 'overview' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Card className="p-5">
                  <p className="text-xs font-medium text-ink-muted">Total Stores</p>
                  <p className="text-2xl font-bold text-ink-primary mt-1 tabular-nums">
                    {stores.length}
                  </p>
                </Card>
                <Card className="p-5">
                  <p className="text-xs font-medium text-ink-muted">Approved &amp; Open</p>
                  <p className="text-2xl font-bold text-brand-800 mt-1 tabular-nums">
                    {openCount} / {approvedCount}
                  </p>
                </Card>
                <Card className="p-5">
                  <p className="text-xs font-medium text-ink-muted">Pending Approval</p>
                  <p className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">
                    {pendingCount}
                  </p>
                </Card>
              </div>

              {stores.length === 0 ? (
                <Card className="p-6">
                  <EmptyState
                    icon={StoreIcon}
                    title="Register your first store"
                    description="Add your store location, category, and operating hours. Once approved by an admin, customers can discover it."
                    actionLabel="Register Store"
                    onAction={openCreateStore}
                  />
                </Card>
              ) : (
                <Card className="p-5 space-y-3">
                  <h2 className="text-base font-semibold text-ink-primary">Store Status</h2>
                  <div className="divide-y divide-gray-100">
                    {stores.map((store) => (
                      <div
                        key={store.id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-semibold text-ink-primary">{store.name}</p>
                            <Badge tone={statusTone(store.approval_status)}>
                              {store.approval_status}
                            </Badge>
                            {store.approval_status === 'APPROVED' && (
                              <Badge tone={store.is_open ? 'success' : 'neutral'}>
                                {store.is_open ? 'Open' : 'Closed'}
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-ink-muted mt-1 flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5" />
                            {store.address_line}, {store.city}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={store.approval_status !== 'APPROVED'}
                            onClick={() => handleToggleOpen(store)}
                          >
                            {store.is_open ? 'Close Store' : 'Open Store'}
                          </Button>
                          <Button size="sm" variant="secondary" onClick={() => openEditStore(store)}>
                            Edit
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              )}
            </>
          ) : section === 'stores' ? (
            stores.length === 0 ? (
              <Card className="p-6">
                <EmptyState
                  icon={StoreIcon}
                  title="No stores yet"
                  description="Register a store to manage its location, status, and operating hours."
                  actionLabel="Register Store"
                  onAction={openCreateStore}
                />
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {stores.map((store) => (
                  <Card key={store.id} className="p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-semibold text-ink-primary">{store.name}</h3>
                          <p className="text-xs text-ink-muted">
                            {store.category_name || 'Uncategorized'} · Radius {store.delivery_radius_km} km
                          </p>
                        </div>
                        <Badge tone={statusTone(store.approval_status)}>
                          {store.approval_status}
                        </Badge>
                      </div>
                      <p className="text-sm text-ink-secondary">
                        {store.address_line}, {store.city}, {store.state} {store.postal_code}
                      </p>
                      <p className="text-xs text-ink-muted tabular-nums">
                        Min order: {formatCurrency(store.min_order_amount)} · Coords:{' '}
                        {store.latitude}, {store.longitude}
                      </p>
                      {store.rejection_reason && (
                        <InlineAlert tone="error" className="text-xs">
                          {store.rejection_reason}
                        </InlineAlert>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-gray-100">
                      <Button
                        size="sm"
                        variant={store.is_open ? 'outline' : 'primary'}
                        disabled={store.approval_status !== 'APPROVED'}
                        onClick={() => handleToggleOpen(store)}
                      >
                        {store.is_open ? 'Set Closed' : 'Set Open'}
                      </Button>
                      <div className="flex items-center gap-2">
                        <Button size="sm" variant="secondary" onClick={() => openEditStore(store)}>
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-red-700 hover:bg-red-50"
                          onClick={() => setDeleteTarget(store)}
                          aria-label={`Delete ${store.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )
          ) : section === 'orders' ? (
            <VendorOrdersPanel />
          ) : section === 'products' ? (
            <VendorProductsPanel stores={stores} />
          ) : section === 'inventory' ? (
            <VendorInventoryPanel />
          ) : section === 'hours' ? (
            !activeStore ? (
              <Card className="p-6">
                <EmptyState
                  icon={Clock}
                  title="Select or register a store first"
                  description="Operating hours are configured per store."
                  actionLabel="Register Store"
                  onAction={openCreateStore}
                />
              </Card>
            ) : (
              <Card className="p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-ink-primary">Operating Hours</h2>
                    <p className="text-xs text-ink-muted">Configure daily opening and closing times.</p>
                  </div>
                  <Select
                    className="sm:w-64"
                    value={activeStore.id}
                    onChange={(e) => setSelectedStoreId(e.target.value)}
                  >
                    {stores.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-2.5">
                  {hoursDraft.map((row, idx) => (
                    <div
                      key={row.day_of_week}
                      className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center p-3 rounded-xl bg-surface-canvas border border-gray-200"
                    >
                      <span className="text-sm font-medium text-ink-primary">{DAYS[idx]}</span>
                      <label className="inline-flex items-center gap-2 text-sm text-ink-secondary">
                        <input
                          type="checkbox"
                          checked={row.is_closed}
                          onChange={(e) =>
                            setHoursDraft((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, is_closed: e.target.checked } : item,
                              ),
                            )
                          }
                          className="rounded border-gray-300 text-brand-800 focus:ring-brand-800"
                        />
                        Closed
                      </label>
                      <Input
                        type="time"
                        disabled={row.is_closed}
                        value={row.open_time}
                        onChange={(e) =>
                          setHoursDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, open_time: e.target.value } : item,
                            ),
                          )
                        }
                      />
                      <Input
                        type="time"
                        disabled={row.is_closed}
                        value={row.close_time}
                        onChange={(e) =>
                          setHoursDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, close_time: e.target.value } : item,
                            ),
                          )
                        }
                      />
                    </div>
                  ))}
                </div>

                <div className="flex justify-end">
                  <Button onClick={handleSaveHours} loading={savingHours}>
                    Save Operating Hours
                  </Button>
                </div>
              </Card>
            )
          ) : (
            <Card className="p-6 max-w-2xl">
              <h2 className="text-base font-semibold text-ink-primary mb-4">Vendor Business Profile</h2>
              <form onSubmit={profileForm.handleSubmit(onSaveProfile)} className="space-y-4">
                <FormField
                  id="vp-name"
                  label="Business name"
                  required
                  error={profileForm.formState.errors.business_name?.message}
                >
                  <Input id="vp-name" {...profileForm.register('business_name')} />
                </FormField>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField id="vp-lic" label="Business license number">
                    <Input id="vp-lic" {...profileForm.register('business_license_no')} />
                  </FormField>
                  <FormField id="vp-tax" label="Tax / GST ID">
                    <Input id="vp-tax" {...profileForm.register('tax_id')} />
                  </FormField>
                </div>
                <div className="flex justify-end">
                  <Button type="submit" loading={profileForm.formState.isSubmitting}>
                    Save Profile
                  </Button>
                </div>
              </form>
            </Card>
          )}
        </main>
      </div>

      {/* Create / Edit Store Modal */}
      <Modal
        open={storeModalOpen}
        onClose={() => setStoreModalOpen(false)}
        title={editingStore ? 'Edit Store' : 'Register New Store'}
        description={
          editingStore
            ? 'Update store details and delivery coverage.'
            : 'New stores start as pending until approved by an administrator.'
        }
        className="max-w-xl"
      >
        <form onSubmit={storeForm.handleSubmit(onSaveStore)} className="space-y-3.5 max-h-[70vh] overflow-y-auto pr-1">
          <FormField id="st-name" label="Store name" required error={storeForm.formState.errors.name?.message}>
            <Input id="st-name" {...storeForm.register('name')} />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField id="st-cat" label="Store category">
              <Select id="st-cat" {...storeForm.register('category')}>
                <option value="">Select category</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField id="st-phone" label="Store phone">
              <Input id="st-phone" {...storeForm.register('phone')} />
            </FormField>
          </div>
          <FormField id="st-desc" label="Description">
            <Textarea id="st-desc" rows={2} {...storeForm.register('description')} />
          </FormField>
          <FormField id="st-addr" label="Address" required error={storeForm.formState.errors.address_line?.message}>
            <Input id="st-addr" {...storeForm.register('address_line')} />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField id="st-city" label="City" required error={storeForm.formState.errors.city?.message}>
              <Input id="st-city" {...storeForm.register('city')} />
            </FormField>
            <FormField id="st-state" label="State" required error={storeForm.formState.errors.state?.message}>
              <Input id="st-state" {...storeForm.register('state')} />
            </FormField>
            <FormField id="st-pin" label="Postal code" required error={storeForm.formState.errors.postal_code?.message}>
              <Input id="st-pin" {...storeForm.register('postal_code')} />
            </FormField>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium text-ink-primary">Store location pin</p>
            <LocationPicker
              lat={storeForm.watch('latitude')}
              lon={storeForm.watch('longitude')}
              heightClass="h-44"
              onChange={({ lat, lon, address }) => {
                storeForm.setValue('latitude', lat, { shouldValidate: true });
                storeForm.setValue('longitude', lon, { shouldValidate: true });
                if (address) {
                  if (address.address_line1) storeForm.setValue('address_line', address.address_line1);
                  if (address.city) storeForm.setValue('city', address.city);
                  if (address.state) storeForm.setValue('state', address.state);
                  if (address.postcode) storeForm.setValue('postal_code', address.postcode);
                }
              }}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField id="st-lat" label="Latitude" required error={storeForm.formState.errors.latitude?.message}>
              <Input id="st-lat" type="number" step="0.000001" {...storeForm.register('latitude')} />
            </FormField>
            <FormField id="st-lng" label="Longitude" required error={storeForm.formState.errors.longitude?.message}>
              <Input id="st-lng" type="number" step="0.000001" {...storeForm.register('longitude')} />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField
              id="st-rad"
              label="Delivery radius (km)"
              required
              error={storeForm.formState.errors.delivery_radius_km?.message}
            >
              <Input id="st-rad" type="number" step="0.5" {...storeForm.register('delivery_radius_km')} />
            </FormField>
            <FormField
              id="st-min"
              label="Min order (INR)"
              required
              error={storeForm.formState.errors.min_order_amount?.message}
            >
              <Input id="st-min" type="number" step="1" {...storeForm.register('min_order_amount')} />
            </FormField>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
            <Button variant="outline" size="sm" onClick={() => setStoreModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={storeForm.formState.isSubmitting}>
              {editingStore ? 'Save Changes' : 'Submit Store'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteStore}
        title={`Delete ${deleteTarget?.name}?`}
        description="This permanently removes the store and its operating hours."
        confirmLabel="Delete Store"
      />
    </div>
  );
}
