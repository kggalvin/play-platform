import { useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, Track } from 'livekit-client';
import type { Persona } from '@play-platform/contracts';
import type { SessionGameMedia } from './game-media.js';

interface Props {
  gameMedia: SessionGameMedia;
  url?: string;
  token: string;
  participants: { participantId: string; persona?: Persona }[];
}

export function SessionMedia({ url, token, participants, gameMedia }: Props): JSX.Element {
  const roomRef = useRef<Room | null>(null);
  const tracksRef = useRef<HTMLDivElement | null>(null);
  const [connected, setConnected] = useState(false);
  const [mic, setMic] = useState(false);
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [needsAudio, setNeedsAudio] = useState(false);
  const [trackVersion, setTrackVersion] = useState(0);
  const [audioSuppressed, setAudioSuppressed] = useState(gameMedia.audioSuppressed());
  useEffect(() => gameMedia.onAudioChange(() => setAudioSuppressed(gameMedia.audioSuppressed())), [gameMedia]);
  useEffect(() => {
    for (const audio of tracksRef.current?.querySelectorAll('audio') ?? []) audio.muted = audioSuppressed;
  }, [audioSuppressed, trackVersion, participants]);

  useEffect(() => {
    if (!url) { setError('Media server unavailable'); return; }
    const room = new Room();
    let disposed = false;
    roomRef.current = room;
    const update = () => { if (!disposed) setTrackVersion(version => version + 1); };
    room.on(RoomEvent.TrackSubscribed, update).on(RoomEvent.TrackUnsubscribed, update)
      .on(RoomEvent.LocalTrackPublished, update).on(RoomEvent.LocalTrackUnpublished, update)
      .on(RoomEvent.TrackMuted, update).on(RoomEvent.TrackUnmuted, update)
      .on(RoomEvent.TrackUnpublished, update)
      .on(RoomEvent.ParticipantDisconnected, update)
      .on(RoomEvent.AudioPlaybackStatusChanged, () => { if (!disposed) setNeedsAudio(!room.canPlaybackAudio); })
      .on(RoomEvent.Disconnected, () => { if (!disposed) { setConnected(false); setMic(false); setCamera(false); } });
    void room.connect(url, token).then(() => {
      if (disposed) { void room.disconnect(); return; }
      setConnected(true); setError(''); update();
    }).catch(() => { if (!disposed) setError('Media connection unavailable'); });
    return () => {
      disposed = true;
      room.removeAllListeners();
      roomRef.current = null;
      gameMedia.update([]);
      void room.disconnect(true);
    };
  }, [url, token, gameMedia]);

  useEffect(() => {
    const room = roomRef.current;
    const mount = tracksRef.current;
    if (!room || !mount) return;
    mount.replaceChildren();
    gameMedia.update([room.localParticipant, ...room.remoteParticipants.values()].flatMap(participant =>
      [...participant.trackPublications.values()].flatMap(publication => publication.track && !publication.isMuted
        ? [{ participantId: participant.identity, local: participant === room.localParticipant, track: publication.track.mediaStreamTrack }] : [])));
    const cleanup: (() => void)[] = [];
    for (const participant of [room.localParticipant, ...room.remoteParticipants.values()]) {
      for (const publication of participant.trackPublications.values()) {
        const track = publication.track;
        if (!track || publication.isMuted || (participant === room.localParticipant && track.kind === Track.Kind.Audio)) continue;
        const media = track.attach();
        media.autoplay = true;
        if (track.kind === Track.Kind.Audio) media.muted = gameMedia.audioSuppressed();
        if (media instanceof HTMLVideoElement) {
          media.playsInline = true;
          media.muted = participant === room.localParticipant;
          media.className = 'session-media-video';
        } else {
          media.className = 'session-media-audio';
        }
        media.dataset.participant = participant.identity;
        const wrapper = document.createElement('figure');
        wrapper.className = 'session-media-tile';
        wrapper.dataset.kind = track.kind === Track.Kind.Video ? 'video' : 'audio';
        if (participant === room.localParticipant) wrapper.dataset.local = 'true';
        wrapper.append(media);
        mount.append(wrapper);
        cleanup.push(() => { track.detach(media); wrapper.remove(); });
      }
    }
    return () => { for (const dispose of cleanup) dispose(); };
  }, [trackVersion, connected, participants, gameMedia]);

  async function toggle(kind: 'mic' | 'camera'): Promise<void> {
    const room = roomRef.current;
    if (!room || !connected || busy) return;
    setBusy(true); setError('');
    try {
      const enabled = kind === 'mic' ? mic : camera;
      if (enabled) {
        const source = kind === 'mic' ? Track.Source.Microphone : Track.Source.Camera;
        const publication = room.localParticipant.getTrackPublication(source);
        if (publication?.track) await room.localParticipant.unpublishTrack(publication.track, true);
      } else if (kind === 'mic') await room.localParticipant.setMicrophoneEnabled(true);
      else await room.localParticipant.setCameraEnabled(true);
      if (kind === 'mic') setMic(!enabled);
      else setCamera(!enabled);
      setTrackVersion(version => version + 1);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not enable device');
      if (kind === 'mic') { await room.localParticipant.setMicrophoneEnabled(false).catch(() => {}); setMic(false); }
      else { await room.localParticipant.setCameraEnabled(false).catch(() => {}); setCamera(false); }
    } finally { setBusy(false); }
  }

  return <section className="session-media" aria-label="Session media" data-media-connected={connected} data-mic={mic} data-camera={camera}>
    <div className="session-media-bar">
      <span className="session-media-link" data-online={connected} aria-hidden="true">
        <i />
        {connected ? 'LINK' : 'WAIT'}
      </span>
      <div className="session-media-controls">
        <button
          type="button"
          className="session-media-btn session-media-btn-mic"
          disabled={!connected || busy}
          onClick={() => void toggle('mic')}
          aria-pressed={mic}
          aria-label={mic ? 'Mute microphone' : 'Unmute microphone'}
          title={mic ? 'Mute microphone' : 'Unmute microphone'}
        >
          <MicIcon />
        </button>
        <button
          type="button"
          className="session-media-btn session-media-btn-cam"
          disabled={!connected || busy}
          onClick={() => void toggle('camera')}
          aria-pressed={camera}
          aria-label={camera ? 'Turn camera off' : 'Turn camera on'}
          title={camera ? 'Turn camera off' : 'Turn camera on'}
        >
          <CamIcon />
        </button>
        {needsAudio && (
          <button
            type="button"
            className="session-media-btn session-media-btn-hear"
            onClick={() => void roomRef.current?.startAudio().catch(() => setError('Audio playback blocked'))}
            aria-label="Hear room"
            title="Hear room"
          >
            <HearIcon />
          </button>
        )}
      </div>
    </div>
    {error && <p role="status" className="session-media-error">{error}</p>}
    <div ref={tracksRef} className="session-media-grid" />
  </section>;
}

function MicIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="9" y="3.5" width="6" height="10.5" rx="3" />
      <path d="M6.5 11.5a5.5 5.5 0 0 0 11 0" />
      <path d="M12 17v3.5M8.5 20.5h7" />
    </svg>
  );
}

function CamIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2.5" y="6" width="13.5" height="12" rx="2" />
      <path d="M16 10.2 21.5 7v10L16 13.8z" />
    </svg>
  );
}

function HearIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4.5 9.5v5h3.2L13 19V5L7.7 9.5H4.5z" />
      <path d="M16.2 9a3.8 3.8 0 0 1 0 6" />
      <path d="M18.4 7a6.4 6.4 0 0 1 0 10" />
    </svg>
  );
}