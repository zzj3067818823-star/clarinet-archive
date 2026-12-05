import { describe, expect, it } from "vitest";
import { clampZoom, columnsFor, fittedPageWidth, movePage, pageGroup, pageGroupStart } from "./readerLogic";

const desktopPage = {
  stageWidth: 1440,
  stageHeight: 700,
  zoom: 1,
  continuous: false,
  aspect: 1.414,
  fitMode: "page" as const,
};

describe("reader layout", () => {
  it("keeps page groups aligned", () => {
    expect(pageGroupStart(3, 2)).toBe(3);
    expect(pageGroup(4, 4, 10)).toEqual([1, 2, 3, 4]);
    expect(pageGroup(10, 4, 10)).toEqual([9, 10]);
  });

  it("bounds navigation and zoom", () => {
    expect(movePage(1, -1, 8, 2, false)).toBe(1);
    expect(movePage(7, 1, 8, 2, false)).toBe(8);
    expect(clampZoom(3)).toBe(2);
    expect(clampZoom(0)).toBe(0.5);
  });

  it("uses a two by two four-page grid", () => {
    expect(columnsFor(1)).toBe(1);
    expect(columnsFor(2)).toBe(2);
    expect(columnsFor(4)).toBe(2);
  });

  it("fits a complete desktop page into the available height", () => {
    expect(fittedPageWidth({ ...desktopPage, pagesPerView: 1 })).toBe(451);
    expect(fittedPageWidth({ ...desktopPage, pagesPerView: 4 })).toBe(219);
  });

  it("keeps mobile width fitting and desktop continuous scrolling", () => {
    expect(fittedPageWidth({ ...desktopPage, stageWidth: 375, pagesPerView: 1, fitMode: "width" })).toBe(335);
    expect(fittedPageWidth({ ...desktopPage, pagesPerView: 1, continuous: true })).toBe(1000);
  });

  it("scales the fitted page without exceeding the zoom cap", () => {
    expect(fittedPageWidth({ ...desktopPage, pagesPerView: 1, zoom: 1.5 })).toBe(676);
    expect(fittedPageWidth({ ...desktopPage, stageWidth: 5000, stageHeight: 3000, pagesPerView: 1, zoom: 2 })).toBe(2000);
  });

  it("supports actual PDF size independent of the viewport", () => {
    expect(fittedPageWidth({ ...desktopPage, stageWidth: 375, pagesPerView: 1, fitMode: "actual", actualWidth: 612 })).toBe(816);
    expect(fittedPageWidth({ ...desktopPage, pagesPerView: 1, fitMode: "actual", actualWidth: 612, zoom: 1.5 })).toBe(1224);
  });
});
