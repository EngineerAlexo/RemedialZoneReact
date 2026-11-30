import React from 'react';
import { BackHandler, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import HomeRoute from '../../app/home';
import CoursesRoute from '../../app/courses';
import LoginRoute from '../../app/login';
import { ThemeProvider } from '../providers/ThemeProvider';
import { resolveRouteRedirect, SessionKeys } from '../routing/routeGuard';
import { AdminService } from '../services/adminService';
import { CoursePdfService } from '../services/coursePdfService';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    getItem: jest.fn(async (key: string) => store.get(key) ?? null),
    setItem: jest.fn(async (key: string, val: string) => {
      store.set(key, val);
    }),
    removeItem: jest.fn(async (key: string) => {
      store.delete(key);
    }),
    clear: jest.fn(async () => {
      store.clear();
    }),
  };
});

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    back: mockBack,
  }),
  useLocalSearchParams: () => ({}),
}));

jest.mock('expo-linear-gradient', () => ({
  LinearGradient: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

jest.mock('@expo/vector-icons', () => ({
  MaterialIcons: () => null,
}));

jest.mock('react-native-safe-area-context', () => {
  const { View: RNView } = jest.requireActual('react-native');
  return {
    SafeAreaView: ({ children, ...rest }: { children?: React.ReactNode }) => (
      <RNView {...rest}>{children}</RNView>
    ),
  };
});

jest.mock('../components/motion/BouncingWidget', () => ({
  BouncingWidget: ({
    children,
    onPress,
    onTap,
    accessibilityLabel,
  }: {
    children?: React.ReactNode;
    onPress?: () => void;
    onTap?: () => void;
    accessibilityLabel?: string;
  }) => {
    const { Pressable } = jest.requireActual('react-native');
    return (
      <Pressable onPress={onTap ?? onPress} accessibilityLabel={accessibilityLabel}>
        {children}
      </Pressable>
    );
  },
}));

jest.mock('../components/motion/StaggeredListItem', () => ({
  StaggeredListItem: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(async () => true),
}));

jest.mock('expo-secure-store', () => {
  const map = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (k: string) => map.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => {
      map.set(k, v);
    }),
    deleteItemAsync: jest.fn(async (k: string) => {
      map.delete(k);
    }),
  };
});

jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(() => 'smoke-uuid-1234-5678-90ab-cdef12345678'),
}));

jest.mock('expo-constants', () => ({
  expoConfig: {
    extra: {
      firebaseApiKey: 'test-key',
      firebaseProjectId: 'remedialcontrol',
    },
  },
}));

jest.mock('../services/challengeService', () => ({
  ChallengeService: jest.fn().mockImplementation(() => ({
    getRecentNotificationsAsync: jest.fn(async () => []),
  })),
}));

jest.mock('../services/userSessionMonitorService', () => ({
  sessionMonitor: {
    startMonitoring: jest.fn(),
    stopMonitoring: jest.fn(),
    requestImmediateRecheck: jest.fn(),
  },
}));

jest.mock('../services/coursePdfStorage', () => ({
  coursePdfStorage: {
    getLocalFilePath: jest.fn(async (name: string) =>
      name === 'Maths.pdf' ? 'file:///cached/Maths.pdf' : null,
    ),
    isPdfDownloaded: jest.fn(async (name: string) => name === 'Maths.pdf'),
    getFormattedFileSize: jest.fn(async (name: string) => (name === 'Maths.pdf' ? '2.4 MB' : null)),
    downloadPdf: jest.fn(async (opts: { fileName: string; onProgress: (p: number) => void }) => {
      opts.onProgress(100);
      return `file:///cached/${opts.fileName}`;
    }),
    checkForOnlineUpdate: jest.fn(async () => false),
    deleteCachedPdf: jest.fn(async () => true),
  },
}));

describe('Phase 7 E2E smoke & UI polish checks', () => {
  const mockedStorage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;

  beforeEach(async () => {
    jest.clearAllMocks();
    await mockedStorage.clear();
  });

  it('enforces route protection for anonymous vs authenticated sessions', async () => {
    await expect(resolveRouteRedirect('/home')).resolves.toBe('/signup');
    await mockedStorage.setItem(SessionKeys.hasRegisteredKey, 'true');
    await expect(resolveRouteRedirect('/home')).resolves.toBe('/login');
    await expect(resolveRouteRedirect('/courses')).resolves.toBe('/login');
    await expect(resolveRouteRedirect('/admin-dashboard')).resolves.toBe('/admin-login');
    await expect(resolveRouteRedirect('/login')).resolves.toBeNull();

    await mockedStorage.setItem(SessionKeys.isLoggedInKey, 'true');
    await expect(resolveRouteRedirect('/home')).resolves.toBeNull();
    await expect(resolveRouteRedirect('/courses')).resolves.toBeNull();

    await mockedStorage.setItem(SessionKeys.adminUserIdKey, 'admin-1');
    await expect(resolveRouteRedirect('/admin-dashboard')).resolves.toBeNull();
  });

  it('renders Login screen with Remember Me and Create Account controls', async () => {
    const { getByText, getByPlaceholderText, unmount } = await render(
      <ThemeProvider>
        <LoginRoute />
      </ThemeProvider>,
    );

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    expect(getByText('Remedial Zone')).toBeTruthy();
    expect(getByPlaceholderText('student@example.com')).toBeTruthy();
    expect(getByPlaceholderText('Enter your password')).toBeTruthy();
    expect(getByText('Remember Me')).toBeTruthy();
    expect(getByText('Create Account')).toBeTruthy();

    await act(async () => {
      fireEvent.press(getByText('Create Account'));
    });
    expect(mockReplace).toHaveBeenCalledWith('/signup');

    await act(async () => {
      unmount();
    });
  });

  it('renders Home screen stream card, navigation cards, and handles Android BackHandler on drawer', async () => {
    const originalOs = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    let backCallback: Parameters<typeof BackHandler.addEventListener>[1] | undefined;
    const addSpy = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_evt, cb) => {
      backCallback = cb;
      return { remove: jest.fn() };
    });

    await mockedStorage.setItem(SessionKeys.userStreamKey, 'natural');
    await mockedStorage.setItem(SessionKeys.currentUserKey, 'smoke@example.com');
    await mockedStorage.setItem(SessionKeys.isLoggedInKey, 'true');

    const { getByText, getByLabelText, queryByText, unmount } = await render(
      <ThemeProvider>
        <HomeRoute />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(getByText('Natural Science Stream')).toBeTruthy();
    });

    expect(getByText('Natural Remedial Courses')).toBeTruthy();
    expect(getByText('Natural Chapter Notes')).toBeTruthy();
    expect(getByText('Natural VIP Quizzes')).toBeTruthy();

    await act(async () => {
      fireEvent.press(getByText('Natural Remedial Courses'));
    });
    expect(mockPush).toHaveBeenCalledWith('/courses');

    await act(async () => {
      fireEvent.press(getByLabelText('Open navigation menu'));
    });
    await waitFor(() => {
      expect(getByText('Help And Support')).toBeTruthy();
    });

    expect(backCallback).toBeDefined();
    let handled: boolean | null | undefined = false;
    await act(async () => {
      handled = backCallback ? (backCallback as () => boolean | null | undefined)() : false;
    });
    expect(handled).toBe(true);
    await waitFor(() => {
      expect(queryByText('Help And Support')).toBeNull();
    });

    await act(async () => {
      unmount();
    });
    addSpy.mockRestore();
    Object.defineProperty(Platform, 'OS', { value: originalOs, configurable: true });
  });

  it('renders Courses screen filtered by stream, supports search, and opens cached PDF Viewer', async () => {
    await mockedStorage.setItem(SessionKeys.userStreamKey, 'natural');

    const { getByText, queryByText, getByPlaceholderText, unmount } = await render(
      <ThemeProvider>
        <CoursesRoute />
      </ThemeProvider>,
    );

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });

    expect(getByText('General Physics')).toBeTruthy();
    expect(getByText('General Biology')).toBeTruthy();
    expect(getByText('General Chemistry')).toBeTruthy();
    expect(getByText('Remedial Mathematics (Natural)')).toBeTruthy();
    expect(queryByText('Geography of Ethiopia & The Horn')).toBeNull();

    // Verify Maths.pdf cached badge & PDF viewer navigation
    expect(getByText(/2\.4 MB/)).toBeTruthy();
    await act(async () => {
      fireEvent.press(getByText('Remedial Mathematics (Natural)'));
    });
    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith(
        '/pdf-viewer?file=file%3A%2F%2F%2Fcached%2FMaths.pdf&title=Remedial%20Mathematics%20(Natural)',
      );
    });

    await act(async () => {
      fireEvent.changeText(getByPlaceholderText('Search textbooks & modules...'), 'chem');
    });
    expect(getByText('General Chemistry')).toBeTruthy();
    expect(queryByText('General Physics')).toBeNull();

    await act(async () => {
      unmount();
    });
  });

  it('runs a mocked CoursePdfService download + check-for-updates flow and exports AdminService', async () => {
    const progressValues: number[] = [];
    const uri = await CoursePdfService.downloadPdf({
      url: 'https://github.com/remedial/releases/Maths.pdf',
      fileName: 'Maths.pdf',
      onProgress: (p) => progressValues.push(p),
    });
    expect(uri).toBe('file:///cached/Maths.pdf');
    expect(progressValues).toEqual([100]);

    await expect(
      CoursePdfService.checkForOnlineUpdate(
        'https://github.com/remedial/releases/Maths.pdf',
        'Maths.pdf',
      ),
    ).resolves.toBe(false);
    await expect(CoursePdfService.deleteCachedPdf('Maths.pdf')).resolves.toBe(true);
    expect(typeof AdminService).toBe('function');
  });
});
