import { getWorkerContext } from "../workerContext";

export function getCommit(): string {
    return String(getWorkerContext()?.env?.HEAD_COMMIT || "worker");
}
