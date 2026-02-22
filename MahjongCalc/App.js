import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  StyleSheet, Text, View, TextInput, TouchableOpacity, ScrollView, 
  Alert, StatusBar, ActivityIndicator, Platform, PanResponder, Animated, Dimensions, Switch, Modal
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

// --- CONFIGURATION ---
const SCORING = {
  Points: [3, 4, 5, 6, 7, 8, 9, 10],
  SelfDraw: [4, 8, 12, 16, 24, 32, 48, 64],
  OutRight: [8, 16, 24, 32, 48, 64, 96, 128]
};
const DEFAULT_PLAYERS = ['NEL', 'WAI', 'CAM', 'BOS', 'LIL', 'LIS', 'AMA', 'JEN'];
const KEY_GAMES = '@mahjong_games';
const KEY_PLAYERS = '@mahjong_players';
const KEY_THEME = '@mahjong_theme';
const KEY_MULTIPLIER = '@mahjong_multiplier'; 
const ROW_HEIGHT = 60; 
const SCREEN_WIDTH = Dimensions.get('window').width;

// EXTENDED UNIQUE ASIAN FOOD EMOJIS
const ASIAN_FOOD_EMOJIS = [
  '🥟', '🍜', '🍣', '🍙', '🍱', '🥠', '🍤', '🥡', '🥢', '🍵', 
  '🧋', '🍡', '🍚', '🍘', '🍥', '🥮', '🍢', '🌶️', '🥬', '🍄', 
  '🧅', '🧄', '🥦', '🥜', '🌰'
];

// --- THEMES ---
const COLORS = {
  light: {
    bg: '#f0f2f5', 
    card: '#ffffff', 
    text: '#333333', 
    textSec: '#666666', 
    border: '#eeeeee', 
    inputBg: '#f9f9f9', 
    pill: '#e5e7eb', 
    pillText: '#374151',
    accent: '#10b981', 
    accentBg: '#d1fae5', 
    accentText: '#065f46',
    danger: '#ef4444', 
    dangerBg: '#fee2e2', 
    dragIcon: '#cccccc',
    creditBg: 'rgba(255, 255, 255, 0.9)',
    modalOverlay: 'rgba(0,0,0,0.5)',
    avatarBg: '#d1d5db'
  },
  dark: {
    bg: '#121212', 
    card: '#1e1e1e', 
    text: '#e5e5e5', 
    textSec: '#a3a3a3', 
    border: '#333333', 
    inputBg: '#2c2c2c', 
    pill: '#333333', 
    pillText: '#cccccc',
    accent: '#10b981', 
    accentBg: '#064e3b', 
    accentText: '#d1fae5', 
    danger: '#ef4444', 
    dangerBg: '#450a0a', 
    dragIcon: '#555555',
    creditBg: 'rgba(30, 30, 30, 0.9)',
    modalOverlay: 'rgba(0,0,0,0.7)',
    avatarBg: '#4b5563'
  }
};

function MahjongApp() {
  const insets = useSafeAreaInsets();
  
  const [activeTab, setActiveTab] = useState('Calc'); 
  const [players, setPlayers] = useState([]);
  const [games, setGames] = useState([]);
  const [activePlayers, setActivePlayers] = useState([]);
  
  // Multiplier States
  const [multiplier, setMultiplier] = useState(0.15);
  const [multiplierText, setMultiplierText] = useState('0.15'); 
  
  const [loading, setLoading] = useState(true);
  const [isDarkMode, setIsDarkMode] = useState(false);

  // Header Menu State
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuAnimWidth = useRef(new Animated.Value(40)).current; 

  // Form State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedPlayers, setSelectedPlayers] = useState([]);
  const [winner, setWinner] = useState(null);
  const [loser, setLoser] = useState(null);
  const [winType, setWinType] = useState(null);
  const [points, setPoints] = useState(null);
  const [newPlayerName, setNewPlayerName] = useState('');

  // Emoji Picker State
  const [emojiPickerPlayer, setEmojiPickerPlayer] = useState(null);

  // Toast State
  const [toastMessage, setToastMessage] = useState('');
  const toastOpacity = useRef(new Animated.Value(0)).current;

  // Dynamic Styles
  const theme = isDarkMode ? COLORS.dark : COLORS.light;
  const styles = useMemo(() => getStyles(theme), [isDarkMode]);

  // Gradient Colors based on theme
  const gradientColors = isDarkMode ? [theme.accent, '#000000'] : [theme.accent, '#ffffff'];

  // EXACT Math for exactly 4 pills:
  const dynamicPillWidth = (SCREEN_WIDTH - 98) / 4;

  // Sorting Logic
  const sortedPlayers = useMemo(() => {
    return [...players].sort((a, b) => a.Name.localeCompare(b.Name));
  }, [players]);

  // Get Avatar Helper
  const getPlayerEmoji = (name) => {
    const p = players.find(x => x.Name === name);
    return p?.Emoji || '🥟';
  };

  useEffect(() => { loadData(); }, []);

  // TOAST LOGIC
  const showToast = (message) => {
    setToastMessage(message);
    Animated.sequence([
      Animated.timing(toastOpacity, { toValue: 1, duration: 300, useNativeDriver: true }),
      Animated.delay(2000),
      Animated.timing(toastOpacity, { toValue: 0, duration: 300, useNativeDriver: true })
    ]).start();
  };

  // AUTO-CONFIRM LOGIC
  useEffect(() => {
    if (selectedPlayers.length === 4) {
      setActivePlayers([...selectedPlayers]);
      showToast('4 Players Confirmed!');
    } else {
      setActivePlayers([]);
      setWinner(null);
      setLoser(null);
      setWinType(null);
      setPoints(null);
    }
  }, [selectedPlayers]);

  const loadData = async () => {
    try {
      // Load Multiplier
      const mJson = await AsyncStorage.getItem(KEY_MULTIPLIER);
      if (mJson) {
          setMultiplier(parseFloat(mJson));
          setMultiplierText(mJson);
      }

      // Load Players
      const pJson = await AsyncStorage.getItem(KEY_PLAYERS);
      let loadedPlayers = [];
      let usedEmojis = new Set();

      const getNextEmoji = () => {
        const available = ASIAN_FOOD_EMOJIS.find(e => !usedEmojis.has(e));
        return available || ASIAN_FOOD_EMOJIS[Math.floor(Math.random() * ASIAN_FOOD_EMOJIS.length)]; 
      };

      if (pJson) {
        let parsed = JSON.parse(pJson);
        parsed.forEach(p => { if (p.Emoji) usedEmojis.add(p.Emoji); });
        
        loadedPlayers = parsed.map(p => {
            if (!p.Emoji) {
                p.Emoji = getNextEmoji();
                usedEmojis.add(p.Emoji);
            }
            if (p.IsDefault === undefined) {
                p.IsDefault = DEFAULT_PLAYERS.includes(p.Name);
            }
            return p;
        });
      } else {
        loadedPlayers = DEFAULT_PLAYERS.map(p => {
            const em = getNextEmoji();
            usedEmojis.add(em);
            return { Name: p, Emoji: em, IsDefault: true }; 
        });
      }

      await AsyncStorage.setItem(KEY_PLAYERS, JSON.stringify(loadedPlayers));
      setPlayers(loadedPlayers);
      
      // Load Games and Backfill GameNumber for backward compatibility
      const gJson = await AsyncStorage.getItem(KEY_GAMES);
      let loadedGames = gJson ? JSON.parse(gJson) : [];
      let gamesModified = false;
      
      loadedGames.forEach((g, index) => {
          if (!g.GameNumber) {
              // Since games are stored newest first, the oldest game is at the end of the array.
              g.GameNumber = loadedGames.length - index;
              gamesModified = true;
          }
      });
      
      if (gamesModified) {
          await AsyncStorage.setItem(KEY_GAMES, JSON.stringify(loadedGames));
      }
      setGames(loadedGames);

      const tJson = await AsyncStorage.getItem(KEY_THEME);
      if (tJson) setIsDarkMode(JSON.parse(tJson));

    } catch (e) { console.error(e); } 
    finally { setLoading(false); }
  };

  const toggleTheme = async (value) => {
    setIsDarkMode(value);
    await AsyncStorage.setItem(KEY_THEME, JSON.stringify(value));
  };

  const toggleHeaderMenu = () => {
    const targetWidth = isMenuOpen ? 40 : 170; 
    Animated.timing(menuAnimWidth, {
      toValue: targetWidth,
      duration: 300,
      useNativeDriver: false,
    }).start();
    setIsMenuOpen(!isMenuOpen);
  };

  // --- LOGIC ---
  const calculateResults = () => {
    const aliasMap = {};
    players.forEach(p => {
        if (p.Name.includes('/')) {
            const parts = p.Name.split('/');
            parts.forEach(part => { aliasMap[part] = p.Name; });
        }
    });

    let ledger = [];
    games.forEach(game => {
      const ptIndex = game.Points - 3;
      if (ptIndex < 0 || ptIndex >= SCORING.Points.length) return;
      const sdVal = SCORING.SelfDraw[ptIndex];
      const orVal = SCORING.OutRight[ptIndex];
      const mult = multiplier;

      if (game.WinType === '自摸') {
        ledger.push({ player: game.Winner, amount: sdVal * mult * 3.0 });
        ledger.push({ player: game.Loser1, amount: sdVal * mult * -1.0 });
        ledger.push({ player: game.Loser2, amount: sdVal * mult * -1.0 });
        ledger.push({ player: game.Loser3, amount: sdVal * mult * -1.0 });
      } else if (game.WinType === '包自摸') {
        ledger.push({ player: game.Winner, amount: sdVal * mult * 3.0 });
        ledger.push({ player: game.Loser1, amount: sdVal * mult * -3.0 });
      } else {
        ledger.push({ player: game.Winner, amount: orVal * mult * 1.0 });
        ledger.push({ player: game.Loser1, amount: orVal * mult * -1.0 });
      }
    });

    const totals = ledger.reduce((acc, curr) => {
      const effectiveName = aliasMap[curr.player] || curr.player;
      acc[effectiveName] = (acc[effectiveName] || 0) + curr.amount;
      return acc;
    }, {});

    return Object.keys(totals).map(key => ({ name: key, amount: totals[key] })).sort((a, b) => b.amount - a.amount);
  };

  const calculateSettlements = () => {
    const results = calculateResults();
    let debtors = results.filter(r => r.amount < -0.01).map(r => ({...r}));
    let creditors = results.filter(r => r.amount > 0.01).map(r => ({...r}));
    
    debtors.sort((a, b) => a.amount - b.amount);
    creditors.sort((a, b) => b.amount - a.amount);

    const transactions = [];
    let dIndex = 0;
    let cIndex = 0;

    while (dIndex < debtors.length && cIndex < creditors.length) {
      const debtor = debtors[dIndex];
      const creditor = creditors[cIndex];

      const debtAmount = Math.abs(debtor.amount);
      const creditAmount = creditor.amount;
      const amount = Math.min(debtAmount, creditAmount);

      transactions.push({ from: debtor.name, to: creditor.name, amount: amount });
      debtor.amount += amount;
      creditor.amount -= amount;

      if (Math.abs(debtor.amount) < 0.01) dIndex++;
      if (creditor.amount < 0.01) cIndex++;
    }
    return transactions;
  };

  const getAwards = () => {
    const bystanderCounts = {};
    games.filter(g => g.WinType === '自摸').forEach(g => {
      [g.Loser1, g.Loser2, g.Loser3].forEach(l => { if(l) bystanderCounts[l] = (bystanderCounts[l] || 0) + 1; });
    });
    
    const nemesisCounts = {};
    games.filter(g => g.WinType !== '自摸').forEach(g => {
      const pair = [g.Winner, g.Loser1].sort().join('-');
      nemesisCounts[pair] = (nemesisCounts[pair] || 0) + 1;
    });

    const winnerPoints = {}; 
    games.forEach(g => {
      if(!winnerPoints[g.Winner]) winnerPoints[g.Winner] = [];
      winnerPoints[g.Winner].push(g.Points);
    });
    const bigBoyavgs = {};
    Object.keys(winnerPoints).forEach(k => {
      const arr = winnerPoints[k];
      bigBoyavgs[k] = arr.reduce((a,b)=>a+b,0) / arr.length;
    });

    const charityCounts = {};
    games.filter(g => g.WinType !== '自摸').forEach(g => {
      charityCounts[g.Loser1] = (charityCounts[g.Loser1] || 0) + 1;
    });

    const sdCounts = {};
    games.filter(g => g.WinType === '自摸').forEach(g => {
      sdCounts[g.Winner] = (sdCounts[g.Winner] || 0) + 1;
    });
    
    // NEW: Great Wall (Least points lost as an OutRight loser)
    const greatWallPoints = {};
    games.filter(g => g.WinType === '出銃').forEach(g => {
      if(!greatWallPoints[g.Loser1]) greatWallPoints[g.Loser1] = [];
      greatWallPoints[g.Loser1].push(g.Points);
    });
    const greatWallAvgs = {};
    Object.keys(greatWallPoints).forEach(k => {
      const arr = greatWallPoints[k];
      greatWallAvgs[k] = arr.reduce((a,b)=>a+b,0) / arr.length;
    });

    const getMax = (obj) => {
      let maxVal = -1;
      Object.values(obj).forEach(v => { if(v > maxVal) maxVal = v; });
      if (maxVal === -1) return null;
      const winners = Object.keys(obj).filter(k => obj[k] === maxVal);
      return { val: maxVal, names: winners.join(', ') };
    };

    const getMin = (obj) => {
      let minVal = Infinity;
      Object.values(obj).forEach(v => { if(v < minVal) minVal = v; });
      if (minVal === Infinity) return null;
      const winners = Object.keys(obj).filter(k => obj[k] === minVal);
      return { val: minVal, names: winners.join(', ') };
    };

    return {
      bystander: getMax(bystanderCounts),
      nemesis: getMax(nemesisCounts),
      bigBoy: getMax(bigBoyavgs),
      charity: getMax(charityCounts),
      sdKing: getMax(sdCounts),
      greatWall: getMin(greatWallAvgs),
    };
  };

  // --- HANDLERS ---
  const handleAddGame = async () => {
    if (!winner || !winType || !points) { alert("Fill all fields"); return; }
    if (winner === loser) { alert("Winner/Loser match"); return; }
    
    let l1, l2, l3;
    if (winType === '自摸') {
       const others = activePlayers.filter(p => p !== winner);
       [l1, l2, l3] = others;
    } else {
       if (!loser) { alert("Select loser"); return; }
       l1 = loser; l2 = null; l3 = null;
    }
    
    // Fail-safe sequential numbering: find the highest GameNumber currently saved and +1
    const maxGameNum = games.length > 0 ? Math.max(...games.map(g => g.GameNumber || 0)) : 0;
    const nextGameNum = maxGameNum + 1;
    
    const newId = new Date().getTime(); 
    const newGame = { 
        ID: newId, 
        GameNumber: nextGameNum, 
        Winner: winner, 
        Loser1: l1, 
        Loser2: l2, 
        Loser3: l3, 
        WinType: winType, 
        Points: points 
    };
    
    const newGamesList = [newGame, ...games];
    setGames(newGamesList);
    await AsyncStorage.setItem(KEY_GAMES, JSON.stringify(newGamesList));
    setWinner(null); setLoser(null);setWinType(null);setPoints(null);
    setIsAddModalOpen(false); 
    showToast('Game added successfully!');
  };

  const handleDeleteGame = async (gameId) => {
    const newGamesList = games.filter(g => g.ID !== gameId);
    setGames(newGamesList);
    await AsyncStorage.setItem(KEY_GAMES, JSON.stringify(newGamesList));
  };

  const handleResetData = async () => {
    const doReset = async () => {
        setGames([]); 
        await AsyncStorage.setItem(KEY_GAMES, JSON.stringify([]));
    };
    if (Platform.OS === 'web') { 
        if (confirm("Reset All Data?")) doReset(); 
    } else { 
        Alert.alert("Reset All Data", "Are you sure you want to delete all game history?", [
            { text: "Cancel", style: "cancel" },
            { text: "Reset", style: "destructive", onPress: doReset }
        ]); 
    }
  };

  const handleAddPlayer = async () => {
    if (!newPlayerName.trim()) return;
    const name = newPlayerName.trim().toUpperCase();
    
    const usedEmojis = new Set(players.map(p => p.Emoji));
    const nextEmoji = ASIAN_FOOD_EMOJIS.find(e => !usedEmojis.has(e)) || ASIAN_FOOD_EMOJIS[Math.floor(Math.random() * ASIAN_FOOD_EMOJIS.length)];

    const newPlayersList = [...players, { Name: name, Emoji: nextEmoji, IsDefault: false }];
    newPlayersList.sort((a,b) => a.Name.localeCompare(b.Name));
    setPlayers(newPlayersList);
    await AsyncStorage.setItem(KEY_PLAYERS, JSON.stringify(newPlayersList));
    setNewPlayerName('');
  };

  const handleToggleDefault = async (playerName) => {
    const newPlayersList = players.map(p => {
        if (p.Name === playerName) {
            return { ...p, IsDefault: !p.IsDefault };
        }
        return p;
    });
    setPlayers(newPlayersList);
    await AsyncStorage.setItem(KEY_PLAYERS, JSON.stringify(newPlayersList));
  };

  const handleResetPlayers = async () => {
    const executeReset = async () => {
        const defaultPlayers = players.filter(p => p.IsDefault);
        setPlayers(defaultPlayers);
        await AsyncStorage.setItem(KEY_PLAYERS, JSON.stringify(defaultPlayers));
        showToast('Unstarred players removed!');
    };

    if (Platform.OS === 'web') {
        if (confirm("Remove all unstarred players from the roster?")) executeReset();
    } else {
        Alert.alert("Clean Up Roster", "Remove all unstarred players?", [
            { text: "Cancel", style: "cancel" },
            { text: "Clean Up", style: "destructive", onPress: executeReset }
        ]);
    }
  };

  const handleMergePlayers = async (p1, p2) => {
    const confirmMsg = `Group ${p1.Name} and ${p2.Name}?`;
    const executeMerge = async () => {
        const combinedName = `${p1.Name}/${p2.Name}`;
        const remainingPlayers = players.filter(p => p.Name !== p1.Name && p.Name !== p2.Name);
        
        const isCombinedDefault = p1.IsDefault || p2.IsDefault;

        const newPlayersList = [{ Name: combinedName, Emoji: p1.Emoji, IsDefault: isCombinedDefault }, ...remainingPlayers].sort((a,b) => a.Name.localeCompare(b.Name));
        setPlayers(newPlayersList);
        await AsyncStorage.setItem(KEY_PLAYERS, JSON.stringify(newPlayersList));
    };
    if (Platform.OS === 'web') {
        if(confirm(confirmMsg)) executeMerge();
    } else {
        Alert.alert("Merge Players", confirmMsg, [{ text: "Cancel", style: "cancel" }, { text: "Group", onPress: executeMerge }]);
    }
  };

  const handleSplitPlayers = async () => {
    const executeSplit = async () => {
      let splitList = [];
      const usedEmojis = new Set();

      players.forEach(p => {
          if (!p.Name.includes('/')) {
              splitList.push(p);
              if (p.Emoji) usedEmojis.add(p.Emoji);
          }
      });

      players.forEach(p => {
          if (p.Name.includes('/')) {
              const parts = p.Name.split('/');
              parts.forEach((part, index) => {
                  let em = (index === 0 && !usedEmojis.has(p.Emoji)) ? p.Emoji : null;
                  if (!em) {
                      em = ASIAN_FOOD_EMOJIS.find(e => !usedEmojis.has(e)) || ASIAN_FOOD_EMOJIS[Math.floor(Math.random() * ASIAN_FOOD_EMOJIS.length)];
                  }
                  usedEmojis.add(em);
                  splitList.push({ Name: part, Emoji: em, IsDefault: p.IsDefault }); 
              });
          }
      });

      splitList.sort((a,b) => a.Name.localeCompare(b.Name));
      setPlayers(splitList);
      await AsyncStorage.setItem(KEY_PLAYERS, JSON.stringify(splitList));
      showToast('All groups split!');
    };

    if (Platform.OS === 'web') {
        if (confirm("Ungroup all players?")) executeSplit();
    } else {
        Alert.alert("Split Groups", "Are you sure you want to ungroup all grouped players?", [
            { text: "Cancel", style: "cancel" },
            { text: "Split", onPress: executeSplit }
        ]);
    }
  };

  const handleUpdateEmoji = async (newEmoji) => {
    if (!emojiPickerPlayer) return;
    
    const newPlayersList = players.map(p => {
        if (p.Name === emojiPickerPlayer) {
            return { ...p, Emoji: newEmoji };
        }
        return p;
    });
    
    setPlayers(newPlayersList);
    await AsyncStorage.setItem(KEY_PLAYERS, JSON.stringify(newPlayersList));
    setEmojiPickerPlayer(null);
    showToast(`Avatar updated for ${emojiPickerPlayer}`);
  };

  // --- SUB-COMPONENTS ---
  const DraggablePlayerRow = ({ player, index, allPlayers, onMerge, onToggleDefault, onOpenEmojiPicker }) => {
    const pan = useRef(new Animated.ValueXY()).current;
    const [isDragging, setIsDragging] = useState(false);
    
    const CELL_WIDTH_EXACT = dynamicPillWidth + 8; 
    const CELL_HEIGHT = 100; 

    const panResponder = useRef(
      PanResponder.create({
        onStartShouldSetPanResponder: () => false, 
        onMoveShouldSetPanResponder: (_, gestureState) => {
          return Math.abs(gestureState.dy) > 5 || Math.abs(gestureState.dx) > 5;
        },
        onPanResponderGrant: () => { 
            pan.setOffset({ x: 0, y: 0 }); 
            pan.setValue({ x: 0, y: 0 }); 
            setIsDragging(true);
        },
        onPanResponderMove: Animated.event(
            [null, { dx: pan.x, dy: pan.y }], 
            { useNativeDriver: false }
        ),
        onPanResponderRelease: (e, gestureState) => {
          pan.flattenOffset();
          setIsDragging(false);
          
          const movedRows = Math.round(gestureState.dy / CELL_HEIGHT);
          const movedCols = Math.round(gestureState.dx / CELL_WIDTH_EXACT); 
          
          const targetIndex = index + (movedRows * 4) + movedCols;
          
          if ((movedRows !== 0 || movedCols !== 0) && targetIndex >= 0 && targetIndex < allPlayers.length) {
             const targetPlayer = allPlayers[targetIndex];
             if(targetPlayer.Name !== player.Name) onMerge(player, targetPlayer);
          }
          
          Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start();
        }
      })
    ).current;

    return (
      <Animated.View 
        {...panResponder.panHandlers} 
        style={[
            { 
                transform: [
                    ...pan.getTranslateTransform(),
                    { scale: isDragging ? 1.05 : 1 } 
                ], 
                zIndex: isDragging ? 100 : 1, 
                width: dynamicPillWidth,
                marginHorizontal: 4,
                marginBottom: 8
            }
        ]}
      >
        <View style={[styles.pill, { width: '100%', margin: 0, shadowColor: isDragging ? '#000' : 'transparent', shadowOpacity: 0.2, shadowRadius: 5, elevation: isDragging ? 5 : 0 }]}>
            <TouchableOpacity 
              style={styles.avatarContainer} 
              onPress={() => onOpenEmojiPicker(player.Name)}
              activeOpacity={0.7}
            >
              <Text style={styles.avatarText}>
                {player.Emoji || getPlayerEmoji(player.Name)}
              </Text>
            </TouchableOpacity>
            <Text style={styles.pillText} numberOfLines={1} ellipsizeMode="tail">
              {player.Name}
            </Text>

            <TouchableOpacity 
              onPress={() => onToggleDefault(player.Name)}
              style={{ marginTop: 6 }}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <MaterialIcons 
                name={player.IsDefault ? "star" : "star-border"} 
                size={22} 
                color={player.IsDefault ? "#fbbf24" : theme.border} 
              />
            </TouchableOpacity>
        </View>
      </Animated.View>
    );
  };

  const SwipeableGameRow = ({ game, isLast, onDelete }) => {
    const pan = useRef(new Animated.ValueXY()).current;

    const panResponder = useRef(
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) => {
          return Math.abs(gestureState.dx) > 15 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy);
        },
        onPanResponderMove: (_, gestureState) => {
          if (gestureState.dx < 0) {
            pan.setValue({ x: gestureState.dx, y: 0 });
          }
        },
        onPanResponderRelease: (_, gestureState) => {
          if (gestureState.dx < -80) {
            Animated.spring(pan, { toValue: { x: -80, y: 0 }, useNativeDriver: false }).start();
          } else {
            Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start();
          }
        }
      })
    ).current;

    const executeDelete = () => {
      Animated.timing(pan, { toValue: { x: -SCREEN_WIDTH, y: 0 }, duration: 200, useNativeDriver: false }).start(() => {
        onDelete(game.ID);
      });
    };

    const losers = [game.Loser1, game.Loser2, game.Loser3].filter(Boolean).join(', ');

    return (
      <View style={{ position: 'relative', height: 70, marginBottom: 0 }}>
        <View style={styles.timelineDeleteBg}>
          <TouchableOpacity onPress={executeDelete} style={styles.timelineDeleteBtn}>
            <MaterialIcons name="delete" size={28} color="#fff" />
          </TouchableOpacity>
        </View>

        <Animated.View 
          {...panResponder.panHandlers} 
          style={[styles.timelineRow, { transform: [{ translateX: pan.x }], backgroundColor: theme.card }]}
        >
            <View style={styles.timelineLeft}>
                {!isLast && <View style={styles.timelineLine} />}
                {/* Replaced dot with the new Bubble */}
                <View style={styles.timelineBubble}>
                    <Text style={styles.timelineBubbleText}>{game.GameNumber || '-'}</Text>
                </View>
            </View>
            
            <View style={styles.timelineContent}>
                <Text style={styles.timelineWinner}>{game.Winner}</Text>
                <Text style={styles.timelineMeta}>
                    {game.WinType} • via {losers}
                </Text>
            </View>

            <View style={styles.timelineRight}>
                <Text style={styles.timelinePoints}>+{game.Points}</Text>
            </View>
        </Animated.View>
      </View>
    );
  };

  const TabButton = ({ title, id, iconName }) => {
    const isActive = activeTab === id;
    return (
      <TouchableOpacity style={[styles.tabBtn, isActive && styles.tabBtnActive]} onPress={() => setActiveTab(id)}>
        <MaterialIcons name={iconName} size={28} color={isActive ? theme.accent : theme.textSec} />
        <Text style={[styles.tabText, isActive && styles.tabTextActive]}>{title}</Text>
      </TouchableOpacity>
    );
  };

  const Pill = ({ label, selected, onPress, style, showAvatar, avatarText }) => (
    <TouchableOpacity 
      style={[
        styles.pill, 
        selected && styles.pillSelected, 
        style
      ]} 
      onPress={onPress}
    >
      {showAvatar && (
        <View style={[styles.avatarContainer, selected && styles.avatarContainerSelected]}>
          <Text style={styles.avatarText}>
            {avatarText || '🥟'}
          </Text>
        </View>
      )}
      <Text 
        style={[styles.pillText, selected && styles.pillTextSelected]} 
        numberOfLines={1} 
        ellipsizeMode="tail"
      >
        {label}
      </Text>
    </TouchableOpacity>
  );

  const CreditOverlay = () => (
      <View style={[styles.creditContainer, { bottom: 65 + Math.max(insets.bottom, 0) }]}>
          <Text style={styles.creditText}>Nelvin Tam ©</Text>
      </View>
  );

  if (loading) return (
      <View style={{flex:1, backgroundColor: isDarkMode ? '#121212' : '#ffffff', justifyContent: 'center'}}>
          <ActivityIndicator size="large" color="#10b981" />
      </View>
  );

  return (
    <LinearGradient 
        colors={gradientColors} 
        style={[styles.container, { paddingTop: insets.top }]}
    >
      <StatusBar barStyle={isDarkMode ? "light-content" : "dark-content"} />
      
      {/* HEADER */}
      <View style={styles.header}>
         <Text style={styles.mainHeaderTitle}>Mahjong Calc</Text>
         <Animated.View style={[styles.expandableHeader, { width: menuAnimWidth }]}>
            <TouchableOpacity onPress={toggleHeaderMenu} style={styles.headerButton}>
                <Text style={styles.headerButtonText}>{isMenuOpen ? '>' : '<'}</Text>
            </TouchableOpacity>
            <View style={styles.headerIcons}>
                <TouchableOpacity onPress={() => toggleTheme(!isDarkMode)} style={styles.iconBtn}>
                    <MaterialIcons name={isDarkMode ? "light-mode" : "dark-mode"} size={22} color={theme.text} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => { setActiveTab('Menu'); toggleHeaderMenu(); }} style={styles.iconBtn}>
                    <MaterialIcons name="settings" size={22} color={theme.text} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => { setActiveTab('User'); toggleHeaderMenu(); }} style={styles.iconBtn}>
                    <MaterialIcons name="person-add" size={22} color={theme.text} />
                </TouchableOpacity>
            </View>
         </Animated.View>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={{ paddingBottom: 150 + insets.bottom }}>
        {activeTab === 'Calc' && (
          <View>
            <View style={styles.sectionBlock}>
                <Text style={styles.sectionTitle}>Active Players</Text>
                
                {/* DISPLAY: 4 Active Slots */}
                <View style={styles.activeSlotsContainer}>
                    {[0, 1, 2, 3].map(i => {
                        const playerName = selectedPlayers[i];
                        if (playerName) {
                            return (
                                <Pill 
                                    key={`slot-${i}`} 
                                    label={playerName} 
                                    selected={true}
                                    showAvatar={true}
                                    avatarText={getPlayerEmoji(playerName)}
                                    style={{ width: '22%' }} 
                                    onPress={() => {
                                        setSelectedPlayers(selectedPlayers.filter(x => x !== playerName));
                                    }}
                                />
                            );
                        } else {
                            return (
                                <View key={`slot-${i}`} style={[styles.emptySlot, { borderColor: theme.textSec }]}>
                                    <Text style={{ color: theme.textSec }}>?</Text>
                                </View>
                            );
                        }
                    })}
                </View>

                {/* PICKER: Horizontal Scroll for Unselected Roster */}
                {selectedPlayers.length < 4 && (
                    <View>
                        <Text style={styles.label}>Select from Roster:</Text>
                        <ScrollView 
                            horizontal={true} 
                            showsHorizontalScrollIndicator={true} 
                            style={styles.hScroll}
                            contentContainerStyle={styles.hScrollContent}
                            snapToInterval={dynamicPillWidth + 8} 
                            decelerationRate="fast"
                        >
                            {sortedPlayers
                                .filter(p => !selectedPlayers.includes(p.Name))
                                .map(p => (
                                <Pill 
                                    key={p.Name} 
                                    label={p.Name} 
                                    selected={false} 
                                    showAvatar={true}
                                    avatarText={p.Emoji}
                                    style={{ width: dynamicPillWidth, marginHorizontal: 4 }} 
                                    onPress={() => {
                                        if (selectedPlayers.length < 4) {
                                            setSelectedPlayers([...selectedPlayers, p.Name]);
                                        }
                                    }}
                                />
                            ))}
                        </ScrollView>
                    </View>
                )}
            </View>
            
            <View style={styles.sectionBlock}>
                <Text style={styles.sectionTitle}>Current Scores</Text>
                {(() => {
                    const results = calculateResults();
                    if (results.length === 0) {
                        return <Text style={styles.infoText}>No games recorded yet.</Text>;
                    }

                    // Find the absolute maximum score to calculate bar widths relative to it
                    const maxAmount = Math.max(...results.map(r => Math.abs(r.amount)), 1);

                    return (
                        <View style={{ marginTop: 10 }}>
                            {results.map(r => {
                                const isPositive = r.amount > 0.001;
                                const isNegative = r.amount < -0.001;
                                const barWidth = `${(Math.abs(r.amount) / maxAmount) * 100}%`;
                                const color = isPositive ? theme.accent : (isNegative ? theme.danger : theme.textSec);
                                const sign = isPositive ? '+' : (isNegative ? '-' : '');
                                
                                return (
                                    <View key={r.name} style={styles.chartRow}>
                                        {/* Player Name & Avatar */}
                                        <View style={styles.chartPlayerInfo}>
                                            <Text style={styles.chartAvatar}>{getPlayerEmoji(r.name)}</Text>
                                            <Text style={styles.chartName} numberOfLines={1}>{r.name}</Text>
                                        </View>
                                        
                                        {/* The Diverging Bar Chart Area */}
                                        <View style={styles.chartArea}>
                                            <View style={styles.chartHalfLeft}>
                                                {isNegative && <View style={[styles.barNegative, { width: barWidth }]} />}
                                            </View>
                                            <View style={styles.chartCenterLine} />
                                            <View style={styles.chartHalfRight}>
                                                {isPositive && <View style={[styles.barPositive, { width: barWidth }]} />}
                                            </View>
                                        </View>

                                        {/* Numerical Score */}
                                        <View style={styles.chartScore}>
                                            <Text style={[styles.chartScoreText, { color }]}>
                                                {sign}${Math.abs(r.amount).toFixed(2)}
                                            </Text>
                                        </View>
                                    </View>
                                );
                            })}
                        </View>
                    );
                })()}
            </View>

            {/* TRANSACTION TIMELINE HISTORY */}
            <View style={styles.sectionBlock}>
                <View style={styles.rowSpaced}>
                   <Text style={styles.sectionTitle}>History</Text>
                   <Text style={{fontSize: 12, color: theme.textSec, paddingBottom: 10}}>Swipe left to delete</Text>
                </View>
                <View style={{ marginTop: 0 }}>
                    {games.map((g, index) => (
                        <SwipeableGameRow 
                            key={g.ID} 
                            game={g} 
                            isLast={index === games.length - 1} 
                            onDelete={handleDeleteGame} 
                        />
                    ))}
                    {games.length === 0 && <Text style={styles.infoText}>No games recorded</Text>}
                </View>
            </View>
          </View>
        )}

        {activeTab === 'User' && (
          <View>
             <View style={styles.sectionBlock}>
                <Text style={styles.sectionTitle}>Manage Players</Text>
                <View style={styles.row}>
                <TextInput style={styles.input} placeholder="Name" placeholderTextColor={theme.textSec} value={newPlayerName} onChangeText={setNewPlayerName}/>
                <TouchableOpacity style={styles.actionBtn} onPress={handleAddPlayer}><Text style={[styles.actionBtnText, { fontSize: 14 }]}>Add</Text></TouchableOpacity>
                </View>
                
                {/* MANAGMENT ROW */}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 15 }}>
                    <TouchableOpacity style={[styles.actionBtn, { flex: 1, marginRight: 5, marginVertical: 0, backgroundColor: theme.pill }]} onPress={handleSplitPlayers}>
                        <Text style={[styles.actionBtnText, { color: theme.text, fontSize: 14 }]}>Split Groups</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.dangerBtn, { flex: 1, marginLeft: 5, marginVertical: 0 }]} onPress={handleResetPlayers}>
                        <Text style={[styles.dangerBtnText, { fontSize: 14 }]}>Reset Defaults</Text>
                    </TouchableOpacity>
                </View>
             </View>
             
             <View style={styles.sectionBlock}>
                <View style={styles.rowSpaced}>
                    <Text style={styles.sectionTitle}>Roster</Text>
                    <Text style={{fontSize:12, color:theme.textSec}}>Tap Avatar to Edit • Drag to Group</Text>
                </View>
                
                {/* 4-COLUMN DRAGGABLE GRID */}
                <View style={{ marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', width: '100%' }}>
                    {sortedPlayers.map((p, index) => (
                        <DraggablePlayerRow 
                            key={p.Name} 
                            player={p} 
                            index={index} 
                            allPlayers={sortedPlayers} 
                            onMerge={handleMergePlayers} 
                            onToggleDefault={handleToggleDefault}
                            onOpenEmojiPicker={setEmojiPickerPlayer}
                        />
                    ))}
                </View>
             </View>
          </View>
        )}

        {activeTab === 'Menu' && (
           <View>
             <View style={styles.sectionBlock}>
                <Text style={styles.sectionTitle}>Settings</Text>
                <Text style={styles.label}>Multiplier Amount</Text>
                <TextInput
                    style={[
                        styles.input, 
                        { 
                            paddingVertical: 12,
                            textAlign: 'center',
                            fontSize: 16,
                            marginRight: 0,
                            backgroundColor: theme.inputBg,
                            borderColor: theme.border,
                            color: theme.text
                        }
                    ]}
                    keyboardType="decimal-pad"
                    placeholder="Enter amount (e.g. 0.20)"
                    placeholderTextColor={theme.textSec}
                    value={multiplierText}
                    onChangeText={(text) => {
                        let formatted = text.replace(/[^0-9.]/g, '');
                        const parts = formatted.split('.');
                        if (parts.length > 2) {
                            formatted = parts[0] + '.' + parts.slice(1).join('');
                        }
                        if (parts.length > 1 && parts[1].length > 2) {
                            formatted = `${parts[0]}.${parts[1].slice(0, 2)}`;
                        }
                        
                        setMultiplierText(formatted);
                        const val = parseFloat(formatted);
                        
                        if (!isNaN(val)) {
                            setMultiplier(val);
                            AsyncStorage.setItem(KEY_MULTIPLIER, val.toString());
                        } else if (formatted === '') {
                            setMultiplier(0); 
                            AsyncStorage.setItem(KEY_MULTIPLIER, '0');
                        }
                    }}
                />
             </View>
             
             <View style={styles.sectionBlock}>
                <Text style={styles.sectionTitle}>Scoring Table</Text>
                <View style={styles.tableRowHeader}>
                    <Text style={styles.th}>Pts</Text><Text style={styles.th}>SelfDraw</Text><Text style={styles.th}>OutRight</Text>
                </View>
                {SCORING.Points.map((pt, i) => {
                    const sdVal = SCORING.SelfDraw[i];
                    const orVal = SCORING.OutRight[i];
                    return (
                        <View key={pt} style={styles.tableRow}>
                            <Text style={styles.td}>{pt}</Text>
                            <Text style={styles.td}>{sdVal} (${(sdVal * multiplier).toFixed(2)})</Text>
                            <Text style={styles.td}>{orVal} (${(orVal * multiplier).toFixed(2)})</Text>
                        </View>
                    );
                })}
             </View>

             <View style={styles.sectionBlock}>
                <TouchableOpacity style={[styles.dangerBtn, {marginVertical:0}]} onPress={handleResetData}>
                    <Text style={[styles.dangerBtnText, { fontSize: 14 }]}>RESET ALL DATA</Text>
                </TouchableOpacity>
             </View>
           </View>
        )}

        {activeTab === 'Award' && (
          <View>
            <View style={styles.sectionBlock}>
                <Text style={styles.sectionTitle}>Awards</Text>
                {(() => {
                const awards = getAwards();
                const AwardCard = ({ title, iconName, data, decimals=0 }) => (
                    <View style={styles.awardCard}>
                        <View style={styles.awardIconContainer}>
                            <MaterialIcons name={iconName} size={32} color={theme.accent} />
                        </View>
                        <View style={styles.awardTitleWrapper}>
                            <Text style={styles.awardTitle}>{title}</Text>
                        </View>
                        {data ? (
                            <View style={{ alignItems: 'center' }}>
                                <Text style={styles.awardVal}>Score: {data.val.toFixed(decimals)}</Text>
                                <Text style={styles.awardNames}>{data.names}</Text>
                            </View>
                        ) : (
                            <Text style={styles.infoText}>No contenders yet</Text>
                        )}
                    </View>
                );
                return (
                    <View style={styles.awardGrid}>
                    <AwardCard title="Innocent Bystander" iconName="directions-walk" data={awards.bystander} />
                    <AwardCard title="Arch Nemesis" iconName="sports-kabaddi" data={awards.nemesis} />
                    <AwardCard title="Go Big or Go Home" iconName="trending-up" data={awards.bigBoy} decimals={2} />
                    <AwardCard title="Charity Champion" iconName="volunteer-activism" data={awards.charity} />
                    <AwardCard title="Self Draw King" iconName="emoji-events" data={awards.sdKing} />
                    <AwardCard title="Great Wall" iconName="security" data={awards.greatWall} decimals={2} />
                    </View>
                );
                })()}
            </View>
          </View>
        )}

        {activeTab === 'Pay' && (
          <View>
            <View style={styles.sectionBlock}>
                <Text style={styles.sectionTitle}>Settlements</Text>
                {(() => {
                const txs = calculateSettlements();
                if (txs.length === 0) return <Text style={styles.infoText}>No debts to settle.</Text>;
                
                return txs.map((tx, idx) => (
                    <View key={idx} style={styles.settlementRow}>
                        <View style={styles.settlementPlayers}>
                            <View style={[styles.settlementTile, { backgroundColor: theme.dangerBg }]}>
                                <Text style={styles.settlementAvatar}>{getPlayerEmoji(tx.from)}</Text>
                                <Text style={[styles.settlementName, { color: theme.danger }]} numberOfLines={1}>{tx.from}</Text>
                            </View>

                            <View style={styles.settlementArrow}>
                                <MaterialIcons name="arrow-forward" size={20} color={theme.textSec} />
                            </View>

                            <View style={[styles.settlementTile, { backgroundColor: theme.accentBg }]}>
                                <Text style={styles.settlementAvatar}>{getPlayerEmoji(tx.to)}</Text>
                                <Text style={[styles.settlementName, { color: theme.accent }]} numberOfLines={1}>{tx.to}</Text>
                            </View>
                        </View>

                        <View style={styles.settlementAmountContainer}>
                            <Text style={styles.settlementAmount}>${tx.amount.toFixed(2)}</Text>
                        </View>
                    </View>
                ));
                })()}
            </View>
          </View>
        )}
      </ScrollView>

      {/* FLOATING ACTION BUTTON (NEW GAME) */}
      {activeTab === 'Calc' && (
          <TouchableOpacity 
            style={[styles.fab, { bottom: 85 + Math.max(insets.bottom, 0) }]} 
            onPress={() => setIsAddModalOpen(true)}
          >
            <Text style={styles.fabText}>+ New Game</Text>
          </TouchableOpacity>
      )}

      {/* ADD GAME RESULT MODAL */}
      <Modal visible={isAddModalOpen} animationType="slide" transparent={true}>
        <View style={styles.modalOverlay}>
            <View style={[styles.modalContent, { paddingBottom: Math.max(insets.bottom, 20) }]}>
                <View style={styles.modalHeader}>
                    <Text style={styles.sectionTitle}>Add Game Result</Text>
                    <TouchableOpacity onPress={() => setIsAddModalOpen(false)}>
                        <MaterialIcons name="close" size={28} color={theme.text} />
                    </TouchableOpacity>
                </View>
                
                {activePlayers.length === 4 ? (
                    <ScrollView showsVerticalScrollIndicator={false}>
                        <Text style={styles.label}>Winner</Text>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                            {[...activePlayers].sort().map(p => (
                                <Pill 
                                    key={p} 
                                    label={p} 
                                    selected={winner===p} 
                                    showAvatar={true} 
                                    avatarText={getPlayerEmoji(p)} 
                                    style={{ flex: 1, marginHorizontal: 4 }} 
                                    onPress={()=>setWinner(p)} 
                                />
                            ))}
                        </View>
                        
                        <Text style={styles.label}>Loser</Text>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                            {[...activePlayers].sort().map(p => (
                                <Pill 
                                    key={p} 
                                    label={p} 
                                    selected={loser===p} 
                                    showAvatar={true} 
                                    avatarText={getPlayerEmoji(p)} 
                                    style={{ flex: 1, marginHorizontal: 4 }} 
                                    onPress={()=>setLoser(p)} 
                                />
                            ))}
                        </View>
                        
                        <Text style={styles.label}>Type</Text>
                        <View style={styles.row}>
                            {['出銃','包自摸','自摸'].map(t => <Pill key={t} label={t} selected={winType===t} style={{flex: 1}} onPress={()=>setWinType(t)} />)}
                        </View>
                        
                        <Text style={styles.label}>Points</Text>
                        <View style={styles.pillContainer}>
                        {[3,4,5,6,7,8,9,10].map(pt => (
                            <Pill key={pt} label={pt} selected={points===pt} 
                                style={{width: '22%'}} 
                                onPress={()=>setPoints(pt)} />
                        ))}
                        </View>

                        <TouchableOpacity style={[styles.actionBtn, { marginTop: 20 }]} onPress={handleAddGame}>
                            <Text style={styles.actionBtnText}>Add Game</Text>
                        </TouchableOpacity>
                    </ScrollView>
                ) : (
                    <View style={{ paddingVertical: 20 }}>
                        <Text style={[styles.infoText, { fontSize: 16 }]}>Please select 4 active players from the Calc tab first!</Text>
                    </View>
                )}
            </View>
        </View>
      </Modal>

      {/* EMOJI PICKER MODAL */}
      <Modal visible={!!emojiPickerPlayer} animationType="fade" transparent={true}>
        <TouchableOpacity 
            style={styles.modalOverlay} 
            activeOpacity={1} 
            onPress={() => setEmojiPickerPlayer(null)}
        >
            <View style={styles.emojiPickerCard} onStartShouldSetResponder={() => true}>
                <Text style={[styles.sectionTitle, {textAlign: 'center'}]}>
                    Choose Avatar for {emojiPickerPlayer}
                </Text>
                <ScrollView bounces={false} contentContainerStyle={{ paddingVertical: 10 }}>
                    <View style={styles.emojiGrid}>
                        {ASIAN_FOOD_EMOJIS.filter(e => {
                            // Check if any OTHER player is currently using this emoji
                            const isUsedByOther = players.some(p => p.Name !== emojiPickerPlayer && p.Emoji === e);
                            return !isUsedByOther;
                        }).map(e => (
                            <TouchableOpacity 
                                key={e} 
                                style={[
                                    styles.emojiOption,
                                    getPlayerEmoji(emojiPickerPlayer) === e && { backgroundColor: theme.accentBg, borderWidth: 1, borderColor: theme.accent }
                                ]} 
                                onPress={() => handleUpdateEmoji(e)}
                            >
                                <Text style={styles.emojiOptionText}>{e}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </ScrollView>
            </View>
        </TouchableOpacity>
      </Modal>

      {/* CUSTOM ANIMATED TOAST */}
      <Animated.View style={[styles.toastContainer, { bottom: 140 + Math.max(insets.bottom, 0), opacity: toastOpacity }]} pointerEvents="none">
         <Text style={styles.toastText}>{toastMessage}</Text>
      </Animated.View>

      <CreditOverlay />

      <View style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, 5), height: 65 + Math.max(insets.bottom, 0) }]}>
        <TabButton title="Calc" id="Calc" iconName="calculate" />
        <TabButton title="Award" id="Award" iconName="emoji-events" />
        <TabButton title="Pay" id="Pay" iconName="compare-arrows" />
      </View>
    </LinearGradient>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <MahjongApp />
    </SafeAreaProvider>
  );
}

const getStyles = (theme) => StyleSheet.create({
  container: { flex: 1 },
  // HEADER
  header: { 
      height: 60,
      backgroundColor: 'transparent', 
      flexDirection: 'row', 
      alignItems: 'center', 
      justifyContent: 'space-between',
      paddingRight: 0, 
      paddingLeft: 15
  },
  mainHeaderTitle: {
      fontSize: 22,
      fontWeight: 'bold',
      color: theme.text,
  },
  expandableHeader: {
      height: 36,
      backgroundColor: theme.pill, 
      borderTopLeftRadius: 18, 
      borderBottomLeftRadius: 18,
      borderTopRightRadius: 0,
      borderBottomRightRadius: 0,
      flexDirection: 'row-reverse', 
      alignItems: 'center',
      overflow: 'hidden'
  },
  headerButton: {
      width: 40,
      height: 36,
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 10
  },
  headerButtonText: {
      fontSize: 18,
      fontWeight: 'bold',
      color: theme.text
  },
  headerIcons: {
      flexDirection: 'row',
      marginRight: 5,
      alignItems: 'center'
  },
  iconBtn: {
      marginHorizontal: 8
  },
  content: { flex: 1, padding: 15 },
  tabBar: { flexDirection: 'row', backgroundColor: theme.card, borderTopWidth: 1, borderColor: theme.border, position: 'absolute', bottom: 0, width: '100%', zIndex: 10 },
  tabBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 5 },
  tabBtnActive: { borderTopWidth: 2, borderColor: theme.accent },
  tabText: { fontSize: 10, color: theme.textSec, marginTop: 2 },
  tabTextActive: { color: theme.accent, fontWeight: 'bold' },
  sectionTitle: { fontSize: 18, fontWeight: '600', marginBottom: 10, color: theme.text },
  label: { fontSize: 14, color: theme.textSec, marginTop: 10, marginBottom: 5 },
  infoText: { color: theme.textSec, fontStyle: 'italic', textAlign: 'center' },
  
  sectionBlock: {
    backgroundColor: theme.card,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },

  // ACTIVE PLAYERS STYLES
  activeSlotsContainer: {
    flexDirection: 'row', 
    justifyContent: 'space-between',
    marginBottom: 10
  },
  emptySlot: {
    width: '22%', 
    height: 65, 
    borderRadius: 12, 
    borderWidth: 1, 
    borderStyle: 'dashed', 
    justifyContent: 'center', 
    alignItems: 'center',
    margin: 4
  },

  // PILL & AVATAR STYLES
  pillContainer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start' },
  pill: { 
    flexDirection: 'column', 
    backgroundColor: theme.pill, 
    paddingVertical: 10, 
    paddingHorizontal: 8, 
    borderRadius: 12, 
    margin: 4, 
    justifyContent: 'center', 
    alignItems: 'center' 
  },
  pillSelected: { backgroundColor: theme.accentBg, borderWidth: 1, borderColor: theme.accent },
  pillText: { color: theme.pillText, textAlign: 'center', fontSize: 13 },
  pillTextSelected: { color: theme.accentText, fontWeight: 'bold' },
  avatarContainer: { 
    width: 32, 
    height: 32, 
    borderRadius: 16, 
    backgroundColor: theme.avatarBg, 
    justifyContent: 'center', 
    alignItems: 'center', 
    marginBottom: 6 
  },
  avatarContainerSelected: { backgroundColor: '#fff' },
  avatarText: { 
    fontSize: 18, 
    textAlign: 'center',
    textAlignVertical: 'center',
    ...Platform.select({
        ios: { lineHeight: 18 },
        android: { includeFontPadding: false }
    })
  },

  actionBtn: { backgroundColor: theme.accent, padding: 12, borderRadius: 8, alignItems: 'center', marginVertical: 10 },
  actionBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  dangerBtn: { backgroundColor: theme.dangerBg, padding: 12, borderRadius: 8, alignItems: 'center', marginVertical: 10 },
  dangerBtnText: { color: theme.danger, fontWeight: 'bold' },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowSpaced: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  
  // SCROLLVIEW FIXES
  hScroll: { marginBottom: 5 },
  hScrollContent: { flexDirection: 'row', alignItems: 'center', paddingBottom: 5, paddingHorizontal: 2 },
  
  input: { flex: 1, backgroundColor: theme.inputBg, color: theme.text, padding: 10, borderRadius: 8, borderWidth: 1, borderColor: theme.border, marginRight: 10 },
  
  // CHART STYLES 
  chartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 6,
  },
  chartPlayerInfo: {
      flex: 2.5,
      flexDirection: 'row',
      alignItems: 'center',
  },
  chartAvatar: {
      fontSize: 16,
      marginRight: 6,
  },
  chartName: {
      fontSize: 14,
      color: theme.text,
      fontWeight: '500',
  },
  chartArea: {
      flex: 5,
      flexDirection: 'row',
      alignItems: 'center',
      height: 20,
  },
  chartHalfLeft: {
      flex: 1,
      alignItems: 'flex-end',
      justifyContent: 'center',
      height: '100%',
  },
  chartHalfRight: {
      flex: 1,
      alignItems: 'flex-start',
      justifyContent: 'center',
      height: '100%',
  },
  chartCenterLine: {
      width: 1,
      height: '140%',
      backgroundColor: theme.border,
      zIndex: 2,
  },
  barNegative: {
      height: 12,
      backgroundColor: theme.danger,
      borderTopLeftRadius: 4,
      borderBottomLeftRadius: 4,
  },
  barPositive: {
      height: 12,
      backgroundColor: theme.accent,
      borderTopRightRadius: 4,
      borderBottomRightRadius: 4,
  },
  chartScore: {
      flex: 2.5,
      alignItems: 'flex-end',
  },
  chartScoreText: {
      fontSize: 14,
      fontWeight: 'bold',
  },

  tableRowHeader: { flexDirection: 'row', borderBottomWidth: 1, borderColor: theme.textSec, paddingBottom: 5, marginBottom: 5 },
  tableRow: { flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderColor: theme.border },
  th: { flex: 1, fontWeight: 'bold', textAlign: 'center', color: theme.text },
  td: { flex: 1, textAlign: 'center', color: theme.text, fontSize: 13 },
  awardGrid: { 
    flexDirection: 'row', 
    flexWrap: 'wrap', 
    justifyContent: 'space-between' 
  },
  awardCard: { 
    backgroundColor: theme.card, 
    padding: 15, 
    borderRadius: 8, 
    marginBottom: 10,
    width: '48%', 
    alignItems: 'center'
  },
  awardIconContainer: { marginBottom: 5, alignItems: 'center' },
  awardTitleWrapper: {
    height: 42, 
    justifyContent: 'center',
    marginBottom: 5,
  },
  awardTitle: { 
    fontSize: 14, 
    fontWeight: 'bold', 
    color: theme.text,
    textAlign: 'center'
  },
  awardVal: { fontSize: 14, color: theme.textSec },
  awardNames: { fontSize: 14, fontWeight: 'bold', color: theme.accent, textAlign: 'center' },
  
  // NEW PAY / SETTLEMENT STYLES
  settlementRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderColor: theme.border },
  settlementPlayers: { flexDirection: 'row', alignItems: 'center', flex: 3.5 },
  settlementTile: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 4, borderRadius: 12, flex: 1 },
  settlementAvatar: { fontSize: 16, marginRight: 4 },
  settlementName: { fontSize: 13, fontWeight: 'bold' },
  settlementArrow: { width: 30, alignItems: 'center' },
  settlementAmountContainer: { flex: 1, alignItems: 'flex-end', paddingLeft: 10 },
  settlementAmount: { fontSize: 16, fontWeight: 'bold', color: theme.text },
  
  // FAB & MODAL STYLES
  fab: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: theme.accent,
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 6,
    zIndex: 100,
  },
  fabText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: theme.modalOverlay,
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: theme.card,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '90%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },

  // EMOJI PICKER MODAL
  emojiPickerCard: {
    backgroundColor: theme.card,
    borderRadius: 16,
    padding: 20,
    width: '85%',
    alignSelf: 'center',
    marginTop: 'auto',
    marginBottom: 'auto',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 10,
  },
  emojiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  emojiOption: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
    margin: 6,
    backgroundColor: theme.inputBg,
    borderRadius: 22,
  },
  emojiOptionText: {
    fontSize: 24,
    textAlign: 'center',
    textAlignVertical: 'center',
    ...Platform.select({
        ios: { lineHeight: 28 },
        android: { includeFontPadding: false }
    })
  },

  // CUSTOM TOAST STYLES
  toastContainer: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 25,
    zIndex: 999,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  toastText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: 'bold',
    textAlign: 'center',
  },

  creditContainer: {
      position: 'absolute',
      right: 0,
      paddingVertical: 6,
      paddingHorizontal: 12,
      borderTopLeftRadius: 15,
      backgroundColor: theme.creditBg,
      zIndex: 100,
      shadowColor: "#000", 
      shadowOpacity: 0.1, 
      shadowRadius: 2, 
      elevation: 2
  },
  creditText: {
      fontSize: 10,
      fontWeight: 'bold',
      color: theme.textSec,
      fontStyle: 'italic'
  },
  
  // TIMELINE STYLES
  timelineRow: { flexDirection: 'row', height: 70, backgroundColor: theme.card, width: '100%' },
  timelineLeft: { width: 40, alignItems: 'center' },
  timelineLine: { position: 'absolute', top: 20, bottom: -10, width: 2, backgroundColor: theme.border },
  
  // Bubble Styles (Replaces timelineDot)
  timelineBubble: { 
      width: 28, 
      height: 28, 
      borderRadius: 14, 
      backgroundColor: theme.accent, 
      justifyContent: 'center', 
      alignItems: 'center', 
      marginTop: 0, 
      borderWidth: 2, 
      borderColor: theme.card,
      zIndex: 2 
  },
  timelineBubbleText: { 
      color: '#ffffff', 
      fontSize: 11, 
      fontWeight: 'bold' 
  },
  
  timelineContent: { flex: 1, paddingBottom: 20, paddingLeft: 5 },
  timelineRight: { justifyContent: 'flex-start', alignItems: 'flex-end', width: 50 },
  timelineWinner: { fontWeight: 'bold', fontSize: 16, color: theme.text },
  timelineMeta: { fontSize: 12, color: theme.textSec, marginTop: 2 },
  timelinePoints: { fontSize: 18, fontWeight: 'bold', color: theme.accent },
  
  // SWIPE-TO-DELETE STYLES
  timelineDeleteBg: {
    position: 'absolute',
    top: 0, bottom: 0, right: 0, left: 0,
    backgroundColor: theme.danger,
    justifyContent: 'center',
    alignItems: 'flex-end',
    borderRadius: 8,
  },
  timelineDeleteBtn: {
    width: 80,
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
});