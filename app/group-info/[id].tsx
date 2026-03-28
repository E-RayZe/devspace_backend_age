import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, Alert, Platform } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { API_URL } from '@/constants/api';
import { getToken } from '@/constants/authStorage';
import * as Clipboard from 'expo-clipboard';

export default function GroupInfoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [chatDetails, setChatDetails] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);

  useEffect(() => {
    fetchCurrentUser();
    fetchGroupInfo();
  }, []);

  const fetchCurrentUser = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/user/me`, { headers: { Authorization: `Bearer ${token}` }});
      if (res.ok) setCurrentUser(await res.json());
    } catch (error) { console.log(error); }
  };

  const fetchGroupInfo = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/chat/${id}`, { headers: { Authorization: `Bearer ${token}` }});
      if (res.ok) setChatDetails(await res.json());
    } catch (error) { console.log(error); } 
    finally { setLoading(false); }
  };

  const startDirectMessage = async (userId: string, username: string) => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ userId }),
      });
      if (res.ok) {
        const fullChat = await res.json();
        router.push({ pathname: '/chat-room/[id]', params: { id: fullChat._id, name: username } } as any);
      }
    } catch (error) { console.log(error); }
  };

  const handleAdminAction = async (userId: string, username: string, currentStatus: boolean) => {
    const action = currentStatus ? 'remove' : 'add';
    const actionText = currentStatus ? `Remove ${username} from Admin?` : `Make ${username} an Admin?`;
    
    Alert.alert("Manage Admin", actionText, [
      { text: "Cancel", style: "cancel" },
      { text: "Yes", style: "default", onPress: async () => {
          try {
            const token = await getToken();
            const res = await fetch(`${API_URL}/chat/coadmin`, {
              method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
              body: JSON.stringify({ chatId: id, userId, action })
            });
            if (res.ok) fetchGroupInfo(); 
            else Alert.alert("Error", "Action failed.");
          } catch (error) { console.log(error); }
        }
      }
    ]);
  };

  const copyChatId = async () => {
    await Clipboard.setStringAsync(id);
    Alert.alert('Copied!', 'Room ID copied to clipboard. Paste this in your GitHub Webhook settings.');
  };

  const handleLeaveGroup = () => {
    Alert.alert("Exit Workspace?", "Are you sure you want to leave this project room?", [
      { text: "Cancel", style: "cancel" },
      { text: "Exit Group", style: "destructive", onPress: executeLeaveGroup }
    ]);
  };

  const executeLeaveGroup = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/chat/leave`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ chatId: id })
      });
      if (res.ok) {
        router.replace('/'); 
      } else {
        Alert.alert("Error", "Failed to leave the group.");
      }
    } catch (error) { console.log(error); }
  };

  if (loading || !chatDetails) return <View style={styles.container}><ActivityIndicator size="large" color="#38bdf8" style={{marginTop: 50}} /></View>;

  const membersList = chatDetails.users || [];
  const isMeMainAdmin = chatDetails.groupAdmin?._id === currentUser?._id;
  const isMeCoAdmin = chatDetails.coAdmins?.some((admin: any) => admin._id === currentUser?._id);
  const isAnyAdmin = isMeMainAdmin || isMeCoAdmin;

  // 👇 NAYA: Dynamic Header Title
  const chatDisplayName = chatDetails.isGroupChat ? chatDetails.chatName : 'Direct Message';

  // 👇 NAYA: Pura Top Section ab ListHeaderComponent me aayega taaki pura page smooth scroll kare
  const renderHeader = () => (
    <View>
      <View style={styles.groupHeaderInfo}>
        <View style={[styles.groupAvatar, !chatDetails.isGroupChat && {backgroundColor: '#38bdf8'}]}>
            {/* Changed from briefcase to people for group feeling */}
            <Ionicons name={chatDetails.isGroupChat ? "people" : "person"} size={45} color="#fff" />
        </View>
        <Text style={styles.groupName}>{chatDisplayName}</Text>
        <Text style={styles.memberCount}>{membersList.length} Participants</Text>
      </View>

      {chatDetails.isGroupChat && isAnyAdmin && (
        <View style={styles.adminSection}>
           <Text style={styles.sectionTitle}>External Integrations</Text>
           <View style={styles.webhookCard}>
              <View style={styles.webhookInfo}>
                 <View style={styles.gitIconBg}>
                    <Ionicons name="logo-github" size={24} color="#f8fafc" />
                 </View>
                 <View style={{ marginLeft: 12, flex: 1 }}>
                    <Text style={styles.webhookTitle}>GitHub Webhook</Text>
                    <Text style={styles.webhookDesc}>Connect repository updates</Text>
                    <View style={styles.idBadge}>
                        <Text style={styles.idText} numberOfLines={1}>{id}</Text>
                    </View>
                 </View>
              </View>
              <TouchableOpacity style={styles.copyBtn} onPress={copyChatId} activeOpacity={0.7}>
                 <Ionicons name="copy-outline" size={18} color="#38bdf8" />
                 <Text style={styles.copyBtnText}>Copy</Text>
              </TouchableOpacity>
           </View>
        </View>
      )}

      <Text style={[styles.sectionTitle, { paddingHorizontal: 20, marginTop: 25, marginBottom: 5 }]}>
        Members ({membersList.length})
      </Text>
    </View>
  );

  const renderFooter = () => {
    if (!chatDetails.isGroupChat) return null;
    return (
      <View style={{ paddingHorizontal: 20 }}>
        <TouchableOpacity style={styles.leaveGroupBtn} onPress={handleLeaveGroup} activeOpacity={0.8}>
          <Ionicons name="log-out-outline" size={24} color="#ef4444" />
          <Text style={styles.leaveGroupText}>Exit Room</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Fixed Slim Top Bar */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
            <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{chatDisplayName}</Text>
      </View>

      {/* Main Full-Page Scrollable List */}
      <FlatList
        data={membersList}
        keyExtractor={(item) => item._id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
        ListHeaderComponent={renderHeader}
        ListFooterComponent={renderFooter}
        renderItem={({ item }) => {
          const isMe = item._id === currentUser?._id;
          const isMainAdmin = item._id === chatDetails.groupAdmin?._id;
          const isCoAdmin = chatDetails.coAdmins?.some((admin: any) => admin._id === item._id);
          const isMemberAdmin = isMainAdmin || isCoAdmin;

          return (
            <View style={styles.memberItem}>
              <View style={styles.memberLeft}>
                <View style={styles.avatarSmall}><Text style={{color: '#fff', fontWeight: 'bold', fontSize: 16}}>{item.username.charAt(0).toUpperCase()}</Text></View>
                <View>
                  <Text style={styles.memberName}>{item.username} {isMe && <Text style={{color: '#64748b'}}>(You)</Text>}</Text>
                  {isMemberAdmin && <Text style={styles.adminText}>{isMainAdmin ? 'Creator' : 'Admin'}</Text>}
                </View>
              </View>

              <View style={styles.memberRight}>
                {chatDetails.isGroupChat && isMeMainAdmin && !isMe && (
                  <TouchableOpacity 
                    style={[styles.actionBtn, { marginRight: 10, backgroundColor: isCoAdmin ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)', borderColor: isCoAdmin ? 'rgba(239, 68, 68, 0.3)' : 'rgba(16, 185, 129, 0.3)' }]} 
                    onPress={() => handleAdminAction(item._id, item.username, isCoAdmin)}
                  >
                    <Ionicons name={isCoAdmin ? "shield-half-outline" : "shield-checkmark"} size={18} color={isCoAdmin ? "#ef4444" : "#10b981"} />
                  </TouchableOpacity>
                )}
                {!isMe && (
                  <TouchableOpacity style={styles.msgBtn} onPress={() => startDirectMessage(item._id, item.username)}>
                    <Ionicons name="chatbubble-ellipses" size={20} color="#38bdf8" />
                  </TouchableOpacity>
                )}
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#020617' }, 
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 15, paddingTop: 50, backgroundColor: '#0f172a', borderBottomWidth: 1, borderColor: '#1e293b' },
  backBtn: { marginRight: 15, padding: 5 },
  headerTitle: { color: '#f8fafc', fontSize: 18, fontWeight: 'bold', letterSpacing: 0.5, flex: 1 },
  
  groupHeaderInfo: { alignItems: 'center', paddingVertical: 35, paddingHorizontal: 20, backgroundColor: '#0f172a', borderBottomWidth: 1, borderColor: '#1e293b' },
  groupAvatar: { width: 90, height: 90, borderRadius: 28, backgroundColor: '#6366f1', justifyContent: 'center', alignItems: 'center', marginBottom: 15, shadowColor: '#6366f1', shadowOffset: {width: 0, height: 8}, shadowOpacity: 0.4, shadowRadius: 12, elevation: 10 },
  groupName: { color: '#f8fafc', fontSize: 26, fontWeight: '900', marginBottom: 6, letterSpacing: 0.5, textAlign: 'center' },
  memberCount: { color: '#64748b', fontSize: 14, fontWeight: '600' },
  
  adminSection: { marginTop: 20, paddingHorizontal: 20 },
  sectionTitle: { color: '#64748b', fontSize: 13, fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: 1 },
  webhookCard: { backgroundColor: '#0f172a', borderRadius: 16, padding: 16, marginTop: 12, borderWidth: 1, borderColor: '#1e293b', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  webhookInfo: { flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 10 },
  gitIconBg: { padding: 10, backgroundColor: '#1e293b', borderRadius: 12 },
  webhookTitle: { color: '#f8fafc', fontSize: 15, fontWeight: 'bold' },
  webhookDesc: { color: '#94a3b8', fontSize: 12, marginTop: 2, marginBottom: 6 },
  idBadge: { backgroundColor: '#020617', paddingVertical: 4, paddingHorizontal: 8, borderRadius: 6, alignSelf: 'flex-start', borderWidth: 1, borderColor: '#1e293b' },
  idText: { color: '#38bdf8', fontSize: 11, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace', fontWeight: 'bold' },
  copyBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(56, 189, 248, 0.1)', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(56, 189, 248, 0.3)' },
  copyBtnText: { color: '#38bdf8', marginLeft: 6, fontWeight: 'bold', fontSize: 13 },

  memberItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: '#0f172a' },
  memberLeft: { flexDirection: 'row', alignItems: 'center' },
  avatarSmall: { width: 46, height: 46, borderRadius: 14, backgroundColor: '#3b82f6', justifyContent: 'center', alignItems: 'center', marginRight: 15 },
  memberName: { color: '#f8fafc', fontSize: 16, fontWeight: 'bold' },
  adminText: { color: '#10b981', fontSize: 12, fontWeight: 'bold', marginTop: 3 },
  memberRight: { flexDirection: 'row', alignItems: 'center' },
  msgBtn: { padding: 10, backgroundColor: 'rgba(56, 189, 248, 0.1)', borderRadius: 10, borderWidth: 1, borderColor: 'rgba(56, 189, 248, 0.2)' },
  actionBtn: { padding: 10, borderRadius: 10, borderWidth: 1 },

  leaveGroupBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(239, 68, 68, 0.05)', paddingVertical: 16, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.2)', marginTop: 35, marginBottom: 20 },
  leaveGroupText: { color: '#ef4444', fontSize: 16, fontWeight: 'bold', marginLeft: 10, letterSpacing: 0.5 },
});