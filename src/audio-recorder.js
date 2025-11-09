import { LitElement, html, css } from 'lit';

class AudioRecorder extends LitElement {
  static properties = {
    recording: { type: Boolean },
    loading: { type: Boolean }
  };

  static styles = css`
    button {
      margin: 5px;
      padding: 8px 16px;
      font-size: 16px;
      cursor: pointer;
    }
    .container {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1em;
      font-family: Arial, sans-serif;
    }
    h1 {
      margin: 0;
    }
    input {
      padding: 8px;
      width: 100%;
      border-radius: 8px;
      border: 1px solid #ccc;
    }
    canvas {
      width: 100%;
      height: 80px;
      background: #111;
      border-radius: 8px;
      display: block;
    }
    .controls {
      
    }
    .form-group {
      width: 50%;
    }
    .response {
      padding: 10px;
      background-color: #f0f0f0;
      border-radius: 8px;
      font-size: 16px;
      color: #555;
      display: flex;
      flex-direction: row;
      align-items: center;
      gap: 10px;
    }
    .audio {
    }
  `;

  constructor() {
    super();
    this.recording = false;
    this.mediaRecorder = null;
    this.audioChunks = [];
    this.audioBlob = null;
    this.audioUrl = null;
    this.audioContext = null;
    this.analyser = null;
    this.source = null;
    this.animationId = null;
    this.responseText = '';
  }

  async startRecording() {
    try {
      console.log('startRecording', this.recording);
      if (this.recording) return;

      this.audioChunks = [];
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      // 🎛️ Configurar visualizador de audio
      this.audioContext = new AudioContext();
      this.source = this.audioContext.createMediaStreamSource(stream);
      this.analyser = this.audioContext.createAnalyser();
      this.source.connect(this.analyser);

      this.drawWaveform();

      // 🔴 Grabar audio
      this.mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm;codecs=opus'
      });

      this.mediaRecorder.ondataavailable = e => {
        if (e.data && e.data.size > 0) this.audioChunks.push(e.data);
      };

      this.mediaRecorder.onstop = () => {
        this.audioBlob = new Blob(this.audioChunks, { type: 'audio/webm' });
        this.audioUrl = URL.createObjectURL(this.audioBlob);

        // 🧹 Limpieza visual
        cancelAnimationFrame(this.animationId);
        this.audioContext.close();
        this.requestUpdate();
      };

      this.mediaRecorder.start();
      this.recording = true;
      console.log('Recording started...');
    } catch (error) {
      console.error('Error al iniciar grabación:', error);
      alert('No se pudo acceder al micrófono.');
    }
  }

  stopRecording() {
    if (!this.recording) return;
    this.mediaRecorder.stop();
    this.mediaRecorder.stream.getTracks().forEach(track => track.stop());
    this.recording = false;
    console.log('Recording stopped.');
  }

  drawWaveform() {
    const canvas = this.renderRoot.querySelector('#waveform');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dataArray = new Uint8Array(this.analyser.fftSize);
    const draw = () => {
      this.analyser.getByteTimeDomainData(dataArray);
      ctx.fillStyle = '#111';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#4ade80';
      ctx.beginPath();

      const sliceWidth = canvas.width / dataArray.length;
      let x = 0;
      for (let i = 0; i < dataArray.length; i++) {
        const v = dataArray[i] / 128.0;
        const y = (v * canvas.height) / 2;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        x += sliceWidth;
      }
      ctx.lineTo(canvas.width, canvas.height / 2);
      ctx.stroke();

      this.animationId = requestAnimationFrame(draw);
    };
    draw();
  }

  downloadAudio() {
    if (!this.audioBlob) return;
    const a = document.createElement('a');
    a.href = this.audioUrl;
    a.download = 'recording.webm';
    a.click();
  }

  async sendAudio() {
    if (!this.audioBlob) return;
    if (this.loading) return;
    this.responseText = 'Procesando...';
    this.loading = true;
    const formData = new FormData();
    formData.append('token', this.renderRoot.getElementById('token').value);
    formData.append('audio', this.audioBlob, 'recording.webm');

    try {
      const response = await fetch('http://localhost:8000/transcribe', {
        method: 'POST',
        body: formData
      });
      const result = await response.json();
      this.responseText = result.text || result.message || 'Error enviando audio';
      this.loading = false;
    } catch (e) {
      alert('Error enviando audio: ' + e.message);
      this.loading = false;
      this.responseText = 'Error enviando audio';
    }
  }

  render() {
    return html`
      <div class="container">
        <h1>Audio Recorder</h1>
        <div class="form-group">
          <input id="token" type="text" placeholder="Token" />
        </div>
        <canvas id="waveform" width="600" height="80"></canvas>
        <div class="controls">
          <button @click=${this.startRecording} ?disabled=${this.recording}>Grabar</button>
          <button @click=${this.stopRecording} ?disabled=${!this.recording}>Detener</button>
          <button @click=${this.downloadAudio} ?disabled=${!this.audioBlob}>Descargar</button>
          ${this.loading ? html`<button type="button" disabled>Enviando...</button>` : html`<button type="button" @click=${this.sendAudio} ?disabled=${!this.audioBlob}>Enviar</button>`}
        </div>
        <div class="audio">
          ${this.audioUrl ? html`<audio controls src=${this.audioUrl}></audio>` : ''}
        </div>
        <div class="response">
          <h3>Respuesta:</h3>
          <p>${this.responseText}</p>
        </div>
      </div>
    `;
  }
}

customElements.define('audio-recorder', AudioRecorder);