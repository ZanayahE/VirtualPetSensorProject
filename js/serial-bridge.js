/**
 * Web Serial Bridge for ESP32
 * ---------------------------
 * Connects directly to the ESP32 over USB (115200 baud) using the browser's
 * Web Serial API (Chrome / Edge on http://localhost).
 * Completely independent of pet selection or UI customization.
 */

window.PawPulse = window.PawPulse || {};

(function (ns) {
  class Esp32SerialBridge {
    constructor({ onData, onStatus }) {
      this.onData = onData;
      this.onStatus = onStatus;
      this.port = null;
      this.reader = null;
      this.keepReading = false;
      this.connected = false;
    }

    static isSupported() {
      return typeof navigator !== 'undefined' && 'serial' in navigator;
    }

    async connect() {
      if (window.location.protocol === 'file:') {
        throw new Error(
          'USB sensor needs localhost. Double-click start-website.bat (or open http://localhost:8080) to connect your ESP32!'
        );
      }
      if (!Esp32SerialBridge.isSupported()) {
        throw new Error('Web Serial is not supported in this browser. Open this page in Chrome or Edge.');
      }

      this.onStatus?.('connecting', 'Choose your ESP32 port (e.g. COM5)...');
      this.port = await navigator.serial.requestPort();
      await this.port.open({ baudRate: 115200 });

      this.connected = true;
      this.keepReading = true;
      this.onStatus?.('connected', 'ESP32 Connected');

      this._readLoop().catch((err) => {
        if (this.keepReading) {
          console.warn('Serial read ended:', err);
          this.disconnect('ESP32 disconnected');
        }
      });
    }

    async disconnect(reason = 'Disconnected') {
      this.keepReading = false;
      this.connected = false;

      try {
        if (this.reader) {
          await this.reader.cancel();
          this.reader.releaseLock();
          this.reader = null;
        }
      } catch {
        // ignore cleanup errors
      }

      try {
        if (this.port) {
          await this.port.close();
          this.port = null;
        }
      } catch {
        // ignore cleanup errors
      }

      this.onStatus?.('disconnected', reason);
    }

    async _readLoop() {
      const decoder = new TextDecoderStream();
      const readableClosed = this.port.readable.pipeTo(decoder.writable);
      this.reader = decoder.readable.getReader();

      let buffer = '';
      try {
        while (this.keepReading) {
          const { value, done } = await this.reader.read();
          if (done) break;
          if (!value) continue;

          buffer += value;
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? '';

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line) continue;
            const parsed = this._parseLine(line);
            if (parsed) {
              this.onData?.(parsed);
            }
          }
        }
      } finally {
        try {
          this.reader?.releaseLock();
        } catch {}
        this.reader = null;
        await readableClosed.catch(() => {});
      }
    }

    _parseLine(line) {
      if (line.startsWith('{') && line.endsWith('}')) {
        try {
          const obj = JSON.parse(line);
          return {
            cm: typeof obj.cm === 'number' ? obj.cm : null,
            state: typeof obj.state === 'string' ? obj.state : null,
          };
        } catch {
          return null;
        }
      }

      const match = line.match(/Distance:\s*([0-9]+(?:\.[0-9]+)?)/i);
      if (match) {
        return { cm: parseFloat(match[1]), state: null };
      }
      if (/no echo|out of range/i.test(line)) {
        return { cm: null, state: null };
      }
      return null;
    }
  }

  ns.Esp32SerialBridge = Esp32SerialBridge;
})(window.PawPulse);
