import TrackPlayer, { Event } from 'react-native-track-player';

// Serviço de reprodução (roda em segundo plano, com a tela apagada).
// Mantemos os controles mínimos. O avanço de faixa é controlado pelo App.
export async function PlaybackService() {
  TrackPlayer.addEventListener(Event.RemotePlay, () => TrackPlayer.play());
  TrackPlayer.addEventListener(Event.RemotePause, () => TrackPlayer.pause());
  TrackPlayer.addEventListener(Event.RemoteStop, () => TrackPlayer.pause());
}
