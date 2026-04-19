import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator, Animated, Modal, Platform, ScrollView, Keyboard } from 'react-native';
import { useState, useEffect, useRef } from 'react';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { API_URL } from '@/constants/api';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type AlertButton = { text: string; onPress?: () => void; isDestructive?: boolean; isCancel?: boolean };

export default function SignupScreen() {
  const insets = useSafeAreaInsets();


  const [keyboardHeight, setKeyboardHeight] = useState(0);

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [focusedInput, setFocusedInput] = useState<string | null>(null);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  const [customAlert, setCustomAlert] = useState<{ visible: boolean; title: string; message: string; type: 'success' | 'error' | 'warning' | 'info'; buttons?: AlertButton[]; }>({ visible: false, title: '', message: '', type: 'info' });
  const showAlert = (title: string, message: string, type: 'success' | 'error' | 'warning' | 'info' = 'info', buttons?: AlertButton[]) => setCustomAlert({ visible: true, title, message, type, buttons });
  const hideAlert = () => setCustomAlert(prev => ({ ...prev, visible: false }));

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 600, useNativeDriver: true })
    ]).start();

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

  const isValidEmail = (email: string) => email.includes('@') && email.includes('.');

  const handleSignup = async () => {
    if (!username || !email || !password || !confirmPassword) return showAlert('Error', 'All fields are required', 'warning');
    if (!isValidEmail(email)) return showAlert('Error', 'Enter a valid email address', 'warning');
    if (password.length < 6) return showAlert('Error', 'Password must be at least 6 characters', 'warning');
    if (password !== confirmPassword) return showAlert('Error', 'Passwords do not match', 'error');

    setIsLoading(true);
    try {
      const response = await fetch(`${API_URL}/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' },
        body: JSON.stringify({ username, email, password }),
      });
      
      const textResponse = await response.text();
      let data;
      try {
        data = JSON.parse(textResponse);
      } catch (e) {
        throw new Error("Server returned invalid data. Is your Ngrok URL correct and Backend running?");
      }

      if (!response.ok) {
        showAlert('Signup Failed', data.message || 'Something went wrong', 'error');
        return;
      }

      showAlert('Success!', 'Account created successfully. You can now login.', 'success', [
        { text: 'Go to Login', onPress: () => router.replace('/login') }
      ]);
    } catch (error: any) {
      showAlert('Connection Error', error.message || 'Cannot connect to server.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  return (

    <View style={[styles.container, { paddingBottom: Math.max(insets.bottom, 15) }]}>
      
      <ScrollView 
       
         contentContainerStyle={[
             styles.scrollContainer, 
             { paddingBottom: keyboardHeight > 0 ? keyboardHeight + 30 : 0 }
         ]} 
         showsVerticalScrollIndicator={false}
         keyboardShouldPersistTaps="handled"
      >
        <Animated.View style={[styles.innerContainer, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}>
          
          <View style={styles.headerContainer}>
            <Text style={styles.title}>Create Account</Text>
            <Text style={styles.subtitle}>Join DevSpace and start collaborating</Text>
          </View>

          <View style={[styles.inputWrapper, focusedInput === 'username' && styles.inputFocused]}>
            <Ionicons name="person-outline" size={20} color={focusedInput === 'username' ? "#10b981" : "#64748b"} style={styles.inputIcon} />
            <TextInput
              style={styles.input} placeholder="Username" placeholderTextColor="#64748b"
              value={username} onChangeText={setUsername}
              onFocus={() => setFocusedInput('username')} onBlur={() => setFocusedInput(null)}
            />
          </View>

          <View style={[styles.inputWrapper, focusedInput === 'email' && styles.inputFocused]}>
            <Ionicons name="mail-outline" size={20} color={focusedInput === 'email' ? "#10b981" : "#64748b"} style={styles.inputIcon} />
            <TextInput
              style={styles.input} placeholder="Email" placeholderTextColor="#64748b"
              value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address"
              onFocus={() => setFocusedInput('email')} onBlur={() => setFocusedInput(null)}
            />
          </View>

          <View style={[styles.inputWrapper, focusedInput === 'password' && styles.inputFocused]}>
            <Ionicons name="lock-closed-outline" size={20} color={focusedInput === 'password' ? "#10b981" : "#64748b"} style={styles.inputIcon} />
            <TextInput
              style={styles.input} placeholder="Password" placeholderTextColor="#64748b"
              secureTextEntry={!showPassword} value={password} onChangeText={setPassword}
              onFocus={() => setFocusedInput('password')} onBlur={() => setFocusedInput(null)}
            />
            <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={{ padding: 5 }}>
              <Ionicons name={showPassword ? 'eye-off' : 'eye'} size={22} color="#94a3b8" />
            </TouchableOpacity>
          </View>

          <View style={[styles.inputWrapper, focusedInput === 'confirm' && styles.inputFocused]}>
            <Ionicons name="shield-checkmark-outline" size={20} color={focusedInput === 'confirm' ? "#10b981" : "#64748b"} style={styles.inputIcon} />
            <TextInput
              style={styles.input} placeholder="Confirm Password" placeholderTextColor="#64748b"
              secureTextEntry={!showConfirmPassword} value={confirmPassword} onChangeText={setConfirmPassword}
              onFocus={() => setFocusedInput('confirm')} onBlur={() => setFocusedInput(null)}
            />
            <TouchableOpacity onPress={() => setShowConfirmPassword(!showConfirmPassword)} style={{ padding: 5 }}>
              <Ionicons name={showConfirmPassword ? 'eye-off' : 'eye'} size={22} color="#94a3b8" />
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={styles.button} onPress={handleSignup} disabled={isLoading} activeOpacity={0.8}>
            {isLoading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Sign Up</Text>}
          </TouchableOpacity>

          <TouchableOpacity onPress={() => router.replace('/login')} style={{ marginTop: 25 }} activeOpacity={0.6}>
            <Text style={styles.linkText}>
              Already have an account? <Text style={styles.linkTextBold}>Login</Text>
            </Text>
          </TouchableOpacity>

        </Animated.View>
      </ScrollView>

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
  container: { flex: 1, backgroundColor: '#020617' },
  scrollContainer: { flexGrow: 1, justifyContent: 'center' }, 
  innerContainer: { padding: 25 },
  headerContainer: { marginBottom: 35, marginTop: 20 },
  title: { fontSize: 32, fontWeight: '900', color: '#f8fafc', marginBottom: 8, letterSpacing: 0.5 },
  subtitle: { fontSize: 14, color: '#94a3b8' },
  
  inputWrapper: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#0f172a', borderRadius: 14, marginBottom: 16, borderWidth: 1, borderColor: '#1e293b', paddingHorizontal: 15 },
  inputFocused: { borderColor: '#10b981', backgroundColor: '#1e293b' },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, color: '#f8fafc', paddingVertical: 18, fontSize: 15 },
  
  button: { backgroundColor: '#10b981', padding: 16, borderRadius: 14, marginTop: 10, shadowColor: '#10b981', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.3, shadowRadius: 10, elevation: 8, alignItems: 'center' },
  buttonText: { color: '#ffffff', fontSize: 16, fontWeight: 'bold', letterSpacing: 0.5 },
  
  linkText: { color: '#94a3b8', textAlign: 'center', fontSize: 14 },
  linkTextBold: { color: '#10b981', fontWeight: 'bold' },

  customAlertOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  customAlertBox: { backgroundColor: '#1e293b', padding: 25, borderRadius: 20, width: '100%', maxWidth: 320, alignItems: 'center', borderWidth: 1, borderColor: '#334155', shadowColor: '#000', shadowOffset: {width: 0, height: 8}, shadowOpacity: 0.4, shadowRadius: 15, elevation: 10 },
  alertIconBg: { padding: 12, borderRadius: 50, marginBottom: 15 },
  customAlertTitle: { color: '#f8fafc', fontSize: 18, fontWeight: 'bold', marginBottom: 8, textAlign: 'center' },
  customAlertMessage: { color: '#94a3b8', fontSize: 14, textAlign: 'center', marginBottom: 25, lineHeight: 20 },
  customAlertBtnRow: { flexDirection: 'row', justifyContent: 'center', width: '100%', gap: 12 },
  customAlertBtn: { flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  alertBtnPrimary: { backgroundColor: '#38bdf8' },
  alertBtnDestructive: { backgroundColor: '#ef4444' },
  alertBtnCancel: { backgroundColor: '#334155' },
  customAlertBtnText: { color: '#fff', fontSize: 15, fontWeight: 'bold' },
});