import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  BackHandler,
  AppState,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { StatusBar } from 'expo-status-bar';
import * as KeepAwake from 'expo-keep-awake';
import notifee, {
  AndroidImportance,
  AndroidForegroundServiceType,
} from '@notifee/react-native';

/* ============================================================
   CONFIG — mexa só aqui
   ============================================================ */
// Página do player da loja (login por token embutido no panel.php).
const KIOSK_URL =
  'https://virtuallocutor.com.br/locutor/public/store/panel.php';

// false = a tela PODE apagar; o áudio continua pelo foreground service.
// Se em ALGUM celular o som parar com a tela apagada, troque para true
// (a tela fica ligada e o áudio nunca para — plano B garantido).
const KEEP_SCREEN_ON = false;

// Segundos para tentar recarregar sozinho quando cair a internet / der erro.
const AUTO_RETRY_SECONDS = 15;
/* ============================================================ */

// O foreground service precisa ser registrado no escopo do módulo.
// É ele que mantém o app vivo e tocando com a tela apagada.
notifee.registerForegroundService(() => {
  return new Promise(() => {
    // Nunca resolve: fica rodando até stopForegroundService().
  });
});

async function startForegroundService() {
  try {
    await notifee.requestPermission();
    const channelId = await notifee.createChannel({
      id: 'vl-player',
      name: 'Player VirtualLocutor',
      importance: AndroidImportance.LOW,
      vibration: false,
    });
    await notifee.displayNotification({
      title: 'VirtualLocutor',
      body: 'Tocando na loja',
      android: {
        channelId,
        asForegroundService: true,
        ongoing: true,
        smallIcon: 'ic_launcher',
        pressAction: { id: 'default' },
        foregroundServiceTypes: [
          AndroidForegroundServiceType.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK,
        ],
      },
    });
  } catch (e) {
    console.log('FGS error', e);
  }
}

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

  // Liga o serviço de segundo plano (tela apagada). Não bloqueia a tela.
  useEffect(() => {
    startForegroundService();
    if (KEEP_SCREEN_ON) KeepAwake.activateKeepAwakeAsync().catch(() => {});
    return () => {
      notifee.stopForegroundService().catch(() => {});
      if (KEEP_SCREEN_ON) KeepAwake.deactivateKeepAwake().catch(() => {});
    };
  }, []);

  // Trava o botão "voltar".
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  // Ao voltar do segundo plano, garante o serviço rodando.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') startForegroundService();
    });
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
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback
        javaScriptEnabled
        domStorageEnabled
        sharedCookiesEnabled
        thirdPartyCookiesEnabled
        cacheEnabled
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
