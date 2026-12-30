import { describe, expect, it } from "vitest";
import { NEWS_ITEMS, getVisibleNewsItems } from "./items";

describe("news items", () => {
  it("has 28 week posts plus the safety, 7-day special, 50+ sounds Black Friday Special, Cyber Monday Special and Christmas sleigh items with Berlin offsets", () => {
    expect(NEWS_ITEMS).toHaveLength(39);
    expect(NEWS_ITEMS.some((i) => i.id === "black-friday-special-2026")).toBe(true);
    for (const item of NEWS_ITEMS) expect(item.publishAt).toMatch(/\+01:00$/);
  });
  it("hides everything before the first slot", () => {
    expect(getVisibleNewsItems(Date.parse("2026-10-26T07:59:59+01:00"))).toHaveLength(0);
  });
  it("shows items from their publish time, newest first", () => {
    const v = getVisibleNewsItems(Date.parse("2026-10-26T12:30:00+01:00"));
    expect(v.map((i) => i.publishAt)).toEqual([
      "2026-10-26T12:30:00+01:00",
      "2026-10-26T10:05:00+01:00",
      "2026-10-26T08:00:00+01:00",
    ]);
  });
  it("shows the 7-day special from 3 Nov 15:00", () => {
    expect(getVisibleNewsItems(Date.parse("2026-11-03T15:00:00+01:00"))).toHaveLength(30);
  });
  it("shows all after the week", () => {
    expect(getVisibleNewsItems(Date.parse("2026-11-02T00:00:00+01:00"))).toHaveLength(29);
  });
  it("shows the Black Friday Special from 9 Nov 13:00", () => {
    expect(getVisibleNewsItems(Date.parse("2026-11-09T12:59:59+01:00"))).toHaveLength(31);
    const v = getVisibleNewsItems(Date.parse("2026-11-09T13:00:00+01:00"));
    expect(v).toHaveLength(32);
    expect(v[0]?.id).toBe("black-friday-special-2026");
  });
  it("shows the last-hours Black Friday item from 27 Nov 11:47", () => {
    expect(getVisibleNewsItems(Date.parse("2026-11-27T11:46:59+01:00"))).toHaveLength(32);
    const v = getVisibleNewsItems(Date.parse("2026-11-27T11:47:00+01:00"));
    expect(v).toHaveLength(33);
    expect(v[0]?.id).toBe("black-friday-tonight-2026");
    expect(v[0]?.image).toBe("/news/black-friday/black-friday-special-v8.png");
  });
  it("says the last-hours Black Friday item is try-free until tonight and Start Drive opens the V8", () => {
    const item = NEWS_ITEMS.find((i) => i.id === "black-friday-tonight-2026")!;
    expect(item.text).toBe(
      "Last hours of Black Friday Special on ELCAMOSO run until tonight, 27.11. 23:59 Berlin time. I made this for my Tesla Model Y, but you can actually try it in any car… even for free. Start Drive opens the V8.",
    );
    expect(item.textDe).toMatch(/letzten Stunden/);
    expect(item.textDe).toMatch(/Tesla Model Y/);
    expect(item.textDe).toMatch(/jedem Auto/);
    expect(item.textDe).toMatch(/sogar kostenlos/);
    expect(item.textRo).toMatch(/Ultimele ore/);
    expect(item.textRo).toMatch(/Model Y/);
    expect(item.textRo).toMatch(/orice mașină/);
    expect(item.textRo).toMatch(/gratuit/);
    for (const text of [item.text, item.textDe, item.textRo]) {
      expect(text).toMatch(/Start Drive/);
      expect(text).toMatch(/V8/);
      expect(text).toMatch(/27\.11\./);
      expect(text).toMatch(/23:59/);
    }
  });
  it("says home-page Start Drive opens American Muscle V8, and keeps the Rave allowance separate", () => {
    const item = NEWS_ITEMS.find((i) => i.id === "black-friday-special-2026")!;
    for (const text of [item.text, item.textDe, item.textRo]) {
      expect(text).toMatch(/Start Drive/);
      expect(text).toContain("American Muscle V8");
      expect(text).not.toMatch(/Start Drive[^.]{0,80}Midnight Dark Rave/);
      expect(text).toMatch(/Midnight Dark Rave/);
    }
  });
  it("shows the Cyber Monday Special from 28 Nov 00:00", () => {
    expect(getVisibleNewsItems(Date.parse("2026-11-27T23:59:59+01:00"))).toHaveLength(33);
    const v = getVisibleNewsItems(Date.parse("2026-11-28T00:00:00+01:00"));
    expect(v).toHaveLength(34);
    expect(v[0]?.id).toBe("cyber-monday-special-2026");
    expect(v[0]?.link?.href).toBe("/sounds");
  });
  it("Cyber Monday item names the dates, the same conditions and excludes Drive+ in EN/DE/RO", () => {
    const item = NEWS_ITEMS.find((i) => i.id === "cyber-monday-special-2026")!;
    for (const text of [item.text, item.textDe!, item.textRo!]) {
      expect(text).toContain("Cyber Monday");
      expect(text).toContain("28");
      expect(text).toMatch(/30/);
      expect(text).toMatch(/2026/);
      expect(text).toMatch(/23:59/);
      expect(text).toContain("American Muscle V8");
      expect(text).toContain("Midnight Dark Rave");
      expect(text).toMatch(/15/);
      expect(text).toMatch(/Drive\+/);
      expect(text).not.toMatch(/Start Drive[^.]{0,80}Midnight Dark Rave/);
    }
    expect(item.textDe).toMatch(/28\. November bis 30\. November 2026/);
    expect(item.textRo).toMatch(/28 noiembrie până pe 30 noiembrie 2026/);
    expect(item.text).toMatch(/Founders Pack/);
    expect(item.text).toMatch(/4-month Drive the Music trial/);
    expect(item.textDe).toMatch(/Founders Pack/);
    expect(item.textDe).toMatch(/4-monatige/);
    expect(item.textRo).toMatch(/Founders Pack/);
    expect(item.textRo).toMatch(/4 luni/);
  });
  it("shows the Santa Christmas Sleigh item from 10 Dec 00:00", () => {
    expect(getVisibleNewsItems(Date.parse("2026-12-09T23:59:59+01:00"))).toHaveLength(34);
    const v = getVisibleNewsItems(Date.parse("2026-12-10T00:00:00+01:00"));
    expect(v).toHaveLength(35);
    expect(v[0]?.id).toBe("santa-christmas-sleigh-2026");
    expect(v[0]?.text).toBe(
      "Waiting for Tesla's Christmas update? I got impatient and built my own. Santa Christmas Sleigh in ELCAMOSO: two reindeer up front, hooves in the snow, sleigh bells, and zero hay to clean up afterwards. Reindeer not included in the range estimate.",
    );
    expect(v[0]?.image).toBe("/news/christmas-2026/01-christmas-eve-santa-christmas-sleigh.png");
  });
  it("keeps the Santa V8 Sleigh item hidden until 11 Dec 17:32 Berlin", () => {
    const before = getVisibleNewsItems(Date.parse("2026-12-11T17:31:59+01:00"));
    expect(before).toHaveLength(35);
    expect(before.some((i) => i.id === "santa-v8-sleigh-2026")).toBe(false);
    const v = getVisibleNewsItems(Date.parse("2026-12-11T17:32:00+01:00"));
    expect(v).toHaveLength(36);
    expect(v[0]?.id).toBe("santa-v8-sleigh-2026");
    expect(v[0]?.text).toBe(
      "Tesla's Christmas update is lovely, but I felt Santa deserved more torque. So ELCAMOSO has Santa V8 Sleigh: a sleigh with a muscle V8 under the hood and bright Christmas jingle bells. The reindeer have been demoted to passengers.",
    );
    expect(v[0]?.image).toBe("/news/christmas-2026/02-alt-santa-v8-sleigh.png");
  });
  it("keeps new-year-time-machine-2026 hidden until its X publish time", () => {
    const before = getVisibleNewsItems(Date.parse("2026-12-31T17:31:59+01:00"));
    expect(before.some((i) => i.id === "new-year-time-machine-2026")).toBe(false);
    const after = getVisibleNewsItems(Date.parse("2026-12-31T17:32:00+01:00"));
    expect(after[0]?.id).toBe("new-year-time-machine-2026");
    expect(after[0]?.text).toBe(
      "Silvester, and I'm jumping from 2026 into 2027 before midnight. Time Machine in ELCAMOSO takes me from a Romanian carriage in 1700 through a two-stroke classic, a V8, a V10 and a rocket car, all the way to a UFO. Tesla drivers, the fireworks can catch up.",
    );
    expect(after[0]?.image).toBe("/news/new-year-2027/01-2026-12-31-time-machine.png");
  });
  it("keeps new-year-zen-drive-2027 hidden until its X publish time", () => {
    const before = getVisibleNewsItems(Date.parse("2027-01-01T17:31:59+01:00"));
    expect(before.some((i) => i.id === "new-year-zen-drive-2027")).toBe(false);
    const after = getVisibleNewsItems(Date.parse("2027-01-01T17:32:00+01:00"));
    expect(after[0]?.id).toBe("new-year-zen-drive-2027");
    expect(after[0]?.text).toBe(
      "Happy New Year. My first drive of 2027 gets a quiet reset. Zen Drive in ELCAMOSO: soft wind, a breath-like resonance and rare chimes, calming even at speed. Tesla drivers, if the fireworks kept you up, this is the gentle way into the new year.",
    );
    expect(after[0]?.image).toBe("/news/new-year-2027/02-2027-01-01-zen-drive.png");
  });
  it("keeps new-year-racing-v10-2027 hidden until its X publish time", () => {
    const before = getVisibleNewsItems(Date.parse("2027-01-02T17:31:59+01:00"));
    expect(before.some((i) => i.id === "new-year-racing-v10-2027")).toBe(false);
    const after = getVisibleNewsItems(Date.parse("2027-01-02T17:32:00+01:00"));
    expect(after[0]?.id).toBe("new-year-racing-v10-2027");
    expect(after[0]?.text).toBe(
      "New Year resolutions usually last until the first cold morning. Mine is simpler: make the everyday drive more fun. Racing V10 in ELCAMOSO is tight, urgent and metallic, climbs fast and reacts the instant I ask. Tesla and Cybertruck drivers, this is my kind of resolution.",
    );
    expect(after[0]?.image).toBe("/news/new-year-2027/03-2027-01-02-racing-v10.png");
  });
});
