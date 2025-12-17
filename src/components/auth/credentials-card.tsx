"use client";

import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";

type CredentialsCardProps = {
  action: (
    prevState: { error?: string } | undefined,
    formData: FormData,
  ) => Promise<{ error?: string } | void>;
};

export function CredentialsCard({ action }: CredentialsCardProps) {
  const [state, formAction] = useFormState(action, { error: undefined });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { pending } = useFormStatus();

  return (
    <form
      action={formAction}
      className="card w-full max-w-md bg-base-100 shadow-xl"
      data-testid="credentials-card"
    >
      <div className="card-body gap-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-base-content/60">ProofPoint Access</p>
            <h1 className="text-2xl font-semibold">Sign in with password</h1>
          </div>
          <span className="badge badge-neutral badge-lg">Credentials</span>
        </div>
        <div className="form-control">
          <label className="label" htmlFor="creds-email">
            <span className="label-text">Work email</span>
          </label>
          <input
            id="creds-email"
            name="email"
            type="email"
            className="input input-bordered"
            placeholder="you@example.com"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="form-control">
          <label className="label" htmlFor="creds-password">
            <span className="label-text">Password</span>
          </label>
          <input
            id="creds-password"
            name="password"
            type="password"
            className="input input-bordered"
            placeholder="••••••••"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <label className="label">
            <span className="label-text-alt text-base-content/60">
              Use seeded demo creds: password123
            </span>
          </label>
        </div>
        {state?.error && (
          <div className="alert alert-error">
            <span>{state.error}</span>
          </div>
        )}
        <button
          type="submit"
          className={`btn btn-primary ${pending ? "loading" : ""}`}
        >
          {pending ? "Signing in..." : "Sign in"}
        </button>
      </div>
    </form>
  );
}
