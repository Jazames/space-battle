import {shipModel} from './fleet.js';
// Manual, non-trickle signaling. One PeerLink represents exactly one remote player.
const PROTOCOL = 'space-battle';
const VERSION = 2;
const MAX_MESSAGE = 256 * 1024;
const MAX_PAYLOAD = 2 * 1024 * 1024;
const CHUNK_SIZE = 12 * 1024;
const MAX_CHUNKS = Math.ceil(MAX_PAYLOAD / CHUNK_SIZE);
const GATHER_TIMEOUT = 20000;

function decodeSignal(text, type) {
  let signal;
  try { signal = JSON.parse(text.trim()); } catch { throw new Error('Paste the complete signaling JSON.'); }
  if (signal?.protocol !== PROTOCOL || signal?.version !== VERSION) {
    throw new Error('Incompatible Space Battle signaling version.');
  }
  if (signal.type !== type || typeof signal.sdp !== 'string' || !signal.sdp.startsWith('v=0') || signal.sdp.length > MAX_MESSAGE) {
    throw new Error(`Expected a valid ${type}.`);
  }
  return { type: signal.type, sdp: signal.sdp };
}

export class PeerLink {
  constructor({ onMessage = () => {}, onState = () => {} } = {}) {
    this.onMessage = onMessage;
    this.onState = onState;
    this.state = 'idle';
    this.role = null;
    this.pc = null;
    this.channel = null;
    this.ready = false;
    this.error = null;
    this.handshakeTimer = null;
    this.assembly = null;
    this.assemblyTimer = null;
    this.messageId = 0;
  }

  _state(state, detail = '') {
    this.state = state;
    this.onState(state, detail);
  }

  _fail(message) {
    this.error = message;
    this.close(false);
    this._state('error', message);
  }

  _create(role) {
    if (this.pc) throw new Error('This link already has a peer. Close it before starting another session.');
    if (typeof RTCPeerConnection === 'undefined') throw new Error('WebRTC is unavailable in this browser.');
    this.role = role;
    this.error = null;
    this.ready = false;
    const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    this.pc = pc;
    pc.onconnectionstatechange = () => {
      if (this.pc !== pc) return;
      if (pc.connectionState === 'failed') this._fail('Direct connection failed. Some networks require a TURN relay, which this prototype does not provide.');
      else if (pc.connectionState === 'disconnected') this._state('disconnected', 'Peer connection interrupted.');
      else if (pc.connectionState === 'connected' && this.ready) this._state('connected');
      else if (pc.connectionState === 'closed') this._state('closed');
    };
    pc.ondatachannel = event => {
      if (role !== 'guest' || this.channel) { event.channel.close(); return; }
      this._channel(event.channel);
    };
    this._state('connecting');
    return pc;
  }

  _channel(channel) {
    this.channel = channel;
    channel.onopen = () => {
      if (this.channel !== channel) return;
      channel.send(JSON.stringify({ protocol: PROTOCOL, version: VERSION, kind: 'hello', role: this.role, model: shipModel(this.localModel).id }));
      this.handshakeTimer = setTimeout(() => this._fail('Peer protocol handshake timed out.'), 10000);
    };
    channel.onmessage = event => {
      if (this.channel !== channel) return;
      if (typeof event.data !== 'string' || event.data.length > MAX_MESSAGE) { this._fail('Invalid or oversized peer message.'); return; }
      let packet;
      try { packet = JSON.parse(event.data); } catch { this._fail('Invalid peer message.'); return; }
      if (packet?.protocol !== PROTOCOL || packet?.version !== VERSION) { this._fail('Incompatible peer protocol.'); return; }
      if (packet.kind === 'hello' && packet.role === (this.role === 'host' ? 'guest' : 'host')) {
        clearTimeout(this.handshakeTimer);
        this.remoteModel = shipModel(packet.model).id;
        this.ready = true;
        this._state('connected');
      } else if (packet.kind === 'chunk' && this.ready) {
        this._receiveChunk(packet);
      } else if (packet.kind === 'data' && this.ready) {
        this.onMessage(packet.data);
      } else this._fail('Unexpected peer message.');
    };
    channel.onclose = () => { if (this.channel === channel) { clearTimeout(this.handshakeTimer); this.handshakeTimer = null; clearTimeout(this.assemblyTimer); this.assemblyTimer = null; this.assembly = null; this.ready = false; this._state('closed', 'Peer left the match.'); } };
    channel.onerror = () => { if (this.channel === channel) this._fail('Data channel error.'); };
  }

  async _gather(pc) {
    if (pc.iceGatheringState === 'complete') return;
    await new Promise((resolve, reject) => {
      const finish = error => {
        clearTimeout(timer);
        pc.removeEventListener('icegatheringstatechange', changed);
        pc.removeEventListener('connectionstatechange', closed);
        error ? reject(error) : resolve();
      };
      const changed = () => { if (pc.iceGatheringState === 'complete') finish(); };
      const closed = () => { if (pc.connectionState === 'closed') finish(new Error('Connection closed while gathering candidates.')); };
      const timer = setTimeout(() => finish(new Error('ICE gathering timed out. Try creating a new connection.')), GATHER_TIMEOUT);
      pc.addEventListener('icegatheringstatechange', changed);
      pc.addEventListener('connectionstatechange', closed);
      changed();
    });
  }

  _signal(pc) {
    return JSON.stringify({ protocol: PROTOCOL, version: VERSION, type: pc.localDescription.type, sdp: pc.localDescription.sdp });
  }

  async host() {
    const pc = this._create('host');
    try {
      this._channel(pc.createDataChannel(PROTOCOL, { ordered: true }));
      await pc.setLocalDescription(await pc.createOffer());
      await this._gather(pc);
      this._state('awaiting-answer');
      return this._signal(pc);
    } catch (error) { this._fail(error.message); throw error; }
  }

  // Manual signaling replaces the transport only; the caller retains the host's
  // authoritative match and clears its snapshot delta cache for the new peer.
  async reconnectHost() { this.close(); return this.host(); }
  async reconnectJoin(offer) { decodeSignal(offer, 'offer'); this.close(); return this.join(offer); }

  async join(offer) {
    const description = decodeSignal(offer, 'offer');
    const pc = this._create('guest');
    try {
      await pc.setRemoteDescription(description);
      await pc.setLocalDescription(await pc.createAnswer());
      await this._gather(pc);
      if (!this.ready) this._state('awaiting-host');
      return this._signal(pc);
    } catch (error) { this._fail(error.message); throw error; }
  }

  async accept(answer) {
    if (this.role !== 'host' || !this.pc || this.pc.remoteDescription) throw new Error('Create an offer first; each offer accepts one answer.');
    const description = decodeSignal(answer, 'answer');
    try {
      await this.pc.setRemoteDescription(description);
      if (!this.ready) this._state('connecting');
    } catch (error) { this._fail(error.message); throw error; }
  }

  _receiveChunk(packet) {
    const { id, index, total, payload } = packet;
    if (!Number.isSafeInteger(id) || id < 0 || !Number.isInteger(index) || !Number.isInteger(total) || total < 1 || total > MAX_CHUNKS || index < 0 || index >= total || typeof payload !== 'string' || payload.length > CHUNK_SIZE) {
      this._fail('Invalid peer message chunk.'); return;
    }
    if (index === 0) {
      if (this.assembly) { this._fail('Overlapping peer messages.'); return; }
      this.assembly = { id, total, next: 0, size: 0, parts: [] };
      this.assemblyTimer = setTimeout(() => this._fail('Peer message assembly timed out.'), 5000);
    }
    const assembly = this.assembly;
    if (!assembly || assembly.id !== id || assembly.total !== total || assembly.next !== index || assembly.size + payload.length > MAX_PAYLOAD) {
      this._fail('Out-of-order or oversized peer message.'); return;
    }
    assembly.parts.push(payload); assembly.size += payload.length; assembly.next++;
    if (assembly.next === total) {
      clearTimeout(this.assemblyTimer); this.assemblyTimer = null; this.assembly = null;
      let data;
      try { data = JSON.parse(assembly.parts.join('')); }
      catch { this._fail('Invalid assembled peer message.'); return; }
      this.onMessage(data);
    }
  }

  send(data, serialized = null) {
    if (!this.ready || this.channel?.readyState !== 'open') return false;
    // Keep realtime snapshots out of a growing reliable-channel backlog. A
    // skipped snapshot never advances the caller's delta cache.
    if (data?.type === 'snapshot-wire' && this.channel.bufferedAmount > 128 * 1024) return false;
    let encoded;
    try { encoded = typeof serialized === 'string' ? serialized : JSON.stringify(data); } catch { return false; }
    if (typeof encoded !== 'string' || encoded.length > MAX_PAYLOAD || this.channel.bufferedAmount > MAX_PAYLOAD * 2) return false;
    // Small ordered chunks also stay below conservative WebRTC message limits.
    const total = Math.ceil(encoded.length / CHUNK_SIZE), id = this.messageId++;
    try {
      for (let index = 0; index < total; index++) {
        this.channel.send(JSON.stringify({ protocol: PROTOCOL, version: VERSION, kind: 'chunk', id, index, total, payload: encoded.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE) }));
      }
      return true;
    } catch { this._fail('Unable to send peer message.'); return false; }
  }

  close(notify = true) {
    clearTimeout(this.handshakeTimer);
    clearTimeout(this.assemblyTimer);
    this.assemblyTimer = null; this.assembly = null;
    this.ready = false;
    const channel = this.channel;
    const pc = this.pc;
    this.channel = null;
    this.pc = null;
    if (channel) { channel.onclose = null; channel.onerror = null; channel.onmessage = null; channel.onopen = null; channel.close(); }
    if (pc) { pc.onconnectionstatechange = null; pc.ondatachannel = null; pc.close(); }
    if (notify) this._state('closed');
  }
}
