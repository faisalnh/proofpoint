import { render, screen } from "@testing-library/react";
import Home from "@/app/page";

describe("Home", () => {
  it("highlights the ProofPoint mission", () => {
    render(<Home />);

    expect(
      screen.getByText(/evidence-driven performance appraisals/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/role-aware reviews with evidence-first scoring/i),
    ).toBeInTheDocument();
  });
});
