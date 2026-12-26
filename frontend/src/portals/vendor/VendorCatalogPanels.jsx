import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Boxes,
  ImagePlus,
  Package,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { apiClient } from '../../shared/api/client.js';
import { ENDPOINTS } from '../../shared/api/endpoints.js';
import { inventoryAdjustSchema, productFormSchema } from '../../shared/schemas/catalog.js';
import { mapServerErrorsToForm } from '../../shared/schemas/auth.js';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Input,
  Modal,
  Select,
  SmartImage,
  Textarea,
} from '../../shared/components/ui/index.js';
import FormField from '../../shared/components/forms/FormField.jsx';
import {
  EmptyState,
  ErrorState,
  LoadingSpinner,
  useToast,
} from '../../shared/components/feedback/index.js';
import { formatCurrency } from '../../shared/utils/format.js';

export function stockBadgeTone(status) {
  if (status === 'IN_STOCK') return 'success';
  if (status === 'LOW_STOCK') return 'warning';
  return 'danger';
}

export function VendorProductsPanel({ stores }) {
  const { showToast } = useToast();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [uploading, setUploading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [prodRes, catRes] = await Promise.all([
        apiClient.get(`${ENDPOINTS.vendor.products}${search ? `?q=${encodeURIComponent(search)}` : ''}`),
        apiClient.get(`${ENDPOINTS.public.categories}?type=PRODUCT`),
      ]);
      setProducts(prodRes.data?.data?.items ?? []);
      setCategories(catRes.data?.data?.items ?? []);
    } catch (err) {
      setError(err.message || 'Unable to load products.');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const form = useForm({
    resolver: zodResolver(productFormSchema),
    defaultValues: {
      store: stores[0]?.id || '',
      category: '',
      name: '',
      sku: '',
      unit: '1 unit',
      description: '',
      price: 0,
      compare_at_price: '',
      tax_rate: 0,
      initial_stock: 0,
      low_stock_threshold: 5,
      is_active: true,
      is_available: true,
    },
  });

  const openCreate = () => {
    setEditing(null);
    form.reset({
      store: stores[0]?.id || '',
      category: categories[0]?.id || '',
      name: '',
      sku: '',
      unit: '1 unit',
      description: '',
      price: 0,
      compare_at_price: '',
      tax_rate: 0,
      initial_stock: 10,
      low_stock_threshold: 5,
      is_active: true,
      is_available: true,
    });
    setModalOpen(true);
  };

  const openEdit = (product) => {
    setEditing(product);
    form.reset({
      store: product.store,
      category: product.category || '',
      name: product.name,
      sku: product.sku,
      unit: product.unit,
      description: product.description || '',
      price: Number(product.price),
      compare_at_price: product.compare_at_price ? Number(product.compare_at_price) : '',
      tax_rate: Number(product.tax_rate),
      initial_stock: product.inventory?.stock_quantity ?? 0,
      low_stock_threshold: product.inventory?.low_stock_threshold ?? 5,
      is_active: Boolean(product.is_active),
      is_available: Boolean(product.inventory?.is_available ?? true),
    });
    setModalOpen(true);
  };

  const onSubmit = async (values) => {
    try {
      const payload = {
        ...values,
        category: values.category || null,
        compare_at_price: values.compare_at_price === '' ? null : values.compare_at_price,
      };
      if (editing) {
        delete payload.initial_stock;
        await apiClient.patch(ENDPOINTS.vendor.productDetail(editing.id), payload);
        showToast({ message: 'Product updated.', tone: 'success' });
      } else {
        await apiClient.post(ENDPOINTS.vendor.products, payload);
        showToast({ message: 'Product created.', tone: 'success' });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      mapServerErrorsToForm(err.errors, form.setError);
      showToast({ message: err.message || 'Could not save product.', tone: 'error' });
    }
  };

  const handleImageUpload = async (product, file) => {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      fd.append('alt_text', product.name);
      await apiClient.post(ENDPOINTS.vendor.productImages(product.id), fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      showToast({ message: 'Image uploaded.', tone: 'success' });
      await loadData();
    } catch (err) {
      showToast({ message: err.message || 'Image upload failed.', tone: 'error' });
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiClient.delete(ENDPOINTS.vendor.productDetail(deleteTarget.id));
      showToast({ message: 'Product deleted.', tone: 'success' });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast({ message: err.message || 'Could not delete product.', tone: 'error' });
    }
  };

  if (stores.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState
          icon={Package}
          title="Register a store first"
          description="You need at least one store before adding products."
        />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Input
          placeholder="Search products by name or SKU..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="sm:max-w-xs"
        />
        <Button size="sm" onClick={openCreate}>
          <Plus className="w-4 h-4 mr-1.5" />
          Add Product
        </Button>
      </div>

      <Card className="p-4 sm:p-5">
        {loading ? (
          <LoadingSpinner label="Loading products..." />
        ) : error ? (
          <ErrorState message={error} onRetry={loadData} />
        ) : products.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No products added yet"
            description="Create products with pricing, images, and initial stock."
            actionLabel="Add Product"
            onAction={openCreate}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-ink-muted border-b border-gray-200">
                <tr>
                  <th className="py-3 pr-4">Product</th>
                  <th className="py-3 pr-4">Store</th>
                  <th className="py-3 pr-4">Price</th>
                  <th className="py-3 pr-4">Stock</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {products.map((product) => {
                  const inv = product.inventory;
                  const firstImg = product.images?.[0]?.image;
                  return (
                    <tr key={product.id} className="hover:bg-gray-50">
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-xl overflow-hidden border border-gray-200 bg-ivory-100 shrink-0">
                            <SmartImage
                              src={firstImg}
                              alt={product.name}
                              fallback={
                                <div className="w-full h-full flex items-center justify-center text-ink-muted">
                                  <Package className="w-4 h-4" />
                                </div>
                              }
                            />
                          </div>
                          <div>
                            <p className="font-semibold text-ink-primary">{product.name}</p>
                            <p className="text-xs text-ink-muted">
                              SKU: {product.sku} · {product.unit}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs text-ink-secondary">{product.store_name}</td>
                      <td className="py-3 pr-4 font-semibold tabular-nums">
                        {formatCurrency(product.price)}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge tone={stockBadgeTone(inv?.stock_status)}>
                          {inv?.available_quantity ?? 0} · {(inv?.stock_status || 'OUT_OF_STOCK').replaceAll('_', ' ')}
                        </Badge>
                      </td>
                      <td className="py-3 text-right whitespace-nowrap space-x-1">
                        <label className="inline-flex items-center justify-center h-8 px-2.5 rounded-lg text-xs font-medium text-ink-secondary hover:bg-gray-100 cursor-pointer">
                          <ImagePlus className="w-4 h-4" />
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="sr-only"
                            disabled={uploading}
                            onChange={(e) => handleImageUpload(product, e.target.files?.[0])}
                          />
                        </label>
                        <Button size="sm" variant="ghost" onClick={() => openEdit(product)}>
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-red-700 hover:bg-red-50"
                          onClick={() => setDeleteTarget(product)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Product' : 'Add Product'}
        className="max-w-xl"
      >
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3.5 max-h-[72vh] overflow-y-auto pr-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField id="p-store" label="Store" required error={form.formState.errors.store?.message}>
              <Select id="p-store" {...form.register('store')} disabled={Boolean(editing)}>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </Select>
            </FormField>
            <FormField id="p-cat" label="Category">
              <Select id="p-cat" {...form.register('category')}>
                <option value="">Uncategorized</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            </FormField>
          </div>
          <FormField id="p-name" label="Product name" required error={form.formState.errors.name?.message}>
            <Input id="p-name" {...form.register('name')} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField id="p-sku" label="SKU" required error={form.formState.errors.sku?.message}>
              <Input id="p-sku" {...form.register('sku')} />
            </FormField>
            <FormField id="p-unit" label="Unit" required error={form.formState.errors.unit?.message}>
              <Input id="p-unit" placeholder="500g / 1L" {...form.register('unit')} />
            </FormField>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <FormField id="p-price" label="Price (₹)" required error={form.formState.errors.price?.message}>
              <Input id="p-price" type="number" step="0.01" {...form.register('price')} />
            </FormField>
            <FormField id="p-cmp" label="MRP (₹)" error={form.formState.errors.compare_at_price?.message}>
              <Input id="p-cmp" type="number" step="0.01" {...form.register('compare_at_price')} />
            </FormField>
            <FormField id="p-tax" label="Tax %" error={form.formState.errors.tax_rate?.message}>
              <Input id="p-tax" type="number" step="0.01" {...form.register('tax_rate')} />
            </FormField>
          </div>
          {!editing && (
            <div className="grid grid-cols-2 gap-3">
              <FormField id="p-stock" label="Initial stock" error={form.formState.errors.initial_stock?.message}>
                <Input id="p-stock" type="number" {...form.register('initial_stock')} />
              </FormField>
              <FormField id="p-low" label="Low-stock alert at" error={form.formState.errors.low_stock_threshold?.message}>
                <Input id="p-low" type="number" {...form.register('low_stock_threshold')} />
              </FormField>
            </div>
          )}
          <FormField id="p-desc" label="Description">
            <Textarea id="p-desc" rows={2} {...form.register('description')} />
          </FormField>
          <div className="flex items-center gap-6 text-sm">
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" {...form.register('is_active')} className="rounded border-gray-300 text-brand-800" />
              Active in catalog
            </label>
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" {...form.register('is_available')} className="rounded border-gray-300 text-brand-800" />
              Available for ordering
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={form.formState.isSubmitting}>
              {editing ? 'Save Product' : 'Create Product'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title={`Delete ${deleteTarget?.name}?`}
        description="This removes the product, images, and inventory record permanently."
        confirmLabel="Delete Product"
      />
    </div>
  );
}

export function VendorInventoryPanel() {
  const { showToast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [adjustTarget, setAdjustTarget] = useState(null);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get(ENDPOINTS.vendor.inventory);
      setItems(res.data?.data?.items ?? []);
    } catch (err) {
      setError(err.message || 'Unable to load inventory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const form = useForm({
    resolver: zodResolver(inventoryAdjustSchema),
    defaultValues: { delta: 0, reason: 'RESTOCK', note: '', is_available: true },
  });

  const openAdjust = (item) => {
    setAdjustTarget(item);
    form.reset({
      delta: 0,
      reason: 'RESTOCK',
      note: '',
      is_available: Boolean(item.inventory.is_available),
    });
  };

  const onAdjust = async (values) => {
    if (!adjustTarget) return;
    try {
      await apiClient.patch(ENDPOINTS.vendor.inventoryAdjust(adjustTarget.product_id), values);
      showToast({ message: 'Inventory updated.', tone: 'success' });
      setAdjustTarget(null);
      await loadInventory();
    } catch (err) {
      mapServerErrorsToForm(err.errors, form.setError);
      showToast({ message: err.message || 'Inventory update rejected.', tone: 'error' });
    }
  };

  return (
    <Card className="p-4 sm:p-5">
      {loading ? (
        <LoadingSpinner label="Loading inventory..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadInventory} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Boxes}
          title="No inventory records yet"
          description="Add products to start tracking stock levels and movements."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-ink-muted border-b border-gray-200">
              <tr>
                <th className="py-3 pr-4">Product</th>
                <th className="py-3 pr-4">Total</th>
                <th className="py-3 pr-4">Reserved</th>
                <th className="py-3 pr-4">Available</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {items.map((item) => (
                <tr key={item.product_id} className="hover:bg-gray-50">
                  <td className="py-3 pr-4">
                    <p className="font-semibold text-ink-primary">{item.product_name}</p>
                    <p className="text-xs text-ink-muted">{item.sku} · {item.store_name}</p>
                  </td>
                  <td className="py-3 pr-4 tabular-nums">{item.inventory.stock_quantity}</td>
                  <td className="py-3 pr-4 tabular-nums text-ink-muted">{item.inventory.reserved_quantity}</td>
                  <td className="py-3 pr-4 tabular-nums font-semibold">{item.inventory.available_quantity}</td>
                  <td className="py-3 pr-4">
                    <Badge tone={stockBadgeTone(item.inventory.stock_status)}>
                      {item.inventory.stock_status.replaceAll('_', ' ')}
                    </Badge>
                  </td>
                  <td className="py-3 text-right">
                    <Button size="sm" variant="outline" onClick={() => openAdjust(item)}>
                      Adjust Stock
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={`Adjust Stock — ${adjustTarget?.product_name || ''}`}
        description={`Current total: ${adjustTarget?.inventory?.stock_quantity ?? 0} · Reserved: ${adjustTarget?.inventory?.reserved_quantity ?? 0}`}
      >
        <form onSubmit={form.handleSubmit(onAdjust)} className="space-y-4">
          <FormField
            id="inv-delta"
            label="Quantity change (use negative to deduct)"
            required
            error={form.formState.errors.delta?.message}
          >
            <Input id="inv-delta" type="number" {...form.register('delta')} />
          </FormField>
          <FormField id="inv-reason" label="Reason">
            <Select id="inv-reason" {...form.register('reason')}>
              <option value="RESTOCK">Restock</option>
              <option value="ADJUSTMENT">Manual Adjustment</option>
              <option value="RETURN">Customer Return</option>
            </Select>
          </FormField>
          <FormField id="inv-note" label="Note">
            <Input id="inv-note" placeholder="Optional reference note" {...form.register('note')} />
          </FormField>
          <label className="inline-flex items-center gap-2 text-sm">
            <input type="checkbox" {...form.register('is_available')} className="rounded border-gray-300 text-brand-800" />
            Available for ordering
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setAdjustTarget(null)}>Cancel</Button>
            <Button type="submit" size="sm" loading={form.formState.isSubmitting}>Save Adjustment</Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}
