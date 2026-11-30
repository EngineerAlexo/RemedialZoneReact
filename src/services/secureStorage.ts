// TypeScript module declaration; Metro / Jest resolves secureStorage.native.ts or secureStorage.web.ts at runtime.
export interface SecureStorageAdapter {
  setItemAsync(key: string, value: string): Promise<void>;
  getItemAsync(key: string): Promise<string | null>;
  deleteItemAsync(key: string): Promise<void>;
}

const impl: SecureStorageAdapter = {
  async setItemAsync() {
    throw new Error('Platform implementation missing');
  },
  async getItemAsync() {
    return null;
  },
  async deleteItemAsync() {
    throw new Error('Platform implementation missing');
  },
};

export const setItemAsync = impl.setItemAsync;
export const getItemAsync = impl.getItemAsync;
export const deleteItemAsync = impl.deleteItemAsync;
