import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const uiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const fontDir = path.join(uiRoot, "public", "fonts");
const upstreamFontDir = path.join(uiRoot, "vendor", "fonts");
const cssPath = path.join(uiRoot, "src", "index.css");

// Unmodified upstream Inter faces: not served (outside public/). The subset
// tool derives the served subsets from them; the runner history-asset pipeline
// stages the Latin subset (ui/public/fonts) as its bundle font asset.
const upstreamFontFiles = ["InterVariable.woff2", "InterVariable-Italic.woff2"];
// Served non-Inter face bundled beside the subsets.
const servedFontFiles = ["PaperMono-Variable.woff2"];
// Per-script subsets the CSS serves so a page fetches only the scripts it
// renders (ui/scripts/subset-inter-fonts.py regenerates them).
const subsetFontFiles = ["", "Italic-"].flatMap(style =>
  ["Cyrillic-Ext", "Cyrillic", "Greek-Ext", "Greek", "Vietnamese", "Latin-Ext", "Latin"].map(script => `InterVariable-${style}${script}.woff2`),
);

describe("bundled UI font assets", () => {
  it("ships the variable font files used by the CSS", () => {
    const css = readFileSync(cssPath, "utf8");

    for (const fileName of upstreamFontFiles) {
      const fontPath = path.join(upstreamFontDir, fileName);
      expect(existsSync(fontPath), `${fileName} should exist in ui/vendor/fonts`).toBe(true);
      expect(
        readFileSync(fontPath).subarray(0, 4).toString("ascii"),
        `${fileName} should be woff2`,
      ).toBe("wOF2");
      // The all-scripts faces must stay off the served surface: they exist
      // only as the subset tool's input.
      expect(existsSync(path.join(fontDir, fileName)), `${fileName} should not be served from ui/public/fonts`).toBe(false);
    }

    const fontFiles = [
      ...subsetFontFiles.map(fileName => ({ fileName, scopedByCss: true })),
      ...servedFontFiles.map(fileName => ({ fileName, scopedByCss: false })),
    ];
    for (const { fileName, scopedByCss } of fontFiles) {
      const fontPath = path.join(fontDir, fileName);
      expect(existsSync(fontPath), `${fileName} should exist in ui/public/fonts`).toBe(true);
      expect(statSync(fontPath).isFile(), `${fileName} should be a file`).toBe(true);
      expect(
        readFileSync(fontPath).subarray(0, 4).toString("ascii"),
        `${fileName} should be woff2`,
      ).toBe("wOF2");
      if (!scopedByCss) continue;
      const face = css.match(new RegExp(`@font-face \\{[^}]*url\\("/fonts/${fileName}"\\)[^}]*\\}`));
      expect(face, `${fileName} should have an @font-face in index.css`).not.toBeNull();
      expect(face![0], `${fileName} face should scope itself with unicode-range`).toContain("unicode-range:");
    }

    expect(css).toContain('--font-sans: "InterVariable"');
  });

  it("sources the brand showcase page from the Latin subset", () => {
    const brandPage = readFileSync(path.join(uiRoot, "public", "avatarsfructa.html"), "utf8");
    expect(brandPage).toContain('url("/fonts/InterVariable-Latin.woff2")');
    for (const fileName of upstreamFontFiles) {
      expect(brandPage, `brand page should not source the all-scripts ${fileName}`).not.toContain(fileName);
    }
  });

  it("includes redistribution notice text for the bundled Inter files", () => {
    const notice = readFileSync(path.join(fontDir, "NOTICE.md"), "utf8");

    expect(notice).toContain("Inter");
    expect(notice).toContain("v4.1");
    expect(notice).toContain("SIL Open Font License 1.1");
    expect(notice).toContain("InterVariable.woff2");
    expect(notice).toContain("InterVariable-Italic.woff2");
    expect(notice).toContain("subset-inter-fonts.py");
  });

  it("ships the Inter OFL license text beside the subsets", () => {
    const licensePath = path.join(fontDir, "Inter-OFL.txt");
    expect(existsSync(licensePath), "Inter-OFL.txt should exist in ui/public/fonts").toBe(true);
    const license = readFileSync(licensePath, "utf8");
    expect(license).toContain("SIL OPEN FONT LICENSE Version 1.1");
    expect(license).toContain("The Inter Project Authors");
    expect(readFileSync(path.join(fontDir, "NOTICE.md"), "utf8")).toContain("Inter-OFL.txt");
  });
});