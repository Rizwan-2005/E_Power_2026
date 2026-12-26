import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Mail } from 'lucide-react';
import AuthLayout from './AuthLayout.jsx';
import { Button, Input } from '../../shared/components/ui/index.js';
import { InlineAlert } from '../../shared/components/feedback/index.js';
import FormField from '../../shared/components/forms/FormField.jsx';
import { forgotPasswordSchema } from '../../shared/schemas/auth.js';
import { apiClient } from '../../shared/api/client.js';
import { ENDPOINTS } from '../../shared/api/endpoints.js';

export default function ForgotPasswordPage() {
  const [serverMessage, setServerMessage] = useState('');
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values) => {
    setServerError('');
    setServerMessage('');
    try {
      const res = await apiClient.post(ENDPOINTS.auth.passwordReset, values);
      setServerMessage(
        res.data?.message || 'If an account matches that email, a reset link has been sent.',
      );
    } catch (err) {
      setServerError(err.message || 'Unable to process request right now.');
    }
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your email address and we will send a password reset link."
      footer={
        <Link to="/login" className="font-semibold text-brand-800 hover:underline">
          Back to sign in
        </Link>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {serverError && <InlineAlert tone="error">{serverError}</InlineAlert>}
        {serverMessage && <InlineAlert tone="success">{serverMessage}</InlineAlert>}

        <FormField id="fp-email" label="Email address" required error={errors.email?.message}>
          <Input
            id="fp-email"
            type="email"
            placeholder="you@example.com"
            error={Boolean(errors.email)}
            {...register('email')}
          />
        </FormField>

        <Button type="submit" loading={isSubmitting} className="w-full" size="lg">
          <Mail className="w-4 h-4 mr-2" />
          Send Reset Link
        </Button>
      </form>
    </AuthLayout>
  );
}
