import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Modal, FlatList, Alert, TextInput, Linking, Platform, UIManager, LayoutAnimation } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { API_URL } from '@/constants/api';
import { getToken } from '@/constants/authStorage';

// Enable LayoutAnimation for Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export default function WorkspaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  
  // === STATE ===
  const [selectedWaka, setSelectedWaka] = useState<string[]>([]);
  const [selectedGit, setSelectedGit] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [wakaList, setWakaList] = useState<string[]>([]);
  const [gitList, setGitList] = useState<string[]>([]);
  const [isPickerVisible, setIsPickerVisible] = useState(false);
  const [pickerType, setPickerType] = useState<'waka' | 'git'>('waka');
  const [searchText, setSearchText] = useState('');
  const [isAdminView, setIsAdminView] = useState(false);
  const [workspaceStats, setWorkspaceStats] = useState<any[]>([]);
  const [loadingStats, setLoadingStats] = useState(true);

  // Kanban & Pinned Links State
  const [chatData, setChatData] = useState<any>(null);
  const [newTask, setNewTask] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');

  useEffect(() => {
    fetchDropdownLists();
    fetchWorkspaceStats();
    fetchChatDetails(); 
  }, []);

  const fetchDropdownLists = async () => {
    try {
      const token = await getToken();
      fetch(`${API_URL}/user/wakatime/projects`, { headers: { Authorization: `Bearer ${token}` } }).then(res => res.json()).then(data => { if(Array.isArray(data)) setWakaList(data); });
      fetch(`${API_URL}/user/github/repos`, { headers: { Authorization: `Bearer ${token}` } }).then(res => res.json()).then(data => { if(Array.isArray(data)) setGitList(data); });
    } catch (error) { console.log(error); }
  };

  const fetchWorkspaceStats = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/chat/stats/${id}`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const data = await res.json();
        const statsArray = data?.memberStats || [];
        setWorkspaceStats(statsArray);
        setIsAdminView(data?.isAdmin || false);

        const myData = statsArray.find((m: any) => m?.user?.id === data?.currentUserId);
        if (myData && myData.rawSettings) {
          setSelectedWaka(myData.rawSettings.wakatimeProjects || []);
          setSelectedGit(myData.rawSettings.githubRepos || []);
        }
      }
    } catch (error) { console.log(error); } finally { setLoadingStats(false); }
  };

  const fetchChatDetails = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/chat/${id}`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) setChatData(await res.json());
    } catch (error) { console.log(error); }
  };

  const handleSaveSettings = async () => {
    setSaving(true);
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/chat/track`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ chatId: id, wakatimeProjects: selectedWaka, githubRepos: selectedGit })
      });
      if (res.ok) { Alert.alert("Success", "Workspace settings updated!"); fetchWorkspaceStats(); }
    } catch (error) { Alert.alert("Error", "Could not save settings."); } finally { setSaving(false); }
  };

  const openPicker = (type: 'waka' | 'git') => { setPickerType(type); setSearchText(''); setIsPickerVisible(true); };
  
  const handleSelectFromList = (item: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    if (pickerType === 'waka') { if (!selectedWaka.includes(item)) setSelectedWaka([...selectedWaka, item]); } 
    else { if (!selectedGit.includes(item)) setSelectedGit([...selectedGit, item]); }
    setIsPickerVisible(false);
  };
  
  const removeItem = (type: 'waka' | 'git', item: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    if (type === 'waka') setSelectedWaka(selectedWaka.filter(i => i !== item));
    else setSelectedGit(selectedGit.filter(i => i !== item));
  };

  // Kanban Functions
  const handleAddTask = async () => {
    if (!newTask.trim()) return;
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/chat/${id}/task`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ title: newTask })
      });
      if (res.ok) { 
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setChatData(await res.json()); setNewTask(''); 
      }
    } catch (error) { console.log(error); }
  };

  const handleUpdateStatus = async (taskId: string, currentStatus: string) => {
    let nextStatus = 'Todo';
    if (currentStatus === 'Todo') nextStatus = 'Doing';
    if (currentStatus === 'Doing') nextStatus = 'Done';
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/chat/${id}/task/${taskId}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: nextStatus })
      });
      if (res.ok) {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setChatData(await res.json());
      }
    } catch (error) { console.log(error); }
  };

  const getStatusColor = (status: string) => {
    if (status === 'Todo') return '#f87171'; // Red
    if (status === 'Doing') return '#fbbf24'; // Yellow
    if (status === 'Done') return '#4ade80'; // Green
    return '#94a3b8';
  };

  // Pinned Links Functions
  const handleAddLink = async () => {
    if (!linkTitle.trim() || !linkUrl.trim()) return Alert.alert("Error", "Please enter both Title and URL");
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/chat/${id}/pin`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ title: linkTitle, url: linkUrl })
      });
      if (res.ok) { 
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setChatData(await res.json()); setLinkTitle(''); setLinkUrl(''); 
      }
    } catch (error) { console.log(error); }
  };

  const handleRemoveLink = async (linkId: string) => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/chat/${id}/pin/${linkId}`, {
        method: 'DELETE', headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setChatData(await res.json());
      }
    } catch (error) { console.log(error); }
  };

  const openLink = (url: string) => {
    let finalUrl = url;
    if (!url.startsWith('http://') && !url.startsWith('https://')) { finalUrl = 'https://' + url; }
    Linking.openURL(finalUrl).catch(() => Alert.alert("Error", "Cannot open this URL"));
  };

  const currentList = pickerType === 'waka' ? wakaList : gitList;
  const filteredList = currentList.filter(item => item.toLowerCase().includes(searchText.toLowerCase()));

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
            <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Workspace Center</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 15, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        
        {/* === SECTION 1: PINNED RESOURCES === */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
             <Ionicons name="bookmark" size={20} color="#38bdf8" />
             <Text style={styles.sectionTitle}>Pinned Resources</Text>
          </View>
          <Text style={styles.cardDesc}>Quick access to important project links.</Text>
          
          <View style={styles.addLinkContainer}>
            <TextInput style={[styles.taskInput, {flex: 0.4, marginRight: 8}]} placeholder="Figma, Docs..." placeholderTextColor="#64748b" value={linkTitle} onChangeText={setLinkTitle} />
            <TextInput style={[styles.taskInput, {flex: 0.6}]} placeholder="https://..." placeholderTextColor="#64748b" value={linkUrl} onChangeText={setLinkUrl} autoCapitalize="none" />
            <TouchableOpacity style={styles.taskAddBtn} onPress={handleAddLink} activeOpacity={0.8}>
              <Ionicons name="add" size={24} color="#fff" />
            </TouchableOpacity>
          </View>

          {chatData?.pinnedLinks && chatData.pinnedLinks.length > 0 ? (
            <View>
              {chatData.pinnedLinks.map((link: any) => (
                <View key={link._id} style={styles.linkCard}>
                  <TouchableOpacity style={styles.linkContent} onPress={() => openLink(link.url)} activeOpacity={0.7}>
                    <View style={styles.linkIconBox}>
                      <Ionicons name="link" size={18} color="#38bdf8" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.linkTitle} numberOfLines={1}>{link.title}</Text>
                      <Text style={styles.linkUrl} numberOfLines={1}>{link.url}</Text>
                    </View>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.linkDeleteBtn} onPress={() => handleRemoveLink(link._id)}>
                    <Ionicons name="trash-outline" size={20} color="#ef4444" />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.noDataText}>No pinned links yet.</Text>
          )}
        </View>

        {/* === SECTION 2: KANBAN TASKS === */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
             <Ionicons name="checkbox" size={20} color="#10b981" />
             <Text style={[styles.sectionTitle, {color: '#10b981'}]}>Tasks</Text>
          </View>
          <Text style={styles.cardDesc}>Track team progress and to-dos.</Text>
          
          <View style={styles.addTaskContainer}>
            <TextInput style={styles.taskInput} placeholder="What needs to be done?" placeholderTextColor="#64748b" value={newTask} onChangeText={setNewTask} />
            <TouchableOpacity style={[styles.taskAddBtn, {backgroundColor: '#10b981'}]} onPress={handleAddTask} activeOpacity={0.8}>
              <Ionicons name="add" size={24} color="#fff" />
            </TouchableOpacity>
          </View>

          {chatData?.tasks && chatData.tasks.length > 0 ? (
            chatData.tasks.map((task: any) => (
              <View key={task._id} style={styles.taskCard}>
                <View style={styles.taskInfo}>
                  <Text style={styles.taskTitle}>{task.title}</Text>
                  <Text style={styles.assignedTo}>{`Created by ${task.assignedTo?.username || 'Unknown'}`}</Text>
                </View>
                <TouchableOpacity 
                  style={[styles.statusBadge, { backgroundColor: getStatusColor(task.status) + '15', borderColor: getStatusColor(task.status) + '50' }]}
                  onPress={() => handleUpdateStatus(task._id, task.status)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.statusText, { color: getStatusColor(task.status) }]}>{task.status}</Text>
                </TouchableOpacity>
              </View>
            ))
          ) : (
            <Text style={styles.noDataText}>No tasks pending. You're all caught up!</Text>
          )}
        </View>

        {/* === SECTION 3: MANAGE FOLDERS === */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
             <Ionicons name="settings" size={20} color="#fbbf24" />
             <Text style={[styles.sectionTitle, {color: '#fbbf24'}]}>Tracking Configuration</Text>
          </View>
          <Text style={styles.cardDesc}>Select folders and repos to display in your team dashboard.</Text>

          <View style={styles.pickerRow}>
            <Text style={styles.label}>VS Code Folders</Text>
            <TouchableOpacity style={styles.addBtnSmall} onPress={() => openPicker('waka')} activeOpacity={0.7}>
              <Ionicons name="add" size={16} color="#fff" />
              <Text style={styles.addBtnTextSmall}>Link</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.chipsContainer}>
            {selectedWaka.map((item) => (
              <View key={`waka-${item}`} style={styles.chip}>
                <Ionicons name="folder-outline" size={14} color="#38bdf8" style={{marginRight: 6}}/>
                <Text style={styles.chipText}>{item}</Text>
                <TouchableOpacity onPress={() => removeItem('waka', item)} style={{padding: 2}}>
                  <Ionicons name="close-circle" size={16} color="#ef4444" style={{marginLeft: 6}}/>
                </TouchableOpacity>
              </View>
            ))}
            {selectedWaka.length === 0 && <Text style={styles.noDataText}>Not tracking any folders.</Text>}
          </View>

          <View style={[styles.pickerRow, { marginTop: 20 }]}>
            <Text style={styles.label}>GitHub Repositories</Text>
            <TouchableOpacity style={styles.addBtnSmall} onPress={() => openPicker('git')} activeOpacity={0.7}>
              <Ionicons name="add" size={16} color="#fff" />
              <Text style={styles.addBtnTextSmall}>Link</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.chipsContainer}>
            {selectedGit.map((item) => (
              <View key={`git-${item}`} style={styles.chip}>
                <Ionicons name="logo-github" size={14} color="#f8fafc" style={{marginRight: 6}}/>
                <Text style={styles.chipText}>{item}</Text>
                <TouchableOpacity onPress={() => removeItem('git', item)} style={{padding: 2}}>
                  <Ionicons name="close-circle" size={16} color="#ef4444" style={{marginLeft: 6}}/>
                </TouchableOpacity>
              </View>
            ))}
            {selectedGit.length === 0 && <Text style={styles.noDataText}>Not tracking any repositories.</Text>}
          </View>

          <TouchableOpacity style={styles.saveBtn} onPress={handleSaveSettings} disabled={saving} activeOpacity={0.8}>
            {saving ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.saveBtnText}>Save Configuration</Text>}
          </TouchableOpacity>
        </View>

        {/* === SECTION 4: PRODUCTIVITY DASHBOARD === */}
        {loadingStats ? ( <ActivityIndicator size="large" color="#38bdf8" style={{ marginTop: 30 }} /> ) : (
          <View style={{ marginTop: 10, marginBottom: 20 }}>
            <View style={[styles.cardHeaderRow, {marginBottom: 15}]}>
               <Ionicons name="pulse" size={22} color="#8b5cf6" />
               <Text style={[styles.sectionTitle, {color: '#8b5cf6', fontSize: 20}]}>
                 {isAdminView ? "Team Productivity" : "My Productivity"}
               </Text>
            </View>
            
            {(workspaceStats?.length === 0) ? ( <Text style={styles.noDataText}>No productivity data available yet.</Text> ) : (
              workspaceStats.map((stat, index) => (
                <View key={`stat-${index}`} style={styles.adminCard}>
                  <View style={styles.memberHeader}>
                    <View style={styles.avatar}><Text style={styles.avatarText}>{stat.user?.username?.charAt(0).toUpperCase() || 'U'}</Text></View>
                    <Text style={styles.memberName}>{stat.user?.username || 'Unknown User'}</Text>
                  </View>

                  {stat.wakatimeStats?.map((waka: any, i: number) => (
                    <View key={`waka-stat-${i}`} style={styles.statBlockWaka}>
                      <Text style={styles.statFolderLabel}>{waka.name}</Text>
                      <Text style={styles.statDetailText}>
                        <Text style={{color:'#94a3b8'}}>Time Spent: </Text>
                        <Text style={{color:'#f8fafc', fontWeight: 'bold'}}>{waka.total_time}</Text>
                        <Text style={{color:'#64748b'}}> (Avg: {waka.daily_avg})</Text>
                      </Text>
                      <Text style={styles.statDetailText}>
                        <Text style={{color:'#94a3b8'}}>Top Language: </Text>
                        <Text style={{color:'#38bdf8', fontWeight: 'bold'}}>{waka.top_lang}</Text>
                      </Text>
                    </View>
                  ))}

                  {stat.githubStats?.map((git: any, i: number) => (
                    <View key={`git-stat-${i}`} style={styles.statBlockGit}>
                      <Text style={styles.statFolderLabel}>{git.name}</Text>
                      {git.commits && git.commits.length > 0 ? ( 
                        git.commits.map((commit: any, cIdx: number) => (
                          <Text key={`commit-${cIdx}`} style={styles.commitText}>
                            <Text style={{color: '#10b981'}}>• </Text>
                            {commit.message}
                            <Text style={{color: '#475569', fontSize: 11}}>{`  ${commit.date}`}</Text>
                          </Text>
                        ))
                      ) : ( 
                        <Text style={[styles.statDetailText, {fontStyle: 'italic'}]}>No recent commits found.</Text> 
                      )}
                    </View>
                  ))}
                  
                  {(!stat.wakatimeStats || stat.wakatimeStats.length === 0) && (!stat.githubStats || stat.githubStats.length === 0) && (
                      <Text style={[styles.noDataText, {marginTop: 5}]}>User has not configured any tracking yet.</Text>
                  )}
                </View>
              ))
            )}
          </View>
        )}
      </ScrollView>

      {/* === MODAL === */}
      <Modal visible={isPickerVisible} animationType="slide" transparent={true}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={{flexDirection: 'row', alignItems: 'center'}}>
                <Ionicons name={pickerType === 'waka' ? "code-slash" : "logo-github"} size={22} color="#f8fafc" style={{marginRight: 8}}/>
                <Text style={styles.modalTitle}>{pickerType === 'waka' ? 'Link VS Code Folder' : 'Link GitHub Repo'}</Text>
              </View>
              <TouchableOpacity onPress={() => setIsPickerVisible(false)}><Ionicons name="close-circle" size={28} color="#475569" /></TouchableOpacity>
            </View>

            <TextInput 
              style={styles.searchInput} 
              placeholder={`Search ${pickerType === 'waka' ? 'folders' : 'repositories'}...`} 
              placeholderTextColor="#64748b" 
              value={searchText} 
              onChangeText={setSearchText} 
            />
            
            <FlatList 
              data={filteredList}
              keyExtractor={(item, index) => index.toString()}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{paddingBottom: 20}}
              ListEmptyComponent={<Text style={styles.noDataText}>{searchText ? "No match found." : "No items found. Have you linked your API keys in profile?"}</Text>}
              renderItem={({ item }) => (
                <TouchableOpacity style={styles.listItem} onPress={() => handleSelectFromList(item)} activeOpacity={0.7}>
                  <Text style={styles.listItemText}>{item}</Text>
                  <Ionicons name="add-circle" size={24} color="#38bdf8" />
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#020617' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 15, paddingTop: 50, backgroundColor: '#0f172a', borderBottomWidth: 1, borderColor: '#1e293b' },
  backBtn: { marginRight: 15, padding: 5 },
  headerTitle: { color: '#f8fafc', fontSize: 20, fontWeight: '900', letterSpacing: 0.5 },
  
  // Premium Card Styles
  card: { backgroundColor: '#0f172a', borderRadius: 16, padding: 18, marginBottom: 20, borderWidth: 1, borderColor: '#1e293b', shadowColor: '#000', shadowOffset: {width: 0, height: 4}, shadowOpacity: 0.2, shadowRadius: 8, elevation: 3 },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  sectionTitle: { color: '#38bdf8', fontSize: 18, fontWeight: 'bold', marginLeft: 8, letterSpacing: 0.5 },
  cardDesc: { color: '#64748b', fontSize: 13, marginBottom: 18, lineHeight: 20 },
  
  // Links & Kanban Inputs
  addLinkContainer: { flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  addTaskContainer: { flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  taskInput: { flex: 1, backgroundColor: '#020617', color: '#f8fafc', borderRadius: 12, paddingHorizontal: 15, paddingVertical: 12, marginRight: 10, borderWidth: 1, borderColor: '#1e293b', fontSize: 14 },
  taskAddBtn: { backgroundColor: '#38bdf8', padding: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  
  // Link Cards
  linkCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#020617', padding: 12, borderRadius: 12, marginBottom: 10, borderWidth: 1, borderColor: '#1e293b' },
  linkContent: { flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 10 },
  linkIconBox: { width: 38, height: 38, borderRadius: 10, backgroundColor: 'rgba(56, 189, 248, 0.1)', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  linkTitle: { color: '#f8fafc', fontSize: 15, fontWeight: 'bold', marginBottom: 2 },
  linkUrl: { color: '#64748b', fontSize: 12 },
  linkDeleteBtn: { padding: 8, backgroundColor: 'rgba(239, 68, 68, 0.1)', borderRadius: 10 },

  // Task Cards
  taskCard: { flexDirection: 'row', backgroundColor: '#020617', padding: 15, borderRadius: 12, marginBottom: 10, alignItems: 'center', borderWidth: 1, borderColor: '#1e293b' },
  taskInfo: { flex: 1 },
  taskTitle: { color: '#f8fafc', fontSize: 15, fontWeight: '600', marginBottom: 4 },
  assignedTo: { color: '#64748b', fontSize: 12 },
  statusBadge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, borderWidth: 1 },
  statusText: { fontSize: 12, fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: 0.5 },

  // Picker & Chips (Tracking Config)
  pickerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  label: { color: '#cbd5e1', fontSize: 14, fontWeight: 'bold' },
  addBtnSmall: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#334155', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  addBtnTextSmall: { color: '#fff', fontSize: 12, fontWeight: 'bold', marginLeft: 4 },
  chipsContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#020617', paddingLeft: 12, paddingRight: 6, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: '#1e293b' },
  chipText: { color: '#e2e8f0', fontSize: 13, fontWeight: '500' },
  noDataText: { color: '#475569', fontSize: 13, fontStyle: 'italic', marginTop: 5 },
  saveBtn: { backgroundColor: '#10b981', padding: 15, borderRadius: 12, alignItems: 'center', marginTop: 25, shadowColor: '#10b981', shadowOffset: {width: 0, height: 4}, shadowOpacity: 0.3, shadowRadius: 6, elevation: 5 },
  saveBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 16, letterSpacing: 0.5 },
  
  // Dashboard Admin Cards
  adminCard: { backgroundColor: '#0f172a', borderRadius: 16, padding: 18, marginBottom: 15, borderWidth: 1, borderColor: '#1e293b' },
  memberHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 15, borderBottomWidth: 1, borderBottomColor: '#1e293b', paddingBottom: 15 },
  avatar: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#8b5cf6', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  avatarText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  memberName: { color: '#f8fafc', fontSize: 17, fontWeight: 'bold' },
  statBlockWaka: { marginBottom: 12, backgroundColor: '#020617', padding: 15, borderRadius: 12, borderLeftWidth: 4, borderLeftColor: '#38bdf8', borderWidth: 1, borderColor: '#1e293b' },
  statBlockGit: { marginBottom: 12, backgroundColor: '#020617', padding: 15, borderRadius: 12, borderLeftWidth: 4, borderLeftColor: '#f8fafc', borderWidth: 1, borderColor: '#1e293b' },
  statFolderLabel: { color: '#f8fafc', fontSize: 15, fontWeight: 'bold', marginBottom: 8, letterSpacing: 0.5 },
  statDetailText: { fontSize: 13, marginBottom: 4 },
  commitText: { color: '#e2e8f0', fontSize: 13, marginBottom: 6, lineHeight: 20 },
  
  // Modals
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#0f172a', height: '75%', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, borderWidth: 1, borderColor: '#1e293b' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { color: '#f8fafc', fontSize: 18, fontWeight: 'bold' },
  searchInput: { backgroundColor: '#020617', color: '#f8fafc', padding: 15, borderRadius: 12, borderWidth: 1, borderColor: '#1e293b', marginBottom: 15, fontSize: 15 },
  listItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: '#1e293b' },
  listItemText: { color: '#e2e8f0', fontSize: 15, fontWeight: '500' },
});