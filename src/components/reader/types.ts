import type { PDFDocumentProxy } from "pdfjs-dist";

export type Tool = "ballpoint" | "pencil" | "fountain" | "highlighter" | "eraser";

export type Point = { x: number; y: number; pressure: number };
export type Stroke = {
  id: string;
  tool: Tool;
  color: string;
  size: number;
  points: Point[];
};
export type StrokeMap = Record<number, Stroke[]>;
export type ReaderDocument = {
  pdf: PDFDocumentProxy;
  name: string;
  key: string;
};
