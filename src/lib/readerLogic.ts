export type PageDirection = "horizontal" | "vertical" | "continuous";
export type PagesPerView = 1 | 2 | 4;
export type FitMode = "width" | "page" | "actual";

export function clampZoom(value: number) {
  return Math.min(2, Math.max(0.5, Math.round(value * 20) / 20));
}

export function pageGroupStart(page: number, pagesPerView: PagesPerView) {
  return Math.floor((Math.max(1, page) - 1) / pagesPerView) * pagesPerView + 1;
}

export function pageGroup(page: number, pagesPerView: PagesPerView, totalPages: number) {
  const start = pageGroupStart(page, pagesPerView);
  return Array.from(
    { length: Math.max(0, Math.min(pagesPerView, totalPages - start + 1)) },
    (_, index) => start + index,
  );
}

export function movePage(page: number, delta: number, totalPages: number, pagesPerView: PagesPerView, continuous: boolean) {
  const step = continuous ? pagesPerView : pagesPerView;
  return Math.min(totalPages, Math.max(1, page + delta * step));
}

export function columnsFor(pagesPerView: PagesPerView) {
  return pagesPerView === 4 ? 2 : pagesPerView;
}

type PageWidthOptions = {
  stageWidth: number;
  stageHeight: number;
  pagesPerView: PagesPerView;
  zoom: number;
  continuous: boolean;
  aspect: number;
  fitMode: FitMode;
  actualWidth?: number;
};

export function fittedPageWidth({
  stageWidth,
  stageHeight,
  pagesPerView,
  zoom,
  continuous,
  aspect,
  fitMode,
  actualWidth = 612,
}: PageWidthOptions) {
  if (fitMode === "actual") return Math.max(120, Math.floor(actualWidth * (96 / 72) * zoom));

  const columns = columnsFor(pagesPerView);
  const gap = pagesPerView === 1 ? 0 : 16;
  const usableWidth = Math.max(220, stageWidth - (continuous ? 56 : 40) - gap * (columns - 1));
  const widthFit = (usableWidth / columns) * zoom;
  if (fitMode === "width") return Math.max(120, Math.floor(widthFit));
  if (continuous) return Math.max(120, Math.floor(Math.min(widthFit, 1000 * zoom)));

  const rows = pagesPerView === 4 ? 2 : 1;
  const verticalSpace = Math.max(240, stageHeight - 62 - gap * (rows - 1));
  const heightFit = (verticalSpace / rows / Math.max(1, aspect)) * zoom;
  return Math.max(120, Math.floor(Math.min(widthFit, heightFit, 1000 * zoom)));
}
