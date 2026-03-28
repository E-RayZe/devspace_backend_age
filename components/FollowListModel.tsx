import { View, Text, StyleSheet, Modal, TouchableOpacity, FlatList, ActivityIndicator } from 'react-native';
import { useEffect, useState } from 'react';
import { API_URL } from '@/constants/api';
import { getToken } from '@/constants/authStorage';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

export default function FollowListModal({ visible, onClose, type, userId }: { visible: boolean, onClose: () => void, type: 'followers' | 'following', userId: string }) {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (visible && userId) fetchUsers();
  }, [visible, userId, type]);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/user/${userId}/${type}`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) setUsers(await res.json());
    } catch (error) { console.log(error); } finally { setLoading(false); }
  };

  const handleUserClick = (id: string) => {
    onClose();
    router.push({ pathname: '/user/[id]', params: { id } } as any);
  };

  return (
    <Modal visible={visible} transparent={true} animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.modalContent}>
          <View style={styles.header}>
            <Text style={styles.title}>{type}</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}><Ionicons name="close" size={24} color="#94a3b8" /></TouchableOpacity>
          </View>

          {loading ? (
            <ActivityIndicator size="large" color="#38bdf8" style={{ marginTop: 50 }} />
          ) : (
            <FlatList
              data={users}
              keyExtractor={(item) => item._id}
              ListEmptyComponent={<Text style={styles.emptyText}>No users found.</Text>}
              renderItem={({ item }) => (
                <TouchableOpacity style={styles.userRow} activeOpacity={0.8} onPress={() => handleUserClick(item._id)}>
                  <View style={styles.avatar}><Text style={styles.avatarText}>{item.username?.charAt(0).toUpperCase()}</Text></View>
                  <Text style={styles.username}>{item.username}</Text>
                </TouchableOpacity>
              )}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#0f172a', height: '70%', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, borderWidth: 1, borderColor: '#334155' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, borderBottomWidth: 1, borderBottomColor: '#1e293b', paddingBottom: 15 },
  title: { color: '#fff', fontSize: 18, fontWeight: 'bold', textTransform: 'capitalize' },
  closeBtn: { padding: 5 },
  emptyText: { color: '#64748b', textAlign: 'center', marginTop: 30, fontStyle: 'italic' },
  userRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1e293b', padding: 15, borderRadius: 12, marginBottom: 10, borderWidth: 1, borderColor: '#334155' },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#38bdf8', justifyContent: 'center', alignItems: 'center', marginRight: 15 },
  avatarText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  username: { color: '#f8fafc', fontSize: 16, fontWeight: 'bold' }
});