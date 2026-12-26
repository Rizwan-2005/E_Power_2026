// Portal modules (implemented starting Phase 2+):
// customer | vendor | delivery | admin
export const PORTAL_MODULES = [
  {
    key: 'customer',
    name: 'Customer Storefront',
    phase: 'Phase 5',
    description: 'Nearby store discovery, search, cart, checkout, and live order tracking.',
  },
  {
    key: 'vendor',
    name: 'Vendor Dashboard',
    phase: 'Phase 3–4',
    description: 'Store profile, operating hours, catalog, inventory, and incoming orders.',
  },
  {
    key: 'delivery',
    name: 'Delivery Partner App',
    phase: 'Phase 8',
    description: 'Mobile-first assignments, navigation, pickup confirmation, and earnings.',
  },
  {
    key: 'admin',
    name: 'Admin Console',
    phase: 'Phase 10',
    description: 'Approvals, monitoring, commissions, analytics, and audit logs.',
  },
];
