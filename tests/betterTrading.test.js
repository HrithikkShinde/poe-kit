import { describe, it, expect } from "vitest";
import {
  parseBetterTradingImport,
  exportFolderToBetterTradingString,
} from "../src/shared/betterTrading.js";

describe("betterTrading", () => {
  it("parses version 3: Base64 folder export string for PoE 2", () => {
    const payload = {
      icn: "ring",
      tit: "Rings & Amulets",
      trs: [
        {
          tit: "Prismatic Ring",
          loc: "trade2:search/poe2/Conquerors%20of%20Wraeclast/H4sI12345",
        },
        {
          tit: "Breach Tablet",
          loc: "https://www.pathofexile.com/trade2/search/poe2/Standard/OQMzdqQUE",
        },
      ],
    };
    const encoded = `3:${Buffer.from(JSON.stringify(payload), "utf8").toString("base64")}`;

    const folders = parseBetterTradingImport(encoded, {
      defaultGame: "poe2",
      defaultLeague: "Conquerors of Wraeclast",
    });

    expect(folders).toHaveLength(1);
    expect(folders[0].title).toBe("Rings & Amulets");
    expect(folders[0].game).toBe("poe2");
    expect(folders[0].bookmarks).toHaveLength(2);
    expect(folders[0].bookmarks[0]).toMatchObject({
      title: "Prismatic Ring",
      game: "poe2",
      searchUrl:
        "https://www.pathofexile.com/trade2/search/poe2/Conquerors%20of%20Wraeclast/H4sI12345",
    });
  });

  it("parses full Better Trading JSON backup with folders and PoE 1 trades", () => {
    const jsonBackup = JSON.stringify({
      folders: [
        {
          title: "League Start PoE 1",
          gameVersion: "1",
          trades: [
            { title: "Tabula", location: "search/Standard/NK6Ec5" },
            {
              title: "Mageblood",
              location: "https://www.pathofexile.com/trade/search/Standard/ABC999",
            },
          ],
        },
      ],
    });

    const folders = parseBetterTradingImport(jsonBackup, {
      defaultGame: "poe1",
      defaultLeague: "Standard",
    });

    expect(folders).toHaveLength(1);
    expect(folders[0].title).toBe("League Start PoE 1");
    expect(folders[0].game).toBe("poe1");
    expect(folders[0].bookmarks).toHaveLength(2);
    expect(folders[0].bookmarks[0].searchUrl).toBe(
      "https://www.pathofexile.com/trade/search/Standard/NK6Ec5"
    );
  });

  it("round-trips a folder through exportFolderToBetterTradingString", () => {
    const folder = {
      title: "My Snipes",
      game: "poe2",
      bookmarks: [
        {
          title: "Belt",
          searchUrl:
            "https://www.pathofexile.com/trade2/search/poe2/Standard/OQMzdqQUE",
        },
      ],
    };

    const str = exportFolderToBetterTradingString(folder);
    expect(str.startsWith("3:")).toBe(true);

    const parsed = parseBetterTradingImport(str, {
      defaultGame: "poe2",
      defaultLeague: "Standard",
    });
    expect(parsed[0].title).toBe("My Snipes");
    expect(parsed[0].bookmarks[0].title).toBe("Belt");
    expect(parsed[0].bookmarks[0].searchUrl).toBe(folder.bookmarks[0].searchUrl);
  });

  it("throws descriptive error on invalid input", () => {
    expect(() => parseBetterTradingImport("not-valid-at-all!!!")).toThrow(
      /Unrecognized Better Trading/
    );
  });
});
