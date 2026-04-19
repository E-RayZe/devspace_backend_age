import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, Modal, TextInput, Platform, UIManager, LayoutAnimation, Vibration, RefreshControl } from 'react-native';
import { useEffect, useState, useCallback } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { API_URL } from '@/constants/api';
import { getToken } from '@/constants/authStorage';
import AsyncStorage from '@react-native-async-storage/async-storage';
import io from 'socket.io-client';

import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

// Enable LayoutAnimation for Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type AlertButton = { text: string; onPress?: () => void; isDestructive?: boolean; isCancel?: boolean };

export default function ChatsScreen() {
  const insets = useSafeAreaInsets();

  const [chats, setChats] = useState<any[]>([]);
  const [pinnedChats, setPinnedChats] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [refreshing, setRefreshing] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);

  const [isSearchVisible, setIsSearchVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);

  const [isGroupModalVisible, setIsGroupModalVisible] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [selectedUsers, setSelectedUsers] = useState<any[]>([]);
  const [groupCreateLoading, setGroupCreateLoading] = useState(false);

  const [actionMenu, setActionMenu] = useState({ visible: false, chatId: '', chatName: '', isPinned: false });

  const [customAlert, setCustomAlert] = useState<{
    visible: boolean; title: string; message: string; type: 'success' | 'error' | 'warning' | 'info'; buttons?: AlertButton[];
  }>({ visible: false, title: '', message: '', type: 'info' });

  const showAlert = (title: string, message: string, type: 'success' | 'error' | 'warning' | 'info' = 'info', buttons?: AlertButton[]) => {
    setCustomAlert({ visible: true, title, message, type, buttons });
  };
  const hideAlert = () => setCustomAlert(prev => ({ ...prev, visible: false }));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchCurrentUser();
    await fetchChats();
    await loadPinnedChats();
    setRefreshing(false);
  }, []);

  useEffect(() => {
    const ENDPOINT = API_URL.replace('/api', '');
    const socket = io(ENDPOINT);
    
    const setupGlobalSocket = async () => {
        const token = await getToken();
        const res = await fetch(`${API_URL}/user/me`, { headers: { Authorization: `Bearer ${token}` }});
        if (res.ok) {
            const user = await res.json();
            socket.emit("setup", user);
            
            socket.on("message recieved", (newMessageRecieved: any) => {
                setChats((prevChats) => {
                    const chatIndex = prevChats.findIndex((c) => c._id === newMessageRecieved.chat._id);
                    if (chatIndex !== -1) {
                        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                        const updatedChats = [...prevChats];
                        updatedChats[chatIndex] = {
                            ...updatedChats[chatIndex],
                            latestMessage: newMessageRecieved,
                            updatedAt: new Date().toISOString(),
                            unreadCount: (updatedChats[chatIndex].unreadCount || 0) + 1
                        };
                        return updatedChats;
                    } else {
                        fetchChats();
                        return prevChats;
                    }
                });
            });
        }
    };
    setupGlobalSocket();
    return () => { socket.disconnect(); };
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchCurrentUser();
      fetchChats();
      loadPinnedChats();
    }, [])
  );

  const loadPinnedChats = async () => {
    try {
      const storedPins = await AsyncStorage.getItem('devspace_pinned_chats');
      if (storedPins) setPinnedChats(JSON.parse(storedPins));
    } catch (e) { console.log(e); }
  };

  const togglePinChat = async () => {
    let updatedPins = [];
    if (actionMenu.isPinned) {
      updatedPins = pinnedChats.filter(id => id !== actionMenu.chatId);
    } else {
      updatedPins = [...pinnedChats, actionMenu.chatId];
    }
    
    setPinnedChats(updatedPins);
    await AsyncStorage.setItem('devspace_pinned_chats', JSON.stringify(updatedPins));
    
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setActionMenu(prev => ({ ...prev, visible: false }));
  };

  const fetchCurrentUser = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/user/me`, { headers: { Authorization: `Bearer ${token}` }});
      if (res.ok) setCurrentUser(await res.json());
    } catch (error) { console.log("Fetch user error:", error); }
  };

  const fetchChats = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/chat`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setChats(await res.json());
      }
    } catch (error) { console.log('Error fetching chats:', error); } 
    finally { setLoading(false); }
  };

  const handleSearch = async (query: string) => {
    setSearchQuery(query);
    if (!query) { setSearchResults([]); return; }
    setSearchLoading(true);
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/user/search?search=${query}`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) setSearchResults(await res.json());
    } catch (error) { console.log('Search Error:', error); } 
    finally { setSearchLoading(false); }
  };

  const startChat = async (userId: string) => {
    setIsSearchVisible(false);
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ userId }),
      });
      if (res.ok) {
        const fullChat = await res.json();
        router.push({ pathname: '/chat-room/[id]', params: { id: fullChat._id, name: getChatName(fullChat) } } as any);
      }
    } catch (error) { console.log('Error starting chat:', error); }
  };

  const handleSelectUser = (userToAdd: any) => {
    if (selectedUsers.some((u) => u._id === userToAdd._id)) return;
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setSelectedUsers([...selectedUsers, userToAdd]);
  };

  const handleCreateGroup = async () => {
    if (!groupName || selectedUsers.length < 2) {
      showAlert("Missing Details", "Please enter a project name and select at least 2 developers.", "warning");
      return;
    }
    setGroupCreateLoading(true);
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/chat/group`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name: groupName, users: JSON.stringify(selectedUsers.map((u) => u._id)) }),
      });
      if (res.ok) {
        const newGroup = await res.json();
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setChats([newGroup, ...chats]);
        setIsGroupModalVisible(false);
        setGroupName('');
        setSelectedUsers([]);
        router.push({ pathname: '/chat-room/[id]', params: { id: newGroup._id, name: newGroup.chatName } } as any);
      }
    } catch (error) { console.log('Error creating room:', error); }
    finally { setGroupCreateLoading(false); }
  };

  const confirmDeleteChat = (chatId: string, chatName: string) => {
    showAlert("Delete Room?", `Permanently delete "${chatName}"? This action cannot be undone.`, "warning", [
      { text: "Cancel", isCancel: true },
      { text: "Delete", isDestructive: true, onPress: () => deleteChat(chatId) }
    ]);
  };

  const deleteChat = async (chatId: string) => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/chat/${chatId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setChats(prevChats => prevChats.filter(c => c._id !== chatId));
        if (pinnedChats.includes(chatId)) {
           const updatedPins = pinnedChats.filter(id => id !== chatId);
           setPinnedChats(updatedPins);
           await AsyncStorage.setItem('devspace_pinned_chats', JSON.stringify(updatedPins));
        }
        showAlert("Deleted", "Workspace room removed successfully.", "success");
      } else {
        showAlert("Error", "You don't have permission to delete this room.", "error");
      }
    } catch (error) { showAlert("Error", "Network issue while deleting.", "error"); }
  };

  const getChatName = (chat: any) => {
    if (chat.isGroupChat) return chat.chatName || "Project Room";
    if (!currentUser || !chat.users) return "Loading...";
    const otherUser = chat.users.find((u: any) => u._id !== currentUser._id);
    return otherUser?.username || "DevSpace User";
  };

  const sortedChats = [...chats].sort((a, b) => {
    const aPinned = pinnedChats.includes(a._id);
    const bPinned = pinnedChats.includes(b._id);
    if (aPinned && !bPinned) return -1;
    if (!aPinned && bPinned) return 1;
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });

  const renderChatItem = ({ item }: { item: any }) => {
    const chatName = getChatName(item);
    const isPinned = pinnedChats.includes(item._id);
    let messageText = "Room Created! Say Hi 👋";
    if (item.latestMessage) {
        const senderName = item.latestMessage.sender?.username || "Bot";
        const content = item.latestMessage.content || "";
        messageText = `${senderName}: ${content.replace(/```[\s\S]*?```/g, '[Code Snippet]')}`;
    }

    return (
      <TouchableOpacity 
        style={[styles.chatCard, isPinned && { borderColor: '#38bdf8', backgroundColor: 'rgba(56, 189, 248, 0.03)' }]}
        activeOpacity={0.7}
        onPress={() => router.push({ pathname: '/chat-room/[id]', params: { id: item._id, name: chatName } } as any)}
        onLongPress={() => {
          Vibration.vibrate(40);
          setActionMenu({ visible: true, chatId: item._id, chatName, isPinned });
        }}
      >
        <View style={[styles.avatar, item.isGroupChat && { backgroundColor: '#6366f1' }]}>
          {item.isGroupChat ? <Ionicons name="people" size={24} color="#fff" /> : <Text style={styles.avatarText}>{chatName.charAt(0).toUpperCase()}</Text>}
        </View>
        <View style={styles.chatDetails}>
          <View style={{flexDirection: 'row', alignItems: 'center', marginBottom: 4}}>
             <Text style={styles.chatName}>{chatName}</Text>
             {isPinned && <Ionicons name="pin" size={14} color="#38bdf8" style={{marginLeft: 6}} />}
          </View>
          <Text style={[styles.latestMessage, item.unreadCount > 0 && { color: '#f8fafc', fontWeight: 'bold' }]} numberOfLines={1}>
            {messageText}
          </Text>
        </View>

        {item.unreadCount > 0 && (
            <View style={styles.unreadBadge}>
                <Text style={styles.unreadBadgeText}>{item.unreadCount}</Text>
            </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      
      {/* Status bar ko force white karne ke liye */}
      <StatusBar style="light" backgroundColor="#0f172a" translucent={false} />

      <View style={[styles.header, { paddingTop: Math.max(insets.top, 20) + 10 }]}>
        <View>
          <Text style={styles.headerTitle}>Inbox & Rooms</Text>
          <Text style={styles.headerSub}>Long-press any room for options</Text>
        </View>
        <TouchableOpacity style={styles.addIconBtn} onPress={() => setIsGroupModalVisible(true)} activeOpacity={0.8}>
          <Ionicons name="add" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#38bdf8" style={{ marginTop: 50 }} />
      ) : chats.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconBg}>
            <Ionicons name="chatbubbles-outline" size={50} color="#38bdf8" />
          </View>
          <Text style={styles.emptyText}>No Active Rooms</Text>
          <Text style={styles.emptySubText}>Create a Project Room or search developers to start collaborating.</Text>
        </View>
      ) : (
        <FlatList 
          data={sortedChats} 
          keyExtractor={(item) => item._id} 
          renderItem={renderChatItem} 
          showsVerticalScrollIndicator={false} 
          contentContainerStyle={{ paddingBottom: 100, paddingTop: 10 }} 
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="#38bdf8"
              colors={['#38bdf8']}
              progressBackgroundColor="#1e293b"
            />
          }
        />
      )}

      {/* FAB for 1-on-1 */}
      <TouchableOpacity style={styles.fab} activeOpacity={0.8} onPress={() => setIsSearchVisible(true)}>
        <Ionicons name="search" size={24} color="#fff" />
      </TouchableOpacity>

      {/* 🌟 MINI ACTION MENU (ON LONG PRESS) */}
      <Modal visible={actionMenu.visible} animationType="fade" transparent={true}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setActionMenu(prev => ({...prev, visible: false}))}>
          <View style={styles.miniMenuBox}>
            <View style={styles.miniMenuHeader}>
              <Text style={styles.miniMenuTitle} numberOfLines={1}>{actionMenu.chatName}</Text>
            </View>
            
            <TouchableOpacity style={styles.miniMenuBtn} onPress={togglePinChat}>
              <Ionicons name={actionMenu.isPinned ? "pin-outline" : "pin"} size={20} color="#f8fafc" />
              <Text style={styles.miniMenuBtnText}>{actionMenu.isPinned ? "Unpin Room" : "Pin to Top"}</Text>
            </TouchableOpacity>
            
            <View style={styles.miniMenuDivider} />
            
            <TouchableOpacity style={styles.miniMenuBtn} onPress={() => {
                setActionMenu(prev => ({...prev, visible: false}));
                confirmDeleteChat(actionMenu.chatId, actionMenu.chatName);
            }}>
              <Ionicons name="trash-outline" size={20} color="#ef4444" />
              <Text style={[styles.miniMenuBtnText, {color: '#ef4444'}]}>Delete Room</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* PREMIUM CREATE PROJECT ROOM MODAL */}
      <Modal visible={isGroupModalVisible} animationType="fade" transparent={true}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContentPremium}>
            <View style={styles.modalHeaderRow}>
              <View style={{flexDirection: 'row', alignItems: 'center'}}>
                <Ionicons name="people" size={22} color="#38bdf8" style={{marginRight: 8}}/>
                <Text style={styles.modalTitle}>New Project Room</Text>
              </View>
              <TouchableOpacity onPress={() => setIsGroupModalVisible(false)}><Ionicons name="close-circle" size={26} color="#475569" /></TouchableOpacity>
            </View>

            <TextInput style={styles.inputGroupPremium} placeholder="Enter Project Name..." placeholderTextColor="#64748b" value={groupName} onChangeText={setGroupName} />
            <TextInput style={[styles.inputGroupPremium, {marginBottom: 10}]} placeholder="Search developers to add..." placeholderTextColor="#64748b" onChangeText={handleSearch} />

            <View style={styles.selectedUsersContainer}>
              {selectedUsers.map((u) => (
                <View key={u._id} style={styles.userChip}>
                  <Text style={styles.userChipText}>{u.username} <Text style={{color: '#cbd5e1'}}>({u.email})</Text></Text>
                  <TouchableOpacity onPress={() => handleSelectUser(selectedUsers.filter(sel => sel._id !== u._id))}>
                    <Ionicons name="close-circle" size={16} color="#fff" style={{marginLeft: 6}}/>
                  </TouchableOpacity>
                </View>
              ))}
            </View>

            {searchLoading ? <ActivityIndicator size="small" color="#38bdf8" style={{marginVertical: 10}} /> : (
              <FlatList 
                data={searchResults.slice(0, 4)} 
                keyExtractor={(item) => item._id}
                renderItem={({ item }) => (
                  <TouchableOpacity style={styles.resultItemPremium} onPress={() => handleSelectUser(item)}>
                    <View style={styles.avatarSmall}><Text style={{color: '#fff', fontWeight: 'bold'}}>{item.username.charAt(0).toUpperCase()}</Text></View>
                    <View style={{flex: 1}}>
                      <Text style={styles.resultNamePremium}>{item.username}</Text>
                      <Text style={styles.resultEmailPremium}>{item.email}</Text>
                    </View>
                    <Ionicons name="add-circle" size={24} color="#10b981" />
                  </TouchableOpacity>
                )}
              />
            )}

            <TouchableOpacity style={styles.createBtnPremium} onPress={handleCreateGroup} disabled={groupCreateLoading} activeOpacity={0.8}>
              <Text style={styles.createBtnTextPremium}>{groupCreateLoading ? "Creating..." : "Create Workspace"}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/*  1-ON-1 SEARCH MODAL */}
      <Modal visible={isSearchVisible} animationType="fade" transparent={true}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContentPremium}>
            <View style={styles.modalHeaderRow}>
              <View style={{flexDirection: 'row', alignItems: 'center'}}>
                <Ionicons name="search" size={22} color="#38bdf8" style={{marginRight: 8}}/>
                <Text style={styles.modalTitle}>Search Network</Text>
              </View>
              <TouchableOpacity onPress={() => setIsSearchVisible(false)}><Ionicons name="close-circle" size={26} color="#475569" /></TouchableOpacity>
            </View>
            
            <TextInput style={[styles.inputGroupPremium, {marginBottom: 15}]} placeholder="Search developers by name..." placeholderTextColor="#64748b" onChangeText={handleSearch} />
            
            {searchLoading ? <ActivityIndicator size="small" color="#38bdf8" /> : (
              <FlatList 
                data={searchResults}
                keyExtractor={(item) => item._id}
                renderItem={({ item }) => (
                  <View style={styles.resultItemPremium}>
                    <TouchableOpacity 
                      style={{flexDirection: 'row', alignItems: 'center', flex: 1}} 
                      onPress={() => {
                        setIsSearchVisible(false);
                        router.push(`/user/${item._id}`);
                      }}
                    >
                      <View style={styles.avatarSmall}>
                        <Text style={{color: '#fff', fontWeight: 'bold'}}>{item.username.charAt(0).toUpperCase()}</Text>
                      </View>
                      <View style={{flex: 1}}>
                        <Text style={styles.resultNamePremium}>{item.username}</Text>
                        <Text style={styles.resultEmailPremium}>{item.email}</Text>
                      </View>
                    </TouchableOpacity>

                    <TouchableOpacity onPress={() => startChat(item._id)} style={styles.chatIconBtn}>
                      <Ionicons name="chatbubble-ellipses" size={20} color="#38bdf8" />
                    </TouchableOpacity>
                  </View>
                )}
              />
            )}
          </View>
        </View>
      </Modal>

      {/* GENERIC CUSTOM MINI ALERT MODAL */}
      <Modal visible={customAlert.visible} transparent={true} animationType="fade">
        <View style={styles.customAlertOverlay}>
          <View style={styles.customAlertBox}>
            <View style={[styles.alertIconBg, customAlert.type === 'error' ? { backgroundColor: 'rgba(239, 68, 68, 0.1)' } : customAlert.type === 'success' ? { backgroundColor: 'rgba(16, 185, 129, 0.1)' } : customAlert.type === 'warning' ? { backgroundColor: 'rgba(251, 191, 36, 0.1)' } : { backgroundColor: 'rgba(56, 189, 248, 0.1)' }]}>
                <Ionicons name={customAlert.type === 'error' ? "close" : customAlert.type === 'success' ? "checkmark" : customAlert.type === 'warning' ? "warning" : "information"} size={28} color={customAlert.type === 'error' ? "#ef4444" : customAlert.type === 'success' ? "#10b981" : customAlert.type === 'warning' ? "#fbbf24" : "#38bdf8"} />
            </View>
            <Text style={styles.customAlertTitle}>{customAlert.title}</Text>
            <Text style={styles.customAlertMessage}>{customAlert.message}</Text>
            <View style={styles.customAlertBtnRow}>
              {customAlert.buttons ? (
                customAlert.buttons.map((btn, idx) => (
                  <TouchableOpacity key={idx} style={[styles.customAlertBtn, btn.isDestructive ? styles.alertBtnDestructive : btn.isCancel ? styles.alertBtnCancel : styles.alertBtnPrimary]} onPress={() => { hideAlert(); if (btn.onPress) btn.onPress(); }}><Text style={styles.customAlertBtnText}>{btn.text}</Text></TouchableOpacity>
                ))
              ) : (
                <TouchableOpacity style={[styles.customAlertBtn, styles.alertBtnPrimary]} onPress={hideAlert}><Text style={styles.customAlertBtnText}>Okay</Text></TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#020617' },
  header: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    paddingHorizontal: 20, 
    paddingBottom: 20, 
    backgroundColor: '#0f172a', 
    borderBottomWidth: 1, 
    borderColor: '#1e293b' 
  },
  headerTitle: { color: '#f8fafc', fontSize: 24, fontWeight: '900', letterSpacing: 0.5 },
  headerSub: { color: '#64748b', fontSize: 11, marginTop: 2 },
  addIconBtn: { backgroundColor: '#38bdf8', padding: 8, borderRadius: 12, shadowColor: '#38bdf8', shadowOffset: {width: 0, height: 4}, shadowOpacity: 0.3, shadowRadius: 6, elevation: 5 },

  chatCard: { flexDirection: 'row', alignItems: 'center', padding: 14, marginHorizontal: 15, marginBottom: 10, backgroundColor: '#0f172a', borderRadius: 14, borderWidth: 1, borderColor: '#1e293b', shadowColor: '#000', shadowOffset: {width: 0, height: 2}, shadowOpacity: 0.2, shadowRadius: 4, elevation: 2 },
  avatar: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#38bdf8', justifyContent: 'center', alignItems: 'center', marginRight: 15 },
  avatarText: { color: '#fff', fontSize: 18, fontWeight: '900' },
  chatDetails: { flex: 1 },
  chatName: { color: '#f8fafc', fontSize: 15, fontWeight: 'bold', letterSpacing: 0.2 },
  latestMessage: { color: '#94a3b8', fontSize: 12 },
  
  unreadBadge: { backgroundColor: '#10b981', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4, marginLeft: 10, minWidth: 26, alignItems: 'center', justifyContent: 'center' },
  unreadBadgeText: { color: '#fff', fontSize: 11, fontWeight: 'bold' },

  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 25 },
  emptyIconBg: { padding: 15, backgroundColor: 'rgba(56, 189, 248, 0.05)', borderRadius: 100, marginBottom: 15 },
  emptyText: { color: '#f8fafc', fontSize: 18, fontWeight: 'bold', marginTop: 10 },
  emptySubText: { color: '#64748b', fontSize: 13, marginTop: 10, textAlign: 'center', lineHeight: 20 },
  
  fab: { position: 'absolute', right: 20, bottom: 20, backgroundColor: '#2563eb', width: 56, height: 56, borderRadius: 18, justifyContent: 'center', alignItems: 'center', shadowColor: '#2563eb', shadowOffset: {width: 0, height: 6}, shadowOpacity: 0.4, shadowRadius: 8, elevation: 8 },
  
  miniMenuBox: { backgroundColor: '#1e293b', width: 250, borderRadius: 16, padding: 10, borderWidth: 1, borderColor: '#334155', shadowColor: '#000', shadowOffset: {width: 0, height: 10}, shadowOpacity: 0.4, shadowRadius: 20, elevation: 10 },
  miniMenuHeader: { paddingHorizontal: 15, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#0f172a', marginBottom: 5 },
  miniMenuTitle: { color: '#94a3b8', fontSize: 12, fontWeight: 'bold', textAlign: 'center', letterSpacing: 0.5, textTransform: 'uppercase' },
  miniMenuBtn: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 15, borderRadius: 10 },
  miniMenuBtnText: { color: '#f8fafc', fontSize: 14, fontWeight: '600', marginLeft: 12 },
  miniMenuDivider: { height: 1, backgroundColor: '#0f172a', marginVertical: 5 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'center', alignItems: 'center', padding: 15 },
  modalContentPremium: { backgroundColor: '#0f172a', width: '100%', maxHeight: '80%', borderRadius: 20, padding: 20, borderWidth: 1, borderColor: '#1e293b' },
  modalHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { color: '#f8fafc', fontSize: 18, fontWeight: 'bold' },
  inputGroupPremium: { backgroundColor: '#1e293b', color: '#f8fafc', padding: 14, borderRadius: 12, borderWidth: 1, borderColor: '#334155', fontSize: 14, marginBottom: 15 },
  
  selectedUsersContainer: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 15 },
  userChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#2563eb', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 15, marginRight: 6, marginBottom: 6 },
  userChipText: { color: '#fff', fontSize: 11, fontWeight: 'bold' },
  
  resultItemPremium: { flexDirection: 'row', alignItems: 'center', padding: 12, backgroundColor: '#1e293b', borderRadius: 12, marginBottom: 8, borderWidth: 1, borderColor: '#334155' },
  avatarSmall: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#3b82f6', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  resultNamePremium: { color: '#f8fafc', fontSize: 14, fontWeight: 'bold' }, 
  resultEmailPremium: { color: '#94a3b8', fontSize: 11, marginTop: 2 },
  chatIconBtn: { padding: 10, backgroundColor: 'rgba(56, 189, 248, 0.1)', borderRadius: 10, marginLeft: 10 },

  createBtnPremium: { backgroundColor: '#10b981', padding: 14, borderRadius: 12, alignItems: 'center', marginTop: 10 },
  createBtnTextPremium: { color: '#fff', fontWeight: 'bold', fontSize: 15, letterSpacing: 0.5 },

  customAlertOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  customAlertBox: { backgroundColor: '#1e293b', padding: 20, borderRadius: 16, width: '100%', maxWidth: 280, alignItems: 'center', borderWidth: 1, borderColor: '#334155', shadowColor: '#000', shadowOffset: {width: 0, height: 8}, shadowOpacity: 0.3, shadowRadius: 15, elevation: 10 },
  alertIconBg: { padding: 10, borderRadius: 40, marginBottom: 12 },
  customAlertTitle: { color: '#f8fafc', fontSize: 17, fontWeight: 'bold', marginBottom: 8, textAlign: 'center' },
  customAlertMessage: { color: '#94a3b8', fontSize: 13, textAlign: 'center', marginBottom: 20, lineHeight: 18 },
  customAlertBtnRow: { flexDirection: 'row', justifyContent: 'center', width: '100%', gap: 10 },
  customAlertBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  alertBtnPrimary: { backgroundColor: '#38bdf8' },
  alertBtnDestructive: { backgroundColor: '#ef4444' },
  alertBtnCancel: { backgroundColor: '#334155' },
  customAlertBtnText: { color: '#fff', fontSize: 13, fontWeight: 'bold' },
});