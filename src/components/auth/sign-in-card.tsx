"use client";

import { useState } from "react";

type SignInCardProps = {
  action: (formData: FormData) => void | Promise<void>;
};

export function SignInCard({ action }: SignInCardProps) {
  const [email, setEmail] = useState("");

  return (
    <form
      action={action}
      className="card w-full max-w-md bg-base-100 shadow-xl"
    >
      <div className="card-body gap-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-base-content/60">ProofPoint Access</p>
            <h1 className="text-2xl font-semibold">Sign in to continue</h1>
          </div>
          <span className="badge badge-primary badge-lg">Email magic link</span>
        </div>
        <div className="form-control">
          <label className="label" htmlFor="email">
            <span className="label-text">Work email</span>
          </label>
          <input
            type="email"
            name="email"
            required
            id="email"
            placeholder="you@example.com"
            className="input input-bordered"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <label className="label">
            <span className="label-text-alt text-base-content/60">
              We send a one-time link; no passwords.
            </span>
          </label>
        </div>
        <button type="submit" className="btn btn-primary">
          Send magic link
        </button>
        <div className="text-sm text-base-content/60">
          Having trouble? Confirm your SMTP settings or contact an admin to be
          added.
        </div>
      </div>
    </form>
  );
}
