import { scoresWithEvidenceSchema } from "@/lib/validation/evidence";

describe("scoresWithEvidenceSchema", () => {
  it("allows mid-range scores without evidence", () => {
    const parsed = scoresWithEvidenceSchema.parse([
      {
        sectionTitle: "I. Component",
        indicatorCode: "CT-1",
        indicatorLabel: "Quality",
        value: 2,
        evidences: [],
      },
    ]);

    expect(parsed[0].value).toBe(2);
  });

  it("requires evidence for high scores", () => {
    expect(() =>
      scoresWithEvidenceSchema.parse([
        {
          sectionTitle: "I. Component",
          indicatorCode: "CT-1",
          indicatorLabel: "Quality",
          value: 4,
          evidences: [],
        },
      ]),
    ).toThrow(/Evidence required/);
  });

  it("passes when evidence is supplied for U-shaped scores", () => {
    const parsed = scoresWithEvidenceSchema.parse([
      {
        sectionTitle: "I. Component",
        indicatorCode: "CT-1",
        indicatorLabel: "Quality",
        value: 0,
        evidences: [{ description: "Portfolio link", url: "https://example.com" }],
      },
    ]);

    expect(parsed[0].evidences).toHaveLength(1);
  });
});
