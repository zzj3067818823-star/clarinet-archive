import type { ScoreView } from "@contracts/score";
import { getOfflineBlob } from "@/lib/offline";

export type ScoreFileKind = "pdf" | "musicxml" | "other";

export function getScoreFileKind(score: Pick<ScoreView, "fileName" | "mimeType">): ScoreFileKind {
  const extension = score.fileName?.split(".").pop()?.toLowerCase() ?? "";
  if (score.mimeType === "application/pdf" || extension === "pdf") return "pdf";
  if (["xml", "musicxml", "mxl"].includes(extension) || score.mimeType?.includes("xml")) return "musicxml";
  return "other";
}

export function withPdfMimeType(blob: Blob, score: Pick<ScoreView, "fileName" | "mimeType">) {
  if (getScoreFileKind(score) !== "pdf" || blob.type === "application/pdf") return blob;
  return blob.slice(0, blob.size, "application/pdf");
}

export async function getScoreBlob(score: ScoreView, resolveRemoteUrl: (download: boolean) => Promise<string>) {
  if (score.id < 0) {
    const blob = await getOfflineBlob(score.id);
    if (!blob) throw new Error("本机文件不存在，可能已被清除。请重新收录原文件。");
    return withPdfMimeType(blob, score);
  }
  const url = await resolveRemoteUrl(false);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`文件读取失败（${response.status}），请稍后重试。`);
  return withPdfMimeType(await response.blob(), score);
}

export async function getScoreObjectUrl(score: ScoreView, resolveRemoteUrl: (download: boolean) => Promise<string>) {
  if (score.id >= 0) return { url: await resolveRemoteUrl(false), objectUrl: false };
  const blob = await getScoreBlob(score, resolveRemoteUrl);
  return { url: URL.createObjectURL(blob), objectUrl: true };
}

export type DownloadResult = "shared" | "requested" | "cancelled" | "wechat";

export function isWeChatBrowser(userAgent = navigator.userAgent) {
  return /MicroMessenger/i.test(userAgent);
}

export function isMobileBrowser(userAgent = navigator.userAgent) {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent);
}

export async function downloadBlob(blob: Blob, fileName: string): Promise<DownloadResult> {
  if (isMobileBrowser() && typeof navigator.share === "function") {
    const file = new File([blob], fileName, { type: blob.type || "application/octet-stream" });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: fileName });
        return "shared";
      }
    } catch (reason) {
      if (reason instanceof Error && reason.name === "AbortError") return "cancelled";
      // Some mobile browsers expose file sharing before it is actually available.
    }
  }
  if (isWeChatBrowser()) return "wechat";
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return "requested";
}

export function downloadResultMessage(result: Exclude<DownloadResult, "cancelled">) {
  if (result === "shared") return "已打开系统分享面板，可选择“存储到文件”或发送给他人";
  if (result === "wechat") return "微信限制了文件下载。请点右上角“···”，选择“在浏览器打开”，再点击下载文件。";
  return "已请求下载，请在设备的下载列表中查看";
}

export function openBlankTab() {
  const tab = window.open("about:blank", "_blank");
  if (tab) tab.opener = null;
  return tab;
}

export function openFileInTab(url: string, tab: Window | null) {
  if (tab && !tab.closed) {
    tab.location.href = url;
    return;
  }
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.target = "_blank";
  anchor.rel = "noreferrer";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}
