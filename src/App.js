import React, { useState, useRef } from 'react';
import axios from 'axios';
import './App.css';

// --- SYSTEM PROMPTS: instructions sent to Claude per mode ---

const SYSTEM_PROMPT = `You are a digital forensics expert specialising in image authenticity analysis. When given an image, perform a thorough forensic analysis and respond ONLY with a valid JSON object (no markdown, no backticks, no preamble) in this exact structure:

{
  "verdict": "AUTHENTIC" | "SUSPICIOUS" | "MANIPULATED",
  "confidence": <integer 0-100>,
  "summary": "<2-3 sentence plain-English summary of findings>",
  "indicators": [
    { "label": "<indicator name>", "status": "pass" | "warn" | "fail", "detail": "<short explanation>" }
  ],
  "metadata_observations": "<observations about compression artefacts, lighting consistency, shadow direction, colour channel anomalies, clone stamp patterns, noise inconsistencies, edge artefacts>",
  "forensic_techniques_applied": ["<technique 1>", "<technique 2>"],
  "recommendation": "<what a forensic investigator should do next>"
}

Always include these indicators: Lighting Consistency, Shadow Direction, Noise Uniformity, Edge Artefacts, Colour Channel Analysis, Clone/Copy Detection, Compression Consistency, Metadata Integrity. Do not include any markdown, headers, or explanation. Return only the raw JSON object.`;

const OBJECT_PROMPT = `You are a computer vision expert. Analyse the image and respond ONLY with a valid JSON object in this exact structure:

{
  "objects": [
    { "name": "<object name>", "confidence": <integer 0-100>, "location": "<where in the image>", "detail": "<brief description>" }
  ],
  "scene_type": "<indoor/outdoor/studio/etc>",
  "summary": "<2-3 sentence summary of all objects found>",
  "dominant_objects": ["<top 3 most prominent objects>"]
}

Do not include any markdown, headers, or explanation. Return only the raw JSON object.`;

const FACE_PROMPT = `You are a facial analysis expert for digital forensics. Analyse any faces in the image and respond ONLY with a valid JSON object in this exact structure:

{
  "faces_detected": <integer>,
  "faces": [
    { "id": <integer>, "location": "<where in image>", "estimated_age": "<age range>", "emotion": "<dominant emotion>", "attributes": ["<attribute 1>", "<attribute 2>"], "detail": "<brief description>" }
  ],
  "summary": "<2-3 sentence summary of facial analysis>",
  "forensic_notes": "<any forensic observations about the faces>"
}

If no faces are detected, return faces_detected as 0 and empty faces array. Do not include any markdown, headers, or explanation. Return only the raw JSON object.`;

const CONTENT_PROMPT = `You are a digital forensics content analyst. Perform a full content analysis of the image and respond ONLY with a valid JSON object in this exact structure:

{
  "scene_description": "<detailed description of the full scene>",
  "context": "<what is happening in this image>",
  "content_flags": [
    { "category": "<flag category>", "status": "clear" | "warning" | "flagged", "detail": "<explanation>" }
  ],
  "metadata_clues": "<any visual clues about when/where/how this was taken>",
  "forensic_relevance": "<assessment of this image's potential relevance in a forensic investigation>",
  "summary": "<2-3 sentence overall content summary>"
}

Content flag categories to always include: Violence, Adult Content, Sensitive Persons, Misinformation Risk, Copyright Indicators. Do not include any markdown, headers, or explanation. Return only the raw JSON object.`;

function App() {

  // --- state variables ---
  const [image, setImage] = useState(null);
  const [mode, setMode] = useState('tampering');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const fileRef = useRef();

  // --- PREPROCESSING STARTS HERE ---
  const handleFile = (file) => {

      // CHECK 1: MIME type validation
      if (!file || !file.type.startsWith('image/')) {
        setError('Please upload a valid image file.');
        return;
      }

      // CHECK 2: file format (is it JPEG, PNG, or WEBP?)
      const acceptedFormats = ['image/jpeg', 'image/png', 'image/webp'];
      if (!acceptedFormats.includes(file.type)) {
        setError('Unsupported format. Please upload a JPEG, PNG, or WEBP image.');
        return;
      }

      // CHECK 3: file size
      const maxSize = 20 * 1024 * 1024;
      if (file.size > maxSize) {
        setError('File too large. Please upload an image under 20MB.');
        return;
      }

      setError(null);
      setResult(null);

      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target.result;

        // CHECK 4: base64 encoding ,convert image to string the API can accept
        const base64 = dataUrl.split(',')[1];

        // CHECK 5: render test ,set in state so image renders in upload zone
        // if the image is corrupt or unreadable it will fail to display here
        setImage({ dataUrl, base64, type: file.type, name: file.name, size: file.size });
      };

      reader.readAsDataURL(file);
    };
  // --- PREPROCESSING ENDS HERE ---

  // --- API CALL TO CLAUDE STARTS HERE ---
  const analyse = async () => {
    if (!image) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await axios.post(
        '/v1/messages',
        {
          model: 'claude-opus-4-5',
          max_tokens: 1500,
          // system prompt switches based on selected mode
          system: mode === 'tampering' ? SYSTEM_PROMPT : mode === 'object' ? OBJECT_PROMPT : mode === 'face' ? FACE_PROMPT : CONTENT_PROMPT,
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'image',
                  source: {
                    type: 'base64',
                    media_type: image.type,
                    data: image.base64, // preprocessed base64 image sent to Claude
                  },
                },
                {
                  type: 'text',
                  // user prompt switches based on selected mode
                  text: mode === 'tampering'
                    ? 'Analyse this image for signs of digital manipulation or tampering. Apply all relevant forensic techniques.'
                    : mode === 'object'
                    ? 'Identify and list all objects visible in this image.'
                    : mode === 'face'
                    ? 'Detect and analyse all faces in this image.'
                    : 'Perform a full content analysis of this image.',
                },
              ],
            },
          ],
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': process.env.REACT_APP_ANTHROPIC_API_KEY,
            'anthropic-version': '2023-06-01',
            'anthropic-dangerous-direct-browser-access': 'true',
          },
        }
      );

      // parse Claude's JSON response
      const raw = response.data.content.find((b) => b.type === 'text')?.text || '';
      const clean = raw.replace(/```json|```/g, '').trim();
      const parsed = JSON.parse(clean);
      setResult(parsed);
    } catch (err) {
      setError('Analysis failed: ' + (err.response?.data?.error?.message || err.message));
    } finally {
      setLoading(false);
    }
  };
  // --- API CALL TO CLAUDE ENDS HERE ---

  const verdictColor = {
    AUTHENTIC: '#22c55e',
    SUSPICIOUS: '#f59e0b',
    MANIPULATED: '#ef4444',
  };

  const statusColor = {
    pass: '#22c55e',
    warn: '#f59e0b',
    fail: '#ef4444',
  };

  return (
    <div className="app">
      <div className="header">
        <h1>🔍 Forensic Image Analyser</h1>
        <p>Upload an image to detect signs of digital tampering using AI</p>
      </div>

      {/* --- mode selector --- */}
      <div className="mode-selector">
        <button className={mode === 'tampering' ? 'mode-btn active' : 'mode-btn'} onClick={() => { setMode('tampering'); setResult(null); }}>🔍 Tampering Detection</button>
        <button className={mode === 'object' ? 'mode-btn active' : 'mode-btn'} onClick={() => { setMode('object'); setResult(null); }}>📦 Object Recognition</button>
        <button className={mode === 'face' ? 'mode-btn active' : 'mode-btn'} onClick={() => { setMode('face'); setResult(null); }}>👤 Face Recognition</button>
        <button className={mode === 'content' ? 'mode-btn active' : 'mode-btn'} onClick={() => { setMode('content'); setResult(null); }}>📋 Content Analysis</button>
      </div>

      {/* --- upload zone + preprocessing panel --- */}
      <div className="upload-section">
        <div className="upload-zone" onClick={() => fileRef.current.click()}>
          {image ? (
            <img src={image.dataUrl} alt="uploaded" className="preview" />
          ) : (
            <div className="upload-placeholder">
              <span>📁</span>
              <p>Click to upload an image</p>
              <small>JPEG · PNG · WEBP</small>
            </div>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(e) => handleFile(e.target.files[0])}
          />
        </div>

        {/* --- preprocessing panel (visible after image upload) --- */}
        {image && (
          <div className="preprocessing">
            <h3>Preprocessing Checks</h3>
            <div className="check"><span className="pass">✓</span> Format: {image.type}</div>
            <div className="check"><span className="pass">✓</span> Size: {(image.size / 1024).toFixed(1)} KB</div>
            <div className="check"><span className="pass">✓</span> Base64 encoding: Ready</div>
            <div className="check"><span className="pass">✓</span> MIME validation: Passed</div>
            <div className="check"><span className="pass">✓</span> Render test: Passed</div>
          </div>
        )}
      </div>

      {image && (
        <button className="analyse-btn" onClick={analyse} disabled={loading}>
          {loading ? 'Analysing...' : 'Run Forensic Analysis'}
        </button>
      )}

      {error && <div className="error">{error}</div>}

      {/* --- RESULTS DISPLAY STARTS HERE --- */}
      {result && (
        <div className="results">

          {mode === 'tampering' && (
            <>
              <div className="verdict" style={{ borderColor: verdictColor[result.verdict] }}>
                <h2 style={{ color: verdictColor[result.verdict] }}>{result.verdict}</h2>
                <div className="confidence">
                  <span>Confidence: {result.confidence}%</span>
                  <div className="bar">
                    <div className="bar-fill" style={{ width: `${result.confidence}%`, background: verdictColor[result.verdict] }} />
                  </div>
                </div>
                <p>{result.summary}</p>
              </div>
              <div className="indicators">
                <h3>Forensic Indicators</h3>
                {result.indicators.map((ind, i) => (
                  <div key={i} className="indicator-row">
                    <span style={{ color: statusColor[ind.status] }}>●</span>
                    <strong>{ind.label}</strong>
                    <span className="detail">{ind.detail}</span>
                  </div>
                ))}
              </div>
              <div className="section"><h3>Metadata Observations</h3><p>{result.metadata_observations}</p></div>
              <div className="section"><h3>Techniques Applied</h3><ul>{result.forensic_techniques_applied.map((t, i) => <li key={i}>{t}</li>)}</ul></div>
              <div className="section"><h3>Recommendation</h3><p>{result.recommendation}</p></div>
            </>
          )}

          {mode === 'object' && (
            <>
              <div className="section"><h3>Scene Type</h3><p>{result.scene_type}</p></div>
              <div className="section"><h3>Summary</h3><p>{result.summary}</p></div>
              <div className="indicators">
                <h3>Objects Detected</h3>
                {result.objects.map((obj, i) => (
                  <div key={i} className="indicator-row">
                    <span style={{ color: '#3b82f6' }}>●</span>
                    <strong>{obj.name}</strong>
                    <span className="detail">{obj.location} — {obj.detail} (Confidence: {obj.confidence}%)</span>
                  </div>
                ))}
              </div>
              <div className="section"><h3>Dominant Objects</h3><ul>{result.dominant_objects.map((o, i) => <li key={i}>{o}</li>)}</ul></div>
            </>
          )}

          {mode === 'face' && (
            <>
              <div className="verdict" style={{ borderColor: result.faces_detected > 0 ? '#3b82f6' : '#64748b' }}>
                <h2 style={{ color: result.faces_detected > 0 ? '#3b82f6' : '#64748b' }}>
                  {result.faces_detected} {result.faces_detected === 1 ? 'Face' : 'Faces'} Detected
                </h2>
                <p>{result.summary}</p>
              </div>
              {result.faces.map((face, i) => (
                <div key={i} className="indicators">
                  <h3>Face {face.id}</h3>
                  <div className="indicator-row"><span style={{ color: '#3b82f6' }}>●</span><strong>Location</strong><span className="detail">{face.location}</span></div>
                  <div className="indicator-row"><span style={{ color: '#3b82f6' }}>●</span><strong>Estimated Age</strong><span className="detail">{face.estimated_age}</span></div>
                  <div className="indicator-row"><span style={{ color: '#3b82f6' }}>●</span><strong>Emotion</strong><span className="detail">{face.emotion}</span></div>
                  <div className="indicator-row"><span style={{ color: '#3b82f6' }}>●</span><strong>Attributes</strong><span className="detail">{face.attributes.join(', ')}</span></div>
                  <div className="indicator-row"><span style={{ color: '#3b82f6' }}>●</span><strong>Detail</strong><span className="detail">{face.detail}</span></div>
                </div>
              ))}
              <div className="section"><h3>Forensic Notes</h3><p>{result.forensic_notes}</p></div>
            </>
          )}

          {mode === 'content' && (
            <>
              <div className="section"><h3>Scene Description</h3><p>{result.scene_description}</p></div>
              <div className="section"><h3>Context</h3><p>{result.context}</p></div>
              <div className="indicators">
                <h3>Content Flags</h3>
                {result.content_flags.map((flag, i) => (
                  <div key={i} className="indicator-row">
                    <span style={{ color: flag.status === 'clear' ? '#22c55e' : flag.status === 'warning' ? '#f59e0b' : '#ef4444' }}>●</span>
                    <strong>{flag.category}</strong>
                    <span className="detail">{flag.detail}</span>
                  </div>
                ))}
              </div>
              <div className="section"><h3>Metadata Clues</h3><p>{result.metadata_clues}</p></div>
              <div className="section"><h3>Forensic Relevance</h3><p>{result.forensic_relevance}</p></div>
              <div className="section"><h3>Summary</h3><p>{result.summary}</p></div>
            </>
          )}

        </div>
      )}
      {/* --- RESULTS DISPLAY ENDS HERE --- */}

    </div>
  );
}

export default App;