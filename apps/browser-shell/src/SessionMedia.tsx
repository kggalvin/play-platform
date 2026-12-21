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
          media.style.cssText = 'width:100%;aspect-ratio:4/3;object-fit:cover;display:block;background:#101418';
        }
        media.dataset.participant = participant.identity;
        const wrapper = document.createElement('figure');
        wrapper.style.cssText = 'margin:0;min-width:0';
        wrapper.append(media);
        if (track.kind === Track.Kind.Video) {
          const caption = document.createElement('figcaption');
          caption.textContent = participants.find(person => person.participantId === participant.identity)?.persona?.displayName
            ?? (participant === room.localParticipant ? 'You' : 'Participant');
          wrapper.append(caption);
        }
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

  return <section aria-label="Session media" data-media-connected={connected}>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      <button disabled={!connected || busy} onClick={() => void toggle('mic')} aria-pressed={mic} aria-label={mic ? 'Mute microphone' : 'Unmute microphone'}>{mic ? 'Mute' : 'Microphone'}</button>
      <button disabled={!connected || busy} onClick={() => void toggle('camera')} aria-pressed={camera} aria-label={camera ? 'Turn camera off' : 'Turn camera on'}>{camera ? 'Camera off' : 'Camera'}</button>
      {needsAudio && <button onClick={() => void roomRef.current?.startAudio().catch(() => setError('Audio playback blocked'))}>Hear room</button>}
    </div>
    {error && <p role="status" style={{ fontSize: 13, overflowWrap: 'anywhere' }}>{error}</p>}
    <div ref={tracksRef} style={{ display: 'grid', gap: 8, marginTop: 10 }} />
  </section>;
}