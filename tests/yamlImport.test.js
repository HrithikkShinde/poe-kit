import { describe, it, expect } from "vitest";
import { parseSearchesYaml, exportSearchesYaml } from "../src/shared/yamlImport.js";

describe("yamlImport", () => {
  it("imports legacy pathofexilecom YAML with PoE 1 and PoE 2 URLs", () => {
    const yml = `
pathofexilecom:
  https://www.pathofexile.com/trade/search/Standard/NK6Ec5: "[poe1] tabula"
  https://www.pathofexile.com/trade2/search/poe2/Standard/OQMzdqQUE: "[poe2] belt"
  https://invalid.example.com/bad: "bad entry"
`;
    const result = parseSearchesYaml(yml);
    expect(result.valid).toEqual([
      {
        searchUrl: "https://www.pathofexile.com/trade/search/Standard/NK6Ec5",
        name: "[poe1] tabula",
        game: "poe1",
        league: "Standard",
      },
      {
        searchUrl: "https://www.pathofexile.com/trade2/search/poe2/Standard/OQMzdqQUE",
        name: "[poe2] belt",
        game: "poe2",
        league: "Standard",
      },
    ]);
    expect(result.invalid).toHaveLength(1);
  });

  it("exports searches back into YAML compatible with import", () => {
    const searches = [
      {
        searchUrl: "https://www.pathofexile.com/trade/search/Standard/NK6Ec5",
        name: "Tabula",
      },
      {
        searchUrl: "https://www.pathofexile.com/trade2/search/poe2/Standard/OQMzdqQUE",
        name: "Belt",
      },
    ];
    const dumped = exportSearchesYaml(searches);
    const reparsed = parseSearchesYaml(dumped);
    expect(reparsed.valid).toHaveLength(2);
    expect(reparsed.invalid).toHaveLength(0);
  });
});
