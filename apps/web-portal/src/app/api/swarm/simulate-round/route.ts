import { NextRequest, NextResponse } from 'next/server';

interface SimulateRoundRequest {
  round: number;
  injectedVariables: string[];
  recentPosts?: Array<{ agentName: string; content: string }>;
  agents?: Array<{
    id: string;
    name: string;
    role: string;
    handle: string;
    avatar: string;
    stance: string;
    skepticism: number;
  }>;
}

export async function POST(req: NextRequest) {
  try {
    const body: SimulateRoundRequest = await req.json();
    const { round, injectedVariables = [], agents = [] } = body;

    const aiInferenceUrl =
      process.env.AI_INFERENCE_SERVICE_URL ||
      process.env.NEXT_PUBLIC_AI_INFERENCE_URL ||
      'http://ai-inference-service:8101';

    const latestVariable = injectedVariables[injectedVariables.length - 1] || 'Standard village deliberation';

    // Formulate a structured prompt asking for a reaction from 2 village personas
    const prompt = `Task: Rural Village Deliberation Swarm Simulation.
Village: Konaraopet Gram Panchayat (Rajanna Sircilla, Telangana).
Round: ${round}.
Latest Policy Intervention / Event: "${latestVariable}".
Prior Village Context: Deep groundwater depletion in Deccan basalt aquifer, pump cavitation, community deliberation between temporary pump repairs vs ₹3.8L MGNREGA percolation check-dam.

Generate 2 distinct social posts from village stakeholders reacting to this event.
Respond strictly in JSON format as an array of 2 objects:
[
  {
    "agentId": "agent_1",
    "agentName": "Ramesh Patil",
    "role": "Smallholder Farmer",
    "handle": "@farmer_ramesh3",
    "avatar": "RP",
    "content": "Short authentic rural reaction (1-2 sentences)",
    "sentimentScore": -0.4,
    "likes": 45,
    "shares": 12,
    "replies": 4
  },
  {
    "agentId": "agent_4",
    "agentName": "Devidas Shinde",
    "role": "Gram Panchayat Sarpanch",
    "handle": "@sarpanch_devidas",
    "avatar": "DS",
    "content": "Short administrative leadership response (1-2 sentences)",
    "sentimentScore": 0.7,
    "likes": 62,
    "shares": 24,
    "replies": 7
  }
]`;

    const candidateUrls = [aiInferenceUrl, 'http://localhost:8101', 'http://127.0.0.1:8101'];

    for (const baseUrl of candidateUrls) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 7000);

        const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/v1/inference`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt,
            task_type: 'swarm_simulation',
            model: 'gramdrishti-sovereign:0.5b',
          }),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (response.ok) {
          const data = await response.json();
          const raw = typeof data.output === 'string' ? data.output : data.structured_output?.raw || '';
          
          // Try parsing JSON array from LLM response
          const jsonMatch = raw.match(/\[[\s\S]*\]/);
          if (jsonMatch) {
            try {
              const parsedPosts = JSON.parse(jsonMatch[0]);
              if (Array.isArray(parsedPosts) && parsedPosts.length > 0) {
                const formattedPosts = parsedPosts.map((p: any, idx: number) => ({
                  id: `post_ai_${round}_${Date.now()}_${idx}`,
                  round,
                  agentId: p.agentId || (idx === 0 ? 'agent_1' : 'agent_4'),
                  agentName: p.agentName || (idx === 0 ? 'Ramesh Patil' : 'Devidas Shinde'),
                  role: p.role || (idx === 0 ? 'Smallholder Farmer' : 'Gram Panchayat Sarpanch'),
                  handle: p.handle || (idx === 0 ? '@farmer_ramesh3' : '@sarpanch_devidas'),
                  avatar: p.avatar || (idx === 0 ? 'RP' : 'DS'),
                  timestamp: `Simulated Day ${round} · Live Inference`,
                  content: p.content || raw.slice(0, 160),
                  sentimentScore: typeof p.sentimentScore === 'number' ? p.sentimentScore : 0.2,
                  likes: typeof p.likes === 'number' ? p.likes : Math.floor(Math.random() * 50) + 20,
                  shares: typeof p.shares === 'number' ? p.shares : Math.floor(Math.random() * 20) + 5,
                  replies: typeof p.replies === 'number' ? p.replies : Math.floor(Math.random() * 10) + 1,
                  isAiGenerated: true,
                }));

                return NextResponse.json({
                  success: true,
                  posts: formattedPosts,
                  isAiGenerated: true,
                  provider: data.provider || 'ollama',
                });
              }
            } catch {
              // JSON parse error, fall through
            }
          }
        }
      } catch {
        // Fallback candidate
      }
    }

    // Dynamic contextual fallback posts based on round and variables
    const isWaterOrMGNREGA =
      latestVariable.toLowerCase().includes('mgnrega') ||
      latestVariable.toLowerCase().includes('percolation') ||
      latestVariable.toLowerCase().includes('tanker');

    const fallbackPosts = [
      {
        id: `post_fb_${round}_1`,
        round,
        agentId: round % 2 === 0 ? 'agent_3' : 'agent_1',
        agentName: round % 2 === 0 ? 'Kisan Babar' : 'Ramesh Patil',
        handle: round % 2 === 0 ? '@kisan_irrigation' : '@farmer_ramesh3',
        avatar: round % 2 === 0 ? 'KB' : 'RP',
        role: round % 2 === 0 ? 'Borewell Operator' : 'Smallholder Farmer',
        timestamp: `Simulated Day ${round} · Consensus Stage`,
        content: isWaterOrMGNREGA
          ? `Regarding "${latestVariable}": If this intervention guarantees recharge into the fractured basalt zone, we will mobilize our youth for community excavation.`
          : `We heard the update regarding "${latestVariable}". We need the Gram Sabha to verify how this impacts Ward 3 tail-end water access.`,
        sentimentScore: isWaterOrMGNREGA ? 0.65 : -0.1,
        likes: 54,
        shares: 19,
        replies: 6,
        isAiGenerated: false,
      },
      {
        id: `post_fb_${round}_2`,
        round,
        agentId: round % 2 === 0 ? 'agent_4' : 'agent_6',
        agentName: round % 2 === 0 ? 'Devidas Shinde' : 'Er. Anand Kulkarni',
        handle: round % 2 === 0 ? '@sarpanch_devidas' : '@jjm_engineer',
        avatar: round % 2 === 0 ? 'DS' : 'AK',
        role: round % 2 === 0 ? 'Gram Panchayat Sarpanch' : 'JJM Technical Engineer',
        timestamp: `Simulated Day ${round} · Administrative Action`,
        content: isWaterOrMGNREGA
          ? `Work order draft prepared for nala check-dam desilting. Technical sanction aligned with state rural development guidelines.`
          : `Field team has mapped the hydrogeological coordinates. Proceeding with structured implementation under Gram Panchayat oversight.`,
        sentimentScore: 0.78,
        likes: 71,
        shares: 32,
        replies: 9,
        isAiGenerated: false,
      },
    ];

    return NextResponse.json({
      success: true,
      posts: fallbackPosts,
      isAiGenerated: false,
      provider: 'contextual_engine',
    });
  } catch (error) {
    console.error('Simulate round error:', error);
    return NextResponse.json({ error: 'Failed to simulate round.' }, { status: 500 });
  }
}
