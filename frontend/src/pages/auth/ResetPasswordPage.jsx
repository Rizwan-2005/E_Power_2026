import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound } from 'lucide-react';
import AuthLayout from './AuthLayout.jsx';
import { Button, Input } from '../../shared/components/ui/index.js';
import { InlineAlert } from '../../shared/components/feedback/index.js';
import FormField from '../../shared/components/forms/FormField.jsx';
import { resetPasswordSchema } from '../../shared/schemas/auth.js';
import { apiClient } from '../../shared/api/client.js';
import { ENDPOINTS } from '../../shared/api/endpoints.js';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const uid = params.get('uid') || '';
  const token = params.get('token') || '';
  const [serverError, setServerError] = useState('');
  const [done, setDone] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { new_password: '', confirm_password: '' },
  });

  const onSubmit = async (values) => {
    setServerError('');
    if (!uid || !token) {
      setServerError('Password reset link is missing or malformed.');
      return;
    }
    try {
      await apiClient.post(ENDPOINTS.auth.passwordResetConfirm, {
        uid,
        token,
        ...values,
      });
      setDone(true);
    } catch (err) {
      setServerError(err.message || 'Invalid or expired reset link.');
    }
  };

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Use at least 8 characters including a mix of letters, numbers, and symbols."
      footer={
        <Link to="/login" className="font-semibold text-brand-800 hover:underline">
          Back to sign in
        </Link>
      }
    >
      {done ? (
        <div className="space-y-4">
          <InlineAlert tone="success" title="Password Updated">
            Your password has been reset. You can now sign in with your new password.
          </InlineAlert>
          <Link to="/login" className="block">
            <Button className="w-full">Go to Sign In</Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {serverError && <InlineAlert tone="error">{serverError}</InlineAlert>}

          <FormField
            id="rp-password"
            label="New password"
            required
            error={errors.new_password?.message}
          >
            <Input
              id="rp-password"
              type="password"
              placeholder="Min. 8 characters"
              error={Boolean(errors.new_password)}
              {...register('new_password')}
            />
          </FormField>

          <FormField
            id="rp-confirm"
            label="Confirm new password"
            required
            error={errors.confirm_password?.message}
          >
            <Input
              id="rp-confirm"
              type="password"
              placeholder="Repeat new password"
              error={Boolean(errors.confirm_password)}
              {...register('confirm_password')}
            />
          </FormField>

          <Button type="submit" loading={isSubmitting} className="w-full" size="lg">
            <KeyRound className="w-4 h-4 mr-2" />
            Update Password
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
