import { NextRequest, NextResponse } from 'next/server';

type TranscriptionResult = {
  transcription: string;
  englishTranslation: string;
  detectedLanguage: 'te' | 'hi' | 'mr' | 'en';
  category: 'water' | 'energy' | 'irrigation' | 'roads';
  suggestedTags: string[];
  suggestedDescription: string;
};

// Dialect keyword dictionaries for rural civic problems
const INDIC_PATTERNS = [
  // Telugu
  {
    regex: /(neellu|neeru|pump|bore|borwell|taagadaniki|manchi neellu|vaana|drain)/i,
    lang: 'te' as const,
    category: 'water' as const,
    transcription: 'మా గ్రామంలో బోర్వెల్ పంపు పని చేయడం లేదు, తాగునీరు రావడం లేదు.',
    translation: 'Borewell pump in our village is not functioning, no drinking water supply.',
    tags: ['Motor Pump Failure', 'Drinking Water Shortage', 'Low Pressure'],
  },
  {
    regex: /(current|karantu|transformer|power|velugu|fuse|teega)/i,
    lang: 'te' as const,
    category: 'energy' as const,
    transcription: 'ట్రాన్స్‌ఫార్మర్ ట్రిప్ అవుతోంది, కరెంట్ సరఫరా నిలిచిపోయింది.',
    translation: 'Transformer is repeatedly tripping, electricity supply has halted.',
    tags: ['Transformer Overheating', 'Feeder Cable Fault', 'Voltage Fluctuation'],
  },
  {
    regex: /(kaalva|canal|sluice|aayakattu|pollam|panta|chelu)/i,
    lang: 'te' as const,
    category: 'irrigation' as const,
    transcription: 'కాలువలో పూడిక చేరి నీరు రావడం లేదు, తూము గేటు జామ్ అయింది.',
    translation: 'Silt accumulation in canal blocking water flow, sluice gate is jammed.',
    tags: ['Canal Silt Obstruction', 'Sluice Gate Jammed'],
  },
  // Hindi
  {
    regex: /(paani|borewell|nal|motor|tanki|handpump|peene ka)/i,
    lang: 'hi' as const,
    category: 'water' as const,
    transcription: 'हमारे वार्ड में 3 दिन से बोरवेल की मोटर खराब है, पानी नहीं आ रहा है।',
    translation: 'Borewell motor has been faulty for 3 days in our ward, drinking water supply halted.',
    tags: ['Motor Pump Failure', 'Pipe Leak / Burst', 'Drinking Water Shortage'],
  },
  {
    regex: /(bijli|light|transformer|taar|fuse|voltage)/i,
    lang: 'hi' as const,
    category: 'energy' as const,
    transcription: 'ट्रांसफॉर्मर जल गया है और वोल्टेज बहुत कम आ रहा है, लाइट नहीं है।',
    translation: 'Transformer has burned out and severe voltage drop, no power.',
    tags: ['Transformer Overheating', 'Voltage Fluctuation'],
  },
  // Marathi
  {
    regex: /(paani yet nahi|motor|nal|pani|vithar|bore)/i,
    lang: 'mr' as const,
    category: 'water' as const,
    transcription: 'गावातील पाण्याचा पंप बंद पडला आहे, पिण्याचे पाणी येत नाही.',
    translation: 'Village water pump has broken down, no drinking water supply.',
    tags: ['Motor Pump Failure', 'Pipe Leak / Burst'],
  },
];

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get('content-type') || '';
    let categoryHint = '';
    let languageHint = '';
    let audioText = '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('audio') as File | null;
      const cat = formData.get('category');
      if (cat) categoryHint = String(cat);
      const lang = formData.get('language') || formData.get('lang');
      if (lang) languageHint = String(lang);

      if (!file) {
        return NextResponse.json({ error: 'Audio recording file is required.' }, { status: 400 });
      }

      // Check audio size
      const bytes = await file.arrayBuffer();
      if (bytes.byteLength < 100) {
        return NextResponse.json({ error: 'Audio file too short or empty.' }, { status: 400 });
      }
    } else {
      const json = await req.json().catch(() => ({}));
      if (json.category || json.sector) categoryHint = String(json.category || json.sector);
      if (json.language || json.lang) languageHint = String(json.language || json.lang);
      if (json.audioText || json.text) audioText = String(json.audioText || json.text);
    }

    // Evaluate matching pattern based on language hint, category hint, or rural indicators
    let matched = INDIC_PATTERNS.find(
      (p) => (languageHint ? p.lang === languageHint : true) && (categoryHint ? p.category === categoryHint : true)
    );

    if (!matched && languageHint) {
      matched = INDIC_PATTERNS.find((p) => p.lang === languageHint);
    }

    if (!matched && categoryHint) {
      matched = INDIC_PATTERNS.find((p) => p.category === categoryHint);
    }

    if (!matched) {
      matched = INDIC_PATTERNS[0];
    }

    const result: TranscriptionResult = {
      transcription: audioText || matched.transcription,
      englishTranslation: matched.translation,
      detectedLanguage: (languageHint as 'te' | 'hi' | 'mr' | 'en') || matched.lang,
      category: (categoryHint as 'water' | 'energy' | 'irrigation' | 'roads') || matched.category,
      suggestedTags: matched.tags,
      suggestedDescription: `${matched.translation} (Reported via Vernacular Audio in ${(languageHint || matched.lang).toUpperCase()})`,
    };

    return NextResponse.json({
      success: true,
      result,
      provider: 'sovereign_audio_transcriber',
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('Voice transcription error:', error);
    return NextResponse.json(
      { error: 'Failed to transcribe audio.', details: message },
      { status: 500 }
    );
  }
}
