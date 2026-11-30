import { Alert } from 'react-native';

export interface ConfirmOptions {
  confirmText?: string;
  cancelText?: string;
  destructive?: boolean;
}

export function showAlert(title: string, message: string, onOk?: () => void): void {
  Alert.alert(
    title,
    message,
    [
      {
        text: 'OK',
        onPress: () => onOk?.(),
      },
    ],
    { cancelable: false },
  );
}

export function showConfirm(
  title: string,
  message: string,
  options?: ConfirmOptions,
): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        {
          text: options?.cancelText ?? 'Cancel',
          style: 'cancel',
          onPress: () => resolve(false),
        },
        {
          text: options?.confirmText ?? 'OK',
          style: options?.destructive ? 'destructive' : 'default',
          onPress: () => resolve(true),
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
