import { render, screen } from "@testing-library/react";
import { SignInCard } from "@/components/auth/sign-in-card";

describe("SignInCard", () => {
  it("renders email magic link form", () => {
    render(<SignInCard action={() => Promise.resolve()} />);

    expect(screen.getByText(/Sign in to continue/i)).toBeInTheDocument();
    expect(screen.getByText(/Email magic link/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Work email/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /send magic link/i })).toBeInTheDocument();
  });
});
