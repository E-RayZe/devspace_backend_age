import React, { useEffect, useState, useRef, memo, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, FlatList, ActivityIndicator, Platform, Keyboard, Modal, ScrollView, LayoutAnimation, UIManager, Vibration } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { API_URL } from '@/constants/api';
import { getToken } from '@/constants/authStorage';
import io from 'socket.io-client';
import { Swipeable, GestureHandlerRootView } from 'react-native-gesture-handler';
import * as Clipboard from 'expo-clipboard';

import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const ENDPOINT = API_URL.replace('/api', '');
var socket: any;

type AlertButton = { text: string; onPress?: () => void; isDestructive?: boolean; isCancel?: boolean };


const isSameDay = (d1: string, d2: string) => {
  if (!d1 || !d2) return false;
  const date1 = new Date(d1);
  const date2 = new Date(d2);
  return date1.toDateString() === date2.toDateString();
};

const formatDateSeparator = (dateString: string) => {
  const date = new Date(dateString);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
};


const renderFormattedText = (text: string, isMyMsg?: boolean) => {
  const parts = text.split(/(```[\s\S]*?```)/g);
  return parts.map((part, index) => {
    if (part.startsWith('```') && part.endsWith('```')) {
      const codeContent = part.replace(/```(json)?/g, '').trim();
      return (
        <View key={index} style={styles.codeBlock}>
          <View style={styles.codeHeader}><Text style={styles.codeHeaderText}>Code snippet</Text></View>
          <Text style={styles.codeText}>{codeContent}</Text>
        </View>
      );
    }
    return <Text key={index} style={[styles.messageText, isMyMsg && {color: '#f8fafc'}]}>{part}</Text>;
  });
};

const parseBotContent = (content: string) => {
  let botName = "System"; let cleanedContent = content; let iconName = "globe-outline";
  if (content.startsWith('**[')) {
    const closingBracketIndex = content.indexOf(']**');
    if (closingBracketIndex !== -1) {
      botName = content.substring(3, closingBracketIndex);
      cleanedContent = content.substring(closingBracketIndex + 3).trim();
    }
  } 
  const searchString = (botName + " " + content).toLowerCase();
  if (searchString.includes('github') || searchString.includes('commit') || searchString.includes('pushed')) { iconName = "logo-github"; botName = "GitHub"; } 
  else if (searchString.includes('vercel')) { iconName = "triangle"; botName = "Vercel"; } 
  else if (searchString.includes('figma')) { iconName = "color-palette"; botName = "Figma"; } 
  else if (searchString.includes('stripe') || searchString.includes('payment')) { iconName = "card"; botName = "Stripe"; }
  else if (botName === "System") { iconName = "information-circle"; } 

  return { botName, cleanedContent, iconName };
};

const renderLeftActions = () => (
  <View style={styles.replyActionBox}><Ionicons name="arrow-undo" size={24} color="#38bdf8" /></View>
);


const MessageItem = memo(({ item, currentUser, isGroup, isAdmin, isOneOnOne, onSwipe, onLongPress, registerSwipeable }: any) => {
  if (!item.sender) {
    const { botName, cleanedContent, iconName } = parseBotContent(item.content);
    return (
      <View style={{ alignItems: 'center', marginVertical: 15, width: '100%' }}>
         <View style={styles.botCard}>
            <View style={styles.botHeader}>
              <Ionicons name={iconName as any} size={16} color="#fbbf24" style={{marginRight: 6}}/>
              <Text style={styles.botTitle}>{botName} Notice</Text>
            </View>
            <View style={styles.botBody}>{renderFormattedText(cleanedContent)}</View>
         </View>
      </View>
    );
  }

  const isMyMessage = currentUser && item.sender?._id === currentUser?._id;
  const timeString = item.createdAt ? new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
  const canDelete = isMyMessage || isOneOnOne || isAdmin;

  return (
    <Swipeable 
      ref={registerSwipeable}
      renderLeftActions={renderLeftActions} 
      onSwipeableOpen={() => onSwipe(item)}
      friction={2}
      
      // 👇 NAYA FIX: Scrolling ab ekdum smooth ho jayegi
      activeOffsetX={[-30, 30]} // Deliberate 30px swipe karne par hi reply trigger hoga
      failOffsetY={[-15, 15]}   // Halke se vertical scroll hote hi swipe turant cancel ho jayega
    >
      <TouchableOpacity 
        style={[styles.messageWrapper, isMyMessage ? styles.myMessageWrapper : styles.theirMessageWrapper]}
        activeOpacity={0.8}
        onLongPress={() => onLongPress(item, canDelete)} 
      >
        {!isMyMessage && (
            <View style={styles.avatar}>
                <Text style={styles.avatarText}>{item.sender?.username?.charAt(0).toUpperCase() || 'U'}</Text>
            </View>
        )}
        <View style={styles.messageContentBlock}>
            {!isMyMessage && isGroup && <Text style={styles.senderName}>{item.sender?.username || 'Unknown User'}</Text>}
            
            <View style={[styles.messageBox, isMyMessage ? styles.myMessageBox : styles.theirMessageBox]}>
                {item.replyTo && item.replyTo.sender && (
                  <View style={styles.replyQuoteBox}>
                    <Text style={styles.replyQuoteName}>{item.replyTo.sender?.username || 'User'}</Text>
                    <Text style={styles.replyQuoteText} numberOfLines={2}>{item.replyTo.content.replace(/```/g, '')}</Text>
                  </View>
                )}
                {renderFormattedText(item.content, isMyMessage)}
                <Text style={[styles.timeText, isMyMessage ? {color: '#bfdbfe'} : {color: '#64748b'}]}>{timeString}</Text>
            </View>
        </View>
      </TouchableOpacity>
    </Swipeable>
  );
}, (prevProps, nextProps) => {
  return prevProps.item._id === nextProps.item._id && prevProps.currentUser?._id === nextProps.currentUser?._id;
});



export default function ChatScreen() {
  const { id, name } = useLocalSearchParams<{ id: string, name?: string }>();
  const insets = useSafeAreaInsets();

  const [messages, setMessages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [newMessage, setNewMessage] = useState('');
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [chatInfo, setChatInfo] = useState<any>(null); 
  
  const [replyingTo, setReplyingTo] = useState<any>(null);
  const inputRef = useRef<TextInput>(null);
  const flatListRef = useRef<FlatList>(null);
  const swipeableRefs = useRef<{[key: string]: Swipeable | null}>({});

  const [messageMenu, setMessageMenu] = useState({ visible: false, msgId: '', content: '', canDelete: false });

  const [customAlert, setCustomAlert] = useState<{ visible: boolean; title: string; message: string; type: 'success' | 'error' | 'warning' | 'info'; buttons?: AlertButton[]; }>({ visible: false, title: '', message: '', type: 'info' });
  const showAlert = (title: string, message: string, type: 'success' | 'error' | 'warning' | 'info' = 'info', buttons?: AlertButton[]) => { setCustomAlert({ visible: true, title, message, type, buttons }); };
  const hideAlert = () => setCustomAlert(prev => ({ ...prev, visible: false }));

  const [isApiModalVisible, setIsApiModalVisible] = useState(false);
  const [apiMethod, setApiMethod] = useState('GET');
  const [apiUrlInput, setApiUrlInput] = useState('https://jsonplaceholder.typicode.com/todos/1');
  const [apiBody, setApiBody] = useState('');
  const [apiResponse, setApiResponse] = useState('');
  const [apiStatus, setApiStatus] = useState<number | null>(null);
  const [apiLoading, setApiLoading] = useState(false);

  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSubscription = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates.height);
    });
    
    const hideSubscription = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!id) return;
    const initChat = async () => {
      await setupUserAndSocket();
      await fetchChatDetails();
      await fetchMessages();
      markAsRead();
    };
    initChat();
    return () => { if (socket) socket.disconnect(); };
  }, [id]);

  const markAsRead = async () => {
    try {
        const token = await getToken();
        await fetch(`${API_URL}/message/read/${id}`, { method: 'PUT', headers: { Authorization: `Bearer ${token}` } });
    } catch(e) {}
  }

  const fetchChatDetails = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/chat/${id}`, { headers: { Authorization: `Bearer ${token}` }});
      if (res.ok) setChatInfo(await res.json());
    } catch (error) {}
  };

  const setupUserAndSocket = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/user/me`, { headers: { Authorization: `Bearer ${token}` } });
      if(res.ok) {
          const user = await res.json();
          setCurrentUser(user);

          socket = io(ENDPOINT);
          socket.emit("setup", user);
          socket.emit("join chat", id); 

          socket.on("message recieved", (newMessageRecieved: any) => {
              if (id === newMessageRecieved.chat?._id) {
                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                setMessages((prev) => [...prev, newMessageRecieved]);
                markAsRead();
              }
          });
          socket.on("message deleted", (deletedMsgId: string) => {
              LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
              setMessages((prev) => prev.filter(msg => msg._id !== deletedMsgId));
          });
      }
    } catch (error) {}
  };

  const fetchMessages = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/message/${id}`, { headers: { Authorization: `Bearer ${token}` }});
      if (res.ok) {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setMessages(await res.json());
      }
    } catch (error) {} 
    finally { setLoading(false); }
  };

  const sendMessage = async (customText?: string) => {
    const tempMsgText = customText || newMessage;
    if (!tempMsgText.trim()) return;
    const tempReplyId = replyingTo ? replyingTo._id : null;
    if (!customText) setNewMessage('');
    setReplyingTo(null);
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ content: tempMsgText, chatId: id, replyToId: tempReplyId })
      });
      if (res.ok) {
        const data = await res.json();
        socket.emit("new message", data);
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setMessages((prev) => [...prev, data]); 
      }
    } catch (error) {}
  };

  const handleCopyMessage = async () => {
    if (!messageMenu.content) return;
    await Clipboard.setStringAsync(messageMenu.content);
    setMessageMenu({ visible: false, msgId: '', content: '', canDelete: false });
    Vibration.vibrate(20);
    showAlert("Copied!", "Message copied to clipboard.", "success");
  };

  const handleDeleteMessage = async () => {
    const msgId = messageMenu.msgId;
    setMessageMenu({ visible: false, msgId: '', content: '', canDelete: false });
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/message/${msgId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setMessages(prev => prev.filter(msg => msg._id !== msgId));
        socket.emit("delete message", msgId);
      } else {
        const err = await res.json();
        showAlert("Action Denied", err.message || "You don't have permission to delete this.", "error");
      }
    } catch (error) { showAlert("Error", "Network error while deleting.", "error"); }
  };

  const handleReplySwipe = useCallback((item: any) => { setReplyingTo(item); inputRef.current?.focus(); if(swipeableRefs.current[item._id]) { swipeableRefs.current[item._id]?.close(); } }, []);
  const handleLongPress = useCallback((item: any, canDelete: boolean) => { Vibration.vibrate(40); setMessageMenu({ visible: true, msgId: item._id, content: item.content, canDelete }); }, []);

  const handleTestApi = async () => {
    if (!apiUrlInput) return showAlert("Error", "Please enter a valid URL", "warning");
    setApiLoading(true); setApiResponse(''); setApiStatus(null);
    try {
      const options: any = { method: apiMethod };
      if (apiMethod !== 'GET' && apiMethod !== 'DELETE' && apiBody) { options.headers = { 'Content-Type': 'application/json' }; options.body = apiBody; }
      const res = await fetch(apiUrlInput, options);
      setApiStatus(res.status);
      const textResponse = await res.text();
      try { setApiResponse(JSON.stringify(JSON.parse(textResponse), null, 2)); } catch (e) { setApiResponse(textResponse); }
    } catch (error: any) { setApiStatus(500); setApiResponse(error.message || "Failed to fetch."); } finally { setApiLoading(false); }
  };

  const shareApiResult = () => {
    if (!apiResponse) return;
    const statusIcon = apiStatus && apiStatus >= 200 && apiStatus < 300 ? '🟢' : '🔴';
    const shareText = `⚡ **API Test Result**\n**${apiMethod}** ${apiUrlInput}\nStatus: ${apiStatus} ${statusIcon}\n\`\`\`json\n${apiResponse.substring(0, 800)}${apiResponse.length > 800 ? '\n... // Truncated' : ''}\n\`\`\``;
    sendMessage(shareText);
    setIsApiModalVisible(false);
  };

  const isMainAdmin = chatInfo?.groupAdmin?._id === currentUser?._id || chatInfo?.groupAdmin === currentUser?._id;
  const isCoAdmin = chatInfo?.coAdmins?.some((admin: any) => (admin._id || admin) === currentUser?._id);
  const isAdmin = isMainAdmin || isCoAdmin;
  const isOneOnOne = !chatInfo?.isGroupChat;

  const scrollToBottom = () => {
    if (messages.length > 0 && flatListRef.current) {
        flatListRef.current.scrollToEnd({ animated: false });
    }
  };

  useEffect(() => {
    setTimeout(scrollToBottom, 50); 
  }, [messages]);

  const renderChatBody = () => (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#020617' }}>
      {loading || !currentUser ? <ActivityIndicator size="large" color="#38bdf8" style={{ flex: 1 }} /> : (
        <FlatList
          ref={flatListRef} 
          data={messages} 
          keyExtractor={(item) => item._id} 
          initialNumToRender={15}
          maxToRenderPerBatch={10}
          windowSize={10}
          removeClippedSubviews={true}
          onContentSizeChange={scrollToBottom}
          onLayout={scrollToBottom}

          renderItem={({item, index}) => {
            const prevItem = index > 0 ? messages[index - 1] : null;
            const showDateSeparator = !prevItem || !isSameDay(item.createdAt, prevItem.createdAt);

            return (
              <View>
                {showDateSeparator && (
                  <View style={styles.dateHeaderContainer}>
                    <Text style={styles.dateHeaderText}>{formatDateSeparator(item.createdAt)}</Text>
                  </View>
                )}
                <MessageItem 
                  item={item} 
                  currentUser={currentUser} 
                  isGroup={chatInfo?.isGroupChat} 
                  isAdmin={isAdmin}
                  isOneOnOne={isOneOnOne}
                  onSwipe={handleReplySwipe} 
                  onLongPress={handleLongPress}
                  registerSwipeable={(ref: any) => swipeableRefs.current[item._id] = ref}
                />
              </View>
            )
          }}
          contentContainerStyle={{ padding: 15, paddingBottom: 10 }}
          keyboardShouldPersistTaps="handled" 
          keyboardDismissMode="interactive"   
        />
      )}

      {replyingTo && (
        <View style={styles.activeReplyBar}>
          <View style={styles.activeReplyContent}>
            <Text style={styles.activeReplyName}>Replying to {replyingTo.sender?.username || 'System'}</Text>
            <Text style={styles.activeReplyText} numberOfLines={1}>{replyingTo.content}</Text>
          </View>
          <TouchableOpacity onPress={() => setReplyingTo(null)}>
            <Ionicons name="close-circle" size={26} color="#475569" />
          </TouchableOpacity>
        </View>
      )}

      <View style={[styles.inputContainer, { paddingBottom: Math.max(insets.bottom, 15) }]}>
        <TextInput 
          ref={inputRef} style={styles.input} placeholder="Type a message..." placeholderTextColor="#64748b" 
          value={newMessage} onChangeText={setNewMessage} multiline 
        />
        <TouchableOpacity style={[styles.sendBtn, !newMessage.trim() && {opacity: 0.6}]} onPress={() => sendMessage()} disabled={!newMessage.trim()}>
          <Ionicons name="send" size={20} color="#fff" style={{marginLeft: 3}} />
        </TouchableOpacity>
      </View>
    </GestureHandlerRootView>
  );

  return (
    <View style={styles.container}>
      <StatusBar style="light" backgroundColor="#0f172a" translucent={false} />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.headerTitleContainer} onPress={() => router.push({ pathname: '/group-info/[id]', params: { id } } as any)} activeOpacity={0.7}>
          <Text style={styles.headerTitle} numberOfLines={1}>{name || 'Project Room'}</Text>
          <Text style={styles.headerSubtitle}>Tap for info</Text>
        </TouchableOpacity>
        
        <View style={styles.headerRightActions}>
          <TouchableOpacity onPress={() => setIsApiModalVisible(true)} style={styles.headerIconBtn} activeOpacity={0.7}>
            <Ionicons name="flash" size={22} color="#fbbf24" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.push({ pathname: '/workspace/[id]', params: { id } } as any)} style={styles.headerIconBtn} activeOpacity={0.7}>
            <Ionicons name="briefcase" size={22} color="#38bdf8" />
          </TouchableOpacity>
        </View>
      </View>

      <View style={{ flex: 1, backgroundColor: '#020617' }}>
        {renderChatBody()}
      </View>

      <View style={{ height: keyboardHeight, backgroundColor: '#0f172a' }} />

      <Modal visible={messageMenu.visible} animationType="fade" transparent={true}>
        <TouchableOpacity style={styles.miniMenuOverlay} activeOpacity={1} onPress={() => setMessageMenu({visible: false, msgId: '', content: '', canDelete: false})}>
          <View style={styles.miniMenuBox}>
            <TouchableOpacity style={styles.miniMenuBtn} onPress={handleCopyMessage}>
              <Ionicons name="copy-outline" size={20} color="#f8fafc" />
              <Text style={[styles.miniMenuBtnText, {color: '#f8fafc'}]}>Copy Message</Text>
            </TouchableOpacity>
            {messageMenu.canDelete && (
              <>
                <View style={styles.miniMenuDivider} />
                <TouchableOpacity style={styles.miniMenuBtn} onPress={handleDeleteMessage}>
                  <Ionicons name="trash-outline" size={20} color="#ef4444" />
                  <Text style={[styles.miniMenuBtnText, {color: '#ef4444'}]}>Delete Message</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </TouchableOpacity>
      </Modal>

      <Modal visible={customAlert.visible} transparent={true} animationType="fade">
        <View style={styles.customAlertOverlay}><View style={styles.customAlertBox}><View style={[styles.alertIconBg, customAlert.type === 'error' ? { backgroundColor: 'rgba(239, 68, 68, 0.1)' } : customAlert.type === 'success' ? { backgroundColor: 'rgba(16, 185, 129, 0.1)' } : customAlert.type === 'warning' ? { backgroundColor: 'rgba(251, 191, 36, 0.1)' } : { backgroundColor: 'rgba(56, 189, 248, 0.1)' }]}><Ionicons name={customAlert.type === 'error' ? "close" : customAlert.type === 'success' ? "checkmark" : customAlert.type === 'warning' ? "warning" : "information"} size={28} color={customAlert.type === 'error' ? "#ef4444" : customAlert.type === 'success' ? "#10b981" : customAlert.type === 'warning' ? "#fbbf24" : "#38bdf8"} /></View><Text style={styles.customAlertTitle}>{customAlert.title}</Text><Text style={styles.customAlertMessage}>{customAlert.message}</Text><View style={styles.customAlertBtnRow}>{customAlert.buttons ? ( customAlert.buttons.map((btn, idx) => ( <TouchableOpacity key={idx} style={[styles.customAlertBtn, btn.isDestructive ? styles.alertBtnDestructive : btn.isCancel ? styles.alertBtnCancel : styles.alertBtnPrimary]} onPress={() => { hideAlert(); if (btn.onPress) btn.onPress(); }}><Text style={styles.customAlertBtnText}>{btn.text}</Text></TouchableOpacity> )) ) : ( <TouchableOpacity style={[styles.customAlertBtn, styles.alertBtnPrimary]} onPress={hideAlert}><Text style={styles.customAlertBtnText}>Okay</Text></TouchableOpacity> )}</View></View></View>
      </Modal>

      <Modal visible={isApiModalVisible} animationType="slide" transparent={true}>
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeaderClose}>
              <View style={{flexDirection: 'row', alignItems: 'center'}}><Ionicons name="flash" size={24} color="#fbbf24" style={{marginRight: 8}} /><Text style={styles.apiModalTitle}>API Tester</Text></View>
              <TouchableOpacity onPress={() => setIsApiModalVisible(false)}><Ionicons name="close-circle" size={28} color="#475569" /></TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.methodRow}>
                {['GET', 'POST', 'PUT', 'DELETE'].map((method) => (
                  <TouchableOpacity key={method} style={[styles.methodBtn, apiMethod === method && styles.methodBtnActive]} onPress={() => setApiMethod(method)}><Text style={[styles.methodBtnText, apiMethod === method && {color: '#fff'}]}>{method}</Text></TouchableOpacity>
                ))}
              </View>
              <TextInput style={styles.apiInput} placeholder="Endpoint URL (https://...)" placeholderTextColor="#64748b" value={apiUrlInput} onChangeText={setApiUrlInput} autoCapitalize="none" />
              {(apiMethod === 'POST' || apiMethod === 'PUT') && ( <TextInput style={[styles.apiInput, { height: 100, textAlignVertical: 'top', fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' }]} placeholder={`{\n  "key": "value"\n}`} placeholderTextColor="#64748b" value={apiBody} onChangeText={setApiBody} multiline /> )}
              <TouchableOpacity style={styles.executeBtn} onPress={handleTestApi} disabled={apiLoading}>{apiLoading ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.executeBtnText}>Send Request 🚀</Text>}</TouchableOpacity>
              {apiStatus !== null && (
                <View style={styles.apiResponseContainer}>
                  <View style={styles.apiResponseHeader}><Text style={styles.apiResponseHeaderText}>Response</Text><Text style={[styles.apiResponseStatus, apiStatus >= 200 && apiStatus < 300 ? {color: '#10b981'} : {color: '#ef4444'}]}>Status: {apiStatus}</Text></View>
                  <ScrollView style={styles.apiResponseBodyBox} nestedScrollEnabled={true}><Text style={styles.apiResponseText}>{apiResponse}</Text></ScrollView>
                  <TouchableOpacity style={styles.apiShareBtn} onPress={shareApiResult}><Ionicons name="share-social" size={18} color="#fff" style={{marginRight: 6}} /><Text style={styles.apiShareBtnText}>Share Result</Text></TouchableOpacity>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#020617' }, 
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, paddingBottom: 15, paddingTop: 50, backgroundColor: '#0f172a', borderBottomWidth: 1, borderColor: '#1e293b' },
  backBtn: { marginRight: 10, padding: 5 },
  headerTitleContainer: { flex: 1 },
  headerTitle: { color: '#f8fafc', fontSize: 18, fontWeight: 'bold' },
  headerSubtitle: { color: '#64748b', fontSize: 11, marginTop: 2 },
  headerRightActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerIconBtn: { padding: 8, backgroundColor: '#1e293b', borderRadius: 10, borderWidth: 1, borderColor: '#334155' },
  
  dateHeaderContainer: { alignItems: 'center', marginVertical: 15 },
  dateHeaderText: { backgroundColor: '#1e293b', color: '#94a3b8', fontSize: 11, fontWeight: 'bold', paddingVertical: 4, paddingHorizontal: 12, borderRadius: 12, overflow: 'hidden' },

  messageWrapper: { flexDirection: 'row', marginBottom: 15, alignItems: 'flex-end' },
  myMessageWrapper: { justifyContent: 'flex-end' },
  theirMessageWrapper: { justifyContent: 'flex-start' },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#38bdf8', justifyContent: 'center', alignItems: 'center', marginRight: 10, marginBottom: 2 },
  avatarText: { color: '#fff', fontSize: 14, fontWeight: 'bold' },
  messageContentBlock: { maxWidth: '75%' },
  senderName: { color: '#64748b', fontSize: 11, marginBottom: 4, marginLeft: 2, fontWeight: 'bold' },
  messageBox: { paddingHorizontal: 15, paddingVertical: 12, borderRadius: 18, minWidth: 80, shadowColor: '#000', shadowOffset: {width: 0, height: 2}, shadowOpacity: 0.1, shadowRadius: 3, elevation: 2 },
  myMessageBox: { backgroundColor: '#2563eb', borderBottomRightRadius: 4 },
  theirMessageBox: { backgroundColor: '#1e293b', borderBottomLeftRadius: 4, borderWidth: 1, borderColor: '#334155' },
  messageText: { color: '#f8fafc', fontSize: 15, lineHeight: 22 },
  timeText: { fontSize: 10, alignSelf: 'flex-end', marginTop: 6 },
  
  codeBlock: { backgroundColor: '#020617', borderRadius: 10, marginTop: 8, marginBottom: 8, overflow: 'hidden', borderWidth: 1, borderColor: '#334155' },
  codeHeader: { backgroundColor: '#0f172a', paddingHorizontal: 12, paddingVertical: 6, borderBottomWidth: 1, borderColor: '#334155' },
  codeHeaderText: { color: '#94a3b8', fontSize: 10, fontWeight: 'bold', textTransform: 'uppercase' },
  codeText: { color: '#38bdf8', padding: 12, fontSize: 13, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },

  replyActionBox: { width: 60, justifyContent: 'center', alignItems: 'center', marginBottom: 15 },
  replyQuoteBox: { backgroundColor: 'rgba(0,0,0,0.2)', padding: 10, borderRadius: 8, borderLeftWidth: 3, borderLeftColor: '#38bdf8', marginBottom: 10 },
  replyQuoteName: { color: '#38bdf8', fontSize: 12, fontWeight: 'bold', marginBottom: 4 },
  replyQuoteText: { color: '#cbd5e1', fontSize: 13 },
  
  activeReplyBar: { flexDirection: 'row', backgroundColor: '#1e293b', padding: 15, borderTopWidth: 1, borderTopColor: '#334155', alignItems: 'center', borderLeftWidth: 4, borderLeftColor: '#38bdf8' },
  activeReplyContent: { flex: 1 },
  activeReplyName: { color: '#38bdf8', fontSize: 13, fontWeight: 'bold', marginBottom: 2 },
  activeReplyText: { color: '#94a3b8', fontSize: 13 },

  inputContainer: { flexDirection: 'row', padding: 15, backgroundColor: '#0f172a', alignItems: 'flex-end', borderTopWidth: 1, borderColor: '#1e293b' },
  input: { flex: 1, backgroundColor: '#1e293b', color: '#fff', borderRadius: 20, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 14, marginRight: 12, maxHeight: 120, fontSize: 15, borderWidth: 1, borderColor: '#334155' },
  sendBtn: { backgroundColor: '#2563eb', width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center', marginBottom: 2, shadowColor: '#2563eb', shadowOffset: {width: 0, height: 4}, shadowOpacity: 0.3, shadowRadius: 5, elevation: 4 },

  botCard: { backgroundColor: '#1e293b', borderRadius: 14, maxWidth: '85%', borderWidth: 1, borderColor: '#fbbf24', overflow: 'hidden' },
  botHeader: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(251, 191, 36, 0.1)', paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: 'rgba(251, 191, 36, 0.2)' },
  botTitle: { color: '#fbbf24', fontSize: 12, fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: 0.5 },
  botBody: { padding: 12 },

  miniMenuOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  miniMenuBox: { backgroundColor: '#1e293b', width: 220, borderRadius: 14, padding: 5, borderWidth: 1, borderColor: '#334155', shadowColor: '#000', shadowOffset: {width: 0, height: 5}, shadowOpacity: 0.4, shadowRadius: 10, elevation: 10 },
  miniMenuBtn: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 15, borderRadius: 10, justifyContent: 'flex-start' },
  miniMenuBtnText: { fontSize: 15, fontWeight: 'bold', marginLeft: 12 },
  miniMenuDivider: { height: 1, backgroundColor: '#0f172a', marginVertical: 2 }, 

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

  modalContainer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#0f172a', height: '85%', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, borderWidth: 1, borderColor: '#1e293b' },
  modalHeaderClose: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  apiModalTitle: { color: '#f8fafc', fontSize: 20, fontWeight: 'bold' },
  methodRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 15 },
  methodBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', backgroundColor: '#1e293b', borderWidth: 1, borderColor: '#334155', marginHorizontal: 2, borderRadius: 10 },
  methodBtnActive: { backgroundColor: '#2563eb', borderColor: '#2563eb' },
  methodBtnText: { color: '#94a3b8', fontWeight: 'bold', fontSize: 13 },
  apiInput: { backgroundColor: '#1e293b', color: '#fff', padding: 15, borderRadius: 12, borderWidth: 1, borderColor: '#334155', marginBottom: 15, fontSize: 14 },
  executeBtn: { backgroundColor: '#10b981', padding: 15, borderRadius: 12, alignItems: 'center', marginBottom: 20, shadowColor: '#10b981', shadowOffset: {width: 0, height: 4}, shadowOpacity: 0.3, shadowRadius: 5, elevation: 4 },
  executeBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  apiResponseContainer: { backgroundColor: '#1e293b', borderRadius: 12, borderWidth: 1, borderColor: '#334155', overflow: 'hidden' },
  apiResponseHeader: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#0f172a', padding: 12, borderBottomWidth: 1, borderColor: '#334155' },
  apiResponseHeaderText: { color: '#f8fafc', fontWeight: 'bold', fontSize: 13 },
  apiResponseStatus: { fontWeight: 'bold', fontSize: 13 },
  apiResponseBodyBox: { maxHeight: 250, padding: 12 },
  apiResponseText: { color: '#38bdf8', fontSize: 12, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
  apiShareBtn: { flexDirection: 'row', backgroundColor: '#2563eb', padding: 14, justifyContent: 'center', alignItems: 'center' },
  apiShareBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
});