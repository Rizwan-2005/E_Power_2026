import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LogIn } from 'lucide-react';
import AuthLayout from './AuthLayout.jsx';
import { Button, Input } from '../../shared/components/ui/index.js';
import { InlineAlert, useToast } from '../../shared/components/feedback/index.js';
import FormField from '../../shared/components/forms/FormField.jsx';
import { loginSchema, mapServerErrorsToForm } from '../../shared/schemas/auth.js';
import { useAuth, getHomeRouteForUser } from '../../app/AuthContext.jsx';

export default function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values) => {
    setServerError('');
    try {
      const user = await login(values);
      showToast({ message: `Welcome back, ${user.full_name}!`, tone: 'success' });
      const requested = location.state?.from?.pathname;
      const target =
        requested && requested !== '/login' && requested !== '/register'
          ? requested
          : getHomeRouteForUser(user);
      navigate(target, { replace: true });
    } catch (err) {
      mapServerErrorsToForm(err.errors, setError);
      setServerError(err.message || 'Unable to sign in. Please try again.');
    }
  };

  return (
    <AuthLayout
      title="Sign in to localEpower"
      subtitle="Access your customer, vendor, delivery, or admin dashboard."
      footer={
        <>
          New to localEpower?{' '}
          <Link to="/register" className="font-semibold text-brand-800 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {serverError && <InlineAlert tone="error">{serverError}</InlineAlert>}

        <FormField id="login-email" label="Email address" required error={errors.email?.message}>
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            error={Boolean(errors.email)}
            {...register('email')}
          />
        </FormField>

        <FormField
          id="login-password"
          label="Password"
          required
          error={errors.password?.message}
        >
          <Input
            id="login-password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            error={Boolean(errors.password)}
            {...register('password')}
          />
        </FormField>

        <div className="flex justify-end">
          <Link
            to="/forgot-password"
            className="text-xs font-medium text-brand-800 hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <Button type="submit" loading={isSubmitting} className="w-full" size="lg">
          <LogIn className="w-4 h-4 mr-2" />
          Sign In
        </Button>
      </form>
    </AuthLayout>
  );
}
