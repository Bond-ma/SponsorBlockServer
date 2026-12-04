import { PreviewUnavailable } from "./previewErrors";
import { PreviewFingerprint } from "../../types/cidReplacement.model";

export { PreviewUnavailable } from "./previewErrors";

export function previewUrl(input: unknown): string {
    return typeof input === "string" ? input : "";
}

export class BilibiliPreviewClient {
    readonly signal: AbortSignal = new AbortController().signal;
    downloadedBytes = 0;

    async getVideoPages(_videoID: string): Promise<any> {
        throw new PreviewUnavailable("preview_unavailable_in_worker");
    }

    async getFingerprint(_videoID: string, _cid: string, _duration: number): Promise<PreviewFingerprint> {
        throw new PreviewUnavailable("preview_unavailable_in_worker");
    }
}
