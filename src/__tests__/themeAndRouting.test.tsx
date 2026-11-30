import React from 'react';
import { Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { ThemeProvider, useAppTheme } from '../providers/ThemeProvider';
import { resolveRouteRedirect, SessionKeys } from '../routing/routeGuard';
import { AppColors } from '../theme/appTheme';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

const mockedStorage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;

function ThemeHarness() {
  const { themeMode, isDark, toggleTheme, setThemeMode, colors } = useAppTheme();
  return (
    <View>
      <Text testID="mode">{themeMode}</Text>
      <Text testID="isDark">{String(isDark)}</Text>
      <Text testID="primary">{colors.primary}</Text>
      <Text testID="toggle" onPress={() => void toggleTheme()}>
        toggle
      </Text>
      <Text testID="setSystem" onPress={() => void setThemeMode('system')}>
        system
      </Text>
    </View>
  );
}

describe('ThemeProvider & AppTheme', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('loads saved dark mode from AsyncStorage and toggles cleanly', async () => {
    mockedStorage.getItem.mockResolvedValueOnce('dark');

    const { getByTestId } = await render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>,
    );

    await waitFor(() => expect(getByTestId('mode').props.children).toBe('dark'));
    expect(getByTestId('isDark').props.children).toBe('true');
    expect(getByTestId('primary').props.children).toBe(AppColors.darkPrimary);

    await fireEvent.press(getByTestId('toggle'));
    await waitFor(() => expect(getByTestId('mode').props.children).toBe('light'));
    expect(mockedStorage.setItem).toHaveBeenCalledWith('app_theme_mode', 'light');

    await fireEvent.press(getByTestId('setSystem'));
    await waitFor(() => expect(getByTestId('mode').props.children).toBe('system'));
    expect(mockedStorage.removeItem).toHaveBeenCalledWith('app_theme_mode');
  });
});

describe('resolveRouteRedirect (1:1 app_router.dart parity)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('allows public routes without reading AsyncStorage', async () => {
    for (const route of ['/splash', '/login', '/signup', '/payment-verification', '/admin-login']) {
      await expect(resolveRouteRedirect(route)).resolves.toBeNull();
    }
    expect(mockedStorage.getItem).not.toHaveBeenCalled();
  });

  it('redirects /admin-dashboard to /admin-login when AdminUserId is missing', async () => {
    mockedStorage.getItem.mockResolvedValueOnce(null);
    await expect(resolveRouteRedirect('/admin-dashboard')).resolves.toBe('/admin-login');

    mockedStorage.getItem.mockResolvedValueOnce('admin-uid-1');
    await expect(resolveRouteRedirect('/admin-dashboard')).resolves.toBeNull();
  });

  it('redirects protected routes to /signup when unauthenticated and never registered', async () => {
    mockedStorage.getItem.mockImplementation(async () => null);
    await expect(resolveRouteRedirect('/home')).resolves.toBe('/signup');
  });

  it('redirects protected routes to /login when unauthenticated but previously registered or remembered', async () => {
    mockedStorage.getItem.mockImplementation(async (key) => {
      if (key === SessionKeys.hasRegisteredKey) return 'true';
      return null;
    });
    await expect(resolveRouteRedirect('/courses')).resolves.toBe('/login');
  });

  it('allows protected routes when IsLoggedIn is true', async () => {
    mockedStorage.getItem.mockImplementation(async (key) => {
      if (key === SessionKeys.isLoggedInKey) return 'true';
      return null;
    });
    await expect(resolveRouteRedirect('/home')).resolves.toBeNull();
  });
});
