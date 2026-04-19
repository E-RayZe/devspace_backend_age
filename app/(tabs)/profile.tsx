// File Path: app/(tabs)/profile.tsx

import FollowListModel from "@/components/FollowListModel";
import { API_URL } from "@/constants/api";
import { getToken, removeToken } from "@/constants/authStorage";
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Dimensions, Linking, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, Modal, Switch } from "react-native";
import { BarChart, PieChart } from "react-native-chart-kit";

const screenWidth = Dimensions.get("window").width;
const chartConfig = {
  backgroundGradientFrom: "#1e293b", backgroundGradientTo: "#1e293b",
  color: (opacity = 1) => `rgba(56, 189, 248, ${opacity})`,
  strokeWidth: 2, barPercentage: 0.6, useShadowColorFromDataset: false,
};

type AlertButton = { text: string; onPress?: () => void; isDestructive?: boolean; isCancel?: boolean };

export default function ProfileScreen() {
  const [user, setUser] = useState<any>(null);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  

  const [showHelpModal, setShowHelpModal] = useState(false);

  // Bio & Privacy States
  const [bio, setBio] = useState("");
  const [isEditingBio, setIsEditingBio] = useState(false);
  const [isGithubPublic, setIsGithubPublic] = useState(true);
  const [isWakatimePublic, setIsWakatimePublic] = useState(true);

  // WakaTime States
  const [wakaKeyInput, setWakaKeyInput] = useState("");
  const [wakaStats, setWakaStats] = useState<any>(null);
  const [wakaLoading, setWakaLoading] = useState(true);
  const [showWakaMenu, setShowWakaMenu] = useState(false);

  // GitHub States
  const [githubInput, setGithubInput] = useState("");
  const [githubStats, setGithubStats] = useState<any>(null);
  const [githubLoading, setGithubLoading] = useState(true);
  const [showGitMenu, setShowGitMenu] = useState(false);
  const [githubUsername, setGithubUsername] = useState("");

  // Follow Modal States
  const [listVisible, setListVisible] = useState(false);
  const [listType, setListType] = useState<"followers" | "following">("followers");

  // Custom Alert System
  const [customAlert, setCustomAlert] = useState<{ visible: boolean; title: string; message: string; type: 'success' | 'error' | 'warning' | 'info'; buttons?: AlertButton[]; }>({ visible: false, title: '', message: '', type: 'info' });

  const showAlert = (title: string, message: string, type: 'success' | 'error' | 'warning' | 'info' = 'info', buttons?: AlertButton[]) => {
    setCustomAlert({ visible: true, title, message, type, buttons });
  };
  const hideAlert = () => setCustomAlert(prev => ({ ...prev, visible: false }));

  const fetchUserData = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/user/me`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const data = await res.json();
        setUser(data);
        setBio(data.bio || "");
        setIsGithubPublic(data.isGithubPublic !== false);
        setIsWakatimePublic(data.isWakatimePublic !== false);
      }
    } catch (error) { console.log("Error fetching user data", error); }
  };

  const handleUpdateProfile = async (newBio: string, gitPub: boolean, wakaPub: boolean) => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/user/profile`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ bio: newBio, isGithubPublic: gitPub, isWakatimePublic: wakaPub }),
      });
      if (res.ok) {
        setIsEditingBio(false);
        fetchUserData();
      } else {
        showAlert("Error", "Failed to update profile settings.", "error");
      }
    } catch (error) { showAlert("Error", "Network error.", "error"); }
  };

  const toggleGithubPrivacy = (val: boolean) => {
    setIsGithubPublic(val);
    handleUpdateProfile(bio, val, isWakatimePublic);
  };

  const toggleWakatimePrivacy = (val: boolean) => {
    setIsWakatimePublic(val);
    handleUpdateProfile(bio, isGithubPublic, val);
  };

  const openList = (type: "followers" | "following") => {
    setListType(type);
    setListVisible(true);
  };

  const fetchWakaStats = async () => {
    setWakaLoading(true); setShowWakaMenu(false);
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/user/wakatime/stats`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) setWakaStats(await res.json());
      else setWakaStats(null);
    } catch (error) {} finally { setWakaLoading(false); }
  };

  const fetchGithubStats = async () => {
    setGithubLoading(true); setShowGitMenu(false);
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/user/github/stats`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const data = await res.json();
        setGithubStats(data);
        setGithubUsername(data.username);
      } else setGithubStats(null);
    } catch (error) {} finally { setGithubLoading(false); }
  };

  useFocusEffect(
    useCallback(() => {
      fetchUserData();
      fetchWakaStats();
      fetchGithubStats();
    }, []),
  );

  const handleSaveWakaKey = async () => {
    if (!wakaKeyInput) return showAlert("Error", "Enter your API Key", "warning");
    const token = await getToken();
    const res = await fetch(`${API_URL}/user/wakatime/key`, {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ wakatimeApiKey: wakaKeyInput }),
    });
    if (res.ok) { showAlert("Connected!", "WakaTime linked successfully.", "success"); setWakaKeyInput(""); fetchWakaStats(); }
    else showAlert("Failed", "Invalid Key or network issue.", "error");
  };

  const handleSaveGithub = async () => {
    if (!githubInput) return showAlert("Error", "Enter GitHub Username", "warning");
    const token = await getToken();
    const res = await fetch(`${API_URL}/user/github/username`, {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ githubUsername: githubInput }),
    });
    if (res.ok) { showAlert("Connected!", "GitHub linked successfully.", "success"); setGithubInput(""); fetchGithubStats(); }
    else showAlert("Failed", "User not found or network issue.", "error");
  };

  const handleDisconnectWaka = async () => {
    showAlert("Disconnect", "Are you sure you want to remove WakaTime?", "warning", [
      { text: "Cancel", isCancel: true },
      { text: "Disconnect", isDestructive: true, onPress: async () => {
          const token = await getToken();
          await fetch(`${API_URL}/user/wakatime/disconnect`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
          setWakaStats(null); setShowWakaMenu(false);
        }
      }
    ]);
  };

  const handleDisconnectGithub = async () => {
    showAlert("Disconnect", "Are you sure you want to remove GitHub?", "warning", [
      { text: "Cancel", isCancel: true },
      { text: "Disconnect", isDestructive: true, onPress: async () => {
          const token = await getToken();
          await fetch(`${API_URL}/user/github/disconnect`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
          setGithubStats(null); setShowGitMenu(false);
        }
      }
    ]);
  };

  const handleLogout = () => {
    showAlert("Logout", "Are you sure you want to log out?", "info", [
      { text: "Cancel", isCancel: true },
      { text: "Logout", isDestructive: true, onPress: async () => {
          try { await removeToken(); setShowProfileMenu(false); router.replace("/login"); } 
          catch (error) { console.log(error); }
        }
      }
    ]);
  };

  // Function to convert text to clickable links
  const renderBioWithLinks = (text: string) => {
    if (!text) return "Add a bio to let developers know you better!";
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const parts = text.split(urlRegex);
    return parts.map((part, index) => {
      if (part.match(urlRegex)) {
        return (
          <Text key={index} style={{ color: '#38bdf8', textDecorationLine: 'underline' }} onPress={() => Linking.openURL(part)}>
            {part}
          </Text>
        );
      }
      return <Text key={index}>{part}</Text>;
    });
  };

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
        
        <View style={styles.mainHeaderZIndex}>
          <View style={styles.mainHeader}>
            <Text style={styles.mainHeaderTitle}>My Profile</Text>
            <TouchableOpacity onPress={() => setShowProfileMenu(!showProfileMenu)} style={styles.menuIconBox}>
              <Ionicons name="ellipsis-vertical" size={20} color="#fff" />
            </TouchableOpacity>
          </View>
          {showProfileMenu && (
            <View style={styles.mainDropdownMenu}>
              {/* 👇 NAYA: Help Guide Option Added */}
              <TouchableOpacity style={styles.menuItem} onPress={() => { setShowProfileMenu(false); setShowHelpModal(true); }}>
                <Ionicons name="book-outline" size={18} color="#38bdf8" />
                <Text style={[styles.menuText, { color: "#38bdf8" }]}>Help Guide</Text>
              </TouchableOpacity>
              <View style={styles.menuDivider} />

              <TouchableOpacity style={styles.menuItem} onPress={handleLogout}>
                <Ionicons name="log-out-outline" size={18} color="#ef4444" />
                <Text style={[styles.menuText, { color: "#ef4444" }]}>Logout</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Identity & Network Stats */}
        {user && (
          <View style={styles.identityCard}>
            <View style={styles.avatarLarge}>
              <Text style={styles.avatarTextLarge}>{user.username?.charAt(0).toUpperCase()}</Text>
            </View>
            <Text style={styles.usernameText}>{user.username}</Text>
            <Text style={styles.emailText}>{user.email}</Text>

            <View style={styles.networkStatsRow}>
              <TouchableOpacity style={styles.networkStatBox} onPress={() => openList("followers")}>
                <Text style={styles.networkStatNum}>{user.followers?.length || 0}</Text>
                <Text style={styles.networkStatLabel}>Followers</Text>
              </TouchableOpacity>
              <View style={styles.networkDivider} />
              <TouchableOpacity style={styles.networkStatBox} onPress={() => openList("following")}>
                <Text style={styles.networkStatNum}>{user.following?.length || 0}</Text>
                <Text style={styles.networkStatLabel}>Following</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* About / Bio Section */}
        <View style={styles.integrationContainer}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>About Me</Text>
            <TouchableOpacity onPress={() => setIsEditingBio(!isEditingBio)}>
              <Ionicons name={isEditingBio ? "close" : "pencil"} size={20} color="#38bdf8" />
            </TouchableOpacity>
          </View>
          {isEditingBio ? (
            <View>
              <TextInput
                style={styles.bioInput}
                multiline
                placeholder="Write something about yourself..."
                placeholderTextColor="#64748b"
                value={bio}
                onChangeText={setBio}
                maxLength={150}
              />
              <TouchableOpacity style={styles.saveBioBtn} onPress={() => handleUpdateProfile(bio, isGithubPublic, isWakatimePublic)}>
                <Text style={styles.saveBioBtnText}>Save Changes</Text>
              </TouchableOpacity>
            </View>
          ) : (
            // Apply Clickable Links Format Function
            <Text style={styles.bioText}>{renderBioWithLinks(bio)}</Text>
          )}
        </View>

        {/* GitHub Integration */}
        <View style={styles.integrationContainer}>
          <View style={styles.sectionHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="logo-github" size={20} color="#f8fafc" style={{ marginRight: 8 }} />
              <Text style={styles.sectionTitle}>GitHub Portfolio</Text>
            </View>
            {githubStats ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 15 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={{ color: isGithubPublic ? '#10b981' : '#ef4444', fontSize: 11, fontWeight: 'bold', marginRight: 5 }}>
                    {isGithubPublic ? "Public" : "Private"}
                  </Text>
                  <Switch value={isGithubPublic} onValueChange={toggleGithubPrivacy} trackColor={{ false: '#334155', true: '#064e3b' }} thumbColor={isGithubPublic ? '#10b981' : '#ef4444'} style={{ transform: [{ scaleX: 0.8 }, { scaleY: 0.8 }] }} />
                </View>
                <TouchableOpacity onPress={() => setShowGitMenu(!showGitMenu)}>
                  <Ionicons name="ellipsis-vertical" size={20} color="#94a3b8" />
                </TouchableOpacity>
              </View>
            ) : null}
          </View>

          {showGitMenu && (
            <View style={styles.dropdownMenu}>
              <TouchableOpacity style={styles.menuItem} onPress={fetchGithubStats}>
                <Ionicons name="refresh" size={16} color="#e2e8f0" />
                <Text style={styles.menuText}>Refresh Data</Text>
              </TouchableOpacity>
              <View style={styles.menuDivider} />
              <TouchableOpacity style={styles.menuItem} onPress={handleDisconnectGithub}>
                <Ionicons name="trash-outline" size={16} color="#ef4444" />
                <Text style={[styles.menuText, { color: "#ef4444" }]}>Disconnect</Text>
              </TouchableOpacity>
            </View>
          )}

          {githubLoading ? (
            <ActivityIndicator size="small" color="#38bdf8" />
          ) : githubStats ? (
            <View>
              <View style={styles.gitStatsRow}>
                <Text style={styles.gitStatItem}>📁 {githubStats.public_repos} Repos</Text>
                <Text style={styles.gitStatItem}>⭐ {githubStats.total_stars} Stars</Text>
                <Text style={styles.gitStatItem}>👥 {githubStats.followers} Followers</Text>
              </View>
              
              <Text style={styles.subtitle}>Recent Activity</Text>
              {githubStats.recent_activity?.length > 0 ? (
                githubStats.recent_activity.map((activity: any) => (
                  <View key={activity.id} style={styles.activityFeed}>
                    <Text style={styles.activityText}><Text style={{ color: "#38bdf8" }}>{activity.type}</Text> {activity.repo}</Text>
                    <Text style={styles.activityDate}>{activity.date}</Text>
                  </View>
                ))
              ) : ( <Text style={styles.noDataText}>No recent activity.</Text> )}

              <Text style={styles.subtitle}>Recent Projects</Text>
              {githubStats.recent_repos?.map((repo: any) => (
                <View key={repo.name} style={styles.repoCard}>
                  <Text style={styles.repoName}>{repo.name}</Text>
                  {repo.language && <Text style={styles.repoLang}>⭐ {repo.language}</Text>}
                </View>
              ))}

              {githubUsername && (
                <TouchableOpacity style={styles.viewAllBtn} onPress={() => Linking.openURL(`https://github.com/${githubUsername}?tab=repositories`)}>
                  <Text style={styles.viewAllBtnText}>View GitHub Profile ↗</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <View>
              <TextInput style={styles.input} placeholder="GitHub Username" placeholderTextColor="#64748b" value={githubInput} onChangeText={setGithubInput} autoCapitalize="none" />
              <TouchableOpacity style={styles.btnPrimary} onPress={handleSaveGithub}>
                <Text style={styles.btnText}>Connect GitHub</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* WakaTime Integration */}
        <View style={styles.integrationContainer}>
          <View style={styles.sectionHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="code-slash" size={20} color="#38bdf8" style={{ marginRight: 8 }} />
              <Text style={styles.sectionTitle}>WakaTime Tracking</Text>
            </View>
            {wakaStats ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 15 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={{ color: isWakatimePublic ? '#10b981' : '#ef4444', fontSize: 11, fontWeight: 'bold', marginRight: 5 }}>
                    {isWakatimePublic ? "Public" : "Private"}
                  </Text>
                  <Switch value={isWakatimePublic} onValueChange={toggleWakatimePrivacy} trackColor={{ false: '#334155', true: '#064e3b' }} thumbColor={isWakatimePublic ? '#10b981' : '#ef4444'} style={{ transform: [{ scaleX: 0.8 }, { scaleY: 0.8 }] }} />
                </View>
                <TouchableOpacity onPress={() => setShowWakaMenu(!showWakaMenu)}>
                  <Ionicons name="ellipsis-vertical" size={20} color="#94a3b8" />
                </TouchableOpacity>
              </View>
            ) : null}
          </View>

          {showWakaMenu && (
            <View style={styles.dropdownMenu}>
              <TouchableOpacity style={styles.menuItem} onPress={fetchWakaStats}>
                <Ionicons name="refresh" size={16} color="#e2e8f0" />
                <Text style={styles.menuText}>Refresh Data</Text>
              </TouchableOpacity>
              <View style={styles.menuDivider} />
              <TouchableOpacity style={styles.menuItem} onPress={handleDisconnectWaka}>
                <Ionicons name="trash-outline" size={16} color="#ef4444" />
                <Text style={[styles.menuText, { color: "#ef4444" }]}>Disconnect</Text>
              </TouchableOpacity>
            </View>
          )}

          {wakaLoading ? (
            <ActivityIndicator size="small" color="#2563eb" />
          ) : wakaStats ? (
            <View>
              <Text style={styles.highlightText}>Total Time: <Text style={{ color: '#fff' }}>{wakaStats.human_readable_total}</Text></Text>
              <Text style={styles.subtitle}>Top Languages</Text>
              {wakaStats.languages && wakaStats.languages.length > 0 ? (
                <PieChart
                  data={wakaStats.languages.slice(0, 5).map((lang: any, index: number) => ({
                    name: lang.name, population: lang.percent,
                    color: ["#38bdf8", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899"][index % 5],
                    legendFontColor: "#cbd5e1", legendFontSize: 12,
                  }))}
                  width={screenWidth - 60} height={180} chartConfig={chartConfig}
                  accessor={"population"} backgroundColor={"transparent"} paddingLeft={"0"} absolute
                />
              ) : ( <Text style={styles.noDataText}>No language data available.</Text> )}
              
              <Text style={styles.subtitle}>Daily Activity (Last 7 Days)</Text>
              {wakaStats.days && wakaStats.days.length > 0 ? (
                <BarChart
                  data={{
                    labels: wakaStats.days.map((d: any) => new Date(d.date).toLocaleDateString("en-US", { weekday: "short" })),
                    datasets: [{ data: wakaStats.days.map((d: any) => Math.round((d.total / 3600) * 10) / 10) }],
                  }}
                  width={screenWidth - 60} height={220} yAxisLabel="" yAxisSuffix="h"
                  chartConfig={{ ...chartConfig, color: (opacity = 1) => `rgba(16, 185, 129, ${opacity})`, labelColor: (opacity = 1) => `rgba(148, 163, 184, ${opacity})` }}
                  style={{ marginVertical: 8, borderRadius: 8 }} showValuesOnTopOfBars={true}
                />
              ) : ( <Text style={styles.noDataText}>No activity data recorded yet.</Text> )}
            </View>
          ) : (
            <View>
              <TextInput style={styles.input} placeholder="WakaTime Secret API Key" placeholderTextColor="#64748b" value={wakaKeyInput} onChangeText={setWakaKeyInput} secureTextEntry />
              <TouchableOpacity style={styles.btnPrimary} onPress={handleSaveWakaKey}>
                <Text style={styles.btnText}>Connect WakaTime</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

      </ScrollView>

      {user && (
        <FollowListModel visible={listVisible} onClose={() => setListVisible(false)} type={listType} userId={user._id} />
      )}

      {/* Detailed Help Modal */}
      <Modal visible={showHelpModal} animationType="slide" transparent={true}>
        <View style={styles.helpModalOverlay}>
          <View style={styles.helpModalContent}>
            <View style={styles.helpModalHeader}>
              <View style={{flexDirection: 'row', alignItems: 'center'}}>
                <Ionicons name="book" size={24} color="#38bdf8" style={{marginRight: 8}} />
                <Text style={styles.helpModalTitle}>DevSpace App Guide</Text>
              </View>
              <TouchableOpacity onPress={() => setShowHelpModal(false)}>
                <Ionicons name="close-circle" size={28} color="#475569" />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.helpScroll} showsVerticalScrollIndicator={false}>
              <Text style={styles.helpIntro}>Welcome to DevSpace! Here's everything you need to know to use all features effectively.</Text>

              <Text style={styles.helpHeading}>1. Connecting PC Agent (VS Code)</Text>
              <Text style={styles.helpText}>Go to the <Text style={{fontWeight: 'bold', color: '#fff'}}>Editor Tab</Text>. When offline, you'll see steps to connect your PC. Copy the agent code provided, run it on your PC using Node.js, and enter the 6-digit PIN back in the app. This creates a secure AES-256 encrypted session allowing you to edit PC files and run terminal commands directly from your phone.</Text>

              <Text style={styles.helpHeading}>2. Project Rooms & Chat</Text>
              <Text style={styles.helpText}>In the <Text style={{fontWeight: 'bold', color: '#fff'}}>Chats Tab</Text>, tap the '+' icon to create a Group Workspace, or use the Search icon to start 1-on-1 chats. Long-press any chat room to Pin it to the top or Delete it. Swipe right on a message to reply to it.</Text>

              <Text style={styles.helpHeading}>3. API Tester</Text>
              <Text style={styles.helpText}>Inside any chat, tap the <Text style={{color: '#fbbf24'}}>⚡ Lightning icon</Text> at the top. This opens the API tester. You can send GET, POST, PUT, DELETE requests and instantly share the JSON response right into the chat room.</Text>

              <Text style={styles.helpHeading}>4. GitHub Webhooks Integration</Text>
              <Text style={styles.helpText}>Want auto-notifications when someone pushes code? Go to Group Info and copy the <Text style={{fontWeight: 'bold', color: '#38bdf8'}}>Room ID</Text>. Go to your GitHub Repository -{'>'} Settings -{'>'} Webhooks. Add URL: {'\n'} <Text style={{color: '#10b981'}}>https://gutsily-nontoned-kellen.ngrok-free.dev/api/webhooks/github?chatId=YOUR_ROOM_ID</Text> {'\n'}Select Content type as application/json. Boom! Push events will appear in chat.</Text>

              <Text style={styles.helpHeading}>5. Workspace Center (Tasks & Tracking)</Text>
              <Text style={styles.helpText}>Inside a chat, tap the <Text style={{color: '#38bdf8'}}>💼 Briefcase icon</Text>. Here you can pin important links, manage  Tasks (Todo/Doing/Done), and Admins can link specific WakaTime folders & GitHub Repos. The Productivity Dashboard will then show live stats for each member based on what they are tracking.</Text>

              <Text style={styles.helpHeading}>6. Linking Github & WakaTime</Text>
              <Text style={styles.helpText}>In this <Text style={{fontWeight: 'bold', color: '#fff'}}>Profile Tab</Text>, you can link your accounts. {'\n'}• <Text style={{color: '#fff'}}>GitHub:</Text> Just enter your username. {'\n'}• <Text style={{color: '#fff'}}>WakaTime:</Text> Go to wakatime.com/settings/api-key, copy the secret API key, and paste it here. {'\n'}You can toggle the switch to make these stats Public or Private for others visiting your profile.</Text>

            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Generic Custom Alert Modal */}
      <Modal visible={customAlert.visible} transparent={true} animationType="fade">
        <View style={styles.customAlertOverlay}>
          <View style={styles.customAlertBox}>
            <View style={[styles.alertIconBg, customAlert.type === 'error' ? { backgroundColor: 'rgba(239, 68, 68, 0.1)' } : customAlert.type === 'success' ? { backgroundColor: 'rgba(16, 185, 129, 0.1)' } : customAlert.type === 'warning' ? { backgroundColor: 'rgba(251, 191, 36, 0.1)' } : { backgroundColor: 'rgba(56, 189, 248, 0.1)' }]}>
                <Ionicons name={customAlert.type === 'error' ? "close" : customAlert.type === 'success' ? "checkmark" : customAlert.type === 'warning' ? "warning" : "information"} size={35} color={customAlert.type === 'error' ? "#ef4444" : customAlert.type === 'success' ? "#10b981" : customAlert.type === 'warning' ? "#fbbf24" : "#38bdf8"} />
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
  container: { flex: 1, backgroundColor: "#020617", paddingHorizontal: 15, paddingTop: 50 },
  mainHeaderZIndex: { zIndex: 50, marginBottom: 15 },
  mainHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  mainHeaderTitle: { color: "#f8fafc", fontSize: 24, fontWeight: "900", letterSpacing: 0.5 },
  menuIconBox: { padding: 8, backgroundColor: '#1e293b', borderRadius: 10, borderWidth: 1, borderColor: '#334155' },
  mainDropdownMenu: { position: "absolute", top: 45, right: 0, backgroundColor: "#1e293b", borderRadius: 12, borderWidth: 1, borderColor: "#334155", zIndex: 100, elevation: 10, paddingVertical: 5, width: 140 },
  
  // Identity Section
  identityCard: { alignItems: 'center', backgroundColor: '#0f172a', borderRadius: 16, paddingVertical: 25, paddingHorizontal: 20, marginBottom: 20, borderWidth: 1, borderColor: '#1e293b' },
  avatarLarge: { width: 90, height: 90, borderRadius: 30, backgroundColor: '#2563eb', justifyContent: 'center', alignItems: 'center', marginBottom: 15, shadowColor: '#2563eb', shadowOffset: {width: 0, height: 6}, shadowOpacity: 0.4, shadowRadius: 10, elevation: 8 },
  avatarTextLarge: { color: '#fff', fontSize: 36, fontWeight: '900' },
  usernameText: { color: '#f8fafc', fontSize: 24, fontWeight: '900', marginBottom: 4 },
  emailText: { color: '#94a3b8', fontSize: 13, marginBottom: 20 },
  networkStatsRow: { flexDirection: "row", justifyContent: "space-evenly", backgroundColor: "#020617", paddingVertical: 14, borderRadius: 14, width: '100%', borderWidth: 1, borderColor: "#1e293b" },
  networkStatBox: { alignItems: "center", flex: 1 },
  networkStatNum: { color: "#38bdf8", fontSize: 18, fontWeight: "900" },
  networkStatLabel: { color: "#64748b", fontSize: 12, marginTop: 2, fontWeight: 'bold' },
  networkDivider: { width: 1, backgroundColor: "#1e293b" },

  // Sections
  integrationContainer: { backgroundColor: "#0f172a", padding: 18, borderRadius: 16, marginBottom: 20, borderWidth: 1, borderColor: "#1e293b", position: "relative", zIndex: 1 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 15 },
  sectionTitle: { color: "#f8fafc", fontSize: 16, fontWeight: "900", letterSpacing: 0.5 },
  
  // Bio
  bioText: { color: '#cbd5e1', fontSize: 14, lineHeight: 22 },
  bioInput: { backgroundColor: '#020617', color: '#fff', padding: 15, borderRadius: 12, borderWidth: 1, borderColor: '#1e293b', minHeight: 80, textAlignVertical: 'top', fontSize: 14, marginBottom: 12 },
  saveBioBtn: { backgroundColor: '#10b981', padding: 12, borderRadius: 10, alignItems: 'center' },
  saveBioBtnText: { color: '#fff', fontWeight: 'bold' },

  dropdownMenu: { position: "absolute", top: 45, right: 15, backgroundColor: "#1e293b", borderRadius: 12, borderWidth: 1, borderColor: "#334155", zIndex: 10, elevation: 5, paddingVertical: 5, width: 150 },
  menuItem: { flexDirection: "row", alignItems: "center", paddingVertical: 12, paddingHorizontal: 15, gap: 10 },
  menuText: { color: "#e2e8f0", fontSize: 14, fontWeight: "bold" },
  menuDivider: { height: 1, backgroundColor: "#0f172a", marginHorizontal: 10 },
  
  viewAllBtn: { marginTop: 15, paddingVertical: 12, backgroundColor: "#1e293b", borderRadius: 10, alignItems: "center", borderWidth: 1, borderColor: '#334155' },
  viewAllBtnText: { color: "#38bdf8", fontSize: 14, fontWeight: "bold" },
  highlightText: { color: "#38bdf8", fontSize: 15, fontWeight: "bold", marginBottom: 10 },
  subtitle: { color: "#94a3b8", fontSize: 13, marginTop: 15, marginBottom: 10, fontWeight: "900", textTransform: 'uppercase', letterSpacing: 0.5 },
  noDataText: { color: '#475569', fontSize: 13, fontStyle: 'italic', marginBottom: 5 },
  
  gitStatsRow: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 10 },
  gitStatItem: { color: "#f8fafc", backgroundColor: "#020617", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, fontSize: 12, borderWidth: 1, borderColor: "#1e293b", fontWeight: 'bold' },
  activityFeed: { flexDirection: "row", justifyContent: "space-between", backgroundColor: '#020617', padding: 10, borderRadius: 8, marginBottom: 6, borderWidth: 1, borderColor: '#1e293b' },
  activityText: { color: "#e2e8f0", fontSize: 12, flex: 1 },
  activityDate: { color: "#64748b", fontSize: 10 },
  
  input: { backgroundColor: "#020617", color: "#fff", padding: 15, borderRadius: 12, marginBottom: 12, borderWidth: 1, borderColor: "#1e293b", fontSize: 14 },
  btnPrimary: { backgroundColor: "#2563eb", padding: 14, borderRadius: 12, alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "bold", fontSize: 15 },
  
  repoCard: { backgroundColor: "#020617", padding: 12, borderRadius: 10, marginBottom: 8, flexDirection: "row", justifyContent: "space-between", borderLeftWidth: 3, borderLeftColor: "#38bdf8", borderWidth: 1, borderColor: '#1e293b' },
  repoName: { color: "#e2e8f0", fontWeight: "bold", fontSize: 13 },
  repoLang: { color: "#94a3b8", fontSize: 11 },

  // Help Modal UI
  helpModalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
  helpModalContent: { backgroundColor: '#0f172a', height: '88%', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 25, borderWidth: 1, borderColor: '#1e293b' },
  helpModalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  helpModalTitle: { color: '#f8fafc', fontSize: 20, fontWeight: 'bold' },
  helpScroll: { flex: 1, marginBottom: 10 },
  helpIntro: { color: '#94a3b8', fontSize: 15, lineHeight: 22, fontStyle: 'italic' },
  helpHeading: { color: '#38bdf8', fontSize: 17, fontWeight: 'bold', marginTop: 20, marginBottom: 6 },
  helpText: { color: '#cbd5e1', fontSize: 14, lineHeight: 24 },

  // Custom Alert UI
  customAlertOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  customAlertBox: { backgroundColor: '#1e293b', padding: 25, borderRadius: 20, width: '100%', maxWidth: 320, alignItems: 'center', borderWidth: 1, borderColor: '#334155', shadowColor: '#000', shadowOffset: {width: 0, height: 8}, shadowOpacity: 0.4, shadowRadius: 15, elevation: 10 },
  alertIconBg: { padding: 12, borderRadius: 50, marginBottom: 15 },
  customAlertTitle: { color: '#f8fafc', fontSize: 18, fontWeight: 'bold', marginBottom: 8, textAlign: 'center' },
  customAlertMessage: { color: '#94a3b8', fontSize: 14, textAlign: 'center', marginBottom: 25, lineHeight: 20 },
  customAlertBtnRow: { flexDirection: 'row', justifyContent: 'center', width: '100%', gap: 12 },
  customAlertBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  alertBtnPrimary: { backgroundColor: '#38bdf8' },
  alertBtnDestructive: { backgroundColor: '#ef4444' },
  alertBtnCancel: { backgroundColor: '#334155' },
  customAlertBtnText: { color: '#fff', fontSize: 14, fontWeight: 'bold' },
});