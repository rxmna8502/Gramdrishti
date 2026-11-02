import { expect, test } from '@playwright/test';

test.describe.configure({ timeout: 90_000 });

const accessToken = 'e2e-access-token';
const refreshToken = 'e2e-refresh-token';

const profile = {
  id: 'e2e-user',
  username: 'ai.operator',
  email: 'ai.operator@platform.local',
  fullName: 'AI Operator',
  organizationId: '00000000-0000-0000-0000-000000000001',
  organizationCode: 'PLATFORM',
  roles: ['AI_OPERATOR', 'ADMINISTRATOR'],
  permissions: [
    'SURVEY_READ',
    'EVIDENCE_READ',
    'DECISION_ANALYZE',
    'DECISION_READ',
    'SERVING_INFER',
    'AI_OPERATOR',
    'AI_ADMIN',
  ],
};

test('completes full image inspection lifecycle with OK Vision status and generated recommendations', async ({
  page,
}) => {
  await page.route('http://localhost:8080/api/v1/auth/login', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          accessToken,
          refreshToken,
          expiresIn: 3600,
          accessTokenExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
        },
      }),
    });
  });

  await page.route('http://localhost:8080/api/v1/users/me', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ data: profile }),
    });
  });

  await page.route('http://localhost:8080/api/v1/surveys/active', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          id: 'survey-agri-01',
          domain: 'AGRICULTURE',
          title: 'Agricultural Health Survey',
          currentVersion: 'v1.0',
        },
      }),
    });
  });

  // Mock Vision Analysis
  await page.route('http://localhost:8080/api/v1/ai/vision/analyze', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          model: 'moondream:1.8b',
          question: '',
          observations: [
            { description: 'Rows of green corn plants in a rural field with brown soil', type: 'FIELD' },
          ],
          uncertainty: 'Visual evidence only; causal diagnosis requires agronomic testing.',
        },
      }),
    });
  });

  // Mock RAG
  await page.route('http://localhost:8080/api/v1/ai/rag/query', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          requestId: 'rag-req-01',
          answer: 'Agronomic guidance for corn crop management.',
          supportStatus: 'SUPPORTED',
          citationValidationStatus: 'VALIDATED',
          citations: [
            {
              sourceId: 'ICAR_IIMR_MAIZE_DIAGNOSTICS_2025',
              excerpt: 'Maize and corn leaf diagnostics indicate potential nutrient or moisture stress.',
              score: 0.165,
              sourceType: 'KNOWLEDGE_BASE',
            },
            {
              sourceId: 'GOV_DACFW_SOIL_HEALTH_RECOVERY',
              excerpt: 'Soil health recovery guidelines recommend soil organic carbon enhancement.',
              score: 0.152,
              sourceType: 'GOV_GUIDELINE',
            },
          ],
        },
      }),
    });
  });

  // Mock Root Cause Analysis
  await page.route('http://localhost:8080/api/v1/analysis/root-cause', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          analysisId: 'rc-analysis-01',
          problem: {
            problemId: 'prob-01',
            village: 'Image inspection context',
            domain: 'AGRICULTURE',
            description: 'Visible corn plants, green condition',
            severity: 'UNKNOWN',
          },
          contributingFactors: [
            { factor: 'soil health constraints', confidence: 0.72 },
            { factor: 'crop disease or climate stress', confidence: 0.68 },
          ],
          validatedRootCauses: [
            {
              rootCauseId: 'rc-01',
              description: 'soil health constraints may contribute to Visible corn plants, green condition',
              confidence: 0.74,
            },
          ],
          observedFacts: [
            {
              factId: 'fact-1',
              statement: 'Rows of green corn plants in a rural field with brown soil',
              sourceType: 'VISION_OBSERVATION',
              category: 'OBSERVED_FACT',
              confidence: 0.85,
            },
          ],
          confidence: {
            overall: 0.74,
            interpretation: 'High confidence based on visual and governed evidence',
          },
        },
      }),
    });
  });

  // Mock Recommendation Generation
  await page.route('http://localhost:8080/api/v1/recommendations/generate', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          recommendationSetId: 'rec-set-01',
          rootCauseAnalysisId: 'rc-analysis-01',
          options: [
            {
              recommendationId: 'opt-01',
              title: 'Soil health and crop advisory support',
              description: 'Deploy field advisory team for soil fertility testing and crop management.',
              targetRootCause: 'soil health constraints',
              domain: 'AGRICULTURE',
              interventionType: 'Technical Advisory',
              priority: 1,
              feasibility: {
                rating: 'MODERATE',
                supportedConclusions: ['Root cause is linked to proposed intervention'],
              },
              evidence: ['GOV_DACFW_SOIL_HEALTH_RECOVERY', 'ICAR_IIMR_MAIZE_DIAGNOSTICS_2025'],
              confidence: {
                recommendationConfidence: 0.75,
                evidenceStrength: 0.80,
                implementationFeasibility: 0.70,
              },
              implementationPlan: [],
            },
          ],
          comparison: [],
        },
      }),
    });
  });

  // Navigate to sign in with redirect to AI Inspection Lab
  await page.goto('/signin?next=AI%20Inspection%20Lab');
  await page.getByLabel('Email').fill(profile.email);
  await page.getByRole('textbox', { name: 'Password' }).fill('test-password');
  await page.getByRole('button', { name: 'Sign in securely' }).click();

  // Should navigate to app with Image inspection active
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole('heading', { level: 2, name: 'Image inspection' })).toBeVisible();

  // Create and upload a dummy test image
  const buffer = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  );
  await page.setInputFiles('input[type="file"]', {
    name: 'cornfield_test.jpg',
    mimeType: 'image/jpeg',
    buffer,
  });

  // Click Analyze Image
  const analyzeButton = page.getByRole('button', { name: 'Analyze Image' });
  await expect(analyzeButton).toBeEnabled();
  await analyzeButton.click();

  // Verify Vision Stage shows OK/completed
  await expect(page.getByText('moondream:1.8b returned observations')).toBeVisible();

  // Verify Root cause stage shows completed with validated count
  await expect(page.getByText('1 validated root causes')).toBeVisible();

  // Verify Recommendations generated
  await expect(page.getByText('1 options generated')).toBeVisible();
  await expect(page.getByText('Soil health and crop advisory support')).toBeVisible();

  // Verify No error about recommendation generation stopped
  await expect(
    page.getByText('Recommendation generation stopped because no validated root cause was returned'),
  ).not.toBeVisible();
});

test('accurately displays Vision OK and Root cause failed when root cause validation is empty', async ({
  page,
}) => {
  await page.route('http://localhost:8080/api/v1/auth/login', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          accessToken,
          refreshToken,
          expiresIn: 3600,
          accessTokenExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
        },
      }),
    });
  });

  await page.route('http://localhost:8080/api/v1/users/me', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ data: profile }),
    });
  });

  await page.route('http://localhost:8080/api/v1/surveys/active', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          id: 'survey-agri-01',
          domain: 'AGRICULTURE',
          title: 'Agricultural Health Survey',
          currentVersion: 'v1.0',
        },
      }),
    });
  });

  await page.route('http://localhost:8080/api/v1/ai/vision/analyze', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          model: 'moondream:1.8b',
          question: '',
          observations: [
            { description: 'Unidentifiable abstract texture', type: 'TEXTURE' },
          ],
          uncertainty: 'Model cannot identify any known domain features.',
        },
      }),
    });
  });

  await page.route('http://localhost:8080/api/v1/ai/rag/query', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          requestId: 'rag-req-02',
          answer: 'General agricultural background.',
          supportStatus: 'SUPPORTED',
          citationValidationStatus: 'VALIDATED',
          citations: [
            {
              sourceId: 'GEN_AGRI_01',
              excerpt: 'General agricultural observations and soil data.',
              score: 0.12,
              sourceType: 'KNOWLEDGE_BASE',
            },
          ],
        },
      }),
    });
  });

  // Return EMPTY validated root causes
  await page.route('http://localhost:8080/api/v1/analysis/root-cause', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          analysisId: 'rc-analysis-02',
          problem: {
            problemId: 'prob-02',
            village: 'Image inspection context',
            domain: 'AGRICULTURE',
            description: 'Visible condition',
            severity: 'UNKNOWN',
          },
          contributingFactors: [],
          validatedRootCauses: [],
          observedFacts: [
            {
              factId: 'fact-1',
              statement: 'Unidentifiable abstract texture',
              sourceType: 'VISION_OBSERVATION',
              category: 'OBSERVED_FACT',
              confidence: 0.50,
            },
          ],
          confidence: {
            overall: 0.30,
            interpretation: 'Low confidence due to ungrounded visual inputs',
          },
        },
      }),
    });
  });

  await page.goto('/signin?next=AI%20Inspection%20Lab');
  await page.getByLabel('Email').fill(profile.email);
  await page.getByRole('textbox', { name: 'Password' }).fill('test-password');
  await page.getByRole('button', { name: 'Sign in securely' }).click();

  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole('heading', { level: 2, name: 'Image inspection' })).toBeVisible();

  const buffer = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  );
  await page.setInputFiles('input[type="file"]', {
    name: 'abstract_test.jpg',
    mimeType: 'image/jpeg',
    buffer,
  });

  const analyzeButton = page.getByRole('button', { name: 'Analyze Image' });
  await expect(analyzeButton).toBeEnabled();
  await analyzeButton.click();

  // Verify error message explains root cause stopped
  await expect(
    page.getByText('Recommendation generation stopped because no validated root cause was returned.'),
  ).toBeVisible();

  // Vision MUST remain OK (completed) because vision succeeded
  await expect(page.getByText('moondream:1.8b returned observations')).toBeVisible();

  // Root cause MUST show 'No validated root causes' (NOT falsely showing 'Evidence-supported analysis')
  await expect(page.getByText('No validated root causes')).toBeVisible();

  // Recommendations MUST show 'Blocked upstream'
  await expect(page.getByText('Blocked upstream').first()).toBeVisible();
});

test('gracefully flags Vision as failed and stops downstream stages when vision returns zero observations', async ({
  page,
}) => {
  await page.route('http://localhost:8080/api/v1/auth/login', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          accessToken,
          refreshToken,
          expiresIn: 3600,
          accessTokenExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
        },
      }),
    });
  });

  await page.route('http://localhost:8080/api/v1/users/me', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ data: profile }),
    });
  });

  await page.route('http://localhost:8080/api/v1/surveys/active', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          id: 'survey-agri-01',
          domain: 'AGRICULTURE',
          title: 'Agricultural Health Survey',
          currentVersion: 'v1.0',
        },
      }),
    });
  });

  // Mock Vision returning empty observations
  await page.route('http://localhost:8080/api/v1/ai/vision/analyze', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          model: 'moondream:1.8b',
          question: '',
          observations: [],
          uncertainty: 'Black or corrupted frame; no features detected.',
        },
      }),
    });
  });

  await page.goto('/signin?next=AI%20Inspection%20Lab');
  await page.getByLabel('Email').fill(profile.email);
  await page.getByRole('textbox', { name: 'Password' }).fill('test-password');
  await page.getByRole('button', { name: 'Sign in securely' }).click();

  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole('heading', { level: 2, name: 'Image inspection' })).toBeVisible();

  const buffer = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  );
  await page.setInputFiles('input[type="file"]', {
    name: 'blank_black_test.jpg',
    mimeType: 'image/jpeg',
    buffer,
  });

  const analyzeButton = page.getByRole('button', { name: 'Analyze Image' });
  await expect(analyzeButton).toBeEnabled();
  await analyzeButton.click();

  // Verify error banner displays expected validation error
  await expect(page.getByText('Vision analysis could not be validated.')).toBeVisible();

  // Vision stage must show 'Unavailable or invalid'
  await expect(page.getByText('Unavailable or invalid')).toBeVisible();

  // Observations stage must indicate 'Requires vision output'
  await expect(page.getByText('Requires vision output')).toBeVisible();

  // Retrieval must indicate 'Requires observations'
  await expect(page.getByText('Requires observations')).toBeVisible();

  // Root cause must indicate 'Blocked upstream'
  await expect(page.getByText('Blocked upstream').first()).toBeVisible();
});

test('accurately flags Evidence validation as failed when RAG returns low-scoring unvalidated citations', async ({
  page,
}) => {
  await page.route('http://localhost:8080/api/v1/auth/login', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          accessToken,
          refreshToken,
          expiresIn: 3600,
          accessTokenExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
        },
      }),
    });
  });

  await page.route('http://localhost:8080/api/v1/users/me', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ data: profile }),
    });
  });

  await page.route('http://localhost:8080/api/v1/surveys/active', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          id: 'survey-agri-01',
          domain: 'AGRICULTURE',
          title: 'Agricultural Health Survey',
          currentVersion: 'v1.0',
        },
      }),
    });
  });

  // Vision succeeds
  await page.route('http://localhost:8080/api/v1/ai/vision/analyze', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          model: 'moondream:1.8b',
          question: '',
          observations: [
            { description: 'Corn plants in agricultural field', type: 'CROP' },
          ],
          uncertainty: 'Visual observations only.',
        },
      }),
    });
  });

  // RAG returns low score citations below 0.07 threshold
  await page.route('http://localhost:8080/api/v1/ai/rag/query', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          requestId: 'rag-req-low',
          answer: 'Unrelated guidelines.',
          supportStatus: 'UNSUPPORTED',
          citationValidationStatus: 'INVALID',
          citations: [
            {
              sourceId: 'LOW_CONF_01',
              excerpt: 'Unverified agricultural note.',
              score: 0.03,
              sourceType: 'UNVERIFIED',
            },
          ],
        },
      }),
    });
  });

  await page.goto('/signin?next=AI%20Inspection%20Lab');
  await page.getByLabel('Email').fill(profile.email);
  await page.getByRole('textbox', { name: 'Password' }).fill('test-password');
  await page.getByRole('button', { name: 'Sign in securely' }).click();

  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole('heading', { level: 2, name: 'Image inspection' })).toBeVisible();

  const buffer = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  );
  await page.setInputFiles('input[type="file"]', {
    name: 'cornfield_test.jpg',
    mimeType: 'image/jpeg',
    buffer,
  });

  const analyzeButton = page.getByRole('button', { name: 'Analyze Image' });
  await expect(analyzeButton).toBeEnabled();
  await analyzeButton.click();

  // Verify error banner displays expected error
  await expect(page.locator('.inspectionError')).toHaveText('Insufficient governed evidence.');

  // Vision stage must show OK
  await expect(page.getByText('moondream:1.8b returned observations')).toBeVisible();

  // Evidence validation stage must accurately show 'Insufficient governed evidence'
  await expect(page.locator('.inspectionPipeline').getByText('Insufficient governed evidence')).toBeVisible();

  // Root cause must indicate 'Blocked upstream'
  await expect(page.getByText('Blocked upstream').first()).toBeVisible();
});


