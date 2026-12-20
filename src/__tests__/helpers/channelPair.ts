type FakeChannel = {
  readyState: RTCDataChannelState;
  bufferedAmount: number;
  bufferedAmountLowThreshold: number;
  binaryType: BinaryType;
  peer: FakeChannel | null;
  maxBuffered: number;
  sentBytes: number;
  send(data: ArrayBuffer | string): void;
  addEventListener(type: string, listener: (event: Event) => void): void;
  removeEventListener(type: string, listener: (event: Event) => void): void;
  emit(type: string, event: Event): void;
  close(): void;
};

/** Two connected fake data channels with a real-ish buffer + backpressure. */
function channelPair(options: { corruptAt?: number; closeAfterBytes?: number } = {}) {
  const make = (): FakeChannel => {
    const listeners = new Map<string, Set<(event: Event) => void>>();
    const channel: FakeChannel = {
      readyState: 'open' as RTCDataChannelState,
      bufferedAmount: 0,
      bufferedAmountLowThreshold: 0,
      binaryType: 'arraybuffer' as BinaryType,
      peer: null as null | ReturnType<typeof make>,
      maxBuffered: 0,
      sentBytes: 0,
      send(data: ArrayBuffer | string) {
        // Like RTCDataChannel: sending on a closed channel throws.
        if (channel.readyState !== 'open') throw new DOMException('closed', 'InvalidStateError');
        const size = typeof data === 'string' ? data.length : data.byteLength;
        channel.bufferedAmount += size;
        channel.maxBuffered = Math.max(channel.maxBuffered, channel.bufferedAmount);
        channel.sentBytes += size;
        let payload: ArrayBuffer | string = data;
        if (typeof data !== 'string' && options.corruptAt !== undefined) {
          const at = new DataView(data).getFloat64(0);
          if (at <= options.corruptAt && options.corruptAt < at + data.byteLength - 8) {
            payload = data.slice(0);
            new Uint8Array(payload)[8 + options.corruptAt - at] ^= 0xff;
          }
        }
        setTimeout(() => {
          channel.bufferedAmount -= size;
          channel.peer?.emit('message', new MessageEvent('message', { data: payload }));
          if (channel.bufferedAmount <= channel.bufferedAmountLowThreshold) channel.emit('bufferedamountlow', new Event('bufferedamountlow'));
          if (options.closeAfterBytes !== undefined && channel.sentBytes > options.closeAfterBytes && channel.readyState === 'open') {
            channel.close();
          }
        }, 0);
      },
      addEventListener(type: string, listener: (event: Event) => void) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(listener);
      },
      removeEventListener(type: string, listener: (event: Event) => void) {
        listeners.get(type)?.delete(listener);
      },
      emit(type: string, event: Event) {
        listeners.get(type)?.forEach((listener) => listener(event));
      },
      close() {
        channel.readyState = 'closed';
        channel.emit('close', new Event('close'));
        if (channel.peer && channel.peer.readyState !== 'closed') channel.peer.close();
      },
    };
    return channel;
  };
  const a = make();
  const b = make();
  a.peer = b;
  b.peer = a;
  return { sender: a, receiver: b };
}

export { channelPair };
export type { FakeChannel };
