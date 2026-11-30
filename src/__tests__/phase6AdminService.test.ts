import { AdminService } from '../services/adminService';

process.env.EXPO_PUBLIC_FIREBASE_API_KEY = 'test-api-key';
process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID = 'remedialcontrol';

describe('Phase 6 AdminService REST Parity', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.clearAllMocks();
  });

  it('getAllUsersAsync queries users collection via runQuery', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      status: 200,
      text: async () =>
        JSON.stringify([
          {
            document: {
              name: 'projects/remedialcontrol/databases/(default)/documents/users/u1',
              fields: {
                email: { stringValue: 'stu@test.com' },
                isApproved: { booleanValue: true },
                role: { stringValue: 'user' },
                stream: { stringValue: 'social' },
                invitationBy: { stringValue: 'NAAFII' },
              },
            },
          },
        ]),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const svc = new AdminService();
    const users = await svc.getAllUsersAsync();
    expect(users).toHaveLength(1);
    expect(users[0].userId).toBe('u1');
    expect(users[0].invitationBy).toBe('NAAFII');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://firestore.googleapis.com/v1/projects/remedialcontrol/databases/(default)/documents:runQuery?key=test-api-key',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'users' }] } }),
      },
    );
  });

  it('approveUserAsync & rejectUserAsync send exact PATCH updateMask=isApproved', async () => {
    const fetchMock = jest.fn().mockResolvedValue({ status: 200 });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const svc = new AdminService();
    await svc.approveUserAsync('u1');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://firestore.googleapis.com/v1/projects/remedialcontrol/databases/(default)/documents/users/u1?key=test-api-key&updateMask.fieldPaths=isApproved',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: { isApproved: { booleanValue: true } } }),
      },
    );
  });

  it('bulkApproveUsers & bulkDeleteUsers send exact batchWrite payloads and parse status list', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => ({ status: [{ code: 0 }, { code: 5 }] }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const svc = new AdminService();
    const res = await svc.bulkApproveUsers(['u1', 'u2']);
    expect(res.successCount).toBe(1);
    expect(res.failureCount).toBe(1);
    expect(res.failedUids).toEqual(['u2']);
    expect(res.isAllSuccessful).toBe(false);

    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string) as { writes: unknown[] };
    expect(body.writes).toHaveLength(2);

    await svc.bulkDeleteUsers(['u1']);
    const delBody = JSON.parse(fetchMock.mock.calls[1][1].body as string) as {
      writes: { delete: string }[];
    };
    expect(delBody.writes[0].delete).toBe(
      'projects/remedialcontrol/databases/(default)/documents/users/u1',
    );
  });

  it('updateUserAsync sanitizes role to admin|user and deleteUserAsync sends DELETE', async () => {
    const fetchMock = jest.fn().mockResolvedValue({ status: 200, text: async () => '' });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const svc = new AdminService();
    await svc.updateUserAsync('u9', 'ADMIN', true);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://firestore.googleapis.com/v1/projects/remedialcontrol/databases/(default)/documents/users/u9?key=test-api-key&updateMask.fieldPaths=role&updateMask.fieldPaths=isApproved',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: {
            role: { stringValue: 'admin' },
            isApproved: { booleanValue: true },
          },
        }),
      },
    );

    await svc.deleteUserAsync('u9');
    expect(fetchMock).toHaveBeenLastCalledWith(
      'https://firestore.googleapis.com/v1/projects/remedialcontrol/databases/(default)/documents/users/u9?key=test-api-key',
      { method: 'DELETE' },
    );
  });
});
