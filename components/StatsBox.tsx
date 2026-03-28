import { View, Text, StyleSheet } from 'react-native';

export default function StatsBox({ title, value }: { title: string, value: string | number }) {
  return (
    <View style={styles.box}>
      <Text style={styles.value}>{value}</Text>
      <Text style={styles.title}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: '#1e293b', padding: 14, borderRadius: 12, width: '48%', marginBottom: 12 },
  value: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  title: { color: '#94a3b8', fontSize: 12 },
});