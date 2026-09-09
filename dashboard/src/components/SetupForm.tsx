import { useState } from 'react';
import { Form } from '@base-ui/react/form';
import { Field } from '@base-ui/react/field';
import { Button } from '@base-ui/react/button';

interface Props {
  username: string;
  onComplete: (creds: { username: string; password: string }) => void;
}

const inputClass =
  'rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 outline-none focus:border-indigo-500';

export default function SetupForm({ username, onComplete }: Props) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(values: Record<string, unknown>) {
    const password = String(values.password ?? '');
    const confirm = String(values.confirm ?? '');
    if (password !== confirm) {
      setErrors({ confirm: 'Passwords do not match' });
      return;
    }
    setSubmitting(true);
    setErrors({});
    try {
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrors({ password: data.error || 'Setup failed' });
        return;
      }
      onComplete({ username, password });
    } catch {
      setErrors({ password: 'Network error — is the API reachable?' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-xl">
      <h1 className="mb-1 text-lg font-semibold text-slate-100">Set up rem1706Bot</h1>
      <p className="mb-6 text-sm text-slate-400">
        First time here — choose an admin password to protect this dashboard.
        Username is <span className="font-mono text-slate-300">{username}</span>.
      </p>
      <Form errors={errors} onFormSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field.Root name="password" className="flex flex-col gap-1.5">
          <Field.Label className="text-sm font-medium text-slate-300">Password</Field.Label>
          <Field.Control
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            className={inputClass}
          />
          <Field.Error className="text-sm text-red-400" />
        </Field.Root>
        <Field.Root name="confirm" className="flex flex-col gap-1.5">
          <Field.Label className="text-sm font-medium text-slate-300">Confirm password</Field.Label>
          <Field.Control
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            className={inputClass}
          />
          <Field.Error className="text-sm text-red-400" />
        </Field.Root>
        <Button
          type="submit"
          disabled={submitting}
          className="mt-2 rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? 'Setting up…' : 'Set password'}
        </Button>
      </Form>
    </div>
  );
}
