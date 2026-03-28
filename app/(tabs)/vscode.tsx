import 'react-native-get-random-values'; 
import { View, Text, StyleSheet, TouchableOpacity, FlatList, ActivityIndicator, TextInput, KeyboardAvoidingView, Platform, ScrollView, Switch, Modal, BackHandler } from 'react-native';
import { useEffect, useState, useRef } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { API_URL } from '@/constants/api';
import { getToken } from '@/constants/authStorage';
import io from 'socket.io-client';
import CryptoJS from 'crypto-js';
import * as Clipboard from 'expo-clipboard'; // 👈 Needed for Copy Snippets

const ENDPOINT = API_URL.replace('/api', '');
let socket: any;

type TerminalTab = { id: string; name: string; output: string; };
type FileItem = { name: string; path: string; isDirectory?: boolean; };
type AlertButton = { text: string; onPress?: () => void; isDestructive?: boolean; isCancel?: boolean };

const encrypt = (text: string, key: string) => {
  if(!text) return '';
  return CryptoJS.AES.encrypt(text, key).toString();
};

const decrypt = (cipherText: string, key: string) => {
  if(!cipherText) return '';
  try {
    const bytes = CryptoJS.AES.decrypt(cipherText, key);
    return bytes.toString(CryptoJS.enc.Utf8);
  } catch (e) { return ''; }
};

// =======================================================
// 📜 AGENT CODE TEMPLATE (FOR COPY SNIPPET)
// =======================================================
const AGENT_CODE_TEMPLATE = `const { io } = require("socket.io-client");
const fs = require("fs");
const path = require("path");
const { spawn, exec } = require("child_process");
const CryptoJS = require("crypto-js");

// ⚠️ APNI DETAILS
const USER_ID = "fill ur user id here"; 
const SERVER_URL = "${ENDPOINT}"; 

const WORKSPACE_DIR = process.cwd(); 
const socket = io(SERVER_URL);

// 🔐 SECURITY & TERMINAL STATES
let PENDING_PIN = Math.floor(100000 + Math.random() * 900000).toString(); 
let SAFE_MODE_PIN = Math.floor(100000 + Math.random() * 900000).toString(); 
let ACTIVE_KEY = null; 

let isAuthenticated = false;
let isSafeModeDisabled = false; 

let failedAttempts = 0; 
let lockUntil = 0;      
let safeModeFailedAttempts = 0;
let safeModeLockUntil = 0;

const activeTerminals = {}; 
const BLOCKED_COMMANDS = ['rm', 'del', 'format', 'mkfs', 'shutdown', 'reboot', 'kill', 'taskkill'];

const encrypt = (text, key) => CryptoJS.AES.encrypt(text, key).toString();
const decrypt = (cipherText, key) => {
    try {
        const bytes = CryptoJS.AES.decrypt(cipherText, key);
        return bytes.toString(CryptoJS.enc.Utf8);
    } catch (e) { return ""; } 
};

socket.on("connect", () => {
    console.log("==========================================");
    console.log("🛡️ DevSpace AES-256 Agent Connected!");
    console.log(\`📂 Syncing Folder: \${WORKSPACE_DIR}\`);
    console.log("\\n🔑 CONNECTION PIN :", PENDING_PIN, "(Use this to Login)");
    console.log("🔓 SAFE MODE PIN  :", SAFE_MODE_PIN, "(Use this to disable Safe Mode)");
    console.log("==========================================");
    socket.emit("agent-connect", USER_ID);
});

socket.on("ping-agent", () => socket.emit("pong-agent", USER_ID));

socket.on("check-pin", (data) => {
    if (Date.now() < lockUntil) {
        const waitMins = Math.ceil((lockUntil - Date.now()) / 60000);
        return socket.emit("pin-result", { userId: USER_ID, success: false, locked: true, waitTime: waitMins });
    }
    if (data.pin === PENDING_PIN) {
        isAuthenticated = true;
        failedAttempts = 0;
        isSafeModeDisabled = false; 
        ACTIVE_KEY = PENDING_PIN;   
        PENDING_PIN = Math.floor(100000 + Math.random() * 900000).toString(); 
        socket.emit("pin-result", { userId: USER_ID, success: true });
    } else {
        failedAttempts++;
        if (failedAttempts >= 3) {
            lockUntil = Date.now() + 5 * 60 * 1000; 
            PENDING_PIN = Math.floor(100000 + Math.random() * 900000).toString(); 
            socket.emit("pin-result", { userId: USER_ID, success: false, locked: true, waitTime: 5 });
        } else {
            socket.emit("pin-result", { userId: USER_ID, success: false });
        }
    }
});

socket.on("verify-safe-mode", (data) => {
    if (!isAuthenticated) return;
    if (Date.now() < safeModeLockUntil) {
        const waitMins = Math.ceil((safeModeLockUntil - Date.now()) / 60000);
        return socket.emit("safe-mode-result", { userId: USER_ID, success: false, locked: true, waitTime: waitMins });
    }
    if (data.pin === SAFE_MODE_PIN) {
        isSafeModeDisabled = true;
        safeModeFailedAttempts = 0;
        SAFE_MODE_PIN = Math.floor(100000 + Math.random() * 900000).toString();
        socket.emit("safe-mode-result", { userId: USER_ID, success: true });
    } else {
        safeModeFailedAttempts++;
        if (safeModeFailedAttempts >= 3) {
            safeModeLockUntil = Date.now() + 5 * 60 * 1000; 
            SAFE_MODE_PIN = Math.floor(100000 + Math.random() * 900000).toString();
            socket.emit("safe-mode-result", { userId: USER_ID, success: false, locked: true, waitTime: 5 });
        } else {
            socket.emit("safe-mode-result", { userId: USER_ID, success: false });
        }
    }
});

let dirWatcher = null, dirTimer = null, fileWatcher = null, fileTimer = null, isMobileSaving = false;

const sendTreeToMobile = (requestPath) => {
    const targetPath = requestPath ? path.join(WORKSPACE_DIR, requestPath) : WORKSPACE_DIR;
    try {
        if (!fs.existsSync(targetPath)) return socket.emit("send-file-tree", { userId: USER_ID, tree: [] });
        const items = fs.readdirSync(targetPath);
        const tree = items.filter(item => !['node_modules', '.git', '.expo'].includes(item)).map(item => {
            const fullPath = path.join(targetPath, item);
            try {
                return { name: item, isDirectory: fs.statSync(fullPath).isDirectory(), path: requestPath ? path.join(requestPath, item).replace(/\\\\/g, '/') : item };
            } catch (e) { return null; }
        }).filter(Boolean);
        tree.sort((a, b) => (b.isDirectory === a.isDirectory ? a.name.localeCompare(b.name) : b.isDirectory ? 1 : -1));
        socket.emit("send-file-tree", { userId: USER_ID, tree });
    } catch (error) { socket.emit("send-file-tree", { userId: USER_ID, tree: [] }); }
};

socket.on("get-file-tree", (requestPath) => {
    if(!isAuthenticated) return;
    sendTreeToMobile(requestPath); 
    const targetPath = requestPath ? path.join(WORKSPACE_DIR, requestPath) : WORKSPACE_DIR;
    if(dirWatcher) { dirWatcher.close(); dirWatcher = null; }
    try { if (fs.existsSync(targetPath)) { dirWatcher = fs.watch(targetPath, () => { clearTimeout(dirTimer); dirTimer = setTimeout(() => sendTreeToMobile(requestPath), 500); }); } } catch(e) { }
});

const sendFileToMobile = (filePath, fullPath) => {
    try {
        const content = fs.readFileSync(fullPath, "utf-8");
        socket.emit("send-file-content", { userId: USER_ID, content, filePath });
    } catch (error) { }
};

socket.on("get-file-content", (filePath) => {
    if(!isAuthenticated) return;
    const fullPath = path.join(WORKSPACE_DIR, filePath.replace(/\\//g, path.sep));
    if(!fs.existsSync(fullPath)) return socket.emit("file-deleted-remotely", { userId: USER_ID, filePath });
    sendFileToMobile(filePath, fullPath);
    if(fileWatcher) { fileWatcher.close(); fileWatcher = null; }
    try {
        fileWatcher = fs.watch(fullPath, () => {
            if(isMobileSaving) return;
            if (!fs.existsSync(fullPath)) {
                socket.emit("file-deleted-remotely", { userId: USER_ID, filePath });
                if(fileWatcher) { fileWatcher.close(); fileWatcher = null; }
                return;
            }
            clearTimeout(fileTimer); fileTimer = setTimeout(() => sendFileToMobile(filePath, fullPath), 500);
        });
    } catch(e) { }
});

socket.on("write-file-content", ({ filePath, content }) => {
    if(!isAuthenticated || !isSafeModeDisabled) return;
    try {
        const fullPath = path.join(WORKSPACE_DIR, filePath.replace(/\\//g, path.sep));
        isMobileSaving = true; 
        fs.writeFileSync(fullPath, content, "utf-8");
        socket.emit("file-saved", { userId: USER_ID, filePath });
        setTimeout(() => { isMobileSaving = false; }, 1000); 
    } catch (error) {}
});

socket.on("execute-command", (data) => {
    if(!isAuthenticated) return;
    const encryptedCmd = typeof data === 'string' ? data : data.command;
    const terminalId = data.terminalId || "term-1";
    if (!encryptedCmd) return; 

    const command = decrypt(encryptedCmd, ACTIVE_KEY);
    if (!command) return;

    if (!isSafeModeDisabled) {
        const baseCmd = command.trim().split(' ').toLowerCase();
        if (BLOCKED_COMMANDS.includes(baseCmd)) {
            const blockedMsg = encrypt(\`\\r\\n[🛑 SAFE MODE ON] Command '\${baseCmd}' is blocked for security.\\r\\n\`, ACTIVE_KEY);
            return socket.emit("terminal-output", { userId: USER_ID, terminalId, output: blockedMsg });
        }
    }

    socket.emit("terminal-output", { userId: USER_ID, terminalId, output: encrypt(\`\\r\\n$ \${command}\\r\\n\`, ACTIVE_KEY) });
    const child = spawn(command, { shell: true, cwd: WORKSPACE_DIR });
    activeTerminals[terminalId] = child;

    child.stdout.on("data", (chunk) => {
        process.stdout.write(chunk.toString()); 
        socket.emit("terminal-output", { userId: USER_ID, terminalId, output: encrypt(chunk.toString(), ACTIVE_KEY) });
    });

    child.stderr.on("data", (chunk) => {
        process.stderr.write(chunk.toString()); 
        socket.emit("terminal-output", { userId: USER_ID, terminalId, output: encrypt(chunk.toString(), ACTIVE_KEY) });
    });

    child.on("close", (code) => {
        socket.emit("terminal-output", { userId: USER_ID, terminalId, output: encrypt(\`\\r\\n[Process exited with code \${code}]\\r\\n\`, ACTIVE_KEY) });
        delete activeTerminals[terminalId]; 
    });
});

socket.on("stop-running-process", (terminalId = "term-default") => {
    if(!isAuthenticated) return;
    const processToKill = activeTerminals[terminalId];
    if (processToKill) {
        if (process.platform === "win32") exec(\`taskkill /PID \${processToKill.pid} /T /F\`);
        else processToKill.kill("SIGINT"); 
        socket.emit("terminal-output", { userId: USER_ID, terminalId, output: encrypt(\`\\r\\n[🛑 Process Killed by User]\\r\\n\`, ACTIVE_KEY) });
        delete activeTerminals[terminalId];
    }
});

socket.on("force-disconnect", () => process.exit(0));
const handleShutdown = () => { socket.disconnect(); process.exit(0); };
process.on("SIGINT", handleShutdown);
process.on("SIGHUP", handleShutdown);
process.on("SIGTERM", handleShutdown);
`;

export default function VSCodeScreen() {
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isOnline, setIsOnline] = useState(false);
  const [activeTab, setActiveTab] = useState<'files' | 'terminal'>('files');
  
  // 🔐 SECURITY STATES
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [enteredPin, setEnteredPin] = useState('');
  const [secretKey, setSecretKey] = useState('');
  const [verifying, setVerifying] = useState(false);

  // 🛡️ SAFE MODE STATES
  const [isSafeMode, setIsSafeMode] = useState(true); 
  const [safeModeModalVisible, setSafeModeModalVisible] = useState(false);
  const [safeModePin, setSafeModePin] = useState('');

  // 🌟 MODALS & ALERTS
  const [helpModalVisible, setHelpModalVisible] = useState(false);
  const [customAlert, setCustomAlert] = useState<{
    visible: boolean; title: string; message: string; type: 'success' | 'error' | 'warning' | 'info'; buttons?: AlertButton[];
  }>({ visible: false, title: '', message: '', type: 'info' });

  // 📁 EXPLORER & EDITOR STATES
  const [fileTree, setFileTree] = useState<FileItem[]>([]);
  const [currentPath, setCurrentPath] = useState('');
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [selectedFile, setSelectedFile] = useState<{name: string, path: string} | null>(null);
  const [fileContent, setFileContent] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isWordWrap, setIsWordWrap] = useState(false); 

  // ⏪ UNDO / REDO STATES
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const typingTimeoutRef = useRef<any>(null);

  // 🚀 TERMINAL STATES
  const [terminals, setTerminals] = useState<TerminalTab[]>([{ id: 'term-1', name: 'bash-1', output: '🔒 AES-256 Encrypted Session\n' }]);
  const [activeTermId, setActiveTermId] = useState<string>('term-1');
  const [terminalInput, setTerminalInput] = useState('');
  const scrollViewRef = useRef<ScrollView>(null);

  const showAlert = (title: string, message: string, type: 'success' | 'error' | 'warning' | 'info' = 'info', buttons?: AlertButton[]) => {
    setCustomAlert({ visible: true, title, message, type, buttons });
  };
  const hideAlert = () => setCustomAlert(prev => ({ ...prev, visible: false }));

  // 👉 Custom function to copy snippets
  const copyToClipboard = async (text: string, successMessage: string) => {
    try {
      await Clipboard.setStringAsync(text);
      showAlert("Copied!", successMessage, "success");
    } catch (e) {
      showAlert("Error", "Failed to copy text. Please try again.", "error");
    }
  };

  useEffect(() => {
    setupConnection();
    return () => { if (socket) socket.disconnect(); };
  }, []);

  useEffect(() => {
    const backAction = () => {
      if (selectedFile) {
        closeEditor();
        return true; 
      }
      return false; 
    };
    const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
    return () => backHandler.remove();
  }, [selectedFile]);

  const setupConnection = async () => {
    try {
      const token = await getToken();
      const res = await fetch(`${API_URL}/user/me`, { headers: { Authorization: `Bearer ${token}` } });
      
      if(res.ok) {
          const user = await res.json();
          setCurrentUser(user);
          
          socket = io(ENDPOINT);
          socket.emit("check-agent-status", user._id);

          socket.on("agent-status", ({ isOnline }: any) => {
            setIsOnline(true);
            if(isAuthenticated) socket.emit("request-file-tree", { userId: user._id, path: '' });
          });

          socket.on("agent-disconnected", () => {
            setIsOnline(false); setIsAuthenticated(false); setSecretKey(''); setEnteredPin('');
            setFileTree([]); setSelectedFile(null); setFileContent(''); setHistory([]); setHistoryIndex(-1);
            setIsSafeMode(true); setTerminals([{ id: 'term-1', name: 'bash-1', output: '🔒 AES-256 Encrypted Session\n' }]);
            showAlert("Connection Lost", "The PC Agent terminal was closed or disconnected. You are now offline.", "error");
          });

          socket.on("pin-verification-result", (data: any) => {
            setVerifying(false);
            if(data.success) {
                setIsAuthenticated(true);
                socket.emit("request-file-tree", { userId: user._id, path: '' });
            } else if (data.locked) {
                showAlert("System Locked", `Too many wrong attempts! PC is locked for ${data.waitTime} minutes.`, "error");
                setSecretKey(''); setEnteredPin('');
            } else {
                showAlert("Authentication Failed", "Incorrect PIN. Check your PC terminal for the current PIN.", "error");
                setSecretKey(''); setEnteredPin('');
            }
          });

          socket.on("safe-mode-result", (data: any) => {
            if (data.success) {
                setIsSafeMode(false); setSafeModeModalVisible(false); setSafeModePin('');
                showAlert("Safe Mode Disabled", "You now have full access. Dangerous commands and file saving are allowed.", "success");
            } else if (data.locked) {
                showAlert("Action Locked", `Safe Mode toggle is locked for ${data.waitTime} minutes due to multiple failed attempts.`, "error");
                setSafeModePin(''); setSafeModeModalVisible(false);
            } else {
                showAlert("Access Denied", "Incorrect Safe Mode PIN. Safe Mode remains ON.", "error");
                setSafeModePin('');
            }
          });

          socket.on("receive-file-tree", (tree: any[]) => { setFileTree(tree); setLoadingFiles(false); });
          socket.on("receive-file-content", ({ content, filePath }: any) => {
            const fileName = typeof filePath === 'string' ? (filePath.split('/').pop() || filePath) : 'Unknown';
            setFileContent(content); setSelectedFile({ name: fileName, path: filePath }); setLoadingFiles(false);
            setHistory([content]); setHistoryIndex(0);
          });
          
          socket.on("file-save-success", () => { 
            setIsSaving(false); showAlert("Success", "File has been securely saved to your PC! 💾", "success"); 
          });
          
          socket.on("file-deleted-remotely", (deletedFilePath: string) => {
             showAlert("File Missing", "The open file was deleted or renamed on your PC remotely.", "warning");
             closeEditor();
          });
      }
    } catch (error) { console.log(error); }
  };

  useEffect(() => {
    if(!socket || !secretKey) return;
    const handleOutput = (data: any) => {
        const termId = data.terminalId || 'term-1';
        const rawHex = data.output || data;
        const decryptedOutput = decrypt(rawHex, secretKey); 
        if (!decryptedOutput) return;

        setTerminals(prev => {
            const termExists = prev.find(t => t.id === termId);
            if (termExists) return prev.map(t => t.id === termId ? { ...t, output: t.output + decryptedOutput } : t);
            return [...prev, { id: termId, name: `bash-${prev.length + 1}`, output: decryptedOutput }];
        });
    };
    socket.on("receive-terminal-output", handleOutput);
    return () => { socket.off("receive-terminal-output", handleOutput); };
  }, [secretKey]);

  const verifyPin = () => {
      if(enteredPin.length !== 6) return showAlert("Invalid Input", "PIN must be exactly 6 digits.", "warning");
      setVerifying(true); setSecretKey(enteredPin); 
      socket.emit("verify-pin", { userId: currentUser._id, pin: enteredPin });

      setTimeout(() => {
        setVerifying((prev) => {
            if (prev) {
                showAlert("Network Timeout", "No response from PC. Ensure your devspace-agent is running.", "warning");
                setSecretKey(''); return false;
            }
            return prev;
        });
      }, 5000);
  };

  const handleSafeModeToggle = (newValue: boolean) => {
    if (!newValue) { setSafeModePin(''); setSafeModeModalVisible(true); } 
    else { setIsSafeMode(true); }
  };

  const verifySafeModePin = () => {
    if(safeModePin.length !== 6) return showAlert("Invalid Input", "Safe Mode PIN must be exactly 6 digits.", "warning");
    socket.emit("verify-safe-mode", { userId: currentUser._id, pin: safeModePin });
  };

  const handleRefresh = () => { if (currentUser && socket) { setIsOnline(false); socket.emit("check-agent-status", currentUser._id); } };
  
  const handleDisconnect = () => {
    showAlert("Disconnect Session?", "Are you sure you want to close the connection to your PC agent?", "warning", [
      { text: "Cancel", isCancel: true },
      { text: "Disconnect", isDestructive: true, onPress: () => {
          socket.emit("disconnect-agent-request", currentUser._id);
          setIsOnline(false); setIsAuthenticated(false); setSecretKey(''); setFileTree([]); setEnteredPin(''); setIsSafeMode(true);
      }}
    ]);
  };

  const openFolder = (path: string) => { setLoadingFiles(true); setCurrentPath(path); socket.emit("request-file-tree", { userId: currentUser._id, path }); };
  const openFile = (path: string) => { setLoadingFiles(true); socket.emit("request-file-content", { userId: currentUser._id, filePath: path }); };
  
  const closeEditor = () => { setSelectedFile(null); setFileContent(''); setHistory([]); setHistoryIndex(-1); };

  const saveFile = () => {
    if (!selectedFile) return;
    if (isSafeMode) return showAlert("Safe Mode Active", "Cannot save files in Safe Mode. Disable it first using the Safe Mode PIN.", "warning");
    setIsSaving(true);
    socket.emit("save-file-content", { userId: currentUser._id, filePath: selectedFile.path, content: fileContent });
  };

  const handleContentChange = (text: string) => {
    setFileContent(text);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
        const newHistory = history.slice(0, historyIndex + 1);
        newHistory.push(text); setHistory(newHistory); setHistoryIndex(newHistory.length - 1);
    }, 500); 
  };

  const handleUndo = () => { if (historyIndex > 0) { const newIdx = historyIndex - 1; setHistoryIndex(newIdx); setFileContent(history[newIdx]); } };
  const handleRedo = () => { if (historyIndex < history.length - 1) { const newIdx = historyIndex + 1; setHistoryIndex(newIdx); setFileContent(history[newIdx]); } };
  const goBackFolder = () => { const newPath = currentPath.split('/').slice(0, -1).join('/'); openFolder(newPath); };

  const runCommand = () => {
    if(!terminalInput.trim()) return;
    const encryptedCommand = encrypt(terminalInput, secretKey);
    socket.emit("send-terminal-command", { userId: currentUser._id, command: encryptedCommand, terminalId: activeTermId, safeMode: isSafeMode });
    setTerminalInput('');
  };

  const sendCtrlC = () => { socket.emit("send-ctrl-c", { userId: currentUser._id, terminalId: activeTermId }); };
  
  const addNewTerminal = () => {
    const uniqueId = `term-${Date.now()}`;
    const maxBashNum = terminals.reduce((max, t) => {
        const parts = t.name.split('-');
        const numStr: string = parts.length > 1 ? String(parts[1] || "0") : "0";
        const num = parseInt(numStr, 10);
        return (!isNaN(num) && num > max) ? num : max;
    }, 0);
    const newName = `bash-${maxBashNum + 1}`;
    setTerminals([...terminals, { id: uniqueId, name: newName, output: '🔒 AES-256 Encrypted Session\n' }]);
    setActiveTermId(uniqueId);
  };

  const closeTerminal = (idToClose: string) => {
    if (terminals.length <= 1) { showAlert("Action Blocked", "You must have at least one terminal open.", "info"); return; }
    const filtered = terminals.filter(t => t.id !== idToClose);
    setTerminals(filtered);
    if (activeTermId === idToClose && filtered.length > 0) { setActiveTermId(filtered.id); }
  };

  const activeTerminalData = terminals.find(t => t.id === activeTermId);
  const codeLines = fileContent.split('\n');

  // 👉 Custom UI Component for Copyable Snippets
  const renderSnippet = (title: string, displayCode: string, actualCode: string, infoText: string, isScrollable = false) => (
    <View style={styles.snippetContainer}>
      <View style={styles.snippetHeader}>
        <Text style={styles.snippetTitle}>{title}</Text>
        <TouchableOpacity onPress={() => showAlert("Info", infoText, "info")}>
          <Ionicons name="information-circle" size={22} color="#38bdf8" />
        </TouchableOpacity>
      </View>
      <View style={styles.snippetCodeRow}>
        {isScrollable ? (
          <ScrollView style={{ maxHeight: 150 }} nestedScrollEnabled>
            <Text style={styles.snippetCode}>{displayCode}</Text>
          </ScrollView>
        ) : (
          <Text style={styles.snippetCode} numberOfLines={1}>{displayCode}</Text>
        )}
        <TouchableOpacity 
          style={styles.copyBtn} 
          onPress={() => copyToClipboard(actualCode, `${title.split(' ')[1]} copied successfully!`)}
        >
          <Ionicons name="copy" size={20} color="#fff" />
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      
      {/* 🟢 TOP HEADER AREA 🟢 */}
      {isOnline && !selectedFile && isAuthenticated && (
        <View style={styles.header}>
          <View style={{flexDirection: 'row', alignItems: 'center'}}>
            <Ionicons name="shield-checkmark" size={18} color="#10b981" style={{marginRight: 6}} />
            <Text style={styles.headerTitle}>Secured (AES-256)</Text>
          </View>
          <View style={{flexDirection: 'row', alignItems: 'center'}}>
            <Text style={{color: isSafeMode ? '#10b981' : '#ef4444', fontSize: 12, fontWeight: 'bold', marginRight: 5}}>Safe Mode</Text>
            <Switch value={isSafeMode} onValueChange={handleSafeModeToggle} trackColor={{ false: '#334155', true: '#064e3b' }} thumbColor={isSafeMode ? '#10b981' : '#ef4444'} />
          </View>
          <TouchableOpacity onPress={handleDisconnect} style={styles.disconnectBtn}><Ionicons name="power" size={20} color="#ef4444" /></TouchableOpacity>
        </View>
      )}

      {/* 🔴 1. OFFLINE & ONBOARDING UI */}
      {!isOnline && (
        <ScrollView contentContainerStyle={styles.offlineScrollContainer} showsVerticalScrollIndicator={false}>
          <View style={styles.centerContainer}>
            
            <View style={styles.offlineHeaderRow}>
               <View style={styles.iconCircleBg}>
                 <Ionicons name="laptop-outline" size={40} color="#38bdf8" />
               </View>
               <View style={{ marginLeft: 15 }}>
                 <Text style={styles.title}>Offline Setup</Text>
                 <Text style={styles.subMini}>Link your PC to DevSpace</Text>
               </View>
            </View>

            {/* Snippet 1: Install Dependencies */}
            {renderSnippet(
              "1. Install Dependencies", 
              "npm i socket.io-client crypto-js", 
              "npm i socket.io-client crypto-js", 
              "Run this command in your PC terminal to install the necessary security and communication packages for the agent."
            )}

            {/* Snippet 2: DevSpace Agent Code */}
            {renderSnippet(
              "2. Agent Code (devspace_agent.js)", 
              AGENT_CODE_TEMPLATE, 
              AGENT_CODE_TEMPLATE, 
              "Create a file named 'devspace_agent.js' on your PC and paste this entire code inside it.", 
              true
            )}

            {/* Snippet 3: Hidden User ID */}
            {renderSnippet(
              "3. Your Unique ID", 
              "************************", 
              currentUser?._id || "ID_LOADING_ERROR", 
              "This is your private database ID. Replace 'fill ur user id here' inside your devspace_agent.js file with this copied ID."
            )}

            {/* Action Buttons */}
            <View style={styles.offlineBtnRow}>
              <TouchableOpacity style={styles.helpBtn} onPress={() => setHelpModalVisible(true)}>
                <Ionicons name="help-buoy" size={20} color="#fff" style={{marginRight: 8}}/>
                <Text style={styles.helpBtnText}>How to Setup?</Text>
              </TouchableOpacity>
              
              <TouchableOpacity style={styles.checkConnBtn} onPress={handleRefresh}>
                <Ionicons name="refresh" size={20} color="#fff" style={{marginRight: 8}}/>
                <Text style={styles.checkConnText}>Check Connection</Text>
              </TouchableOpacity>
            </View>

          </View>
        </ScrollView>
      )}

      {/* 🟡 2. AUTHENTICATION UI */}
      {isOnline && !isAuthenticated && (
        <View style={styles.centerContainer}>
          <View style={[styles.iconCircleBg, { backgroundColor: 'rgba(251, 191, 36, 0.1)' }]}>
            <Ionicons name="lock-closed" size={60} color="#fbbf24" />
          </View>
          <Text style={styles.title}>Secure Session</Text>
          <Text style={styles.sub}>Enter the 6-digit PIN currently shown on your PC terminal.</Text>
          <TextInput 
              style={styles.pinInput} placeholder="******" placeholderTextColor="#64748b"
              keyboardType="number-pad" maxLength={6} 
              value={enteredPin} onChangeText={setEnteredPin}
              editable={!verifying} 
          />
          <TouchableOpacity style={[styles.btnPrimary, verifying && { opacity: 0.7 }]} onPress={verifyPin} disabled={verifying}>
              {verifying ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Authenticate</Text>}
          </TouchableOpacity>
        </View>
      )}

      {/* 🔵 3. EDITOR UI */}
      {selectedFile && (
        <View style={styles.editorContainer}>
          <View style={styles.editorHeader}>
            <TouchableOpacity onPress={closeEditor} style={styles.iconBtn}><Ionicons name="arrow-back" size={24} color="#94a3b8" /></TouchableOpacity>
            <Text style={styles.fileNameTitle} numberOfLines={1}>{selectedFile.name}</Text>
            
            <View style={styles.editorActionRow}>
               <TouchableOpacity onPress={() => setIsWordWrap(!isWordWrap)} style={styles.iconBtn}>
                   <Ionicons name={isWordWrap ? "document-text" : "code-slash"} size={22} color={isWordWrap ? "#10b981" : "#94a3b8"} />
               </TouchableOpacity>
               <TouchableOpacity onPress={handleUndo} disabled={historyIndex <= 0} style={styles.iconBtn}>
                   <Ionicons name="arrow-undo" size={22} color={historyIndex > 0 ? "#38bdf8" : "#475569"} />
               </TouchableOpacity>
               <TouchableOpacity onPress={handleRedo} disabled={historyIndex >= history.length - 1} style={[styles.iconBtn, {marginRight: 15}]}>
                   <Ionicons name="arrow-redo" size={22} color={historyIndex < history.length - 1 ? "#38bdf8" : "#475569"} />
               </TouchableOpacity>
               <TouchableOpacity onPress={saveFile} disabled={isSaving || isSafeMode} style={[styles.saveBtn, isSafeMode && {backgroundColor: '#475569'}]}>
                 {isSaving ? <ActivityIndicator size="small" color="#fff"/> : <Ionicons name="save" size={20} color={isSafeMode ? "#94a3b8" : "#fff"} />}
               </TouchableOpacity>
            </View>
          </View>

          <ScrollView style={{flex: 1}} contentContainerStyle={{flexGrow: 1}}>
            <ScrollView horizontal={!isWordWrap} style={{flex: 1}} contentContainerStyle={{ flexGrow: 1 }}>
              <View style={[styles.codeLayoutRow, { minWidth: isWordWrap ? '100%' : 2000 }]}>
                <View style={styles.lineNumberColumn}>
                  {codeLines.map((_, index) => <Text key={index} style={styles.lineNumberText}>{index + 1}</Text>)}
                </View>
                <TextInput 
                  style={styles.codeInputField} value={fileContent} onChangeText={handleContentChange} 
                  multiline autoCapitalize="none" autoCorrect={false} textAlignVertical="top" 
                  editable={!isSafeMode} selectionColor="#38bdf8" spellCheck={false}
                />
              </View>
            </ScrollView>
          </ScrollView>
        </View>
      )}

      {/* 🟢 4. MAIN WORKSPACE UI */}
      {isOnline && isAuthenticated && !selectedFile && (
        <>
          <View style={styles.tabContainer}>
            <TouchableOpacity style={[styles.tabBtn, activeTab === 'files' && styles.activeTab]} onPress={() => setActiveTab('files')}><Text style={[styles.tabText, activeTab === 'files' && styles.activeTabText]}>Explorer</Text></TouchableOpacity>
            <TouchableOpacity style={[styles.tabBtn, activeTab === 'terminal' && styles.activeTab]} onPress={() => setActiveTab('terminal')}><Text style={[styles.tabText, activeTab === 'terminal' && styles.activeTabText]}>Terminal</Text></TouchableOpacity>
          </View>

          {activeTab === 'files' && (
            <View style={{flex: 1}}>
              <View style={styles.pathBar}>
                {currentPath !== '' && <TouchableOpacity onPress={goBackFolder} style={styles.upBtn}><Ionicons name="arrow-up" size={18} color="#94a3b8" /></TouchableOpacity>}
                <Text style={styles.pathText} numberOfLines={1}>root/{currentPath}</Text>
              </View>
              {loadingFiles ? <ActivityIndicator size="large" color="#38bdf8" style={{marginTop: 50}} /> : (
                <FlatList data={fileTree} keyExtractor={(item, idx) => idx.toString()} contentContainerStyle={{padding: 15}} renderItem={({ item }) => (
                    <TouchableOpacity style={styles.fileItem} onPress={() => item.isDirectory ? openFolder(item.path) : openFile(item.path)} activeOpacity={0.7}>
                      <Ionicons name={item.isDirectory ? "folder" : "document-text"} size={24} color={item.isDirectory ? "#fbbf24" : "#94a3b8"} />
                      <Text style={styles.fileName}>{item.name}</Text>
                      <Ionicons name="chevron-forward" size={18} color="#334155" />
                    </TouchableOpacity>
                )} />
              )}
            </View>
          )}

          {activeTab === 'terminal' && (
            <View style={styles.terminalContainer}>
              <View style={styles.termTabsRow}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{flex: 1}}>
                  {terminals.map(term => (
                    <TouchableOpacity key={term.id} style={[styles.termTab, activeTermId === term.id && styles.activeTermTab]} onPress={() => setActiveTermId(term.id)}>
                      <Text style={[styles.termTabText, activeTermId === term.id && styles.activeTermTabText]}>{term.name}</Text>
                      {terminals.length > 1 && <TouchableOpacity onPress={() => closeTerminal(term.id)} style={{marginLeft: 8}}><Ionicons name="close" size={14} color={activeTermId === term.id ? "#fff" : "#94a3b8"} /></TouchableOpacity>}
                    </TouchableOpacity>
                  ))}
                </ScrollView>
                <TouchableOpacity onPress={addNewTerminal} style={styles.addTermBtn}><Ionicons name="add" size={18} color="#fff" /></TouchableOpacity>
              </View>

              <ScrollView ref={scrollViewRef} style={styles.terminalOutputBox} onContentSizeChange={() => scrollViewRef.current?.scrollToEnd({ animated: true })}>
                <Text style={styles.terminalText}>{activeTerminalData?.output || ''}</Text>
              </ScrollView>

              <View style={styles.terminalInputRow}>
                <TouchableOpacity onPress={sendCtrlC} style={styles.ctrlCBtn}><Text style={styles.ctrlCBtnText}>Ctrl+C</Text></TouchableOpacity>
                <Text style={styles.promptDollar}>$</Text>
                <TextInput style={styles.terminalInput} placeholder="Enter command..." placeholderTextColor="#64748b" value={terminalInput} onChangeText={setTerminalInput} autoCapitalize="none" onSubmitEditing={runCommand} />
                <TouchableOpacity onPress={runCommand} style={styles.cmdSendBtn}><Ionicons name="send" size={18} color="#fff"/></TouchableOpacity>
              </View>
            </View>
          )}
        </>
      )}

      {/* 📖 HELP SETUP MODAL */}
      <Modal visible={helpModalVisible} transparent={true} animationType="slide">
        <View style={styles.customAlertOverlay}>
          <View style={[styles.customAlertBox, { maxWidth: '90%', padding: 20 }]}>
            <View style={[styles.alertIconBg, { backgroundColor: 'rgba(56, 189, 248, 0.1)', padding: 10, marginBottom: 10 }]}>
              <Ionicons name="book" size={35} color="#38bdf8" />
            </View>
            <Text style={styles.customAlertTitle}>Setup Guide</Text>
            
            <ScrollView style={{ maxHeight: 400, width: '100%', marginBottom: 20 }} showsVerticalScrollIndicator={false}>
              <Text style={styles.helpStepTitle}>Step 1: Prepare Folder</Text>
              <Text style={styles.helpStepText}>Open the terminal on your PC, navigate to your desired workspace folder, and run <Text style={styles.highlightText}>npm init -y</Text>.</Text>
              
              <Text style={styles.helpStepTitle}>Step 2: Install Packages</Text>
              <Text style={styles.helpStepText}>Copy snippet #1 and run it in your terminal to install <Text style={styles.highlightText}>socket.io-client</Text> & <Text style={styles.highlightText}>crypto-js</Text>.</Text>
              
              <Text style={styles.helpStepTitle}>Step 3: Save Agent Code</Text>
              <Text style={styles.helpStepText}>Create a new file named <Text style={styles.highlightText}>devspace_agent.js</Text> and paste snippet #2 inside it.</Text>
              
              <Text style={styles.helpStepTitle}>Step 4: Attach Your ID</Text>
              <Text style={styles.helpStepText}>Copy snippet #3 (Your Hidden ID) and replace <Text style={styles.highlightText}>"fill ur user id here"</Text> inside your devspace_agent.js file.</Text>

              <Text style={styles.helpStepTitle}>Step 5: Run & Connect</Text>
              <Text style={styles.helpStepText}>Run <Text style={styles.highlightText}>node devspace_agent.js</Text>. Enter the 6-digit PIN shown on your PC into this app!</Text>
            </ScrollView>

            <TouchableOpacity style={[styles.customAlertBtn, styles.alertBtnPrimary, { width: '100%' }]} onPress={() => setHelpModalVisible(false)}>
              <Text style={styles.customAlertBtnText}>Got it!</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* 🛡️ SAFE MODE PIN MODAL */}
      <Modal visible={safeModeModalVisible} transparent={true} animationType="fade">
        <View style={styles.customAlertOverlay}>
          <View style={styles.customAlertBox}>
            <View style={[styles.alertIconBg, { backgroundColor: 'rgba(239, 68, 68, 0.1)' }]}><Ionicons name="warning" size={45} color="#ef4444" /></View>
            <Text style={styles.customAlertTitle}>Disable Safe Mode?</Text>
            <Text style={styles.customAlertMessage}>Enter the Dedicated Safe Mode PIN to confirm. This grants full access to file edits and dangerous commands.</Text>
            <TextInput style={styles.modalPinInput} placeholder="******" placeholderTextColor="#475569" keyboardType="number-pad" maxLength={6} secureTextEntry value={safeModePin} onChangeText={setSafeModePin}/>
            <View style={styles.customAlertBtnRow}>
              <TouchableOpacity style={[styles.customAlertBtn, styles.alertBtnCancel]} onPress={() => { setSafeModeModalVisible(false); setSafeModePin(''); }}><Text style={styles.customAlertBtnText}>Cancel</Text></TouchableOpacity>
              <TouchableOpacity style={[styles.customAlertBtn, styles.alertBtnDestructive]} onPress={verifySafeModePin}><Text style={styles.customAlertBtnText}>Disable</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 🌟 GENERIC CUSTOM ALERT MODAL */}
      <Modal visible={customAlert.visible} transparent={true} animationType="fade">
        <View style={styles.customAlertOverlay}>
          <View style={styles.customAlertBox}>
            <View style={[styles.alertIconBg, customAlert.type === 'error' ? { backgroundColor: 'rgba(239, 68, 68, 0.1)' } : customAlert.type === 'success' ? { backgroundColor: 'rgba(16, 185, 129, 0.1)' } : customAlert.type === 'warning' ? { backgroundColor: 'rgba(251, 191, 36, 0.1)' } : { backgroundColor: 'rgba(56, 189, 248, 0.1)' }]}>
                <Ionicons name={customAlert.type === 'error' ? "close-circle" : customAlert.type === 'success' ? "checkmark-circle" : customAlert.type === 'warning' ? "warning" : "information-circle"} size={45} color={customAlert.type === 'error' ? "#ef4444" : customAlert.type === 'success' ? "#10b981" : customAlert.type === 'warning' ? "#fbbf24" : "#38bdf8"} />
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

    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  centerContainer: { flex: 1, backgroundColor: '#0f172a', alignItems: 'center', padding: 25 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 15, paddingTop: 50, backgroundColor: '#1e293b', borderBottomWidth: 1, borderColor: '#334155' },
  headerTitle: { color: '#10b981', fontSize: 16, fontWeight: 'bold' },
  disconnectBtn: { padding: 6, backgroundColor: '#0f172a', borderRadius: 8, borderWidth: 1, borderColor: '#ef4444' },

  iconCircleBg: { padding: 15, backgroundColor: 'rgba(56, 189, 248, 0.1)', borderRadius: 100 },
  title: { color: '#f8fafc', fontSize: 24, fontWeight: 'bold' },
  sub: { color: '#94a3b8', fontSize: 15, textAlign: 'center', marginBottom: 20, lineHeight: 22 },
  subMini: { color: '#94a3b8', fontSize: 13 },
  
  btnPrimary: { backgroundColor: '#38bdf8', paddingHorizontal: 25, paddingVertical: 14, borderRadius: 12, width: '100%', alignItems: 'center', shadowColor: '#38bdf8', shadowOffset: {width: 0, height: 4}, shadowOpacity: 0.3, shadowRadius: 10, elevation: 5 },
  btnText: { color: '#0f172a', fontWeight: 'bold', fontSize: 16 },
  pinInput: { backgroundColor: '#1e293b', color: '#fff', fontSize: 28, padding: 18, borderRadius: 12, borderWidth: 1, borderColor: '#334155', width: '100%', textAlign: 'center', marginBottom: 25, letterSpacing: 12, fontWeight: 'bold' },

  tabContainer: { flexDirection: 'row', backgroundColor: '#1e293b', padding: 10, gap: 10 },
  tabBtn: { flex: 1, paddingVertical: 12, alignItems: 'center', borderRadius: 8, backgroundColor: '#0f172a' },
  activeTab: { backgroundColor: '#38bdf8' },
  tabText: { color: '#94a3b8', fontWeight: 'bold' },
  activeTabText: { color: '#0f172a' },

  pathBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1e293b', paddingHorizontal: 15, paddingVertical: 12, borderBottomWidth: 1, borderColor: '#334155' },
  upBtn: { marginRight: 15, paddingRight: 15, borderRightWidth: 1, borderColor: '#334155' },
  pathText: { color: '#cbd5e1', fontSize: 13, flex: 1, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
  fileItem: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1e293b', padding: 16, borderRadius: 12, marginBottom: 10, borderWidth: 1, borderColor: '#334155' },
  fileName: { color: '#f8fafc', fontSize: 15, marginLeft: 15, flex: 1 },

  terminalContainer: { flex: 1, backgroundColor: '#000' },
  termTabsRow: { flexDirection: 'row', backgroundColor: '#1e293b', alignItems: 'center', borderBottomWidth: 1, borderColor: '#334155' },
  termTab: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, paddingVertical: 12, borderRightWidth: 1, borderColor: '#334155', backgroundColor: '#0f172a' },
  activeTermTab: { backgroundColor: '#38bdf8' },
  termTabText: { color: '#94a3b8', fontSize: 12, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace', fontWeight: 'bold' },
  activeTermTabText: { color: '#0f172a' },
  addTermBtn: { paddingHorizontal: 15, paddingVertical: 12, backgroundColor: '#10b981', justifyContent: 'center' },

  terminalOutputBox: { flex: 1, padding: 12 },
  terminalText: { color: '#10b981', fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace', fontSize: 13, lineHeight: 22 },
  terminalInputRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1e293b', padding: 12, borderTopWidth: 1, borderColor: '#334155' },
  promptDollar: { color: '#10b981', fontSize: 16, marginRight: 10, fontWeight: 'bold', fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
  terminalInput: { flex: 1, color: '#fff', fontSize: 15, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
  cmdSendBtn: { padding: 10, backgroundColor: '#38bdf8', borderRadius: 8 },
  ctrlCBtn: { backgroundColor: '#ef4444', paddingHorizontal: 10, paddingVertical: 8, borderRadius: 6, marginRight: 10 },
  ctrlCBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 12, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },

  editorContainer: { flex: 1, backgroundColor: '#1e1e1e' },
  editorHeader: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#2d2d2d', paddingTop: 45, paddingBottom: 12, paddingHorizontal: 15, borderBottomWidth: 1, borderColor: '#404040' },
  fileNameTitle: { color: '#d4d4d4', fontSize: 15, fontWeight: 'bold', fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace', flex: 1, marginLeft: 5 },
  editorActionRow: { flexDirection: 'row', alignItems: 'center' },
  iconBtn: { padding: 6, marginRight: 5 },
  saveBtn: { backgroundColor: '#0e639c', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 6, marginLeft: 5 },
  
  codeLayoutRow: { flexDirection: 'row', flex: 1, minHeight: '100%' },
  lineNumberColumn: { width: 45, backgroundColor: '#1e1e1e', borderRightWidth: 1, borderColor: '#333', paddingTop: 15, paddingBottom: 15, alignItems: 'center' },
  lineNumberText: { color: '#858585', fontSize: 14, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace', lineHeight: 22 },
  codeInputField: { flex: 1, backgroundColor: '#1e1e1e', color: '#d4d4d4', paddingTop: 15, paddingBottom: 15, paddingHorizontal: 10, fontSize: 14, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace', lineHeight: 22 },

  // 🌟 CUSTOM ALERT UI
  customAlertOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  customAlertBox: { backgroundColor: '#1e293b', padding: 25, borderRadius: 20, width: '100%', maxWidth: 350, alignItems: 'center', borderWidth: 1, borderColor: '#334155' },
  alertIconBg: { padding: 15, borderRadius: 50, marginBottom: 15 },
  customAlertTitle: { color: '#f8fafc', fontSize: 20, fontWeight: 'bold', marginBottom: 10, textAlign: 'center' },
  customAlertMessage: { color: '#94a3b8', fontSize: 14, textAlign: 'center', marginBottom: 25, lineHeight: 22 },
  modalPinInput: { backgroundColor: '#0f172a', color: '#fff', fontSize: 24, padding: 15, borderRadius: 12, borderWidth: 1, borderColor: '#334155', width: '100%', textAlign: 'center', marginBottom: 25, letterSpacing: 12, fontWeight: 'bold' },
  customAlertBtnRow: { flexDirection: 'row', justifyContent: 'center', width: '100%', gap: 12 },
  customAlertBtn: { flex: 1, paddingVertical: 14, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  alertBtnPrimary: { backgroundColor: '#38bdf8' },
  alertBtnDestructive: { backgroundColor: '#ef4444' },
  alertBtnCancel: { backgroundColor: '#334155' },
  customAlertBtnText: { color: '#fff', fontSize: 15, fontWeight: 'bold' },

  // 📖 HELP SETUP UI
  helpStepTitle: { color: '#f8fafc', fontSize: 16, fontWeight: 'bold', marginTop: 15, marginBottom: 5 },
  helpStepText: { color: '#94a3b8', fontSize: 14, lineHeight: 22 },
  highlightText: { color: '#38bdf8', fontWeight: 'bold', backgroundColor: '#0f172a' },

  // 📄 OFFLINE SNIPPET UI
  offlineScrollContainer: { flexGrow: 1, paddingTop: 50, paddingBottom: 30 },
  offlineHeaderRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginBottom: 30, width: '100%' },
  snippetContainer: { width: '100%', backgroundColor: '#1e293b', borderRadius: 12, marginBottom: 20, borderWidth: 1, borderColor: '#334155', overflow: 'hidden' },
  snippetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 15, paddingVertical: 12, backgroundColor: '#0f172a', borderBottomWidth: 1, borderColor: '#334155' },
  snippetTitle: { color: '#f8fafc', fontSize: 14, fontWeight: 'bold' },
  snippetCodeRow: { flexDirection: 'row', alignItems: 'flex-start', padding: 15, backgroundColor: '#1e293b' },
  snippetCode: { flex: 1, color: '#10b981', fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace', fontSize: 13, lineHeight: 20 },
  copyBtn: { backgroundColor: '#2563eb', padding: 10, borderRadius: 8, marginLeft: 15, alignSelf: 'center' },
  offlineBtnRow: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginTop: 10 },
  helpBtn: { flex: 1, flexDirection: 'row', backgroundColor: '#475569', paddingVertical: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  helpBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
  checkConnBtn: { flex: 1, flexDirection: 'row', backgroundColor: '#10b981', paddingVertical: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  checkConnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
});