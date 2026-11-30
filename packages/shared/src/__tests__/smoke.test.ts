import { describe, expect, it } from "vitest";

import { formatTHB } from "../format";

describe("formatTHB smoke", () => {
  it("formats integer baht amounts without decimals", () => {
    expect(formatTHB(1500)).toBe("฿1,500");
  });

  it("formats fractional baht amounts with two decimals", () => {
    expect(formatTHB(1550.5)).toBe("฿1,550.50");
  });
});
