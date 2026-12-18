import { describe, it, expect } from "vitest";
import { decodeStatelessQuery } from "../src/main/statelessQuery.js";

describe("statelessQuery", () => {
  it("decodes base64url gzipped H4sI PoE 2 query into JSON object", () => {
    const encoded =
      "H4sIAAAAAAAACjWLTQqAIBBGrxLf2hO47AztwsVkEwmi4oyLEO8eBm3fT4coaRPYjlw05AQLYd8qHZExDPQpDIu1Mvl72SZWmG8T2L3_AaUTBleIynUKN9x4AZqJSmleAAAA";

    expect(decodeStatelessQuery(encoded)).toEqual({
      status: { option: "securable" },
      type: "Breach Tablet",
      stats: [{ type: "and", filters: [] }],
    });
  });

  it("returns null for classic short IDs or malformed blobs", () => {
    expect(decodeStatelessQuery("NK6Ec5")).toBeNull();
    expect(decodeStatelessQuery("H4sI_not_valid_gzip")).toBeNull();
  });
});
