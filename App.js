import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  BackHandler,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { StatusBar } from 'expo-status-bar';
import * as KeepAwake from 'expo-keep-awake';

/* ============================================================
   CONFIG — mexa só aqui
   ============================================================ */
// Página do player da loja. O panel.php faz o auto-login por token:
// se a loja já logou uma vez, abre direto tocando; se não, cai no login.
const KIOSK_URL =
  'https://virtuallocutor.com.br/locutor/public/store/panel.php';

// Segundos para tentar recarregar sozinho quando cair a internet / der erro.
const AUTO_RETRY_SECONDS = 15;
/* ============================================================ */

export default function App() {
  const webRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const reload = useCallback(() => {
    setFailed(false);
    setLoading(true);
    setReloadKey((k) => k + 1);
  }, []);

  // Mantém a tela ligada -> o áudio nunca para (inclusive de madrugada).
  useEffect(() => {
    KeepAwake.activateKeepAwakeAsync().catch(() => {});
    return () => {
      KeepAwake.deactivateKeepAwake().catch(() => {});
    };
  }, []);

  // Trava o botão "voltar" — ninguém sai da tela do player.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  // Auto-retry quando falha (ex.: internet caiu).
  useEffect(() => {
    if (!failed) return;
    const t = setTimeout(reload, AUTO_RETRY_SECONDS * 1000);
    return () => clearTimeout(t);
  }, [failed, reload]);

  return (
    <View style={styles.root}>
      <StatusBar hidden />
      <WebView
        key={reloadKey}
        ref={webRef}
        source={{ uri: KIOSK_URL }}
        style={styles.web}
        // --- Autoplay sem precisar de toque ---
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback
        // --- Sessão / login da loja persistem ---
        javaScriptEnabled
        domStorageEnabled
        sharedCookiesEnabled
        thirdPartyCookiesEnabled
        cacheEnabled
        // --- Comportamento ---
        originWhitelist={['*']}
        allowsBackForwardNavigationGestures={false}
        overScrollMode="never"
        bounces={false}
        setSupportMultipleWindows={false}
        onLoadStart={() => setLoading(true)}
        onLoadEnd={() => setLoading(false)}
        onError={() => {
          setLoading(false);
          setFailed(true);
        }}
        onHttpError={(e) => {
          const code = e?.nativeEvent?.statusCode;
          if (code && code >= 500) {
            setLoading(false);
            setFailed(true);
          }
        }}
        renderError={() => <View style={styles.root} />}
      />

      {loading && !failed && (
        <View style={styles.overlay} pointerEvents="none">
          <ActivityIndicator size="large" color="#6366f1" />
        </View>
      )}

      {failed && (
        <View style={styles.overlay}>
          <Text style={styles.title}>Sem conexão</Text>
          <Text style={styles.sub}>Tentando reconectar automaticamente…</Text>
          <TouchableOpacity style={styles.btn} onPress={reload}>
            <Text style={styles.btnText}>Tentar agora</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b0f1a' },
  web: { flex: 1, backgroundColor: '#0b0f1a' },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#0b0f1a',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  title: { color: '#fff', fontSize: 20, fontWeight: '700', marginBottom: 6 },
  sub: { color: '#94a3b8', fontSize: 14, marginBottom: 20, textAlign: 'center' },
  btn: {
    backgroundColor: '#6366f1',
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 12,
  },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
