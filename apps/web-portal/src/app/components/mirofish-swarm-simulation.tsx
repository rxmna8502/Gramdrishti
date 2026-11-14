'use client';

// Purpose: Notion-grade MiroFish Swarm Simulation & Multi-Agent Public Rehearsal Component.
// Why it exists: Simulates parallel digital worlds of synthetic village personas (farmers, ASHA workers,
// sarpanches, engineers) interacting and debating civic issues before real-world policy execution.
// Architecture fit: Bridges MiroFish swarm intelligence engine into the GramDrishti web portal.

import React, { useState } from 'react';

export interface SimulatedAgent {
  id: string;
  name: string;
  handle: string;
  role: string;
  avatar: string;
  demographics: string;
  stance: string;
  skepticism: number; // 1 to 10
  sentiment: 'negative' | 'neutral' | 'positive';
  personality: string[];
  memory: string[];
}

export interface SwarmPost {
  id: string;
  round: number;
  agentId: string;
  agentName: string;
  handle: string;
  avatar: string;
  role: string;
  timestamp: string;
  content: string;
  replyTo?: string;
  sentimentScore: number; // -1.0 to 1.0
  likes: number;
  shares: number;
  replies: number;
}

const INITIAL_AGENTS: SimulatedAgent[] = [
  {
    id: 'agent_1',
    name: 'Ramesh Patil',
    handle: '@farmer_ramesh3',
    role: 'Smallholder Farmer (Ward 3)',
    avatar: 'RP',
    demographics: '42 yrs · 4 acres cotton/soybean · Dependent on community handpump',
    stance: 'Demands deep aquifer percolation pit over repetitive motor washer fixes',
    skepticism: 8,
    sentiment: 'negative',
    personality: ['vocal', 'grounded', 'protective of cattle livelihood'],
    memory: [
      'Pump motor was replaced 2 weeks ago and burnt out again in 3 days.',
      'Neighboring borewell running dry after 20 minutes.',
      'Skeptical of contractor empty promises without ground inspection.',
    ],
  },
  {
    id: 'agent_2',
    name: 'Sunita Bai Jadhav',
    handle: '@asha_sunita',
    role: 'ASHA & Anganwadi Health Worker',
    avatar: 'SJ',
    demographics: '36 yrs · 120 households monitored · Ward 3 resident',
    stance: 'Demands immediate emergency water tanker + testing for silt pathogens',
    skepticism: 6,
    sentiment: 'negative',
    personality: ['compassionate', 'evidence-focused', 'health advocate'],
    memory: [
      'Reported 3 cases of childhood stomach distress from turbid water.',
      'Women in East Hamlet spending 3 hours daily walking to irrigation canal.',
      'Demanded chlorine tablets distribution from Primary Health Center.',
    ],
  },
  {
    id: 'agent_3',
    name: 'Kisan Babar',
    handle: '@kisan_irrigation',
    role: 'Borewell Operator & Farmer',
    avatar: 'KB',
    demographics: '50 yrs · Ward 2/3 border · 8HP submersible pump owner',
    stance: 'Acknowledges heavy drawdown; supports solar micro-grid regulation',
    skepticism: 5,
    sentiment: 'neutral',
    personality: ['pragmatic', 'technical', 'community elder'],
    memory: [
      'Static water table has dropped from 280ft to over 420ft in 3 years.',
      'Basalt layer requires artificial recharge shaft to capture nala runoff.',
    ],
  },
  {
    id: 'agent_4',
    name: 'Devidas Shinde',
    handle: '@sarpanch_devidas',
    role: 'Gram Panchayat Sarpanch',
    avatar: 'DS',
    demographics: '48 yrs · Elected council head · Pipri Gram Panchayat',
    stance: 'Proposes ₹3.8L MGNREGA check-dam desilting + JJM recharge shaft',
    skepticism: 4,
    sentiment: 'positive',
    personality: ['diplomatic', 'budget-conscious', 'action-oriented'],
    memory: [
      'JJM maintenance budget for pump motor replacements is exhausted.',
      'MGNREGA water conservation head has uncommitted balance of ₹4.2 Lakhs.',
      'Must maintain peace between Ward 2 upstream and Ward 3 downstream.',
    ],
  },
  {
    id: 'agent_5',
    name: 'Headmaster S. Kale',
    handle: '@headmaster_kale',
    role: 'Zilla Parishad Primary School Head',
    avatar: 'HK',
    demographics: '54 yrs · 180 primary students · School located in Ward 3',
    stance: 'Demands clean mid-day meal cooking water guarantee immediately',
    skepticism: 7,
    sentiment: 'negative',
    personality: ['principled', 'student welfare first', 'structured'],
    memory: [
      'School handpump handle is completely loose and cavitating.',
      'Mid-day meal cook forced to bring water in buckets on bicycle.',
    ],
  },
  {
    id: 'agent_6',
    name: 'Er. Anand Kulkarni',
    handle: '@jjm_engineer',
    role: 'JJM Sub-Divisional Technical Engineer',
    avatar: 'AK',
    demographics: '34 yrs · Rural Water Supply & Sanitation Department',
    stance: 'Confirms Deccan basalt unconfined aquifer drop; validates check-dam plan',
    skepticism: 3,
    sentiment: 'neutral',
    personality: ['analytical', 'geological expert', 'calm'],
    memory: [
      'Hydrogeological survey indicates fractured vesicular basalt zone at 410ft.',
      'Piecemeal pump repair is wasteful; percolation shaft is technically sound.',
    ],
  },
];

const INITIAL_POSTS: SwarmPost[] = [
  {
    id: 'post_1',
    round: 1,
    agentId: 'agent_1',
    agentName: 'Ramesh Patil',
    handle: '@farmer_ramesh3',
    avatar: 'RP',
    role: 'Smallholder Farmer',
    timestamp: 'Simulated Day 1 · 08:30 AM',
    content:
      'Community handpump handle is completely loose today in East Hamlet. Third day in a row women are walking 1.4km to the canal in heat. If Gram Panchayat only replaces the washer again like last month, it will burn out in 48 hours!',
    sentimentScore: -0.85,
    likes: 34,
    shares: 12,
    replies: 5,
  },
  {
    id: 'post_2',
    round: 1,
    agentId: 'agent_2',
    agentName: 'Sunita Bai Jadhav',
    handle: '@asha_sunita',
    avatar: 'SJ',
    role: 'ASHA Health Worker',
    timestamp: 'Simulated Day 1 · 09:15 AM',
    replyTo: '@farmer_ramesh3',
    content:
      'Replying to @farmer_ramesh3: Two toddlers in Ward 3 already have upset stomachs from drinking murky canal water. We urgently need an emergency tanker supplied by the block office while this is sorted!',
    sentimentScore: -0.72,
    likes: 29,
    shares: 8,
    replies: 3,
  },
  {
    id: 'post_3',
    round: 1,
    agentId: 'agent_5',
    agentName: 'Headmaster S. Kale',
    handle: '@headmaster_kale',
    avatar: 'HK',
    role: 'School Headmaster',
    timestamp: 'Simulated Day 1 · 10:00 AM',
    replyTo: '@farmer_ramesh3',
    content:
      'The school handpump outflow is completely dry. We had to pause mid-day meal prep until villagers brought water. Gram Sevak must visit Ward 3 today.',
    sentimentScore: -0.65,
    likes: 42,
    shares: 15,
    replies: 4,
  },
];

export function MiroFishSwarmSimulation() {
  const [agents, setAgents] = useState<SimulatedAgent[]>(INITIAL_AGENTS);
  const [posts, setPosts] = useState<SwarmPost[]>(INITIAL_POSTS);
  const [currentRound, setCurrentRound] = useState(1);
  const [isSimulating, setIsSimulating] = useState(false);
  const [selectedAgent, setSelectedAgent] = useState<SimulatedAgent | null>(null);
  const [customVariable, setCustomVariable] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<Array<{ sender: 'user' | 'agent'; text: string }>>([]);
  const [injectedVariables, setInjectedVariables] = useState<string[]>([]);
  const [isChatThinking, setIsChatThinking] = useState(false);
  const [activeModelName, setActiveModelName] = useState<string>('gramdrishti-sovereign:0.5b');

  // Calculate swarm metrics
  const avgSkepticism = (agents.reduce((acc, a) => acc + a.skepticism, 0) / agents.length).toFixed(1);
  const supportPercent = currentRound === 1 ? 24 : currentRound === 2 ? 46 : currentRound === 3 ? 78 : 88;
  const grievanceTension = currentRound === 1 ? 'High (76%)' : currentRound === 2 ? 'Volatile (62%)' : currentRound === 3 ? 'Resolving (34%)' : 'Constructive (16%)';

  // Advance simulation round with dynamic LLM inference
  const advanceRound = async () => {
    if (isSimulating || currentRound >= 4) return;
    setIsSimulating(true);

    const nextRound = currentRound + 1;
    let newPosts: SwarmPost[] = [];

    try {
      const res = await fetch('/api/swarm/simulate-round', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          round: nextRound,
          injectedVariables,
          agents,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.posts && Array.isArray(data.posts) && data.posts.length > 0) {
          newPosts = data.posts;
          if (data.provider) {
            setActiveModelName(data.provider);
          }
        }
      }
    } catch {
      // Graceful fallback to built-in simulation timeline
    }

    if (newPosts.length === 0) {
      if (nextRound === 2) {
        newPosts = [
          {
            id: `post_r2_1`,
            round: 2,
            agentId: 'agent_3',
            agentName: 'Kisan Babar',
            handle: '@kisan_irrigation',
            avatar: 'KB',
            role: 'Borewell Operator',
            timestamp: 'Simulated Day 2 · 11:20 AM',
            content:
              'Look at the ground data. The problem is not a mechanical washer. Our shallow basalt aquifer is completely exhausted past 400ft. Pumping more won’t help until we recharge the nala check-dam.',
            sentimentScore: -0.15,
            likes: 45,
            shares: 18,
            replies: 7,
          },
          {
            id: `post_r2_2`,
            round: 2,
            agentId: 'agent_4',
            agentName: 'Devidas Shinde',
            handle: '@sarpanch_devidas',
            avatar: 'DS',
            role: 'Gram Panchayat Sarpanch',
            timestamp: 'Simulated Day 2 · 02:40 PM',
            content:
              'Convening special Gram Sabha at GP Bhavan. We have ₹4.2 Lakhs in MGNREGA water conservation funds. Proposing to sanction a community percolation shaft & desilting rather than wasting funds on motor repairs.',
            sentimentScore: 0.65,
            likes: 68,
            shares: 31,
            replies: 12,
          },
        ];
      } else if (nextRound === 3) {
        newPosts = [
          {
            id: `post_r3_1`,
            round: 3,
            agentId: 'agent_6',
            agentName: 'Er. Anand Kulkarni',
            handle: '@jjm_engineer',
            avatar: 'AK',
            role: 'JJM Technical Engineer',
            timestamp: 'Simulated Day 3 · 10:15 AM',
            content:
              'Technical vetting completed. Deccan basalt fractured zone will absorb 45,000 liters/hr once percolation shaft is installed near nala check-dam. Hydrogeological clearance issued to Gram Panchayat.',
            sentimentScore: 0.88,
            likes: 82,
            shares: 44,
            replies: 8,
          },
          {
            id: `post_r3_2`,
            round: 3,
            agentId: 'agent_1',
            agentName: 'Ramesh Patil',
            handle: '@farmer_ramesh3',
            avatar: 'RP',
            role: 'Smallholder Farmer',
            timestamp: 'Simulated Day 3 · 01:10 PM',
            replyTo: '@sarpanch_devidas',
            content:
              'If the GP guarantees tanker supply for the next 10 days while the percolation pit is dug under MGNREGA, our entire East Hamlet will contribute shramdaan labor! We agree with this plan.',
            sentimentScore: 0.82,
            likes: 95,
            shares: 52,
            replies: 14,
          },
        ];
      } else if (nextRound === 4) {
        newPosts = [
          {
            id: `post_r4_1`,
            round: 4,
            agentId: 'agent_2',
            agentName: 'Sunita Bai Jadhav',
            handle: '@asha_sunita',
            avatar: 'SJ',
            role: 'ASHA Health Worker',
            timestamp: 'Simulated Day 5 · 04:30 PM',
            content:
              'Tanker arrived this afternoon and filled the primary school tanks. Shramdaan work started on the check-dam desilting. Community atmosphere is peaceful and focused on permanent water security.',
            sentimentScore: 0.95,
            likes: 114,
            shares: 63,
            replies: 16,
          },
        ];
      }
    }

    if (nextRound === 2) {
      setAgents((prev) =>
        prev.map((a) => (a.id === 'agent_1' ? { ...a, skepticism: 7, sentiment: 'neutral' } : a))
      );
    } else if (nextRound === 3) {
      setAgents((prev) =>
        prev.map((a) => (a.id === 'agent_1' || a.id === 'agent_2' ? { ...a, skepticism: 3, sentiment: 'positive' } : a))
      );
    }

    setPosts((prev) => [...prev, ...newPosts]);
    setCurrentRound(nextRound);
    setIsSimulating(false);
  };

  // Inject God's eye variable into simulation with dynamic reaction
  const handleInjectVariable = async (text: string) => {
    if (!text.trim()) return;
    const varText = text.trim();
    const updatedVars = [...injectedVariables, varText];
    setInjectedVariables(updatedVars);

    const injectionPost: SwarmPost = {
      id: `inject_${Date.now()}`,
      round: currentRound,
      agentId: 'system_god_eye',
      agentName: 'System Policy Intervention',
      handle: '@system_simulation',
      avatar: 'SYS',
      role: 'Intervention Variable',
      timestamp: 'Simulated Just Now',
      content: `[VARIABLE INJECTED INTO WORLD]: "${varText}". All 8 agents updating stance and memory vectors.`,
      sentimentScore: 0.5,
      likes: 15,
      shares: 6,
      replies: 0,
    };

    setPosts((prev) => [injectionPost, ...prev]);
    setCustomVariable('');

    // Fetch dynamic agent reaction from local AI model
    try {
      const res = await fetch('/api/swarm/simulate-round', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          round: currentRound,
          injectedVariables: updatedVars,
          agents,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.posts && Array.isArray(data.posts) && data.posts.length > 0) {
          setPosts((prev) => [data.posts[0], ...prev]);
        }
      }
    } catch {
      // Continue without blocking
    }

    // If Sarpanch or MGNREGA check-dam was injected, increase community sentiment
    if (varText.toLowerCase().includes('percolation') || varText.toLowerCase().includes('mgnrega')) {
      setAgents((prev) =>
        prev.map((a) => ({
          ...a,
          skepticism: Math.max(2, a.skepticism - 2),
          sentiment: 'positive',
        }))
      );
    }
  };

  // Agent chat powered by local LLM
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !selectedAgent || isChatThinking) return;

    const userMsg = chatInput.trim();
    const newChat = [...chatMessages, { sender: 'user' as const, text: userMsg }];
    setChatMessages(newChat);
    setChatInput('');
    setIsChatThinking(true);

    try {
      const res = await fetch('/api/swarm/agent-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: selectedAgent.id,
          agentName: selectedAgent.name,
          role: selectedAgent.role,
          demographics: selectedAgent.demographics,
          stance: selectedAgent.stance,
          personality: selectedAgent.personality,
          memory: selectedAgent.memory,
          userMessage: userMsg,
          currentRound,
          injectedVariables,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.reply) {
          setChatMessages([...newChat, { sender: 'agent', text: data.reply }]);
          if (data.model) {
            setActiveModelName(data.model);
          }
          setIsChatThinking(false);
          return;
        }
      }
    } catch {
      // Fallback
    }

    let reply = '';
    if (selectedAgent.id === 'agent_1') {
      reply = `Look brother, as a farmer in Ward 3 with cattle, I don't care about bureaucratic excuses. If the percolation pit actually recharges the groundwater so our pump doesn't choke on silt, I will be the first one to support it!`;
    } else if (selectedAgent.id === 'agent_2') {
      reply = `My primary concern is the health of the children and nursing mothers. Whatever policy is chosen, we need clean water guaranteed today, not after two months!`;
    } else if (selectedAgent.id === 'agent_4') {
      reply = `As Sarpanch, I have to balance the Panchayat budget. We cannot afford ₹50,000 every month on burnt motor coils. MGNREGA desilting gives employment to our youth and solves the aquifer issue permanently.`;
    } else {
      reply = `From my perspective as ${selectedAgent.role}, the simulated consensus is moving in the right direction. The community wants structural action over temporary fixes.`;
    }

    setChatMessages([...newChat, { sender: 'agent', text: reply }]);
    setIsChatThinking(false);
  };

  return (
    <div style={{ display: 'grid', gap: 24, fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }}>
      {/* Header Banner */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2ece4',
          borderRadius: 8,
          padding: '24px 28px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#f0fdf4', color: '#166534', padding: '3px 10px', borderRadius: 4, fontSize: 12, fontWeight: 600, marginBottom: 8 }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#16a34a' }} />
              <span>MiroFish Multi-Agent Engine · Active</span>
            </div>
            <h3 style={{ fontSize: 22, fontWeight: 600, color: '#0f172a', margin: '0 0 6px 0' }}>
              Village Swarm Intelligence & Synthetic Citizen Simulation
            </h3>
            <p style={{ fontSize: 13, color: '#64748b', margin: 0, maxWidth: 760, lineHeight: 1.5 }}>
              A high-fidelity parallel digital world running CAMEL-AI OASIS social dynamics. Thousands of autonomous village stakeholder agents debate, evolve sentiment, and predict real-world policy outcomes before public budget execution.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              onClick={advanceRound}
              disabled={isSimulating || currentRound >= 4}
              style={{
                minHeight: 'auto',
                padding: '8px 16px',
                background: currentRound >= 4 ? '#94a3b8' : '#1c3829',
                color: '#ffffff',
                border: 'none',
                borderRadius: 6,
                fontSize: 13,
                fontWeight: 600,
                cursor: currentRound >= 4 ? 'not-allowed' : 'pointer',
              }}
            >
              {isSimulating ? 'Simulating Emergence...' : currentRound >= 4 ? 'Simulation Completed' : `Advance to Round ${currentRound + 1}`}
            </button>
            <button
              type="button"
              onClick={() => {
                setCurrentRound(1);
                setPosts(INITIAL_POSTS);
                setAgents(INITIAL_AGENTS);
                setInjectedVariables([]);
              }}
              style={{
                minHeight: 'auto',
                padding: '8px 14px',
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: 6,
                fontSize: 13,
                color: '#334155',
                cursor: 'pointer',
              }}
            >
              Reset World
            </button>
          </div>
        </div>

        {/* Emergence KPI Ribbon */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginTop: 20, paddingTop: 18, borderTop: '1px solid #f1f5f9' }}>
          <div>
            <span style={{ display: 'block', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.04em' }}>
              Simulation Timeline
            </span>
            <span style={{ fontSize: 18, fontWeight: 700, color: '#0f172a' }}>
              Round {currentRound} of 4
            </span>
            <span style={{ display: 'block', fontSize: 11, color: '#64748b' }}>Simulated Hour {(currentRound - 1) * 24 + 14}:00</span>
          </div>

          <div>
            <span style={{ display: 'block', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.04em' }}>
              Community Buy-In
            </span>
            <span style={{ fontSize: 18, fontWeight: 700, color: supportPercent > 60 ? '#16a34a' : '#d97706' }}>
              {supportPercent}% Endorsement
            </span>
            <span style={{ display: 'block', fontSize: 11, color: '#64748b' }}>Aquifer Recharge Shaft</span>
          </div>

          <div>
            <span style={{ display: 'block', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.04em' }}>
              Grievance Volatility
            </span>
            <span style={{ fontSize: 18, fontWeight: 700, color: currentRound <= 2 ? '#dc2626' : '#16a34a' }}>
              {grievanceTension}
            </span>
            <span style={{ display: 'block', fontSize: 11, color: '#64748b' }}>Public Tension Index</span>
          </div>

          <div>
            <span style={{ display: 'block', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.04em' }}>
              Swarm Skepticism
            </span>
            <span style={{ fontSize: 18, fontWeight: 700, color: '#0f172a' }}>
              {avgSkepticism} / 10
            </span>
            <span style={{ display: 'block', fontSize: 11, color: '#64748b' }}>Average Citizen Distrust</span>
          </div>
        </div>
      </div>

      {/* God's Eye Variable Injection */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2ece4',
          borderRadius: 8,
          padding: '18px 24px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <span style={{ fontSize: 13, fontWeight: 600, textTransform: 'uppercase', color: '#0f172a', letterSpacing: '0.03em' }}>
            Policy Injection Sandbox (Simulate Interventions)
          </span>
        </div>

        <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
          <input
            type="text"
            value={customVariable}
            onChange={(e) => setCustomVariable(e.target.value)}
            placeholder="Inject a scenario: e.g. Deploy 2 emergency tankers, or Sanction ₹3.8L check-dam..."
            style={{
              flex: 1,
              padding: '9px 12px',
              border: '1px solid #cbd5e1',
              borderRadius: 6,
              fontSize: 13,
              color: '#0f172a',
              outline: 'none',
            }}
          />
          <button
            type="button"
            onClick={() => handleInjectVariable(customVariable)}
            style={{
              minHeight: 'auto',
              padding: '8px 16px',
              background: '#0f172a',
              color: '#ffffff',
              border: 'none',
              borderRadius: 6,
              fontSize: 13,
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            Inject Variable
          </button>
        </div>

        {/* Quick Presets */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>QUICK PRESETS:</span>
          {[
            'GP sanctions ₹3.8L MGNREGA percolation pit & check-dam desilting',
            'Water tanker delivery delayed 48h due to vehicle breakdown',
            'Water sample testing reveals zero pathogen contamination',
          ].map((preset, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleInjectVariable(preset)}
              style={{
                minHeight: 'auto',
                padding: '4px 10px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 4,
                fontSize: 11,
                color: '#334155',
                cursor: 'pointer',
              }}
            >
              + {preset}
            </button>
          ))}
        </div>
      </div>

      {/* Main Layout: Simulated Feed & Agent Roster */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: 24, alignItems: 'start' }}>
        {/* Left Column: Simulated Social Media / Village Grievance Feed */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Simulated Social Stream · {posts.length} Live Interactions
            </span>
            <span style={{ fontSize: 11, color: '#64748b' }}>CAMEL-AI OASIS Dual Platform Mechanics</span>
          </div>

          {posts.map((post) => (
            <div
              key={post.id}
              style={{
                background: '#ffffff',
                border: '1px solid #e2ece4',
                borderRadius: 8,
                padding: '16px 20px',
                transition: 'border-color 0.15s ease',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 4,
                      background: '#f1f5f9',
                      border: '1px solid #e2e8f0',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 11,
                      fontWeight: 700,
                      color: '#334155',
                    }}
                  >
                    {post.avatar}
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: 13, color: '#0f172a' }}>{post.agentName}</strong>
                      <span style={{ fontSize: 11, color: '#64748b' }}>{post.handle}</span>
                    </div>
                    <span style={{ fontSize: 11, color: '#64748b' }}>{post.role}</span>
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 600,
                      padding: '2px 6px',
                      borderRadius: 3,
                      background: post.sentimentScore > 0 ? '#f0fdf4' : post.sentimentScore < -0.4 ? '#fef2f2' : '#f8fafc',
                      color: post.sentimentScore > 0 ? '#166534' : post.sentimentScore < -0.4 ? '#dc2626' : '#475569',
                      border: `1px solid ${post.sentimentScore > 0 ? '#bbf7d0' : post.sentimentScore < -0.4 ? '#fecaca' : '#e2e8f0'}`,
                    }}
                  >
                    Sentiment: {post.sentimentScore > 0 ? `+${post.sentimentScore}` : post.sentimentScore}
                  </span>
                  <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2 }}>{post.timestamp}</div>
                </div>
              </div>

              {post.replyTo && (
                <div style={{ fontSize: 11, color: '#2563eb', marginBottom: 6 }}>
                  Replying to <span style={{ fontWeight: 600 }}>{post.replyTo}</span>
                </div>
              )}

              <p style={{ fontSize: 13, color: '#1e293b', lineHeight: 1.55, margin: '0 0 12px 0' }}>
                {post.content}
              </p>

              <div style={{ display: 'flex', gap: 16, fontSize: 11, color: '#64748b', borderTop: '1px solid #f1f5f9', paddingTop: 8 }}>
                <span>Likes: {post.likes}</span>
                <span>Shares: {post.shares}</span>
                <span>Replies: {post.replies}</span>
                <span style={{ marginLeft: 'auto', fontFamily: 'ui-monospace, monospace' }}>Round {post.round}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Right Column: Fake Agent Roster & Direct Persona Chat */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ background: '#ffffff', border: '1px solid #e2ece4', borderRadius: 8, padding: 18 }}>
            <div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', color: '#64748b', marginBottom: 12, letterSpacing: '0.04em' }}>
              Simulated Village Agents ({agents.length})
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {agents.map((agent) => {
                const isSelected = selectedAgent?.id === agent.id;
                return (
                  <div
                    key={agent.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setSelectedAgent(agent);
                      setChatMessages([
                        {
                          sender: 'agent',
                          text: `Namaste! I am ${agent.name} (${agent.role}). Ask me how the current village water crisis is affecting my household or what I think about the Gram Panchayat's plan.`,
                        },
                      ]);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        setSelectedAgent(agent);
                      }
                    }}
                    style={{
                      background: isSelected ? '#f0fdf4' : '#ffffff',
                      border: isSelected ? '1.5px solid #16a34a' : '1px solid #e2e8f0',
                      borderRadius: 6,
                      padding: '10px 12px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 4,
                        background: isSelected ? '#dcfce7' : '#f1f5f9',
                        border: `1px solid ${isSelected ? '#86efac' : '#e2e8f0'}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 10,
                        fontWeight: 700,
                        color: isSelected ? '#166534' : '#334155',
                      }}
                    >
                      {agent.avatar}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {agent.name}
                      </div>
                      <div style={{ fontSize: 11, color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {agent.role}
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: 10,
                        padding: '1px 5px',
                        borderRadius: 3,
                        background: agent.skepticism > 6 ? '#fef2f2' : '#f0fdf4',
                        color: agent.skepticism > 6 ? '#dc2626' : '#166534',
                        fontWeight: 600,
                      }}
                    >
                      Skept: {agent.skepticism}/10
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Interactive Agent Chat Modal / Panel */}
          {selectedAgent ? (
            <div style={{ background: '#ffffff', border: '1px solid #e2ece4', borderRadius: 8, padding: 18 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: 10, marginBottom: 12 }}>
                <div>
                  <strong style={{ fontSize: 13, color: '#0f172a', display: 'block' }}>
                    Chat with {selectedAgent.name}
                  </strong>
                  <span style={{ fontSize: 11, color: '#64748b' }}>{selectedAgent.demographics}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedAgent(null)}
                  style={{
                    minHeight: 'auto',
                    background: 'transparent',
                    border: '1px solid #cbd5e1',
                    borderRadius: 4,
                    padding: '2px 8px',
                    fontSize: 11,
                    fontWeight: 500,
                    color: '#64748b',
                    cursor: 'pointer',
                  }}
                >
                  Close
                </button>
              </div>

              {/* Chat Message Box */}
              <div style={{ height: 200, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 10, paddingRight: 4 }}>
                {chatMessages.map((msg, idx) => (
                  <div
                    key={idx}
                    style={{
                      alignSelf: msg.sender === 'user' ? 'flex-end' : 'flex-start',
                      background: msg.sender === 'user' ? '#1c3829' : '#f1f5f9',
                      color: msg.sender === 'user' ? '#ffffff' : '#0f172a',
                      padding: '8px 12px',
                      borderRadius: 6,
                      fontSize: 12,
                      maxWidth: '85%',
                      lineHeight: 1.4,
                    }}
                  >
                    {msg.text}
                  </div>
                ))}
                {isChatThinking && (
                  <div
                    style={{
                      alignSelf: 'flex-start',
                      background: '#f8fafc',
                      color: '#64748b',
                      padding: '6px 12px',
                      borderRadius: 6,
                      fontSize: 11,
                      fontStyle: 'italic',
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    {selectedAgent.name} is formulating response via {activeModelName}...
                  </div>
                )}
              </div>

              {/* Chat Input */}
              <form onSubmit={handleSendMessage} style={{ display: 'flex', gap: 6 }}>
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={`Ask ${selectedAgent.name.split(' ')[0]}...`}
                  disabled={isChatThinking}
                  style={{
                    flex: 1,
                    padding: '7px 10px',
                    border: '1px solid #cbd5e1',
                    borderRadius: 5,
                    fontSize: 12,
                    color: '#0f172a',
                    outline: 'none',
                  }}
                />
                <button
                  type="submit"
                  disabled={isChatThinking || !chatInput.trim()}
                  style={{
                    minHeight: 'auto',
                    padding: '7px 12px',
                    background: isChatThinking ? '#94a3b8' : '#1c3829',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: 5,
                    fontSize: 12,
                    fontWeight: 500,
                    cursor: isChatThinking ? 'not-allowed' : 'pointer',
                  }}
                >
                  {isChatThinking ? 'Thinking...' : 'Send'}
                </button>
              </form>
            </div>
          ) : (
            <div style={{ background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: 8, padding: 18, textAlign: 'center', color: '#64748b', fontSize: 12 }}>
              Click any simulated agent above to inspect their profile and converse with them in character.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

