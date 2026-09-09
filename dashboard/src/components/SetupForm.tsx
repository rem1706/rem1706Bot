import { useState } from 'react';
import { Form } from '@base-ui/react/form';
import { Field } from '@base-ui/react/field';
import { Button } from '@base-ui/react/button';

interface Props {
  username: string;
  onComplete: (creds: { username: string; password: string }) => void;
}

const inputClass =
  'border border-border bg-paper px-3 py-2 text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-border';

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
    <div className="w-full max-w-sm border border-border bg-panel p-8">
      <h1 className="mb-1 text-lg font-semibold text-ink">Set up rem1706Bot</h1>
      <p className="mb-6 text-sm text-ink-muted">
        First time here — choose an admin password to protect this dashboard.
        Username is <span className="font-mono text-ink">{username}</span>.
      </p>
      <Form errors={errors} onFormSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field.Root name="password" className="flex flex-col gap-1.5">
          <Field.Label className="text-sm font-medium text-ink-muted">Password</Field.Label>
          <Field.Control
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            className={inputClass}
          />
          <Field.Error className="text-sm text-danger" />
        </Field.Root>
        <Field.Root name="confirm" className="flex flex-col gap-1.5">
          <Field.Label className="text-sm font-medium text-ink-muted">Confirm password</Field.Label>
          <Field.Control
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            className={inputClass}
          />
          <Field.Error className="text-sm text-danger" />
        </Field.Root>
        <Button
          type="submit"
          disabled={submitting}
          className="mt-2 border border-border bg-ink px-4 py-2 font-semibold text-paper transition hover:bg-ink-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? 'Setting up…' : 'Set password'}
        </Button>
      </Form>
    </div>
  );
}
