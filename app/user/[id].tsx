import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, ScrollView } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { API_URL } from '@/constants/api';
import { getToken } from '@/constants/authStorage';

export default function UserProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [user, setUser] = useState<any>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isFollowing, setIsFollowing] = useState(false);

  useEffect(() => {
    fetchCurrentUser();
    fetchUserProfile();
  }, [id]);

  const fetchCurrentUser = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/user/me`, { headers: { Authorization: `Bearer ${token}` }});
      if (res.ok) setCurrentUser(await res.json());
    } catch (error) { console.log(error); }
  };

  const fetchUserProfile = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/user/${id}`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const data = await res.json();
        setUser(data);
        
        // Check if I am following this user
        const tokenUser = await fetch(`${API_URL}/user/me`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json());
        setIsFollowing(data.followers.some((f: any) => f._id === tokenUser._id || f === tokenUser._id));
      }
    } catch (error) { console.log(error); }
    finally { setLoading(false); }
  };

  const handleFollowToggle = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/user/follow/${id}`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        setIsFollowing(!isFollowing);
        fetchUserProfile(); // Refresh counts
      }
    } catch (error) { console.log(error); }
  };

  const startChat = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ userId: id }),
      });
      if (res.ok) {
        const fullChat = await res.json();
        router.push({ pathname: '/chat-room/[id]', params: { id: fullChat._id, name: user.username } } as any);
      }
    } catch (error) { console.log(error); }
  };

  if (loading || !user) {
    return <View style={styles.container}><ActivityIndicator size="large" color="#38bdf8" style={{ marginTop: 50 }} /></View>;
  }

  const isMe = currentUser?._id === user._id;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Developer Profile</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
        
        {/* Main Identity Section */}
        <View style={styles.identityCard}>
          <View style={styles.avatarLarge}>
            <Text style={styles.avatarTextLarge}>{user.username.charAt(0).toUpperCase()}</Text>
          </View>
          <Text style={styles.username}>{user.username}</Text>
          <Text style={styles.email}>{user.email}</Text>

          {/* Follow Stats */}
          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statCount}>{user.followers?.length || 0}</Text>
              <Text style={styles.statLabel}>Followers</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.statBox}>
              <Text style={styles.statCount}>{user.following?.length || 0}</Text>
              <Text style={styles.statLabel}>Following</Text>
            </View>
          </View>

          {/* Action Buttons */}
          {!isMe && (
            <View style={styles.actionRow}>
              <TouchableOpacity 
                style={[styles.actionBtn, isFollowing ? styles.followingBtn : styles.followBtn]} 
                onPress={handleFollowToggle}
              >
                <Ionicons name={isFollowing ? "checkmark" : "person-add"} size={18} color="#fff" />
                <Text style={styles.actionBtnText}>{isFollowing ? "Following" : "Follow"}</Text>
              </TouchableOpacity>
              
              <TouchableOpacity style={styles.messageBtn} onPress={startChat}>
                <Ionicons name="chatbubbles" size={18} color="#38bdf8" />
                <Text style={styles.messageBtnText}>Message</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Bio Section */}
        <View style={styles.infoCard}>
          <Text style={styles.sectionTitle}>About</Text>
          <Text style={styles.bioText}>{user.bio || "This developer hasn't added a bio yet."}</Text>
        </View>

        {/* Integrations Section (Respecting Privacy) */}
        <View style={styles.infoCard}>
          <Text style={styles.sectionTitle}>Linked Accounts</Text>

          <View style={styles.integrationRow}>
            <Ionicons name="logo-github" size={24} color="#f8fafc" />
            <View style={{ flex: 1, marginLeft: 15 }}>
              <Text style={styles.integrationTitle}>GitHub</Text>
              {user.isGithubPublic ? (
                 <Text style={styles.integrationActive}>{user.githubUsername ? user.githubUsername : 'Account Linked'}</Text>
              ) : (
                 <Text style={styles.integrationPrivate}>🔒 Private</Text>
              )}
            </View>
          </View>

          <View style={[styles.integrationRow, { borderBottomWidth: 0, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderColor: '#1e293b' }]}>
            <Ionicons name="code-slash" size={24} color="#38bdf8" />
            <View style={{ flex: 1, marginLeft: 15 }}>
              <Text style={styles.integrationTitle}>WakaTime</Text>
              {user.isWakatimePublic ? (
                 <Text style={styles.integrationActive}>{user.wakatimeKey ? 'Tracking Active' : 'Account Linked'}</Text>
              ) : (
                 <Text style={styles.integrationPrivate}>🔒 Private</Text>
              )}
            </View>
          </View>
        </View>

      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#020617' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 15, paddingTop: 50, backgroundColor: '#0f172a', borderBottomWidth: 1, borderColor: '#1e293b' },
  backBtn: { marginRight: 15, padding: 5 },
  headerTitle: { color: '#f8fafc', fontSize: 20, fontWeight: 'bold' },
  
  identityCard: { alignItems: 'center', backgroundColor: '#0f172a', paddingVertical: 35, paddingHorizontal: 20, borderBottomWidth: 1, borderColor: '#1e293b' },
  avatarLarge: { width: 100, height: 100, borderRadius: 30, backgroundColor: '#6366f1', justifyContent: 'center', alignItems: 'center', marginBottom: 15, shadowColor: '#6366f1', shadowOffset: {width: 0, height: 8}, shadowOpacity: 0.5, shadowRadius: 15, elevation: 10 },
  avatarTextLarge: { color: '#fff', fontSize: 36, fontWeight: '900' },
  username: { color: '#f8fafc', fontSize: 26, fontWeight: '900', marginBottom: 5 },
  email: { color: '#94a3b8', fontSize: 14, marginBottom: 25 },
  
  statsRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#020617', paddingVertical: 12, paddingHorizontal: 25, borderRadius: 16, borderWidth: 1, borderColor: '#1e293b' },
  statBox: { alignItems: 'center', paddingHorizontal: 15 },
  statCount: { color: '#f8fafc', fontSize: 18, fontWeight: 'bold' },
  statLabel: { color: '#64748b', fontSize: 12, marginTop: 2 },
  divider: { width: 1, height: 30, backgroundColor: '#334155', marginHorizontal: 10 },

  actionRow: { flexDirection: 'row', marginTop: 25, gap: 15 },
  actionBtn: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 25, borderRadius: 12 },
  followBtn: { backgroundColor: '#10b981' },
  followingBtn: { backgroundColor: '#334155' },
  actionBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 15, marginLeft: 8 },
  messageBtn: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 20, borderRadius: 12, backgroundColor: 'rgba(56, 189, 248, 0.1)', borderWidth: 1, borderColor: 'rgba(56, 189, 248, 0.3)' },
  messageBtnText: { color: '#38bdf8', fontWeight: 'bold', fontSize: 15, marginLeft: 8 },

  infoCard: { backgroundColor: '#0f172a', marginHorizontal: 15, marginTop: 20, borderRadius: 16, padding: 20, borderWidth: 1, borderColor: '#1e293b' },
  sectionTitle: { color: '#f8fafc', fontSize: 16, fontWeight: 'bold', marginBottom: 12 },
  bioText: { color: '#cbd5e1', fontSize: 14, lineHeight: 22 },

  integrationRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 5 },
  integrationTitle: { color: '#f8fafc', fontSize: 15, fontWeight: 'bold' },
  integrationActive: { color: '#10b981', fontSize: 13, marginTop: 2 },
  integrationPrivate: { color: '#ef4444', fontSize: 13, marginTop: 2, fontStyle: 'italic' },
});