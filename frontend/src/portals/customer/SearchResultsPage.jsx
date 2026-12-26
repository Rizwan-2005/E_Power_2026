import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import CustomerLayout from './CustomerLayout.jsx';
import { useCart } from '../../app/CartContext.jsx';
import { apiClient } from '../../shared/api/client.js';
import { ENDPOINTS } from '../../shared/api/endpoints.js';
import { Card, Input, Select } from '../../shared/components/ui/index.js';
import ProductCard from '../../shared/components/commerce/ProductCard.jsx';
import { EmptyState, ErrorState, LoadingSpinner } from '../../shared/components/feedback/index.js';

export default function SearchResultsPage() {
  const [params, setParams] = useSearchParams();
  const { cart, addItem, updateQuantity } = useCart();

  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const q = params.get('q') || '';
  const category = params.get('category') || '';
  const sort = params.get('sort') || 'newest';
  const inStock = params.get('in_stock') === 'true';

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (q) qs.set('q', q);
      if (category) qs.set('category', category);
      if (sort) qs.set('sort', sort);
      if (inStock) qs.set('in_stock', 'true');

      const [cRes, pRes] = await Promise.all([
        apiClient.get(`${ENDPOINTS.public.categories}?type=PRODUCT`),
        apiClient.get(`${ENDPOINTS.public.products}?${qs.toString()}`),
      ]);
      setCategories(cRes.data?.data?.items ?? []);
      setProducts(pRes.data?.data?.items ?? []);
    } catch (err) {
      setError(err.message || 'Search failed.');
    } finally {
      setLoading(false);
    }
  }, [q, category, sort, inStock]);

  useEffect(() => {
    load();
  }, [load]);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  };

  const cartByProduct = new Map((cart.items || []).map((item) => [item.product_id, item]));

  return (
    <CustomerLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h1 className="text-xl font-bold text-ink-primary">
            {q ? `Search results for "${q}"` : 'Browse All Products'}
          </h1>
          <div className="flex flex-wrap items-center gap-2.5">
            <Input
              placeholder="Filter keyword..."
              value={q}
              onChange={(e) => updateParam('q', e.target.value)}
              className="w-44 h-9"
            />
            <Select
              value={category}
              onChange={(e) => updateParam('category', e.target.value)}
              className="w-44 h-9"
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>{c.name}</option>
              ))}
            </Select>
            <Select
              value={sort}
              onChange={(e) => updateParam('sort', e.target.value)}
              className="w-40 h-9"
            >
              <option value="newest">Newest</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="rating">Top Rated</option>
            </Select>
            <label className="inline-flex items-center gap-1.5 text-sm text-ink-secondary">
              <input
                type="checkbox"
                checked={inStock}
                onChange={(e) => updateParam('in_stock', e.target.checked ? 'true' : '')}
                className="rounded border-gray-300 text-brand-800"
              />
              In stock only
            </label>
          </div>
        </div>

        {loading ? (
          <LoadingSpinner label="Searching catalog..." />
        ) : error ? (
          <Card className="p-6"><ErrorState message={error} onRetry={load} /></Card>
        ) : products.length === 0 ? (
          <Card className="p-6">
            <EmptyState
              icon={Search}
              title="No matching products"
              description="Try a different search term or clear active filters."
            />
          </Card>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                cartItem={cartByProduct.get(product.id)}
                onAdd={addItem}
                onUpdateQuantity={updateQuantity}
              />
            ))}
          </div>
        )}
      </div>
    </CustomerLayout>
  );
}
