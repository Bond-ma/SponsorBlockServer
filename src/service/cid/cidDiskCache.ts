export class CidDiskCache {
    close(): void {}
    async get<T>(_key: string): Promise<T | null> {
        return null;
    }
    async set(_key: string, _value: unknown, _ttlMs?: number): Promise<void> {}
    async delete(_key: string): Promise<void> {}
}

const instance = new CidDiskCache();

export function getCidDiskCache(): CidDiskCache {
    return instance;
}
