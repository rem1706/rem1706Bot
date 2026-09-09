import { useState } from 'react';
import { Form } from '@base-ui/react/form';
import { Field } from '@base-ui/react/field';
import { Button } from '@base-ui/react/button';

interface Props {
  username: string;
  onSubmitPassword: (password: string) => Promise<boolean>;
}

const inputClass =
  'rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 outline-none focus:border-indigo-500';

export default function LoginForm({ username, onSubmitPassword }: Props) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(values: Record<string, unknown>) {
    const password = String(values.password ?? '');
    setSubmitting(true);
    setErrors({});
    const ok = await onSubmitPassword(password);
    setSubmitting(false);
    if (!ok) setErrors({ password: 'Incorrect password' });
  }

  return (
    <div className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-xl">
      <h1 className="mb-1 text-lg font-semibold text-slate-100">rem1706Bot</h1>
      <p className="mb-6 text-sm text-slate-400">
        Sign in as <span className="font-mono text-slate-300">{username}</span> to continue.
      </p>
      <Form errors={errors} onFormSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field.Root name="password" className="flex flex-col gap-1.5">
          <Field.Label className="text-sm font-medium text-slate-300">Password</Field.Label>
          <Field.Control
            type="password"
            required
            autoComplete="current-password"
            autoFocus
            className={inputClass}
          />
          <Field.Error className="text-sm text-red-400" />
        </Field.Root>
        <Button
          type="submit"
          disabled={submitting}
          className="mt-2 rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? 'Signing in…' : 'Sign in'}
        </Button>
      </Form>
    </div>
  );
}
