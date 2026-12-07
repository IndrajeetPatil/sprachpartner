// Copies microphone samples to the page in blocks. Plain JavaScript: audio
// worklets load as standalone modules outside the bundle.
class RecorderProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (channel !== undefined) {
      this.port.postMessage(channel.slice(0));
    }
    return true;
  }
}

registerProcessor("recorder", RecorderProcessor);
