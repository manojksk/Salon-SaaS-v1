import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, type Content, type FunctionDeclaration } from '@google/genai';
import {
  runScopedAnalyticsTool,
  type WorkspaceSnapshot,
} from './src/lib/analyticsEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ASSISTANT_MODEL = 'gemini-4-hydrogen';

const ASSISTANT_TOOLS: FunctionDeclaration[] = [
  {
    name: 'get_business_summary',
    description:
      'Get salon gross sales, net sales (after 4.7% deduction), GST, service/product/retail revenue breakdown, discounts, expenses, and average ticket for a date range.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        fromDate: { type: Type.STRING, description: 'Start date YYYY-MM-DD (optional)' },
        toDate: { type: Type.STRING, description: 'End date YYYY-MM-DD (optional)' },
      },
    },
  },
  {
    name: 'get_staff_report',
    description:
      'Get per-staff gross sales, net sales, GST, service count, normal incentive, combo incentive, OT pay, and days target met for a date range.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        fromDate: { type: Type.STRING, description: 'Start date YYYY-MM-DD (optional)' },
        toDate: { type: Type.STRING, description: 'End date YYYY-MM-DD (optional)' },
      },
    },
  },
  {
    name: 'get_premium_services_by_staff',
    description: 'Get count of Premium and Combo tier services rendered by each staff member.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        fromDate: { type: Type.STRING, description: 'Start date YYYY-MM-DD (optional)' },
        toDate: { type: Type.STRING, description: 'End date YYYY-MM-DD (optional)' },
      },
    },
  },
  {
    name: 'get_offer_code_performance',
    description: 'Get redemptions, discount given, and gross revenue generated per offer code.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        fromDate: { type: Type.STRING, description: 'Start date YYYY-MM-DD (optional)' },
        toDate: { type: Type.STRING, description: 'End date YYYY-MM-DD (optional)' },
      },
    },
  },
  {
    name: 'get_age_bracket_summary',
    description: 'Get customer count, total spend, and visits grouped by age bracket.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'get_enquiries',
    description: 'Get salon enquiries and conversion funnel counts, optionally filtered by status.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        status: {
          type: Type.STRING,
          description: 'Optional status filter: New, Follow-up, Booked, Converted, Lost',
        },
      },
    },
  },
  {
    name: 'get_appointments',
    description: 'Get appointments and completion/cancellation/no-show analytics for a date range.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        fromDate: { type: Type.STRING, description: 'Start date YYYY-MM-DD (optional)' },
        toDate: { type: Type.STRING, description: 'End date YYYY-MM-DD (optional)' },
        status: { type: Type.STRING, description: 'Optional appointment status filter' },
      },
    },
  },
  {
    name: 'list_staff',
    description: 'List active salon providers with weekday daily targets, weekend daily targets, and incentive rates.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'list_services',
    description: 'List salon service menu items with tier (Regular/Premium/Combo), combo incentive, duration, and INR price.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
];

function extractBearerIdentity(req: Request): { uid: string; email: string } | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
    const payload = JSON.parse(payloadJson) as { user_id?: string; sub?: string; email?: string; exp?: number };
    const uid = payload.user_id || payload.sub;
    if (!uid) return null;
    if (payload.exp && Date.now() / 1000 > payload.exp) return null;
    return { uid, email: payload.email || '' };
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/ping', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'atelier-salon-saas' });
  });

  app.get('/api/assistant/status', (_req: Request, res: Response) => {
    const configured = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
    res.json({
      configured,
      provider: 'gemini',
      model: ASSISTANT_MODEL,
      toolsCount: ASSISTANT_TOOLS.length,
    });
  });

  app.post('/api/pnl/verify', (req: Request, res: Response) => {
    const identity = extractBearerIdentity(req);
    if (!identity) {
      res.status(401).json({ error: 'Authentication required to access Profit & Loss.' });
      return;
    }
    const role = typeof req.body?.role === 'string' ? req.body.role : 'staff';
    if (role !== 'admin' && role !== 'owner') {
      res.status(403).json({
        error: 'Forbidden: Profit & Loss is restricted to Admin and Owner roles.',
      });
      return;
    }
    res.json({ authorized: true, role, uid: identity.uid });
  });

  app.post('/api/assistant', async (req: Request, res: Response) => {
    const identity = extractBearerIdentity(req);
    if (!identity) {
      res.status(401).json({ error: 'Authentication token missing or expired.' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.trim().length === 0) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in AI Studio Secrets.',
      });
      return;
    }

    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!message) {
      res.status(400).json({ error: 'Message prompt is required.' });
      return;
    }

    const snapshot = req.body?.snapshot as WorkspaceSnapshot | undefined;
    if (!snapshot || !snapshot.salon) {
      res.status(400).json({ error: 'Tenant workspace snapshot is required.' });
      return;
    }

    const history = Array.isArray(req.body?.history)
      ? (req.body.history as { role: 'user' | 'model'; text: string }[]).slice(-10)
      : [];

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const contents: Content[] = [
      ...history.map((h) => ({
        role: h.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(h.text || '') }],
      })),
      {
        role: 'user',
        parts: [{ text: message }],
      },
    ];

    const toolsUsed: string[] = [];
    let finalText = '';

    try {
      for (let round = 0; round < 6; round++) {
        const response = await ai.models.generateContent({
          model: ASSISTANT_MODEL,
          contents,
          config: {
            systemInstruction: `You are the operations analyst for "${snapshot.salon.name}" (${snapshot.salon.currency || 'INR'}). Answer strictly using the scoped tools provided. Format all currency values in Indian Rupees (₹) with commas. Keep answers crisp, structured, and factual. Never invent numbers outside tool outputs.`,
            tools: [{ functionDeclarations: ASSISTANT_TOOLS }],
          },
        });

        const calls = response.functionCalls;
        if (calls && calls.length > 0) {
          const modelContent = response.candidates?.[0]?.content;
          if (modelContent) {
            contents.push(modelContent);
          }

          const responseParts = calls.map((call) => {
            const toolName = call.name || '';
            toolsUsed.push(toolName);
            const result = runScopedAnalyticsTool(
              toolName,
              (call.args as Record<string, unknown>) || {},
              snapshot
            );
            return {
              functionResponse: {
                name: toolName,
                response: { result },
              },
            };
          });

          contents.push({
            role: 'user',
            parts: responseParts,
          });
          continue;
        }

        finalText = response.text || 'I could not compute an answer from the available salon records.';
        break;
      }

      if (!finalText) {
        finalText =
          'Reached maximum tool-calling turns (6). Please narrow your date range or question.';
      }

      res.json({
        reply: finalText,
        toolsUsed: Array.from(new Set(toolsUsed)),
      });
    } catch (error) {
      console.error('Assistant API error:', error);
      res.status(500).json({
        error:
          error instanceof Error
            ? `Assistant failed: ${error.message}`
            : 'Assistant failed to process request.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Atelier Salon SaaS server running on http://0.0.0.0:${port}`);
  });
}

void startServer();
