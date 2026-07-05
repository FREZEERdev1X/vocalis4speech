import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

const ai = new GoogleGenAI({ 
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
});

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '10mb' }));

function splitTextIntoChunks(text: string, maxLength = 500): string[] {
    const sentences = text.split(/([.!?\n]+)/);
    const chunks: string[] = [];
    let currentChunk = '';

    for (let i = 0; i < sentences.length; i += 2) {
        const sentence = sentences[i] + (sentences[i + 1] || '');
        if (currentChunk.length + sentence.length > maxLength && currentChunk.length > 0) {
            chunks.push(currentChunk.trim());
            currentChunk = '';
        }
        currentChunk += sentence;
    }
    if (currentChunk.trim().length > 0) {
        chunks.push(currentChunk.trim());
    }
    
    return chunks.flatMap(chunk => {
        if (chunk.length > maxLength) {
            const words = chunk.split(' ');
            const subChunks: string[] = [];
            let sub = '';
            for (const word of words) {
                if (sub.length + word.length > maxLength && sub.length > 0) {
                    subChunks.push(sub.trim());
                    sub = '';
                }
                sub += word + ' ';
            }
            if (sub.trim().length > 0) subChunks.push(sub.trim());
            return subChunks;
        }
        return [chunk];
    });
}

app.post('/api/tts/stream', async (req, res) => {
    const { text, voice = 'Kore', emotion, language } = req.body;

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    try {
        if (!text || text.trim().length === 0) {
            throw new Error('Text is empty.');
        }

        const chunks = splitTextIntoChunks(text, 500);

        for (let i = 0; i < chunks.length; i++) {
            const chunkText = chunks[i];
            let prompt = chunkText;
            let directives = [];
            
            if (language && language !== 'auto') directives.push(`Read this in ${language}`);
            if (emotion && emotion !== 'normal') directives.push(`Say it ${emotion}`);

            if (directives.length > 0) {
                prompt = `[${directives.join(', ')}]: ${chunkText}`;
            }

            const response = await ai.models.generateContent({
                model: "gemini-3.1-flash-tts-preview",
                contents: [{ parts: [{ text: prompt }] }],
                config: {
                    responseModalities: ['AUDIO'],
                    speechConfig: {
                        voiceConfig: {
                            prebuiltVoiceConfig: { voiceName: voice },
                        },
                    },
                },
            });

            const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
            if (base64Audio) {
                res.write(`data: ${JSON.stringify({ index: i, total: chunks.length, audio: base64Audio })}\n\n`);
            } else {
                console.error("No audio data found in response for chunk", i);
            }
        }
        res.write(`data: [DONE]\n\n`);
    } catch (err: any) {
        console.error('TTS Error:', err);
        res.write(`data: ${JSON.stringify({ error: err.message || 'Unknown error' })}\n\n`);
    } finally {
        res.end();
    }
});

async function startServer() {
    if (process.env.NODE_ENV !== 'production') {
        const vite = await createViteServer({
            server: { middlewareMode: true },
            appType: 'spa',
        });
        app.use(vite.middlewares);
    } else {
        const distPath = path.join(process.cwd(), 'dist');
        app.use(express.static(distPath));
        app.get('*', (req, res) => {
            res.sendFile(path.join(distPath, 'index.html'));
        });
    }

    app.listen(PORT, '0.0.0.0', () => {
        console.log(`Server running on http://localhost:${PORT}`);
    });
}

startServer();
