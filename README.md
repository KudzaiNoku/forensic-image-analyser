# Forensic Image Analyser

A React-based AI-powered digital forensics tool that performs multi-mode image analysis using Claude Vision (Anthropic). Built for COS783 Digital Forensics 2026.

## What it does

Uploads an image, preprocesses it, and sends it to the Claude Vision API for forensic analysis across four modes:

- **Tampering Detection** – detects signs of digital manipulation using lighting analysis, noise uniformity checks, clone detection, compression consistency, edge artefact detection, and metadata integrity assessment. Returns a verdict (AUTHENTIC / SUSPICIOUS / MANIPULATED) with a confidence score.
- **Object Recognition** – identifies and locates all objects in the image with confidence scores and descriptions.
- **Face Recognition** – detects faces and returns estimated age, emotion, attributes, and forensic notes for each face.
- **Content Analysis** – analyses scene context, flags potentially sensitive content, and assesses forensic relevance.

## Preprocessing pipeline

Before any image reaches the AI, the app runs five checks:
1. MIME type validation
2. File format check (JPEG, PNG, WEBP)
3. File size check
4. Base64 encoding
5. Render test

## Tech stack

- React (Create React App)
- Axios
- Anthropic Claude Vision API (claude-opus-4-5)

## How to run

1. Clone the repo
2. Run `npm install`
3. Create a `.env` file and add `REACT_APP_ANTHROPIC_API_KEY=your_key_here`
4. Run `npm start`
5. Open `http://localhost:3000`

## Contribution to digital forensics

Manual forensic image analysis requires trained analysts and significant time. This tool automates multi-indicator forensic reasoning in seconds, making AI-assisted image forensics accessible and explainable. The per-indicator breakdown serves as a form of Explainable AI (XAI) -- the tool doesn't just return a verdict, it explains why.