import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Image,
  AppState,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import TrackPlayer, {
  Capability,
  Event,
  State,
  AppKilledPlaybackBehavior,
} from 'react-native-track-player';

/* ============================================================
   CONFIG
   ============================================================ */
const BASE = 'https://virtuallocutor.com.br/locutor/public';
const POLL_MS = 6000; // de quanto em quanto tempo checa o servidor
/* ============================================================ */

/* ---------- API ---------- */
async function apiLogin(email, pass) {
  const body =
    'email=' + encodeURIComponent(email) + '&pass=' + encodeURIComponent(pass);
  const r = await fetch(BASE + '/api/login.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  return r.json();
}
async function apiPoll(token) {
  const r = await fetch(BASE + '/api/poll.php?token=' + encodeURIComponent(token));
  return r.json();
}
async function apiNext(token) {
  try {
    await fetch(BASE + '/api/next.php?token=' + encodeURIComponent(token));
  } catch (e) {}
}

/* ---------- Track Player ---------- */
let playerReady = false;
async function setupPlayer() {
  if (playerReady) return;
  try {
    await TrackPlayer.setupPlayer({ autoHandleInterruptions: true });
  } catch (e) {
    // já inicializado
  }
  await TrackPlayer.updateOptions({
    android: {
      appKilledPlaybackBehavior: AppKilledPlaybackBehavior.ContinuePlayback,
    },
    capabilities: [Capability.Play, Capability.Pause],
    compactCapabilities: [Capability.Play, Capability.Pause],
    notificationCapabilities: [Capability.Play, Capability.Pause],
  });
  playerReady = true;
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [token, setToken] = useState(null);
  const [storeName, setStoreName] = useState('');

  // login form
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [logging, setLogging] = useState(false);
  const [loginError, setLoginError] = useState('');

  // player status
  const [online, setOnline] = useState(true);
  const [nowPlaying, setNowPlaying] = useState('—');

  // engine refs
  const tokenRef = useRef(null);
  const activeIdRef = useRef(null);
  const busyRef = useRef(false);
  const advancingRef = useRef(false);
  const pauseUntilRef = useRef(0);
  const intervalRef = useRef(null);

  /* ---------- engine ---------- */
  const playItem = useCallback(async (item) => {
    await TrackPlayer.reset();
    await TrackPlayer.add({
      id: String(item.id),
      url: item.url,
      title: item.title || 'Áudio',
      artist: 'VirtualLocutor',
    });
    await TrackPlayer.play();
    activeIdRef.current = item.id;
  }, []);

  const tick = useCallback(async () => {
    if (busyRef.current || !tokenRef.current) return;
    if (pauseUntilRef.current && Date.now() < pauseUntilRef.current) return;
    busyRef.current = true;
    try {
      const json = await apiPoll(tokenRef.current);
      if (!json || !json.ok) {
        setOnline(false);
        return;
      }
      setOnline(true);
      setNowPlaying(json.now_playing || '—');

      if (json.state === 'pause') {
        activeIdRef.current = null;
        await TrackPlayer.pause().catch(() => {});
        return;
      }

      const cur = json.current;
      if (!cur) return;

      if (cur.type === 'pause') {
        // item de silêncio: para o áudio e agenda o avanço
        activeIdRef.current = null;
        await TrackPlayer.reset().catch(() => {});
        const secs = (cur.seconds || 5) * 1000;
        pauseUntilRef.current = Date.now() + secs;
        setTimeout(() => {
          pauseUntilRef.current = 0;
          advance();
        }, secs);
        return;
      }

      // áudio
      if (activeIdRef.current !== cur.id) {
        await playItem(cur);
      } else {
        const st = await TrackPlayer.getPlaybackState().catch(() => ({
          state: null,
        }));
        if (st.state !== State.Playing && st.state !== State.Buffering) {
          await TrackPlayer.play().catch(() => {});
        }
      }
    } catch (e) {
      setOnline(false);
    } finally {
      busyRef.current = false;
    }
  }, [playItem]);

  const advance = useCallback(async () => {
    if (advancingRef.current || !tokenRef.current) return;
    advancingRef.current = true;
    try {
      await apiNext(tokenRef.current);
      activeIdRef.current = null;
      await tick();
    } finally {
      advancingRef.current = false;
    }
  }, [tick]);

  const startEngine = useCallback(
    async (tk) => {
      tokenRef.current = tk;
      await setupPlayer();

      TrackPlayer.addEventListener(Event.PlaybackQueueEnded, () => {
        advance();
      });
      TrackPlayer.addEventListener(Event.PlaybackError, () => {
        // pula faixa com problema depois de 1,5s
        setTimeout(() => advance(), 1500);
      });

      await tick();
      if (intervalRef.current) clearInterval(intervalRef.current);
      intervalRef.current = setInterval(tick, POLL_MS);
    },
    [advance, tick]
  );

  /* ---------- boot: carrega token salvo ---------- */
  useEffect(() => {
    (async () => {
      try {
        const tk = await AsyncStorage.getItem('vl_token');
        const nm = await AsyncStorage.getItem('vl_store');
        if (tk) {
          setToken(tk);
          setStoreName(nm || '');
          await startEngine(tk);
        }
      } catch (e) {}
      setBooting(false);
    })();
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [startEngine]);

  /* ---------- ao voltar pro foco, confere o estado ---------- */
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && tokenRef.current) tick();
    });
    return () => sub.remove();
  }, [tick]);

  /* ---------- login ---------- */
  const doLogin = useCallback(async () => {
    setLoginError('');
    if (!email.trim() || !pass) {
      setLoginError('Preencha email e senha.');
      return;
    }
    setLogging(true);
    try {
      const res = await apiLogin(email.trim(), pass);
      if (!res || !res.ok) {
        setLoginError(
          res && res.error === 'not_store'
            ? 'Esse login não é de loja.'
            : 'Login inválido.'
        );
        setLogging(false);
        return;
      }
      await AsyncStorage.setItem('vl_token', res.token);
      await AsyncStorage.setItem('vl_store', res.store_name || '');
      setToken(res.token);
      setStoreName(res.store_name || '');
      setPass('');
      await startEngine(res.token);
    } catch (e) {
      setLoginError('Sem conexão. Tente de novo.');
    }
    setLogging(false);
  }, [email, pass, startEngine]);

  const logout = useCallback(async () => {
    try {
      if (intervalRef.current) clearInterval(intervalRef.current);
      await TrackPlayer.reset().catch(() => {});
      await AsyncStorage.removeItem('vl_token');
      await AsyncStorage.removeItem('vl_store');
    } catch (e) {}
    tokenRef.current = null;
    activeIdRef.current = null;
    setToken(null);
    setNowPlaying('—');
  }, []);

  /* ---------- UI ---------- */
  if (booting) {
    return (
      <View style={styles.center}>
        <StatusBar hidden />
        <ActivityIndicator size="large" color="#6366f1" />
      </View>
    );
  }

  // Tela do player (logado)
  if (token) {
    return (
      <View style={styles.center}>
        <StatusBar hidden />
        {/* segurar 3s na logo = sair (para trocar de loja) */}
        <TouchableOpacity activeOpacity={1} delayLongPress={3000} onLongPress={logout}>
          <Image source={require('./assets/icon.png')} style={styles.logo} />
        </TouchableOpacity>
        <Text style={styles.store}>{storeName || 'Loja'}</Text>
        <View style={[styles.dot, { backgroundColor: online ? '#22c55e' : '#ef4444' }]} />
        <Text style={styles.nowLabel}>Tocando agora</Text>
        <Text style={styles.now} numberOfLines={2}>
          {nowPlaying}
        </Text>
        {!online && (
          <Text style={styles.offline}>Sem conexão — tentando reconectar…</Text>
        )}
      </View>
    );
  }

  // Tela de login
  return (
    <View style={styles.loginWrap}>
      <StatusBar hidden />
      <Image source={require('./assets/icon.png')} style={styles.logoBig} />
      <Text style={styles.title}>VirtualLocutor</Text>
      <Text style={styles.sub}>Player da Loja</Text>

      {!!loginError && <Text style={styles.err}>{loginError}</Text>}

      <TextInput
        style={styles.input}
        placeholder="Email ou usuário da loja"
        placeholderTextColor="#94a3b8"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <TextInput
        style={styles.input}
        placeholder="Senha"
        placeholderTextColor="#94a3b8"
        secureTextEntry
        value={pass}
        onChangeText={setPass}
      />
      <TouchableOpacity style={styles.btn} onPress={doLogin} disabled={logging}>
        {logging ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.btnText}>Entrar</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: '#0b0f1a',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  logo: { width: 180, height: 180, borderRadius: 24, marginBottom: 16 },
  store: { color: '#fff', fontSize: 22, fontWeight: '800', marginBottom: 10 },
  dot: { width: 12, height: 12, borderRadius: 6, marginBottom: 18 },
  nowLabel: { color: '#64748b', fontSize: 12, letterSpacing: 1, textTransform: 'uppercase' },
  now: { color: '#e2e8f0', fontSize: 18, fontWeight: '600', textAlign: 'center', marginTop: 4 },
  offline: { color: '#f59e0b', fontSize: 13, marginTop: 18, textAlign: 'center' },

  loginWrap: {
    flex: 1,
    backgroundColor: '#0b0f1a',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  logoBig: { width: 120, height: 120, borderRadius: 20, marginBottom: 14 },
  title: { color: '#fff', fontSize: 24, fontWeight: '800' },
  sub: { color: '#94a3b8', fontSize: 14, marginBottom: 24 },
  err: {
    color: '#fecaca',
    backgroundColor: '#7f1d1d',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 14,
    overflow: 'hidden',
  },
  input: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1f2937',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    color: '#fff',
    fontSize: 16,
    marginBottom: 12,
  },
  btn: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#6366f1',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 6,
  },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
