/**
 * Web Serial Bridge for ESP32
 * ---------------------------
 * Connects directly to the ESP32 over USB (115200 baud) using the browser's
 * Web Serial API (Chrome / Edge on http://localhost or https://).
 * Properly tears down streams on disconnect so reconnecting never hits
 * "The port is already open", and supports automatic reconnect when replugged.
 */

window.MyVirtualPet = window.MyVirtualPet || {};

(function (ns) {
  class Esp32SerialBridge {
    constructor({ onData, onStatus }) {
      this.onData = onData;
      this.onStatus = onStatus;
      this.port = null;
      this.reader = null;
      this.writer = null;
      this.readableClosed = null;
      this.encoder = new TextEncoder();
      this.keepReading = false;
      this.connected = false;
      this.wantsAutoReconnect = false;
      this._closing = false;

      if (Esp32SerialBridge.isSupported()) {
        navigator.serial.addEventListener('connect', (event) => {
          if (this.wantsAutoReconnect && !this.connected && event.target) {
            setTimeout(() => {
              if (this.wantsAutoReconnect && !this.connected) {
                this._openPort(event.target).catch((err) => {
                  console.warn('Auto-reconnect attempt failed:', err);
                });
              }
            }, 600);
          }
        });
      }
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

      // Make sure any previous session is fully closed first
      if (this.port) {
        await this._cleanupPort();
      }

      this.onStatus?.('connecting', 'Choose your ESP32 port (e.g. COM5)...');
      const selectedPort = await navigator.serial.requestPort();
      this.wantsAutoReconnect = true;
      await this._openPort(selectedPort);
    }

    async _openPort(targetPort) {
      this.port = targetPort;

      // Only call open() if the port is not already open
      if (!this.port.readable && !this.port.writable) {
        await this.port.open({ baudRate: 115200 });
      }

      this.connected = true;
      this.keepReading = true;

      if (this.port.writable && !this.port.writable.locked) {
        this.writer = this.port.writable.getWriter();
      }

      this.onStatus?.('connected', 'ESP32 Connected');

      this._readLoop().catch((err) => {
        if (this.keepReading) {
          console.warn('Serial read ended:', err);
          this.disconnect('Connection Lost - Unable to receive sensor data.', true);
        }
      });
    }

    async send(text) {
      if (!this.connected || !this.writer) return;
      try {
        await this.writer.write(this.encoder.encode(text));
      } catch {
        // Ignore write errors; read loop / watchdog handles disconnect
      }
    }

    async disconnect(reason = 'Disconnected', unexpected = false) {
      if (this._closing) return;
      this._closing = true;
      this.keepReading = false;
      this.connected = false;
      if (!unexpected) {
        this.wantsAutoReconnect = false;
      }

      try {
        await this._cleanupPort();
      } finally {
        this._closing = false;
      }

      this.onStatus?.(unexpected ? 'error' : 'disconnected', reason, { unexpected });
    }

    async _cleanupPort() {
      const port = this.port;

      // 1. Cancel reader and wait for pipeTo() to unlock port.readable
      try {
        if (this.reader) {
          await this.reader.cancel();
        }
      } catch {}

      try {
        if (this.readableClosed) {
          await this.readableClosed.catch(() => {});
          this.readableClosed = null;
        }
      } catch {}

      try {
        if (this.reader) {
          this.reader.releaseLock();
          this.reader = null;
        }
      } catch {
        this.reader = null;
      }

      // 2. Release writer lock so port.writable is unlocked
      try {
        if (this.writer) {
          this.writer.releaseLock();
          this.writer = null;
        }
      } catch {
        this.writer = null;
      }

      // 3. Now safely close the port
      try {
        if (port && (port.readable || port.writable)) {
          await port.close();
        }
      } catch {}

      this.port = null;
    }

    async _readLoop() {
      const decoder = new TextDecoderStream();
      this.readableClosed = this.port.readable.pipeTo(decoder.writable);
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
        if (this.readableClosed) {
          await this.readableClosed.catch(() => {});
          this.readableClosed = null;
        }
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
})(window.MyVirtualPet);
