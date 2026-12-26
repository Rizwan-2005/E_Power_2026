import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Bike, ShoppingBag, Store, UserPlus } from 'lucide-react';
import AuthLayout from './AuthLayout.jsx';
import { Button, Input, Select } from '../../shared/components/ui/index.js';
import { InlineAlert, useToast } from '../../shared/components/feedback/index.js';
import FormField from '../../shared/components/forms/FormField.jsx';
import {
  customerRegisterSchema,
  deliveryRegisterSchema,
  mapServerErrorsToForm,
  vendorRegisterSchema,
} from '../../shared/schemas/auth.js';
import { apiClient } from '../../shared/api/client.js';
import { ENDPOINTS } from '../../shared/api/endpoints.js';
import { cn } from '../../shared/utils/cn.js';

const ROLES = [
  { key: 'CUSTOMER', label: 'Customer', Icon: ShoppingBag },
  { key: 'VENDOR', label: 'Vendor', Icon: Store },
  { key: 'DELIVERY_PARTNER', label: 'Rider', Icon: Bike },
];

const SCHEMA_BY_ROLE = {
  CUSTOMER: customerRegisterSchema,
  VENDOR: vendorRegisterSchema,
  DELIVERY_PARTNER: deliveryRegisterSchema,
};

const ENDPOINT_BY_ROLE = {
  CUSTOMER: ENDPOINTS.auth.registerCustomer,
  VENDOR: ENDPOINTS.auth.registerVendor,
  DELIVERY_PARTNER: ENDPOINTS.auth.registerDelivery,
};

export default function RegisterPage() {
  const [role, setRole] = useState('CUSTOMER');
  const [serverError, setServerError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const { showToast } = useToast();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(SCHEMA_BY_ROLE[role]),
    defaultValues: {
      full_name: '',
      email: '',
      phone: '',
      password: '',
      confirm_password: '',
      business_name: '',
      business_license_no: '',
      tax_id: '',
      vehicle_type: 'BIKE',
      vehicle_number: '',
      license_number: '',
    },
  });

  const handleRoleSwitch = (nextRole) => {
    setRole(nextRole);
    setServerError('');
    setSuccessMessage('');
    reset();
  };

  const onSubmit = async (values) => {
    setServerError('');
    setSuccessMessage('');
    try {
      const response = await apiClient.post(ENDPOINT_BY_ROLE[role], values);
      const message = response.data?.message || 'Registration completed successfully.';
      setSuccessMessage(message);
      showToast({ message, tone: 'success' });
      if (role === 'CUSTOMER') {
        setTimeout(() => navigate('/login'), 1000);
      }
    } catch (err) {
      mapServerErrorsToForm(err.errors, setError);
      setServerError(err.message || 'Unable to complete registration.');
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Join localEpower as a customer, store owner, or delivery partner."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-brand-800 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-surface-subtle mb-5" role="tablist">
        {ROLES.map(({ key, label, Icon }) => {
          const active = role === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleRoleSwitch(key)}
              className={cn(
                'flex items-center justify-center gap-1.5 h-9 rounded-lg text-xs font-semibold transition-all',
                active
                  ? 'bg-white text-brand-800 shadow-card border border-gray-200'
                  : 'text-ink-secondary hover:text-ink-primary',
              )}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          );
        })}
      </div>

      {role !== 'CUSTOMER' && !successMessage && (
        <InlineAlert tone="info" className="mb-4">
          {role === 'VENDOR'
            ? 'Vendor accounts remain pending until approved by a platform administrator.'
            : 'Delivery partner accounts require administrator verification before taking deliveries.'}
        </InlineAlert>
      )}

      {serverError && (
        <InlineAlert tone="error" className="mb-4">
          {serverError}
        </InlineAlert>
      )}

      {successMessage ? (
        <div className="space-y-4">
          <InlineAlert tone="success" title="Account Created">
            {successMessage}
          </InlineAlert>
          <Link to="/login" className="block">
            <Button className="w-full">Proceed to Sign In</Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5" noValidate>
          <FormField id="reg-name" label="Full name" required error={errors.full_name?.message}>
            <Input
              id="reg-name"
              placeholder="Aarav Sharma"
              error={Boolean(errors.full_name)}
              {...register('full_name')}
            />
          </FormField>

          <FormField id="reg-email" label="Email address" required error={errors.email?.message}>
            <Input
              id="reg-email"
              type="email"
              placeholder="you@example.com"
              error={Boolean(errors.email)}
              {...register('email')}
            />
          </FormField>

          <FormField id="reg-phone" label="Phone number" error={errors.phone?.message}>
            <Input
              id="reg-phone"
              type="tel"
              placeholder="9876543210"
              error={Boolean(errors.phone)}
              {...register('phone')}
            />
          </FormField>

          {role === 'VENDOR' && (
            <>
              <FormField
                id="reg-business"
                label="Business / store name"
                required
                error={errors.business_name?.message}
              >
                <Input
                  id="reg-business"
                  placeholder="Green Valley Grocers"
                  error={Boolean(errors.business_name)}
                  {...register('business_name')}
                />
              </FormField>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField id="reg-license" label="License no." error={errors.business_license_no?.message}>
                  <Input id="reg-license" placeholder="Optional" {...register('business_license_no')} />
                </FormField>
                <FormField id="reg-tax" label="GST / Tax ID" error={errors.tax_id?.message}>
                  <Input id="reg-tax" placeholder="Optional" {...register('tax_id')} />
                </FormField>
              </div>
            </>
          )}

          {role === 'DELIVERY_PARTNER' && (
            <>
              <FormField id="reg-vehicle-type" label="Vehicle type" required error={errors.vehicle_type?.message}>
                <Select id="reg-vehicle-type" {...register('vehicle_type')}>
                  <option value="BIKE">Bike</option>
                  <option value="SCOOTER">Scooter</option>
                  <option value="BICYCLE">Bicycle</option>
                  <option value="VAN">Van</option>
                </Select>
              </FormField>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormField id="reg-vehicle-num" label="Vehicle number" error={errors.vehicle_number?.message}>
                  <Input id="reg-vehicle-num" placeholder="KA01AB1234" {...register('vehicle_number')} />
                </FormField>
                <FormField id="reg-dl" label="Driving license" error={errors.license_number?.message}>
                  <Input id="reg-dl" placeholder="Optional" {...register('license_number')} />
                </FormField>
              </div>
            </>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField id="reg-password" label="Password" required error={errors.password?.message}>
              <Input
                id="reg-password"
                type="password"
                placeholder="Min. 8 characters"
                error={Boolean(errors.password)}
                {...register('password')}
              />
            </FormField>
            <FormField
              id="reg-confirm"
              label="Confirm password"
              required
              error={errors.confirm_password?.message}
            >
              <Input
                id="reg-confirm"
                type="password"
                placeholder="Repeat password"
                error={Boolean(errors.confirm_password)}
                {...register('confirm_password')}
              />
            </FormField>
          </div>

          <Button type="submit" loading={isSubmitting} className="w-full mt-2" size="lg">
            <UserPlus className="w-4 h-4 mr-2" />
            Create Account
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
