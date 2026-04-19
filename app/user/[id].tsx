// File Path: app/user/[id].tsx

import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, ScrollView, Linking, Dimensions } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { API_URL } from '@/constants/api';
import { getToken } from '@/constants/authStorage';
import { PieChart } from "react-native-chart-kit";
import CryptoJS from 'crypto-js';

const screenWidth = Dimensions.get("window").width;

const chartConfig = {
  backgroundGradientFrom: "#1e293b", 
  backgroundGradientTo: "#1e293b",
  color: (opacity = 1) => `rgba(56, 189, 248, ${opacity})`,
  strokeWidth: 2, 
  barPercentage: 0.6, 
  useShadowColorFromDataset: false,
};

export default function UserProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [user, setUser] = useState<any>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isFollowing, setIsFollowing] = useState(false);

  // Stats States
  const [githubStats, setGithubStats] = useState<any>(null);
  const [githubLoading, setGithubLoading] = useState(false);
  const [wakaStats, setWakaStats] = useState<any>(null);
  const [wakaLoading, setWakaLoading] = useState(false);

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

        // Fetch Follow status
        const tokenUser = await fetch(`${API_URL}/user/me`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json());
        setIsFollowing(data.followers.some((f: any) => f._id === tokenUser._id || f === tokenUser._id));

        // Fetch Github Stats direct from API if public
        if (data.isGithubPublic && data.githubUsername) {
            fetchGithubData(data.githubUsername);
        }

        // Fetch Wakatime Stats direct from Wakatime API using Key if public
        if (data.isWakatimePublic && data.wakatimeApiKey) {
            fetchWakaData(data.wakatimeApiKey);
        }
      }
    } catch (error) { 
      console.log(error); 
    } finally { 
      setLoading(false); 
    }
  };

  const fetchGithubData = async (username: string) => {
    setGithubLoading(true);
    try {
        const [profileRes, reposRes] = await Promise.all([
            fetch(`https://api.github.com/users/${username}`).then(r => r.json()),
            fetch(`https://api.github.com/users/${username}/repos?sort=updated&per_page=10`).then(r => r.json())
        ]);
        const totalStars = Array.isArray(reposRes) ? reposRes.reduce((acc, repo) => acc + (repo.stargazers_count||0), 0) : 0;
        setGithubStats({
            username: profileRes.login,
            public_repos: profileRes.public_repos,
            total_stars: totalStars,
            followers: profileRes.followers,
            recent_repos: Array.isArray(reposRes) ? reposRes.slice(0, 3).map(r => ({ name: r.name, language: r.language })) : []
        });
    } catch(e) { console.log(e); } finally { setGithubLoading(false); }
  };

  const fetchWakaData = async (key: string) => {
    setWakaLoading(true);
    try {
        const base64Key = CryptoJS.enc.Base64.stringify(CryptoJS.enc.Utf8.parse(key));
        const res = await fetch('https://wakatime.com/api/v1/users/current/stats/last_7_days', {
            headers: { Authorization: `Basic ${base64Key}` }
        });
        const data = await res.json();
        if(data && data.data) setWakaStats(data.data);
    } catch(e) { console.log(e); } finally { setWakaLoading(false); }
  };

  const handleFollowToggle = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/user/follow/${id}`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        setIsFollowing(!isFollowing);
        fetchUserProfile();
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

  
  const renderBioWithLinks = (text: string) => {
    if (!text) return <Text style={styles.bioText}>This developer hasn't added a bio yet.</Text>;
    
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const parts = text.split(urlRegex);
    
    return (
      <Text style={styles.bioText}>
        {parts.map((part, index) => {
          if (part.match(urlRegex)) {
            return (
              <Text key={index} style={styles.clickableLink} onPress={() => Linking.openURL(part)}>
                {part}
              </Text>
            );
          }
          return <Text key={index}>{part}</Text>;
        })}
      </Text>
    );
  };

  if (loading || !user) {
    return <View style={styles.container}><ActivityIndicator size="large" color="#38bdf8" style={{ marginTop: 50 }} /></View>;
  }

  const isMe = currentUser?._id === user._id;
  const hasGithub = user.isGithubPublic && user.githubUsername;
  const hasWakatime = user.isWakatimePublic && user.wakatimeApiKey;
  const hasLinkedAccounts = hasGithub || hasWakatime;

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
          {renderBioWithLinks(user.bio)}
        </View>

        {/* Conditionally Render Linked Accounts */}
        {hasLinkedAccounts && (
            <View style={styles.infoCard}>
                <Text style={styles.sectionTitle}>Linked Accounts</Text>

                {/* Github Section */}
                {hasGithub && (
                    <View style={styles.integrationBlock}>
                        <View style={styles.integrationHeader}>
                            <Ionicons name="logo-github" size={24} color="#f8fafc" />
                            <Text style={styles.integrationTitle}>GitHub ({user.githubUsername})</Text>
                        </View>
                        
                        {githubLoading ? (
                            <ActivityIndicator size="small" color="#38bdf8" style={{marginTop: 10}}/>
                        ) : githubStats ? (
                            <View style={{marginTop: 12}}>
                                <View style={styles.gitStatsRow}>
                                    <Text style={styles.gitStatItem}>📁 {githubStats.public_repos} Repos</Text>
                                    <Text style={styles.gitStatItem}>⭐ {githubStats.total_stars} Stars</Text>
                                    <Text style={styles.gitStatItem}>👥 {githubStats.followers} Followers</Text>
                                </View>
                                
                                {githubStats.recent_repos?.length > 0 && (
                                    <View style={{marginTop: 10}}>
                                        <Text style={styles.subtitle}>Recent Projects</Text>
                                        {githubStats.recent_repos.map((repo: any) => (
                                            <View key={repo.name} style={styles.repoCard}>
                                                <Text style={styles.repoName}>{repo.name}</Text>
                                                {repo.language && <Text style={styles.repoLang}>⭐ {repo.language}</Text>}
                                            </View>
                                        ))}
                                    </View>
                                )}
                            </View>
                        ) : null}
                    </View>
                )}

                {/* WakaTime Section */}
                {hasWakatime && (
                    <View style={[styles.integrationBlock, hasGithub && styles.integrationDivider]}>
                        <View style={styles.integrationHeader}>
                            <Ionicons name="code-slash" size={24} color="#38bdf8" />
                            <Text style={styles.integrationTitle}>WakaTime Tracking</Text>
                        </View>

                        {wakaLoading ? (
                            <ActivityIndicator size="small" color="#38bdf8" style={{marginTop: 10}}/>
                        ) : wakaStats ? (
                            <View style={{marginTop: 12, alignItems: 'center'}}>
                                <Text style={styles.highlightText}>Total Time: <Text style={{ color: '#fff' }}>{wakaStats.human_readable_total}</Text></Text>
                                
                                {wakaStats.languages && wakaStats.languages.length > 0 ? (
                                    <View style={{alignItems: 'center', width: '100%'}}>
                                        <PieChart
                                            data={wakaStats.languages.slice(0, 5).map((lang: any, index: number) => ({
                                                name: lang.name, population: lang.percent,
                                                color: ["#38bdf8", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899"][index % 5],
                                                legendFontColor: "#cbd5e1", legendFontSize: 12,
                                            }))}
                                            width={screenWidth - 80} height={180} chartConfig={chartConfig}
                                            accessor={"population"} backgroundColor={"transparent"} paddingLeft={"0"} absolute
                                        />
                                    </View>
                                ) : (
                                    <Text style={styles.noDataText}>No language data available.</Text>
                                )}
                            </View>
                        ) : null}
                    </View>
                )}
            </View>
        )}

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
  
  // Bio Link Styles
  bioText: { color: '#cbd5e1', fontSize: 14, lineHeight: 22 },
  clickableLink: { color: '#38bdf8', textDecorationLine: 'underline', fontWeight: 'bold' },

  // Linked Accounts Styles
  integrationBlock: { paddingTop: 5, paddingBottom: 5 },
  integrationDivider: { borderTopWidth: 1, borderColor: '#1e293b', marginTop: 15, paddingTop: 15 },
  integrationHeader: { flexDirection: 'row', alignItems: 'center' },
  integrationTitle: { color: '#f8fafc', fontSize: 15, fontWeight: 'bold', marginLeft: 10 },

  gitStatsRow: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 5 },
  gitStatItem: { color: "#f8fafc", backgroundColor: "#020617", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, fontSize: 12, borderWidth: 1, borderColor: "#1e293b", fontWeight: 'bold' },
  subtitle: { color: "#94a3b8", fontSize: 12, marginBottom: 8, fontWeight: "900", textTransform: 'uppercase', letterSpacing: 0.5 },
  repoCard: { backgroundColor: "#020617", padding: 12, borderRadius: 10, marginBottom: 8, flexDirection: "row", justifyContent: "space-between", borderLeftWidth: 3, borderLeftColor: "#38bdf8", borderWidth: 1, borderColor: '#1e293b' },
  repoName: { color: "#e2e8f0", fontWeight: "bold", fontSize: 13 },
  repoLang: { color: "#94a3b8", fontSize: 11 },
  highlightText: { color: "#38bdf8", fontSize: 15, fontWeight: "bold", marginBottom: 10, alignSelf: 'flex-start' },
  noDataText: { color: '#475569', fontSize: 13, fontStyle: 'italic', marginTop: 10 },
});