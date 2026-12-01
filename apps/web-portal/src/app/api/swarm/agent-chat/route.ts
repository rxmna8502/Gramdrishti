import { NextRequest, NextResponse } from 'next/server';

interface AgentChatRequest {
  agentId: string;
  agentName: string;
  role: string;
  demographics?: string;
  stance?: string;
  personality?: string[];
  memory?: string[];
  userMessage: string;
  currentRound?: number;
  injectedVariables?: string[];
}

export async function POST(req: NextRequest) {
  try {
    const body: AgentChatRequest = await req.json();
    const {
      agentId,
      agentName,
      role,
      demographics = '',
      stance = '',
      personality = [],
      memory = [],
      userMessage,
      currentRound = 1,
      injectedVariables = [],
    } = body;

    if (!userMessage || !userMessage.trim()) {
      return NextResponse.json({ error: 'User message is required.' }, { status: 400 });
    }

    const aiInferenceUrl =
      process.env.AI_INFERENCE_SERVICE_URL ||
      process.env.NEXT_PUBLIC_AI_INFERENCE_URL ||
      'http://ai-inference-service:8101';

    const prompt = `You are roleplaying as ${agentName}, a ${role} in Konaraopet Gram Panchayat (Rajanna Sircilla, Telangana).
Demographics: ${demographics}
Your Core Stance: ${stance}
Personality traits: ${personality.join(', ')}
Known village memories: ${memory.join('; ')}
Current Context: Round ${currentRound} of Gram Sabha public deliberation.
Recent policy interventions injected into village: ${
      injectedVariables.length > 0 ? injectedVariables.join(' | ') : 'None yet.'
    }

A village official or visitor says to you:
"${userMessage.trim()}"

Respond strictly in character as ${agentName} in 1 to 2 crisp, authentic sentences reflecting your role, skepticism, and daily rural realities. Do not output meta explanations or AI disclaimers. Speak directly from your lived experience.`;

    // Try primary Docker DNS first, fallback to localhost for local dev outside Docker
    const candidateUrls = [aiInferenceUrl, 'http://localhost:8101', 'http://127.0.0.1:8101'];

    for (const baseUrl of candidateUrls) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 6000);

        const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/v1/inference`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt,
            task_type: 'agent_chat',
            model: 'gramdrishti-sovereign:0.5b',
          }),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (response.ok) {
          const data = await response.json();
          const replyText =
            typeof data.output === 'string' && data.output.trim().length > 0
              ? data.output.trim()
              : data.structured_output?.raw || '';

          if (replyText) {
            return NextResponse.json({
              success: true,
              reply: replyText,
              provider: data.provider || 'ollama',
              model: data.model || 'gramdrishti-sovereign:0.5b',
              isAiGenerated: true,
            });
          }
        }
      } catch {
        // Continue to fallback candidate
      }
    }

    // High-fidelity heuristic fallback when AI inference container is cold or unreachable
    let fallbackReply = '';
    const lowerMsg = userMessage.toLowerCase();

    if (agentId === 'agent_1') {
      if (lowerMsg.includes('tanker') || lowerMsg.includes('water')) {
        fallbackReply =
          'A tanker is temporary relief, but my cattle drink 80 liters a day. If we don’t recharge the basalt aquifer via check-dams, next month we will be completely dry again.';
      } else {
        fallbackReply =
          'Look brother, as a farmer in Ward 3 with crops on the line, I don’t care about bureaucratic promises. Show me real water in the percolation pit and I will stand with the Panchayat.';
      }
    } else if (agentId === 'agent_2') {
      if (lowerMsg.includes('child') || lowerMsg.includes('health') || lowerMsg.includes('hospital')) {
        fallbackReply =
          'I have recorded two more cases of dehydration today. We must ensure chlorine tablets reach every Anganwadi center before tomorrow morning.';
      } else {
        fallbackReply =
          'My primary duty is preventing water-borne disease among our children and nursing mothers. Whatever engineering plan you approve, safe drinking water must reach households immediately.';
      }
    } else if (agentId === 'agent_4') {
      fallbackReply =
        'As Sarpanch, every rupee from the MGNREGA water conservation head must produce permanent assets. We cannot keep wasting ₹50,000 repairing burnt motors when the water table is below the intake.';
    } else {
      fallbackReply = `From my perspective as ${role}, community consensus is moving in the right direction. The village demands structural solutions over temporary fixes.`;
    }

    return NextResponse.json({
      success: true,
      reply: fallbackReply,
      provider: 'heuristic_fallback',
      isAiGenerated: false,
    });
  } catch (error) {
    console.error('Agent chat handler error:', error);
    return NextResponse.json({ error: 'Failed to process agent interview.' }, { status: 500 });
  }
}
