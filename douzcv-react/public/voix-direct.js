// Micro de « Raconte-toi » : le son part par paquets de 100 ms, en PCM 16 bits (voir src/controllers/voiceRecorder.js).
class VoixDirect extends AudioWorkletProcessor {
  constructor() {
    super()
    this.fresh()
  }

  fresh() {
    this.packet = new Int16Array(sampleRate / 10)
    this.length = 0
  }

  process([[channel]]) {
    for (const value of channel || []) {
      this.packet[this.length] = Math.max(-1, Math.min(1, value)) * 32767
      this.length += 1
      if (this.length === this.packet.length) {
        this.port.postMessage(this.packet, [this.packet.buffer])
        this.fresh()
      }
    }
    return true
  }
}

registerProcessor('voix-direct', VoixDirect)
