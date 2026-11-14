import { NextRequest, NextResponse } from 'next/server';

const AI_INFERENCE_SERVICE_URL =
  process.env.AI_INFERENCE_SERVICE_URL || 'http://ai-inference-service:8101';

type DefectClassification = {
  category: 'water' | 'irrigation' | 'energy' | 'roads' | 'health';
  suggestedTags: string[];
  priority: 'Urgent' | 'High' | 'Normal';
  summary: string;
};

function classifyObservations(description: string, categoryHint?: string): DefectClassification {
  const text = description.toLowerCase();

  // Water & Sanitation keywords
  if (
    text.includes('water') ||
    text.includes('pipe') ||
    text.includes('leak') ||
    text.includes('burst') ||
    text.includes('pump') ||
    text.includes('tank') ||
    text.includes('tap') ||
    text.includes('borewell') ||
    categoryHint === 'water'
  ) {
    const isSevere = text.includes('burst') || text.includes('flooding') || text.includes('rupture') || text.includes('submerged');
    return {
      category: 'water',
      suggestedTags: ['Pipe Leak / Burst', 'Motor Pump Failure', 'Pressure Loss'],
      priority: isSevere ? 'Urgent' : 'High',
      summary: 'Visible physical defect in community water distribution infrastructure requiring hydraulic inspection.',
    };
  }

  // Energy & Feeder keywords
  if (
    text.includes('transformer') ||
    text.includes('electric') ||
    text.includes('wire') ||
    text.includes('cable') ||
    text.includes('burn') ||
    text.includes('scorched') ||
    text.includes('spark') ||
    text.includes('feeder') ||
    text.includes('power') ||
    categoryHint === 'energy'
  ) {
    const isSevere = text.includes('burn') || text.includes('spark') || text.includes('smoke') || text.includes('fire');
    return {
      category: 'energy',
      suggestedTags: ['Transformer Overheating', 'Feeder Cable Fault', 'Insulator Flashover'],
      priority: isSevere ? 'Urgent' : 'High',
      summary: 'Electrical distribution asset showing thermal stress or physical cable damage requiring lineman intervention.',
    };
  }

  // Irrigation & Sluice Gate
  if (
    text.includes('canal') ||
    text.includes('silt') ||
    text.includes('gate') ||
    text.includes('sluice') ||
    text.includes('drain') ||
    text.includes('ayacut') ||
    categoryHint === 'irrigation'
  ) {
    return {
      category: 'irrigation',
      suggestedTags: ['Canal Silt Obstruction', 'Sluice Gate Jammed', 'Lining Scour'],
      priority: 'High',
      summary: 'Irrigation channel obstruction or mechanical sluice failure impeding agricultural water delivery.',
    };
  }

  // Roads & Culvert
  if (
    text.includes('road') ||
    text.includes('pothole') ||
    text.includes('culvert') ||
    text.includes('crack') ||
    text.includes('concrete') ||
    text.includes('asphalt') ||
    categoryHint === 'roads'
  ) {
    const isSevere = text.includes('culvert') || text.includes('collapse') || text.includes('washout');
    return {
      category: 'roads',
      suggestedTags: ['Culvert Foundation Scour', 'Deep Pothole Aggregate', 'Approach Embankment Failure'],
      priority: isSevere ? 'Urgent' : 'Normal',
      summary: 'Gram Panchayat roadway or drainage culvert deterioration compromising village transportation safety.',
    };
  }

  // Default fallback
  return {
    category: (categoryHint as DefectClassification['category']) || 'water',
    suggestedTags: ['Physical Wear & Tear', 'Structural Inspection Required'],
    priority: 'Normal',
    summary: 'Visual inspection reveals physical equipment wear requiring certified field verification.',
  };
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get('content-type') || '';
    let imageBase64 = '';
    let mimeType = 'image/jpeg';
    let question = 'Describe any visible infrastructure damage, leaks, electrical burns, silt, or equipment faults.';
    let categoryHint = '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('image') as File | null;
      if (!file) {
        return NextResponse.json({ error: 'Image file is required.' }, { status: 400 });
      }

      mimeType = file.type || 'image/jpeg';
      const arrayBuffer = await file.arrayBuffer();
      imageBase64 = Buffer.from(arrayBuffer).toString('base64');

      const customQuestion = formData.get('question');
      if (customQuestion) question = String(customQuestion);

      const cat = formData.get('category');
      if (cat) categoryHint = String(cat);
    } else {
      const json = await req.json();
      imageBase64 = json.image_base64 || json.imageBase64;
      mimeType = json.mime_type || json.mimeType || 'image/jpeg';
      if (json.question) question = json.question;
      if (json.category) categoryHint = json.category;
    }

    if (!imageBase64) {
      return NextResponse.json({ error: 'Base64 image data is required.' }, { status: 400 });
    }

    // Call internal AI inference service with generous timeout for cold starts
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60000);

    const inferenceResponse = await fetch(`${AI_INFERENCE_SERVICE_URL}/v1/vision/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image_base64: imageBase64,
        mime_type: mimeType,
        question: question,
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!inferenceResponse.ok) {
      const errText = await inferenceResponse.text().catch(() => '');
      return NextResponse.json(
        { error: 'Vision model unavailable.', details: errText },
        { status: inferenceResponse.status }
      );
    }

    const result = await inferenceResponse.json();
    const observations = result.observations || [];
    const observationText = observations
      .map((o: { description?: string }) => o.description || '')
      .filter(Boolean)
      .join(' ');

    const classification = classifyObservations(observationText, categoryHint);

    return NextResponse.json({
      success: true,
      model: result.model || 'moondream:1.8b',
      provider: result.provider || 'ollama',
      latency_ms: result.latency_ms,
      observations: observations,
      classification: classification,
      rawSummary: observationText,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('Vision inspection error:', error);
    return NextResponse.json(
      { error: 'Failed to inspect image.', details: message },
      { status: 500 }
    );
  }
}
