import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../providers/ThemeProvider';

export function PlaceholderScreen({ title }: { title: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.container, { backgroundColor: colors.scaffold }]}>
      <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: 'bold' },
});
