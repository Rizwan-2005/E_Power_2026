import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bike,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  FolderTree,
  Percent,
  Plus,
  Settings,
  ShieldAlert,
  Store,
  Tag,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import {
  AdminAnalyticsPanel,
  AdminCommissionsPanel,
  AdminCouponsPanel,
  AdminOrdersPanel,
  AdminPaymentsPanel,
  AdminSettingsPanel,
} from './AdminOperationsPanels.jsx';
import PortalHeader from '../shared/PortalHeader.jsx';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Input,
  Modal,
  Select,
} from '../../shared/components/ui/index.js';
import FormField from '../../shared/components/forms/FormField.jsx';
import {
  EmptyState,
  ErrorState,
  LoadingSpinner,
  useToast,
} from '../../shared/components/feedback/index.js';
import { apiClient } from '../../shared/api/client.js';
import { ENDPOINTS } from '../../shared/api/endpoints.js';
import { formatDateTime } from '../../shared/utils/format.js';
import { cn } from '../../shared/utils/cn.js';

function statusTone(value) {
  if (value === 'APPROVED' || value === 'VERIFIED' || value === true) return 'success';
  if (value === 'PENDING') return 'warning';
  return 'danger';
}

const TABS = [
  { key: 'analytics', label: 'Analytics', Icon: BarChart3 },
  { key: 'vendors', label: 'Vendors', Icon: Store },
  { key: 'stores', label: 'Stores', Icon: Store },
  { key: 'categories', label: 'Categories', Icon: FolderTree },
  { key: 'orders', label: 'Orders', Icon: ClipboardList },
  { key: 'payments', label: 'Payments', Icon: CreditCard },
  { key: 'commissions', label: 'Commissions', Icon: Percent },
  { key: 'coupons', label: 'Coupons', Icon: Tag },
  { key: 'delivery', label: 'Riders', Icon: Bike },
  { key: 'users', label: 'Users', Icon: Users },
  { key: 'settings', label: 'Settings', Icon: Settings },
  { key: 'audit', label: 'Audit Logs', Icon: ClipboardList },
];

const SELF_MANAGED_TABS = new Set(['analytics', 'orders', 'payments', 'commissions', 'coupons', 'settings']);

export default function AdminDashboardPage() {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState('vendors');
  const [metrics, setMetrics] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [confirmState, setConfirmState] = useState(null);
  const [categoryModal, setCategoryModal] = useState(false);
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState('BOTH');
  const [catError, setCatError] = useState('');

  const loadMetrics = useCallback(async () => {
    try {
      const res = await apiClient.get(ENDPOINTS.auth.portalAdmin);
      setMetrics(res.data?.data?.metrics ?? null);
    } catch {
      // Tab loader surfaces explicit errors if unauthorized/unreachable
    }
  }, []);

  const loadTabData = useCallback(async (tab) => {
    if (SELF_MANAGED_TABS.has(tab)) {
      setLoading(false);
      setError('');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const endpointMap = {
        vendors: ENDPOINTS.admin.vendors,
        stores: ENDPOINTS.admin.stores,
        categories: ENDPOINTS.admin.categories,
        delivery: ENDPOINTS.admin.deliveryPartners,
        users: ENDPOINTS.admin.users,
        audit: ENDPOINTS.admin.auditLogs,
      };
      const res = await apiClient.get(endpointMap[tab]);
      setItems(res.data?.data?.items ?? []);
    } catch (err) {
      setError(err.message || 'Failed to load administrative records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  useEffect(() => {
    loadTabData(activeTab);
  }, [activeTab, loadTabData]);

  const executeAction = async (url, payload, method = 'post', successMsg = 'Action completed.') => {
    setActionLoading(true);
    try {
      const res = await apiClient[method](url, payload);
      showToast({ message: res.data?.message || successMsg, tone: 'success' });
      setConfirmState(null);
      await Promise.all([loadMetrics(), loadTabData(activeTab)]);
    } catch (err) {
      showToast({ message: err.message || 'Action failed.', tone: 'error' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateCategory = async (event) => {
    event.preventDefault();
    if (catName.trim().length < 2) {
      setCatError('Category name must be at least 2 characters.');
      return;
    }
    setCatError('');
    setActionLoading(true);
    try {
      await apiClient.post(ENDPOINTS.admin.categories, {
        name: catName.trim(),
        category_type: catType,
      });
      showToast({ message: 'Category created.', tone: 'success' });
      setCategoryModal(false);
      setCatName('');
      await loadTabData('categories');
    } catch (err) {
      setCatError(err.message || 'Could not create category.');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-canvas">
      <PortalHeader portalLabel="Platform Admin" badgeTone="info" />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="p-5">
            <p className="text-xs font-medium text-ink-muted">Total Users</p>
            <p className="text-2xl font-bold text-ink-primary mt-1 tabular-nums">
              {metrics?.total_users ?? '—'}
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-medium text-ink-muted">Pending Vendors</p>
            <p className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">
              {metrics?.pending_vendors ?? '—'}
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-medium text-ink-muted">Pending Riders</p>
            <p className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">
              {metrics?.pending_delivery_partners ?? '—'}
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-medium text-ink-muted">Approved Vendors</p>
            <p className="text-2xl font-bold text-brand-800 mt-1 tabular-nums">
              {metrics?.approved_vendors ?? '—'}
            </p>
          </Card>
        </div>

        <Card className="overflow-hidden">
          <div className="border-b border-gray-200 px-4 sm:px-6 pt-3 flex items-center justify-between gap-4 overflow-x-auto">
            <div className="flex items-center gap-1">
              {TABS.map(({ key, label, Icon }) => {
                const active = activeTab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveTab(key)}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap',
                      active
                        ? 'border-brand-800 text-brand-800'
                        : 'border-transparent text-ink-secondary hover:text-ink-primary',
                    )}
                  >
                    <Icon className="w-4 h-4" />
                    {label}
                  </button>
                );
              })}
            </div>
            {activeTab === 'categories' && (
              <Button size="sm" className="mb-2 shrink-0" onClick={() => setCategoryModal(true)}>
                <Plus className="w-4 h-4 mr-1" />
                Add Category
              </Button>
            )}
          </div>

          <div className="p-4 sm:p-6">
            {activeTab === 'analytics' ? (
              <AdminAnalyticsPanel />
            ) : activeTab === 'orders' ? (
              <AdminOrdersPanel />
            ) : activeTab === 'payments' ? (
              <AdminPaymentsPanel />
            ) : activeTab === 'commissions' ? (
              <AdminCommissionsPanel />
            ) : activeTab === 'coupons' ? (
              <AdminCouponsPanel />
            ) : activeTab === 'settings' ? (
              <AdminSettingsPanel />
            ) : loading ? (
              <LoadingSpinner label="Loading records..." />
            ) : error ? (
              <ErrorState message={error} onRetry={() => loadTabData(activeTab)} />
            ) : items.length === 0 ? (
              <EmptyState
                title="No records found"
                description="Records will appear here once created."
                actionLabel={activeTab === 'categories' ? 'Add Category' : undefined}
                onAction={activeTab === 'categories' ? () => setCategoryModal(true) : undefined}
              />
            ) : activeTab === 'vendors' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-ink-muted border-b border-gray-200">
                    <tr>
                      <th className="py-3 pr-4">Business</th>
                      <th className="py-3 pr-4">Owner</th>
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {items.map((vendor) => (
                      <tr key={vendor.id} className="hover:bg-gray-50">
                        <td className="py-3.5 pr-4">
                          <p className="font-semibold text-ink-primary">{vendor.business_name}</p>
                          <p className="text-xs text-ink-muted">
                            {vendor.business_license_no || 'No license provided'}
                          </p>
                        </td>
                        <td className="py-3.5 pr-4">
                          <p className="text-ink-primary">{vendor.user_full_name}</p>
                          <p className="text-xs text-ink-muted">{vendor.user_email}</p>
                        </td>
                        <td className="py-3.5 pr-4">
                          <Badge tone={statusTone(vendor.approval_status)}>
                            {vendor.approval_status}
                          </Badge>
                        </td>
                        <td className="py-3.5 text-right whitespace-nowrap space-x-2">
                          {vendor.approval_status !== 'APPROVED' && (
                            <Button
                              size="sm"
                              disabled={actionLoading}
                              onClick={() =>
                                executeAction(ENDPOINTS.admin.vendorApprove(vendor.id), {}, 'post', 'Vendor approved.')
                              }
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                              Approve
                            </Button>
                          )}
                          {vendor.approval_status === 'PENDING' && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={actionLoading}
                              onClick={() =>
                                setConfirmState({
                                  title: `Reject ${vendor.business_name}?`,
                                  description: 'Provide a clear reason visible to the vendor.',
                                  confirmLabel: 'Reject Vendor',
                                  requireReason: true,
                                  onConfirm: (reason) =>
                                    executeAction(ENDPOINTS.admin.vendorReject(vendor.id), { reason }),
                                })
                              }
                            >
                              <XCircle className="w-3.5 h-3.5 mr-1" />
                              Reject
                            </Button>
                          )}
                          {vendor.approval_status === 'APPROVED' && (
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={actionLoading}
                              onClick={() =>
                                setConfirmState({
                                  title: `Suspend ${vendor.business_name}?`,
                                  description: 'Suspending immediately revokes vendor portal access.',
                                  confirmLabel: 'Suspend Vendor',
                                  requireReason: true,
                                  onConfirm: (reason) =>
                                    executeAction(ENDPOINTS.admin.vendorSuspend(vendor.id), { reason }),
                                })
                              }
                            >
                              <ShieldAlert className="w-3.5 h-3.5 mr-1" />
                              Suspend
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : activeTab === 'stores' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-ink-muted border-b border-gray-200">
                    <tr>
                      <th className="py-3 pr-4">Store</th>
                      <th className="py-3 pr-4">Vendor</th>
                      <th className="py-3 pr-4">Location</th>
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {items.map((store) => (
                      <tr key={store.id} className="hover:bg-gray-50">
                        <td className="py-3.5 pr-4">
                          <p className="font-semibold text-ink-primary">{store.name}</p>
                          <p className="text-xs text-ink-muted">{store.category_name || 'Uncategorized'}</p>
                        </td>
                        <td className="py-3.5 pr-4 text-xs text-ink-secondary">
                          {store.vendor_business_name}
                        </td>
                        <td className="py-3.5 pr-4 text-xs text-ink-secondary">
                          {store.city}, {store.state}
                        </td>
                        <td className="py-3.5 pr-4">
                          <Badge tone={statusTone(store.approval_status)}>{store.approval_status}</Badge>
                        </td>
                        <td className="py-3.5 text-right whitespace-nowrap space-x-2">
                          {store.approval_status !== 'APPROVED' && (
                            <Button
                              size="sm"
                              disabled={actionLoading}
                              onClick={() =>
                                executeAction(ENDPOINTS.admin.storeApprove(store.id), {}, 'post', 'Store approved.')
                              }
                            >
                              Approve
                            </Button>
                          )}
                          {store.approval_status === 'PENDING' && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={actionLoading}
                              onClick={() =>
                                setConfirmState({
                                  title: `Reject ${store.name}?`,
                                  description: 'Provide a reason for rejecting this store.',
                                  confirmLabel: 'Reject Store',
                                  requireReason: true,
                                  onConfirm: (reason) =>
                                    executeAction(ENDPOINTS.admin.storeReject(store.id), { reason }),
                                })
                              }
                            >
                              Reject
                            </Button>
                          )}
                          {store.approval_status === 'APPROVED' && (
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={actionLoading}
                              onClick={() =>
                                setConfirmState({
                                  title: `Suspend ${store.name}?`,
                                  description: 'Store will immediately be hidden from customers.',
                                  confirmLabel: 'Suspend Store',
                                  requireReason: true,
                                  onConfirm: (reason) =>
                                    executeAction(ENDPOINTS.admin.storeSuspend(store.id), { reason }),
                                })
                              }
                            >
                              Suspend
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : activeTab === 'categories' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-ink-muted border-b border-gray-200">
                    <tr>
                      <th className="py-3 pr-4">Name</th>
                      <th className="py-3 pr-4">Slug</th>
                      <th className="py-3 pr-4">Type</th>
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {items.map((cat) => (
                      <tr key={cat.id} className="hover:bg-gray-50">
                        <td className="py-3 pr-4 font-semibold text-ink-primary">{cat.name}</td>
                        <td className="py-3 pr-4 text-xs text-ink-muted font-mono">{cat.slug}</td>
                        <td className="py-3 pr-4">
                          <Badge tone="neutral">{cat.category_type}</Badge>
                        </td>
                        <td className="py-3 pr-4">
                          <Badge tone={statusTone(cat.is_active)}>
                            {cat.is_active ? 'Active' : 'Inactive'}
                          </Badge>
                        </td>
                        <td className="py-3 text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-700 hover:bg-red-50"
                            onClick={() =>
                              setConfirmState({
                                title: `Delete category "${cat.name}"?`,
                                description: 'Categories linked to stores cannot be deleted until reassigned.',
                                confirmLabel: 'Delete Category',
                                onConfirm: () =>
                                  executeAction(ENDPOINTS.admin.categoryDetail(cat.id), {}, 'delete', 'Category deleted.'),
                              })
                            }
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : activeTab === 'delivery' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-ink-muted border-b border-gray-200">
                    <tr>
                      <th className="py-3 pr-4">Rider</th>
                      <th className="py-3 pr-4">Vehicle</th>
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {items.map((partner) => (
                      <tr key={partner.id} className="hover:bg-gray-50">
                        <td className="py-3.5 pr-4">
                          <p className="font-semibold text-ink-primary">{partner.user_full_name}</p>
                          <p className="text-xs text-ink-muted">{partner.user_email}</p>
                        </td>
                        <td className="py-3.5 pr-4">
                          <p className="text-ink-primary">{partner.vehicle_type}</p>
                          <p className="text-xs text-ink-muted">{partner.vehicle_number || '—'}</p>
                        </td>
                        <td className="py-3.5 pr-4">
                          <Badge tone={statusTone(partner.verification_status)}>
                            {partner.verification_status}
                          </Badge>
                        </td>
                        <td className="py-3.5 text-right whitespace-nowrap space-x-2">
                          {partner.verification_status !== 'VERIFIED' && (
                            <Button
                              size="sm"
                              disabled={actionLoading}
                              onClick={() =>
                                executeAction(ENDPOINTS.admin.deliveryVerify(partner.id), {}, 'post', 'Partner verified.')
                              }
                            >
                              Verify
                            </Button>
                          )}
                          {partner.verification_status === 'PENDING' && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={actionLoading}
                              onClick={() =>
                                setConfirmState({
                                  title: `Reject ${partner.user_full_name}?`,
                                  description: 'Provide a reason for rejecting this application.',
                                  confirmLabel: 'Reject Rider',
                                  requireReason: true,
                                  onConfirm: (reason) =>
                                    executeAction(ENDPOINTS.admin.deliveryReject(partner.id), { reason }),
                                })
                              }
                            >
                              Reject
                            </Button>
                          )}
                          {partner.verification_status === 'VERIFIED' && (
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={actionLoading}
                              onClick={() =>
                                setConfirmState({
                                  title: `Suspend ${partner.user_full_name}?`,
                                  description: 'Suspending immediately forces the rider offline.',
                                  confirmLabel: 'Suspend Rider',
                                  requireReason: true,
                                  onConfirm: (reason) =>
                                    executeAction(ENDPOINTS.admin.deliverySuspend(partner.id), { reason }),
                                })
                              }
                            >
                              Suspend
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : activeTab === 'users' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-ink-muted border-b border-gray-200">
                    <tr>
                      <th className="py-3 pr-4">User</th>
                      <th className="py-3 pr-4">Role</th>
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {items.map((account) => (
                      <tr key={account.id} className="hover:bg-gray-50">
                        <td className="py-3.5 pr-4">
                          <p className="font-semibold text-ink-primary">{account.full_name}</p>
                          <p className="text-xs text-ink-muted">{account.email}</p>
                        </td>
                        <td className="py-3.5 pr-4">
                          <Badge tone="neutral">{account.role}</Badge>
                        </td>
                        <td className="py-3.5 pr-4">
                          <Badge tone={statusTone(account.is_active)}>
                            {account.is_active ? 'Active' : 'Deactivated'}
                          </Badge>
                        </td>
                        <td className="py-3.5 text-right">
                          <Button
                            size="sm"
                            variant={account.is_active ? 'outline' : 'primary'}
                            disabled={actionLoading}
                            onClick={() =>
                              setConfirmState({
                                title: `${account.is_active ? 'Deactivate' : 'Activate'} ${account.email}?`,
                                description: account.is_active
                                  ? 'Deactivated accounts cannot sign in or refresh tokens.'
                                  : 'This account will regain access immediately.',
                                confirmLabel: account.is_active ? 'Deactivate' : 'Activate',
                                variant: account.is_active ? 'danger' : 'primary',
                                onConfirm: () =>
                                  executeAction(
                                    ENDPOINTS.admin.userStatus(account.id),
                                    { is_active: !account.is_active },
                                    'patch',
                                  ),
                              })
                            }
                          >
                            {account.is_active ? 'Deactivate' : 'Activate'}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-ink-muted border-b border-gray-200">
                    <tr>
                      <th className="py-3 pr-4">Timestamp</th>
                      <th className="py-3 pr-4">Action</th>
                      <th className="py-3 pr-4">Actor</th>
                      <th className="py-3">Entity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {items.map((log) => (
                      <tr key={log.id} className="hover:bg-gray-50">
                        <td className="py-3 pr-4 text-xs text-ink-muted whitespace-nowrap">
                          {formatDateTime(log.created_at)}
                        </td>
                        <td className="py-3 pr-4">
                          <Badge tone="info">{log.action}</Badge>
                        </td>
                        <td className="py-3 pr-4 text-xs text-ink-secondary">
                          {log.actor_email || 'System'} ({log.actor_role || '—'})
                        </td>
                        <td className="py-3 text-xs text-ink-secondary font-mono">
                          {log.entity_type}:{String(log.entity_id).slice(0, 8)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </Card>
      </main>

      <Modal
        open={categoryModal}
        onClose={() => setCategoryModal(false)}
        title="Add Category"
        description="Create a category for stores, products, or both."
      >
        <form onSubmit={handleCreateCategory} className="space-y-4">
          <FormField id="cat-name" label="Category name" required error={catError}>
            <Input
              id="cat-name"
              placeholder="Groceries, Dairy, Bakery..."
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
            />
          </FormField>
          <FormField id="cat-type" label="Category type">
            <Select id="cat-type" value={catType} onChange={(e) => setCatType(e.target.value)}>
              <option value="BOTH">Both Stores &amp; Products</option>
              <option value="STORE">Store Category</option>
              <option value="PRODUCT">Product Category</option>
            </Select>
          </FormField>
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setCategoryModal(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={actionLoading}>
              Create Category
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmState)}
        onClose={() => setConfirmState(null)}
        onConfirm={(reason) => confirmState?.onConfirm(reason)}
        title={confirmState?.title}
        description={confirmState?.description}
        confirmLabel={confirmState?.confirmLabel}
        variant={confirmState?.variant || 'danger'}
        requireReason={Boolean(confirmState?.requireReason)}
        loading={actionLoading}
      />
    </div>
  );
}
