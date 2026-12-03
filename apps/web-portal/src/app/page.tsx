'use client';

/*
 * Purpose: Provides the Sprint 1 integrated MVP dashboard.
 * Why it exists: Users need one executable workflow for login, survey creation, evidence upload, AI/RAG analysis, recommendations, reports, and profile/settings.
 * Architecture fit: Next.js web adapter that consumes the approved backend API contracts without owning business logic.
 */

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { AccountAccess } from './components/account-access';
import { BrandLockup, BrandMark, PRODUCT_BRAND } from './components/brand';
import { LanguageSelector } from './components/language-selector';
import { WorkspaceSkeleton } from './components/workspace-skeleton';
import { OfflineIndicator } from './components/offline-indicator';
import { SurveyLibrary } from './components/survey-library';
import { UniversalCivicIntake } from './components/universal-civic-intake';
import { SpatialClusterView } from './components/spatial-cluster-view';
import {
  QrScannerModal,
  parseAssetQrPayload,
  type ScannedAssetData,
} from './components/qr-scanner-modal';
import { AssetQrModal } from './components/asset-qr-modal';
import { RuralGisMap } from './components/rural-gis-map';
import { KnowledgeRagCenter } from './components/knowledge-rag-center';
import { GrievanceWorkOrderCenter } from './components/grievance-work-order-center';
import { useTranslation } from './i18n/context';
import {
  AiAnalysisView,
  EvidenceRagView,
  EmptyState,
  LiveDecisionTrace,
  MetricCard,
  MultimodalEvaluationLab,
  MultimodalInspectionLab,
  RecommendationWorkspace,
  RootCauseView,
  MULTIMODAL_REVIEW_API_PATH,
  MULTIMODAL_TRACE_API_PATH,
  type MultimodalReviewPayload,
  type MultimodalTraceQueue,
  type VisionInspectionResult,
} from './components/decision-support';

export {
  MULTIMODAL_REVIEW_API_PATH,
  MULTIMODAL_TRACE_API_PATH,
} from './components/decision-support';

const API_BASE = process.env.NEXT_PUBLIC_CORE_BACKEND_URL ?? 'http://localhost:8080';
const LLM_MODEL = process.env.NEXT_PUBLIC_LLM_MODEL ?? 'gramdrishti-sovereign:0.5b';
const PLATFORM_ORG_ID = '00000000-0000-0000-0000-000000000001';
const SESSION_STORAGE_KEY = 'rural-intelligence.web-session';
const WORKSPACE_INTENT_STORAGE_KEY = 'rural-intelligence.workspace-intent';
const VISION_GROUNDING_TERMS = new Set([
  'agriculture',
  'crop',
  'crops',
  'leaf',
  'leaves',
  'plant',
  'plants',
  'field',
  'soil',
  'irrigation',
  'pest',
  'pests',
  'disease',
  'diseases',
  'damage',
  'stress',
  'spot',
  'spots',
  'brown',
  'yellow',
  'discoloration',
  'wilting',
  'building',
  'schoolhouse',
  'classroom',
  'chalkboard',
  'children',
  'people',
  'houses',
  'house',
  'roof',
  'roofs',
  'corrugated',
  'rust',
  'wear',
  'village',
  'road',
  'dirt',
  'bags',
  'cars',
  'water',
  'sanitation',
  'latrine',
  'toilet',
  'tank',
  'drainage',
  'flood',
  'health',
  'clinic',
  'medicine',
  'staffing',
  'referral',
  'energy',
  'electricity',
  'transformer',
  'solar',
  'panel',
  'panels',
  'wire',
  'wires',
  'school',
  'teacher',
  'student',
  'students',
  'dropout',
  'market',
  'livelihood',
  'employment',
  'housing',
  'infrastructure',
  'heat',
  'drought',
  'climate',
  'corn',
  'cornfield',
  'maize',
  'rice',
  'paddy',
  'wheat',
  'cotton',
  'sugarcane',
  'pulses',
  'millet',
  'vegetables',
  'tomato',
  'chilli',
  'onion',
  'cattle',
  'cow',
  'buffalo',
  'livestock',
  'poultry',
  'fodder',
  'borewell',
  'pump',
  'green',
]);
const VISION_GROUNDING_PHRASES = [
  'dry soil',
  'brown leaves',
  'yellow plants',
  'green plants',
  'corn field',
  'corn plants',
  'dirt road',
  'old schoolhouse',
  'worn chalkboard',
  'corrugated roofs',
  'solar panels',
  'water tank',
  'health center',
  'health clinic',
];
const VISION_DOMAIN_ALIASES: Record<string, string> = {
  agriculture: 'agriculture',
  healthcare: 'healthcare',
  health: 'healthcare',
  energy: 'energy',
  education: 'education',
  livelihoods: 'livelihood',
  livelihood: 'livelihood',
  'water & sanitation': 'sanitation',
  sanitation: 'sanitation',
  water: 'water',
};

export type VisionRetrievalRepresentation = {
  domainContext: {
    label: string;
    retrievalDomain: string | null;
    source: 'USER_PROVIDED_CONTEXT';
    imageDomainAssumed: false;
  };
  question: string;
  observedConcepts: string[];
  observationSummary: string[];
  uncertainty: string;
};

type VisionObservationInput = { description: string; type: string };

function compactVisionText(value: string, maxLength: number): string {
  const normalized = value.replace(/\s+/g, ' ').trim();
  return normalized.length > maxLength
    ? `${normalized.slice(0, maxLength - 3).trim()}...`
    : normalized;
}

function extractObservedConcepts(observations: VisionObservationInput[]): string[] {
  const observedText = observations
    .map((observation) => observation.description)
    .join(' ')
    .toLowerCase();
  const phrases = VISION_GROUNDING_PHRASES.filter((phrase) => observedText.includes(phrase));
  const words = observedText.match(/[a-z][a-z-]{2,}/g) ?? [];
  const terms = words.filter(
    (term) =>
      VISION_GROUNDING_TERMS.has(term.replace(/s$/, '')) || VISION_GROUNDING_TERMS.has(term),
  );
  return Array.from(new Set([...phrases, ...terms]));
}

function canonicalVisionDomain(domain: string): string | null {
  return VISION_DOMAIN_ALIASES[domain.trim().toLowerCase()] ?? null;
}

/**
 * Builds retrieval context from user-provided context and actual model observations.
 * The representation is not evidence and intentionally marks the domain as unconfirmed image context.
 */
export function buildVisionRetrievalRepresentation(
  domain: string,
  question: string,
  observations: VisionObservationInput[],
  uncertainty: string,
): VisionRetrievalRepresentation {
  return {
    domainContext: {
      label: compactVisionText(domain || 'Unspecified', 120),
      retrievalDomain: canonicalVisionDomain(domain),
      source: 'USER_PROVIDED_CONTEXT',
      imageDomainAssumed: false,
    },
    question: compactVisionText(
      question || 'What visible conditions are present in this image?',
      600,
    ),
    observedConcepts: extractObservedConcepts(observations),
    observationSummary: observations
      .map((observation) => compactVisionText(observation.description, 280))
      .filter(Boolean)
      .slice(0, 4),
    uncertainty: compactVisionText(
      uncertainty || 'No additional model uncertainty was returned.',
      500,
    ),
  };
}

/** Builds the bounded text query sent to governed RAG retrieval. */
export function buildVisionRetrievalQuery(representation: VisionRetrievalRepresentation): string {
  const observationSummary = representation.observationSummary.length
    ? representation.observationSummary.map((observation) => `- ${observation}`).join('\n')
    : '- No validated observation text was returned.';
  return [
    `Evaluation context: ${representation.domainContext.label} (user-provided label; image domain not assumed)`,
    `Governed retrieval domain: ${representation.domainContext.retrievalDomain ?? 'not asserted'}`,
    `User question: ${representation.question}`,
    `Observed concepts: ${representation.observedConcepts.join(', ') || 'none extracted from observations'}`,
    `Observed summary:\n${observationSummary}`,
    `Model uncertainty: ${representation.uncertainty}`,
  ].join('\n');
}

type ApiEnvelope<T> = {
  data: T;
  requestId?: string;
};

type TokenResponse = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  accessTokenExpiresAt: string;
};

type SurveyResponse = {
  id: string;
  organizationId: string;
  name: string;
  description: string;
  status: string;
  currentVersion: number;
};

type SurveySectionResponse = {
  id: string;
  code: string;
  title: string;
};

type SurveyQuestionResponse = {
  id: string;
  code: string;
  questionType: string;
  required: boolean;
};

type SubmissionResponse = {
  id: string;
  surveyId: string;
  status: string;
  submittedAt: string;
  answers: Array<{ questionId: string; questionCode: string; value: string }>;
};

type EvidenceResponse = {
  id: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256Checksum: string;
  title: string;
};

type RagResponse = {
  requestId: string;
  answer: string;
  citations: Array<{
    sourceType: string;
    sourceId: string;
    excerpt: string;
    score: number;
    citationId?: string;
    documentId?: string;
    title?: string;
    publisher?: string;
    page?: number;
    section?: string;
  }>;
  supportStatus?: string;
  citationValidationStatus?: string;
  reasoningSummary?: string;
  promptVersion?: string;
  modelId?: string;
  inferenceLatencyMs?: number;
};

type LlmAnalysisResponse = {
  id: string;
  requestId: string;
  provider: string;
  model: string;
  modelVersion?: string;
  promptId: string;
  promptVersion: string;
  status: string;
  latencyMs: number;
  tokensEstimate: number;
  output: {
    problem: string;
    summary: string;
    contributingFactors: string[];
    rootCauses: string[];
    evidence: string[];
    confidence: number;
    recommendations: string[];
    limitations: string[];
  };
};

type DecisionResponse = {
  id: string;
  finalDecision: string;
  confidence: number;
  rootCauses: Array<{ title: string; description: string; confidence: number }>;
  recommendations: Array<{
    title: string;
    description: string;
    priority: number;
    confidence: number;
  }>;
};

type RootCauseAnalysisResponse = {
  analysisId: string;
  problem: {
    village: string;
    domain: string;
    description: string;
    severity: string;
  };
  observedFacts: Array<{
    statement: string;
    sourceType: string;
    category: string;
    confidence: number;
  }>;
  contributingFactors: Array<{
    factor: string;
    supportingEvidence: string[];
    contradictingEvidence: string[];
    confidence: number;
  }>;
  candidateRootCauses: Array<{
    description: string;
    confidence: number;
    uncertainty: string;
    reasoningSummary: string;
  }>;
  validatedRootCauses: Array<{
    description: string;
    confidence: number;
    reasoningSummary: string;
  }>;
  alternativeHypotheses: Array<{
    description: string;
    confidence: number;
    missingEvidence: string[];
  }>;
  uncertainties: Array<{ statement: string; severity: string; followUpQuestions: string[] }>;
  confidence: { overall: number; interpretation: string };
  limitations: string[];
  followUpQuestions: string[];
  causalGraph: Array<{ from: string; to: string; relationshipType: string; confidence: number }>;
};

type RecommendationSetResponse = {
  recommendationSetId: string;
  rootCauseAnalysisId?: string;
  status: string;
  options: Array<{
    recommendationId: string;
    title: string;
    description: string;
    targetRootCause: string;
    targetPopulation?: number;
    domain: string;
    interventionType: string;
    priority: number;
    expectedOutcomes: string[];
    requiredResources: string[];
    estimatedEffort: string;
    estimatedTimeframe: string;
    feasibility: {
      rating: string;
      supportingFactors: string[];
      constraints: string[];
      resourceStatus: string;
    };
    risks: Array<{
      riskType: string;
      description: string;
      severity: string;
      likelihood: string;
      mitigation: string;
      evidenceOrAssumption: string;
    }>;
    dependencies: string[];
    evidence: string[];
    confidence: {
      evidenceStrength: number;
      recommendationConfidence: number;
      implementationFeasibility: number;
      interpretation: string;
    };
    assumptions: string[];
    limitations: string[];
    implementationPlan: Array<{
      phase: string;
      actions: string[];
      responsibleRole: string;
      requiredInputs: string[];
      dependencies: string[];
      successIndicators: string[];
    }>;
    successIndicators: Array<{
      name: string;
      baseline: string;
      target: string;
      measurementMethod: string;
      measurementFrequency: string;
      dataGap: string;
    }>;
    status: string;
  }>;
  comparison: Array<{
    recommendationId: string;
    priorityScore: number;
    advantages: string[];
    disadvantages: string[];
    effortCategory: string;
    complexity: string;
    unintendedConsequences: string[];
  }>;
  schemeMatches: Array<{
    schemeName: string;
    source: string;
    eligibilityEvidence: string[];
    applicablePopulation: string;
    relevantBenefit: string;
    limitations: string[];
    status: string;
  }>;
  model: string;
  promptVersion: string;
  knowledgeSnapshot: string;
  evidenceSnapshot: string;
};

type RecommendationReviewResponse = {
  reviewId: string;
  recommendationSetId: string;
  action: string;
  status: string;
  reviewedAt: string;
};

type ReportResponse = {
  id: string;
  title: string;
  reportType: string;
  executiveSummary: string;
  contentMarkdown: string;
  pdfDownloadUrl: string;
  csvDownloadUrl: string;
};

type TrainingCandidateResponse = {
  id: string;
  learningRecordId: string;
  taskType: string;
  scenarioGroup: string;
  input: string;
  retrievedContext?: string;
  aiOutput: string;
  acceptedOutput?: string;
  evidenceUsedJson: string;
  sourceType: string;
  modelVersion: string;
  promptVersion: string;
  synthetic: boolean;
  approvalStatus: string;
  trainingReadiness: string;
  reviewer?: string;
  reviewerUserId?: string;
  datasetVersion?: string;
  createdAt?: string;
};

type HumanEvaluationExample = {
  evaluationSetVersion: string;
  rubricVersion: string;
  exampleId: string;
  task: string;
  scenarioGroup: string;
  input: string;
  retrievedContext: string;
  output: string;
  citations: Array<{ source_id?: string; sourceId?: string; excerpt?: string }>;
  provenance: Record<string, unknown>;
  modelVersion: string;
  promptVersion: string;
  inferenceConfiguration: Record<string, unknown>;
  outputSha256: string;
  reviewStatus: 'REMAINING' | 'SCORED';
  reviewCount: number;
};

type HumanEvaluationQueue = {
  evaluationSetVersion: string;
  rubricVersion: string;
  total: number;
  scored: number;
  remaining: number;
  examples: HumanEvaluationExample[];
};

type HumanScoreState = {
  rootCauseQuality: number | '';
  recommendationQuality: number | '';
  ragEvidenceQuality: number | '';
  uncertaintyHandling: number | '';
  practicalUsefulness: number | '';
};

export type UserProfile = {
  id: string;
  username: string;
  email: string;
  fullName: string;
  organizationId: string;
  organizationCode: string;
  roles: string[];
  permissions: string[];
};

type WorkflowState = {
  token?: TokenResponse;
  profile?: UserProfile;
  survey?: SurveyResponse;
  surveySection?: SurveySectionResponse;
  surveyQuestion?: SurveyQuestionResponse;
  submission?: SubmissionResponse;
  evidence?: EvidenceResponse;
  rag?: RagResponse;
  llmAnalysis?: LlmAnalysisResponse;
  rootCauseAnalysis?: RootCauseAnalysisResponse;
  recommendations?: RecommendationSetResponse;
  decision?: DecisionResponse;
  report?: ReportResponse;
  trainingCandidates?: TrainingCandidateResponse[];
  humanEvaluation?: HumanEvaluationQueue;
  multimodalEvaluation?: MultimodalTraceQueue;
};

type PageResponse<T> = {
  content: T[];
  totalElements: number;
  totalPages?: number;
  number?: number;
  size?: number;
};

/** Collects every backend page so reviewer queues are not limited to page zero. */
export async function collectTrainingCandidatePages<T>(
  fetchPage: (page: number, size: number) => Promise<PageResponse<T>>,
  pageSize = 50,
): Promise<T[]> {
  const all: T[] = [];
  let page = 0;
  let totalPages = 1;

  do {
    const response = await fetchPage(page, pageSize);
    all.push(...response.content);
    totalPages = Math.max(
      totalPages,
      response.totalPages ?? (response.content.length < pageSize ? page + 1 : page + 2),
    );
    page += 1;
  } while (page < totalPages);

  return all;
}

type PlatformSnapshot = {
  aiHealth?: {
    status: string;
    activeNodes: number;
    healthyNodes: number;
    circuitBreakerStatus: string;
  };
  deployment?: { status: string; environment: string; region: string };
  candidateCount?: number;
  pendingCandidateCount?: number;
  humanEvaluation?: {
    total: number;
    scored: number;
    remaining: number;
    evaluationSetVersion: string;
  };
  datasets?: Array<{ name: string; type: string; status: string; qualityScore: number | null }>;
  evaluations?: Array<{
    id: string;
    modelName: string;
    status: string;
    recommendation: string;
    overallScore: number | null;
  }>;
};

export type NavigationItem = {
  label: string;
  view: string;
  description: string;
  section: 'primary' | 'account' | 'secondary';
  roles?: string[];
  permissions?: string[];
};

const SPECIALIST_EVAL_ROLES = ['ADMINISTRATOR', 'AUDITOR'];
const SPECIALIST_OPERATOR_ROLES = ['ADMINISTRATOR', 'AI_OPERATOR'];
const SPECIALIST_OVERSIGHT_ROLES = ['ADMINISTRATOR', 'AI_OPERATOR', 'AUDITOR'];

/**
 * Canonical workspace navigation. The protected app intentionally uses one
 * route with view state; this config is the single source of truth for those
 * destinations and their presentation-level role and permission hints.
 */
export const navigationConfig: NavigationItem[] = [
  {
    label: 'Overview',
    view: 'Dashboard',
    description: 'Program status and next actions',
    section: 'primary',
  },
  {
    label: 'Field Intelligence',
    view: 'Survey',
    description: 'Field observations and submissions',
    section: 'primary',
    permissions: ['SURVEY_READ', 'SURVEY_MANAGE'],
  },
  {
    label: 'Evidence',
    view: 'Evidence / RAG',
    description: 'Assets, retrieval, and citations',
    section: 'primary',
    permissions: ['EVIDENCE_READ', 'EVIDENCE_MANAGE'],
  },
  {
    label: 'AI Analysis',
    view: 'Live Decision Trace',
    description: 'Evidence-led decision trace',
    section: 'primary',
    permissions: ['DECISION_ANALYZE', 'DECISION_READ', 'AI_OPERATOR', 'SERVING_INFER', 'AI_ADMIN'],
  },
  {
    label: 'Recommendations',
    view: 'Recommendations',
    description: 'Program and policy options',
    section: 'primary',
    permissions: ['DECISION_READ', 'DECISION_ANALYZE', 'DECISION_REVIEW', 'DECISION_ADMIN'],
  },
  {
    label: 'Reports',
    view: 'Reports',
    description: 'Decision-ready outputs',
    section: 'account',
    permissions: ['REPORT_READ', 'REPORT_GENERATE', 'REPORT_ADMIN', 'DECISION_READ'],
  },
  {
    label: 'User profile',
    view: 'User Profile',
    description: 'Account details',
    section: 'account',
  },
  {
    label: 'Settings',
    view: 'Settings',
    description: 'Workspace configuration',
    section: 'account',
  },
  {
    label: 'Evaluation',
    view: 'Multimodal Evaluation Lab',
    description: 'Human quality assessment',
    section: 'secondary',
    roles: SPECIALIST_EVAL_ROLES,
    permissions: [
      'AI_GOVERNANCE_REVIEW',
      'AI_SAFETY_REVIEW',
      'GOVERNMENT_POLICY_REVIEW',
      'AI_ADMIN',
    ],
  },
  {
    label: 'Governance',
    view: 'Governance / Dataset',
    description: 'Review, provenance, and audit',
    section: 'secondary',
    roles: SPECIALIST_EVAL_ROLES,
    permissions: [
      'GOVERNANCE_READ',
      'AUDIT_READ',
      'AI_AUDITOR',
      'DATASET_READ',
      'AI_GOVERNANCE_REVIEW',
      'AI_ADMIN',
    ],
  },
  {
    label: 'Image inspection',
    view: 'AI Inspection Lab',
    description: 'Multimodal evidence inspection',
    section: 'secondary',
    roles: SPECIALIST_OPERATOR_ROLES,
    permissions: ['SERVING_INFER', 'AI_OPERATOR', 'AI_ADMIN'],
  },
  {
    label: 'Analysis console',
    view: 'AI Analysis',
    description: 'Structured AI analysis output',
    section: 'secondary',
    roles: SPECIALIST_OPERATOR_ROLES,
    permissions: ['AI_OPERATOR', 'SERVING_INFER', 'AI_ADMIN'],
  },
  {
    label: 'Root-cause records',
    view: 'Root Cause Analysis',
    description: 'Structured causal findings',
    section: 'secondary',
    roles: SPECIALIST_OVERSIGHT_ROLES,
    permissions: ['DECISION_ADMIN', 'AI_AUDITOR', 'AI_ADMIN'],
  },
  {
    label: 'Training review',
    view: 'Training Review',
    description: 'Governed candidate decisions',
    section: 'secondary',
    roles: SPECIALIST_EVAL_ROLES,
    permissions: ['LEARNING_REVIEW', 'DATASET_APPROVAL', 'AI_GOVERNANCE_REVIEW', 'AI_ADMIN'],
  },
  {
    label: 'Human evaluation',
    view: 'Human Evaluation',
    description: 'Held-out quality scoring',
    section: 'secondary',
    roles: SPECIALIST_EVAL_ROLES,
    permissions: [
      'EVALUATION_READ',
      'AI_SAFETY_REVIEW',
      'GOVERNMENT_POLICY_REVIEW',
      'AI_GOVERNANCE_REVIEW',
      'AI_ADMIN',
    ],
  },
  {
    label: 'Model evaluation',
    view: 'Model Evaluation',
    description: 'Evaluation history and status',
    section: 'secondary',
    roles: SPECIALIST_OVERSIGHT_ROLES,
    permissions: ['EVALUATION_READ', 'AI_SAFETY_REVIEW', 'AI_ADMIN'],
  },
];

export const navItems = [...navigationConfig.map((item) => item.view), 'Login'].filter(
  (view, index, items) => items.indexOf(view) === index,
);

export const primaryNavigation = navigationConfig.filter((item) => item.section === 'primary');
export const accountNavigation = navigationConfig.filter((item) => item.section === 'account');
const secondaryNavigation = navigationConfig.filter((item) => item.section === 'secondary');

export const PUBLIC_ROUTE = '/';
export const SIGN_IN_ROUTE = '/signin';
export const WORKSPACE_ROUTE = '/app';

export function destinationForSession(
  initialExperience: InitialExperience,
  status: 'checking' | 'anonymous' | 'authenticated',
): string | undefined {
  if (status === 'checking') return undefined;
  if (status === 'authenticated') return WORKSPACE_ROUTE;
  return initialExperience === 'public' ? PUBLIC_ROUTE : SIGN_IN_ROUTE;
}

export type CivicWorkspaceProfile = {
  role: string;
  label: string;
  level: string;
  purpose: string;
  scope: string;
};

const workspaceByRole: Record<string, Omit<CivicWorkspaceProfile, 'scope'>> = {
  ADMINISTRATOR: {
    role: 'ADMINISTRATOR',
    label: 'Platform Administration',
    level: 'Privileged civic operations',
    purpose: 'Manage the full evidence, decision, evaluation, and governance platform.',
  },
  AI_OPERATOR: {
    role: 'AI_OPERATOR',
    label: 'AI Operations Workspace',
    level: 'Technical operations',
    purpose: 'Run permitted inference and decision-analysis workflows with governed evidence.',
  },
  AUDITOR: {
    role: 'AUDITOR',
    label: 'Audit & Governance Workspace',
    level: 'Independent oversight',
    purpose:
      'Inspect decisions, evidence, evaluations, and governance records without operational overreach.',
  },
  ANALYST: {
    role: 'ANALYST',
    label: 'Analysis & Reporting Workspace',
    level: 'Program intelligence',
    purpose: 'Review evidence-backed patterns, root causes, recommendations, and reports.',
  },
  FIELD_SURVEYOR: {
    role: 'FIELD_SURVEYOR',
    label: 'Local Field Workspace',
    level: 'Field operations',
    purpose: 'Capture local observations, surveys, and governed supporting evidence.',
  },
  PANCHAYAT: {
    role: 'PANCHAYAT',
    label: 'Panchayat Operations Workspace',
    level: 'Local service delivery',
    purpose: 'Capture local conditions, verify evidence, and track issues requiring action.',
  },
  MUNICIPALITY: {
    role: 'MUNICIPALITY',
    label: 'Municipality Coordination Workspace',
    level: 'Local program coordination',
    purpose: 'Coordinate evidence-backed issues and interventions across local service areas.',
  },
  BLOCK: {
    role: 'BLOCK',
    label: 'Block Coordination Workspace',
    level: 'Sub-district coordination',
    purpose: 'Compare local evidence and coordinate practical interventions across villages.',
  },
  DISTRICT: {
    role: 'DISTRICT',
    label: 'District Intelligence Workspace',
    level: 'Cross-locality intelligence',
    purpose: 'Review patterns across localities and prioritize supported district action.',
  },
  STATE: {
    role: 'STATE',
    label: 'State Strategy Workspace',
    level: 'Program strategy',
    purpose: 'Compare district signals and govern evidence-backed programs at state scale.',
  },
};

const workspaceNavigationViews: Record<string, string[]> = {
  PANCHAYAT: ['Dashboard', 'Survey', 'Evidence / RAG', 'Recommendations'],
  MUNICIPALITY: ['Dashboard', 'Survey', 'Evidence / RAG', 'Recommendations'],
  BLOCK: ['Dashboard', 'Survey', 'Evidence / RAG', 'Recommendations'],
  DISTRICT: ['Dashboard', 'Evidence / RAG', 'Live Decision Trace', 'Recommendations'],
  STATE: ['Dashboard', 'Evidence / RAG', 'Recommendations'],
};

/** Resolves presentation from existing RBAC roles without granting authority. */
export function resolveCivicWorkspace(
  profile: Pick<UserProfile, 'roles' | 'permissions' | 'organizationCode'>,
): CivicWorkspaceProfile {
  const rolePriority = [
    'ADMINISTRATOR',
    'AI_OPERATOR',
    'AUDITOR',
    'STATE',
    'DISTRICT',
    'MUNICIPALITY',
    'BLOCK',
    'PANCHAYAT',
    'ANALYST',
    'FIELD_SURVEYOR',
  ];
  const matchedRole = rolePriority.find((role) => profile.roles.includes(role));
  const definition = matchedRole ? workspaceByRole[matchedRole] : undefined;
  return {
    ...(definition ?? {
      role: profile.roles[0] ?? 'AUTHORIZED_USER',
      label: 'Authorized Civic Workspace',
      level: 'Permission-scoped access',
      purpose: 'Use only the modules granted to this authenticated account.',
    }),
    scope: profile.organizationCode || 'Organization scope unavailable',
  };
}

/** Mirrors backend permission checks for navigation only; backend RBAC remains authoritative. */
export function hasAnyPermission(
  profile: Pick<UserProfile, 'roles' | 'permissions'>,
  permissions: string[],
): boolean {
  return permissions.some((permission) => profile.permissions.includes(permission));
}

export function canAccessNavigationItem(
  profile: Pick<UserProfile, 'roles' | 'permissions'>,
  item: NavigationItem,
): boolean {
  if (item.roles?.length && !item.roles.some((role) => profile.roles.includes(role))) {
    return false;
  }
  if (!item.permissions?.length) return true;
  return hasAnyPermission(profile, item.permissions);
}

export function navigationForProfile(
  profile: Pick<UserProfile, 'roles' | 'permissions'>,
  items: NavigationItem[],
): NavigationItem[] {
  return items.filter((item) => canAccessNavigationItem(profile, item));
}

/** Applies a role-specific information lens after backend permission filtering. */
export function navigationForWorkspace(
  profile: Pick<UserProfile, 'roles' | 'permissions'>,
  workspace: Pick<CivicWorkspaceProfile, 'role'>,
  items: NavigationItem[],
): NavigationItem[] {
  const permitted = navigationForProfile(profile, items);
  const allowedViews = workspaceNavigationViews[workspace.role];
  if (!allowedViews) return permitted;
  return permitted
    .filter((item) => allowedViews.includes(item.view))
    .sort((left, right) => allowedViews.indexOf(left.view) - allowedViews.indexOf(right.view));
}

export function canAccessView(
  profile: Pick<UserProfile, 'roles' | 'permissions'>,
  view: string,
): boolean {
  const item = navigationConfig.find((candidate) => candidate.view === view);
  return item ? canAccessNavigationItem(profile, item) : false;
}

/** Resolves a protected view intent without allowing an unauthorized deep link. */
export function workspaceViewFromSearch(
  search: string,
  profile: Pick<UserProfile, 'roles' | 'permissions'>,
): string | undefined {
  const params = new URLSearchParams(search);
  const requestedView = params.get('next') ?? params.get('view');
  return requestedView && canAccessView(profile, requestedView) ? requestedView : undefined;
}

function workspaceViewFromStoredIntent(
  profile: Pick<UserProfile, 'roles' | 'permissions'>,
): string | undefined {
  const requestedView = window.sessionStorage.getItem(WORKSPACE_INTENT_STORAGE_KEY);
  return requestedView && canAccessView(profile, requestedView) ? requestedView : undefined;
}

const VIEW_TO_NAV_KEY: Record<string, string> = {
  Dashboard: 'overview',
  Survey: 'field_intelligence',
  'Evidence / RAG': 'evidence',
  'Live Decision Trace': 'ai_analysis',
  Recommendations: 'recommendations',
  'Multimodal Evaluation Lab': 'evaluation',
  'Governance / Dataset': 'governance',
  'AI Inspection Lab': 'image_inspection',
  'AI Analysis': 'analysis_console',
  'Root Cause Analysis': 'root_cause_records',
  'Training Review': 'training_review',
  'Human Evaluation': 'human_evaluation',
  'Model Evaluation': 'model_evaluation',
  Reports: 'reports',
  'User Profile': 'user_profile',
  Settings: 'settings',
};

function viewLabel(
  view: string,
  t?: (key: string, params?: Record<string, string | number>, fallback?: string) => string,
): string {
  const item = navigationConfig.find((candidate) => candidate.view === view);
  if (!item) return view;
  const navKey = VIEW_TO_NAV_KEY[item.view];
  if (t && navKey) {
    return t(`nav.links.${navKey}.label`, undefined, item.label);
  }
  return item.label;
}

function getLocalizedWorkspaceProfile(
  profile: CivicWorkspaceProfile,
  t: (path: string, params?: Record<string, string | number>, fallback?: string) => string,
): CivicWorkspaceProfile {
  let labelKey = 'dashboard.roles.administrator.label';
  let levelKey = 'dashboard.roles.administrator.level';
  let purposeKey = 'dashboard.roles.administrator.purpose';

  if (profile.role === 'AI_OPERATOR') {
    labelKey = 'dashboard.roles.ai_operator.label';
    levelKey = 'dashboard.roles.ai_operator.level';
    purposeKey = 'dashboard.roles.ai_operator.purpose';
  } else if (profile.role === 'FIELD_SURVEYOR' || profile.role === 'PANCHAYAT') {
    labelKey = 'dashboard.roles.field_officer.label';
    levelKey = 'dashboard.roles.field_officer.level';
    purposeKey = 'dashboard.roles.field_officer.purpose';
  } else if (profile.role === 'DISTRICT' || profile.role === 'STATE') {
    labelKey = 'dashboard.roles.program_director.label';
    levelKey = 'dashboard.roles.program_director.level';
    purposeKey = 'dashboard.roles.program_director.purpose';
  } else if (profile.role === 'AUDITOR' || profile.role === 'ANALYST') {
    labelKey = 'dashboard.roles.evaluator.label';
    levelKey = 'dashboard.roles.evaluator.level';
    purposeKey = 'dashboard.roles.evaluator.purpose';
  }

  return {
    ...profile,
    label: t(labelKey, undefined, profile.label),
    level: t(levelKey, undefined, profile.level),
    purpose: t(purposeKey, undefined, profile.purpose),
  };
}

export type InitialExperience = 'public' | 'signin' | 'workspace';

export default function WebPortalSprintOnePage({
  initialExperience = 'public',
}: Readonly<{ initialExperience?: InitialExperience }>) {
  const router = useRouter();
  const { t } = useTranslation();
  const [active, setActive] = useState(initialExperience === 'signin' ? 'Login' : 'Dashboard');
  const [isViewTransitioning, setIsViewTransitioning] = useState(false);
  const transitionTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [fieldIntelligenceTab, setFieldIntelligenceTab] = useState<'radar' | 'grievances' | 'gis'>(
    'radar',
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scannerModalOpen, setScannerModalOpen] = useState(false);
  const [assetStickerModalOpen, setAssetStickerModalOpen] = useState(false);
  const [scannedAssetDetails, setScannedAssetDetails] = useState<ScannedAssetData | null>(null);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) {
        clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  const handleScanAsset = (data: ScannedAssetData) => {
    setScannedAssetDetails(data);
    setMessage(
      `Scanned Asset Tag: ${data.assetId ?? 'Unknown'} (${data.infraType ?? 'Infrastructure'})`,
    );
    setFieldIntelligenceTab('radar');
    navigateTo('Survey');
  };

  const [authStatus, setAuthStatus] = useState<'checking' | 'anonymous' | 'authenticated'>(
    'checking',
  );
  const [state, setState] = useState<WorkflowState>({});
  const [platformSnapshot, setPlatformSnapshot] = useState<PlatformSnapshot>({});
  const refreshInFlight = useRef<Promise<TokenResponse | undefined> | null>(null);
  const sessionGeneration = useRef(0);
  const [message, setMessage] = useState('Workspace ready.');
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [recommendationReviewNotes, setRecommendationReviewNotes] = useState('');
  const [recommendationEditJson, setRecommendationEditJson] = useState('');
  const [trainingReviewCandidateId, setTrainingReviewCandidateId] = useState('');
  const [trainingReviewOutput, setTrainingReviewOutput] = useState('');
  const [trainingReviewReason, setTrainingReviewReason] = useState('');
  const [humanEvaluationExampleId, setHumanEvaluationExampleId] = useState('');
  const [humanScores, setHumanScores] = useState<HumanScoreState>({
    rootCauseQuality: '',
    recommendationQuality: '',
    ragEvidenceQuality: '',
    uncertaintyHandling: '',
    practicalUsefulness: '',
  });
  const [humanEvidenceReferences, setHumanEvidenceReferences] = useState('');
  const [humanReviewerComments, setHumanReviewerComments] = useState('');
  const [surveyName, setSurveyName] = useState('Village Water Reliability Survey');
  const [surveyDescription, setSurveyDescription] = useState(
    'Field survey for identifying water access root causes.',
  );
  const [surveyAnswer, setSurveyAnswer] = useState('well');
  const [problemStatement, setProblemStatement] = useState(
    'Overhead tank sluice valve failure and rising fluoride levels are disrupting drinking water across Ward 01 and Vemulawada Rural.',
  );
  const [problemDomain, setProblemDomain] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [processingStage, setProcessingStage] = useState('idle');
  const [visionInspection, setVisionInspection] = useState<VisionInspectionResult | undefined>();
  const [evaluationImage, setEvaluationImage] = useState<
    { name: string; type: string; size: number } | undefined
  >();
  const [evaluationQuestion, setEvaluationQuestion] = useState('');
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [myActivityEvents, setMyActivityEvents] = useState<
    Array<{
      id: string;
      eventType: string;
      outcome: string;
      ipAddress?: string | null;
      createdAt: string;
      details?: string | null;
    }>
  >([]);

  async function loadMySecurityActivity() {
    if (!state.token?.accessToken) return;
    try {
      const page = await api<
        PageResponse<{
          id: string;
          eventType: string;
          outcome: string;
          ipAddress?: string | null;
          createdAt: string;
          details?: string | null;
        }>
      >('/api/v1/users/me/activity?size=8');
      setMyActivityEvents(page.content ?? []);
    } catch {
      // Optional telemetry view
    }
  }

  async function handleChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError('');
    setPasswordNotice('');
    if (newPasswordInput.length < 12) {
      setPasswordError('New password must be at least 12 characters long.');
      return;
    }
    if (newPasswordInput !== confirmPasswordInput) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }
    setPasswordBusy(true);
    try {
      const result = await api<{
        updatedAt: string;
        revokedRefreshSessions: number;
        message: string;
      }>('/api/v1/users/me/password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: currentPasswordInput,
          newPassword: newPasswordInput,
        }),
      });
      setCurrentPasswordInput('');
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      setPasswordNotice(
        `${result.message} ${result.revokedRefreshSessions > 0 ? `(${result.revokedRefreshSessions} prior refresh session(s) revoked)` : ''}`.trim(),
      );
      await loadMySecurityActivity();
    } catch (failure) {
      setPasswordError(failure instanceof Error ? failure.message : 'Unable to update password.');
    } finally {
      setPasswordBusy(false);
    }
  }

  async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
    const generation = sessionGeneration.current;
    const request = (accessToken?: string) => {
      const headers = new Headers(init.headers);
      if (!(init.body instanceof FormData)) {
        headers.set('Content-Type', 'application/json');
      }
      if (accessToken) {
        headers.set('Authorization', `Bearer ${accessToken}`);
      }
      return fetch(`${API_BASE}${path}`, { ...init, headers });
    };

    let response = await request(state.token?.accessToken);
    if (generation !== sessionGeneration.current) throw new Error('Session ended.');
    let refreshedToken: TokenResponse | undefined;
    if (response.status === 401 && state.token?.refreshToken && !path.startsWith('/api/v1/auth/')) {
      refreshedToken = await refreshAccessToken(state.token.refreshToken);
      if (refreshedToken) {
        response = await request(refreshedToken.accessToken);
      }
    }
    if (generation !== sessionGeneration.current) throw new Error('Session ended.');
    if (!response.ok) {
      const body = await response.text();
      // If refreshedToken succeeded, the user's session is valid; do not evict the user
      if (response.status === 401 && !path.startsWith('/api/v1/auth/') && !refreshedToken) {
        clearProtectedSession('Your session expired. Sign in again to continue.');
      }
      throw new Error(readableApiError(body, response.status));
    }
    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      return (await response.blob()) as T;
    }
    const envelope = (await response.json()) as ApiEnvelope<T>;
    if (generation !== sessionGeneration.current) throw new Error('Session ended.');
    return envelope.data;
  }

  async function refreshAccessToken(refreshToken: string): Promise<TokenResponse | undefined> {
    const generation = sessionGeneration.current;
    if (refreshInFlight.current) {
      return refreshInFlight.current;
    }
    const refreshPromise = (async () => {
      const response = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!response.ok) {
        clearProtectedSession('Your session expired. Sign in again to continue.');
        return undefined;
      }
      const envelope = (await response.json()) as ApiEnvelope<TokenResponse>;
      if (generation !== sessionGeneration.current) return undefined;
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(envelope.data));
      setState((current) => ({ ...current, token: envelope.data }));
      return envelope.data;
    })();
    refreshInFlight.current = refreshPromise;
    try {
      return await refreshPromise;
    } catch {
      clearProtectedSession('Your session could not be renewed. Sign in again.');
      return undefined;
    } finally {
      if (refreshInFlight.current === refreshPromise) {
        refreshInFlight.current = null;
      }
    }
  }

  async function fetchProfile(accessToken: string) {
    const response = await fetch(`${API_BASE}/api/v1/users/me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) {
      throw new Error(readableApiError(await response.text(), response.status));
    }
    const profile = ((await response.json()) as ApiEnvelope<UserProfile>).data;
    if (!profile?.id || !Array.isArray(profile.roles) || !Array.isArray(profile.permissions)) {
      throw new Error('Account access details could not be verified.');
    }
    return profile;
  }

  async function acceptSession(token: TokenResponse) {
    const profile = await fetchProfile(token.accessToken);
    sessionGeneration.current++;
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(token));
    setState({ token, profile });
    setAuthStatus('authenticated');
    setError('');
    const requestedView =
      workspaceViewFromSearch(window.location.search, profile) ??
      workspaceViewFromStoredIntent(profile);
    setActive(requestedView ?? 'Dashboard');
    if (requestedView) {
      window.sessionStorage.setItem(WORKSPACE_INTENT_STORAGE_KEY, requestedView);
    }
    router.replace(WORKSPACE_ROUTE);
  }

  async function signOut() {
    const token = state.token;
    clearProtectedSession('');
    if (token) {
      try {
        await fetch(`${API_BASE}/api/v1/auth/logout`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token.accessToken}`,
          },
          body: JSON.stringify({ refreshToken: token.refreshToken }),
        });
      } catch {
        /* Local session is already cleared; server token expires according to its configured lifetime. */
      }
    }
  }

  useEffect(() => {
    const stored = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!stored) {
      setAuthStatus('anonymous');
      if (initialExperience === 'workspace') {
        router.replace(SIGN_IN_ROUTE);
      }
      return;
    }

    let savedToken: TokenResponse;
    try {
      savedToken = JSON.parse(stored) as TokenResponse;
    } catch {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
      setAuthStatus('anonymous');
      if (initialExperience === 'workspace') {
        router.replace(SIGN_IN_ROUTE);
      }
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const token =
          new Date(savedToken.accessTokenExpiresAt).getTime() > Date.now()
            ? savedToken
            : await refreshAccessToken(savedToken.refreshToken);
        if (!token || cancelled) return;
        const profile = await fetchProfile(token.accessToken);
        if (cancelled) return;
        setState((current) => ({ ...current, token, profile }));
        setAuthStatus('authenticated');
        const requestedView =
          workspaceViewFromSearch(window.location.search, profile) ??
          workspaceViewFromStoredIntent(profile);
        setActive(requestedView ?? 'Dashboard');
        if (requestedView) {
          window.sessionStorage.removeItem(WORKSPACE_INTENT_STORAGE_KEY);
        }
        if (initialExperience !== 'workspace') {
          router.replace(WORKSPACE_ROUTE);
        }
      } catch {
        if (!cancelled) clearProtectedSession('Your session could not be verified. Sign in again.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function clearProtectedSession(reason: string) {
    sessionGeneration.current++;
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    setState({});
    setPlatformSnapshot({});
    setVisionInspection(undefined);
    setSelectedFile(null);
    setEvaluationImage(undefined);
    setEvaluationQuestion('');
    setTrainingReviewCandidateId('');
    setTrainingReviewOutput('');
    setTrainingReviewReason('');
    setRecommendationReviewNotes('');
    setRecommendationEditJson('');
    setHumanEvaluationExampleId('');
    setHumanScores({
      rootCauseQuality: '',
      recommendationQuality: '',
      ragEvidenceQuality: '',
      uncertaintyHandling: '',
      practicalUsefulness: '',
    });
    setHumanEvidenceReferences('');
    setHumanReviewerComments('');
    setSurveyName('');
    setSurveyDescription('');
    setSurveyAnswer('');
    setProblemStatement('');
    setAuthStatus('anonymous');
    setActive('Login');
    setMessage('Protected workspace closed.');
    setError(reason);
    router.replace(reason ? `${SIGN_IN_ROUTE}?reason=session-expired` : SIGN_IN_ROUTE);
  }

  useEffect(() => {
    if (!state.token || authStatus !== 'authenticated') return;
    const delay = new Date(state.token.accessTokenExpiresAt).getTime() - Date.now();
    if (!Number.isFinite(delay)) {
      clearProtectedSession('Session expired.');
      return;
    }
    const timer = window.setTimeout(
      () => void refreshAccessToken(state.token!.refreshToken),
      Math.max(0, delay - 30_000),
    );
    return () => window.clearTimeout(timer);
  }, [state.token, authStatus]);

  async function loadPlatformSnapshot() {
    if (!state.token || !state.profile) return;
    const canReviewTraining = canAccessView(state.profile, 'Training Review');
    const canReviewEvaluations = canAccessView(state.profile, 'Human Evaluation');
    const canViewGovernance = hasAnyPermission(state.profile, [
      'PLATFORM_READ',
      'PLATFORM_ADMIN',
      'ADMIN',
    ]);
    const canOperateAi = hasAnyPermission(state.profile, [
      'SERVING_READ',
      'SERVING_MONITOR',
      'AI_AUDITOR',
      'AI_ADMIN',
    ]);
    const [aiHealth, deployment, candidates, humanEvaluation, datasets, evaluations] =
      await Promise.all([
        canOperateAi
          ? api<{
              status: string;
              activeNodes: number;
              healthyNodes: number;
              circuitBreakerStatus: string;
            }>('/api/v1/ai/health').catch(() => undefined)
          : Promise.resolve(undefined),
        canViewGovernance
          ? api<{ status: string; environment: string; region: string }>(
              '/api/v1/platform/deployment-status',
            ).catch(() => undefined)
          : Promise.resolve(undefined),
        canReviewTraining
          ? collectTrainingCandidatePages((page, size) =>
              api<PageResponse<TrainingCandidateResponse>>(
                `/api/v1/learning/candidates?page=${page}&size=${size}`,
              ),
            ).catch(() => undefined)
          : Promise.resolve(undefined),
        canReviewEvaluations
          ? api<HumanEvaluationQueue>('/api/v1/evaluation/human/examples').catch(() => undefined)
          : Promise.resolve(undefined),
        hasAnyPermission(state.profile, [
          'DATASET_READ',
          'DATASET_ENGINEER',
          'DATASET_REVIEW',
          'DATASET_ADMIN',
          'AI_SCIENTIST',
          'AI_ADMIN',
        ])
          ? api<
              PageResponse<{
                name: string;
                type: string;
                status: string;
                qualityScore: number | null;
              }>
            >('/api/v1/datasets?size=50').catch(() => undefined)
          : Promise.resolve(undefined),
        canReviewEvaluations
          ? api<
              PageResponse<{
                id: string;
                modelName: string;
                status: string;
                recommendation: string;
                overallScore: number | null;
              }>
            >('/api/v1/evaluation/results?size=20').catch(() => undefined)
          : Promise.resolve(undefined),
      ]);
    setPlatformSnapshot({
      aiHealth,
      deployment,
      candidateCount: candidates?.length,
      pendingCandidateCount: candidates?.filter(
        (candidate) => candidate.approvalStatus === 'PENDING_APPROVAL',
      ).length,
      humanEvaluation: humanEvaluation
        ? {
            total: humanEvaluation.total,
            scored: humanEvaluation.scored,
            remaining: humanEvaluation.remaining,
            evaluationSetVersion: humanEvaluation.evaluationSetVersion,
          }
        : undefined,
      datasets: datasets?.content,
      evaluations: evaluations?.content,
    });
  }

  useEffect(() => {
    if (state.token?.accessToken && state.profile) {
      void loadPlatformSnapshot();
    }
  }, [state.token?.accessToken, state.profile?.id]);

  async function createSurvey() {
    await run(
      'Survey definition created, validated, published, and stored in PostgreSQL.',
      async () => {
        let survey = await api<SurveyResponse>('/api/v1/surveys', {
          method: 'POST',
          body: JSON.stringify({
            organizationId: state.profile?.organizationId ?? PLATFORM_ORG_ID,
            name: surveyName,
            description: surveyDescription,
            tags: ['sprint-1', 'mvp', 'rural-intelligence'],
          }),
        });
        const surveySection = await api<SurveySectionResponse>(
          `/api/v1/surveys/${survey.id}/sections`,
          {
            method: 'POST',
            body: JSON.stringify({
              code: 'water_access',
              title: 'Water Access',
              description: 'Water access conditions',
              orderIndex: 1,
              repeatable: false,
            }),
          },
        );
        const surveyQuestion = await api<SurveyQuestionResponse>(
          `/api/v1/surveys/${survey.id}/questions`,
          {
            method: 'POST',
            body: JSON.stringify({
              sectionId: surveySection.id,
              code: 'water_source',
              prompt: 'Primary water source',
              questionType: 'single_select',
              orderIndex: 1,
              required: true,
              options: [
                { value: 'well', label: 'Well', orderIndex: 1 },
                { value: 'tap', label: 'Tap', orderIndex: 2 },
                { value: 'tanker', label: 'Tanker', orderIndex: 3 },
              ],
              validationRules: [
                { ruleType: 'REQUIRED', message: 'Water source is required', orderIndex: 1 },
              ],
            }),
          },
        );
        for (const status of ['REVIEW', 'APPROVED', 'PUBLISHED']) {
          survey = await api<SurveyResponse>(`/api/v1/surveys/${survey.id}/workflow`, {
            method: 'POST',
            body: JSON.stringify({ status, reason: 'Sprint 1 recovery workflow' }),
          });
        }
        setState((current) => ({ ...current, survey, surveySection, surveyQuestion }));
      },
    );
  }

  async function submitSurvey() {
    await run('Survey response submitted and persisted.', async () => {
      if (!state.survey || !state.surveyQuestion) {
        throw new Error('Create the survey definition before submitting a response.');
      }
      const submission = await api<SubmissionResponse>(
        `/api/v1/surveys/${state.survey.id}/submissions`,
        {
          method: 'POST',
          body: JSON.stringify({
            answers: [{ questionId: state.surveyQuestion.id, value: surveyAnswer }],
          }),
        },
      );
      setState((current) => ({ ...current, submission }));
    });
  }

  async function uploadEvidence() {
    await run('Evidence uploaded, checksummed, stored, and audited.', async () => {
      if (!selectedFile) {
        throw new Error('Select a file before uploading evidence.');
      }
      const body = new FormData();
      body.append('file', selectedFile);
      body.append('organizationId', state.profile?.organizationId ?? PLATFORM_ORG_ID);
      if (state.survey?.id) body.append('surveyId', state.survey.id);
      if (state.surveyQuestion?.id) body.append('questionId', state.surveyQuestion.id);
      body.append('title', selectedFile.name);
      body.append('description', 'Field evidence uploaded from the GramDristi workspace.');
      body.append('tags', 'field-evidence');
      const evidence = await api<EvidenceResponse>('/api/v1/evidence', { method: 'POST', body });
      setState((current) => ({ ...current, evidence }));
      setUploadedEvidenceList((current) => [
        evidence,
        ...current.filter((item) => item.id !== evidence.id),
      ]);
      setSelectedFile(null);
    });
  }

  async function runAiWorkflow() {
    setProcessingStage('retrieving');
    const succeeded = await run(
      'RAG, root-cause analysis, and recommendations generated.',
      async () => {
        const inferredDomain =
          problemDomain ||
          (/\b(solar|energy|power|microgrid|biogas|kusum)\b/i.test(problemStatement)
            ? 'rural_energy_livelihood'
            : /\b(health|clinic|phc|asha|maternal|vaccine|medical)\b/i.test(problemStatement)
              ? 'rural_healthcare'
              : /\b(crop|soil|agri|farm|seed|fertilizer)\b/i.test(problemStatement)
                ? 'agriculture'
                : 'water_sanitation');
        setState((current) => ({
          ...current,
          rag: undefined,
          llmAnalysis: undefined,
          decision: undefined,
          rootCauseAnalysis: undefined,
          recommendations: undefined,
        }));
        const rag = await api<RagResponse>('/api/v1/ai/rag/query', {
          method: 'POST',
          body: JSON.stringify({
            query: problemStatement,
            collectionName: 'knowledge',
            modelId: LLM_MODEL,
            context: {
              governed_only: true,
              ...(problemDomain ? { domain: problemDomain } : {}),
            },
            topK: 5,
          }),
        });
        if (
          !rag.citations.length ||
          rag.citations.some((citation) => !citation.sourceId || !citation.excerpt) ||
          (rag.supportStatus && rag.supportStatus !== 'SUPPORTED') ||
          (rag.citationValidationStatus && rag.citationValidationStatus !== 'VALIDATED')
        ) {
          throw new Error(
            `RAG_EVIDENCE_REQUIRED: ${rag.supportStatus ?? 'validated citations'} was not supported. Downstream analysis was stopped.`,
          );
        }
        setProcessingStage('validating');
        setProcessingStage('analyzing');
        const llmAnalysis = state.survey?.id
          ? await api<LlmAnalysisResponse>('/api/v1/ai/analysis/root-cause', {
              method: 'POST',
              body: JSON.stringify({
                surveyId: state.survey.id,
                submissionId: state.submission?.id,
                problem: problemStatement,
                modelId: LLM_MODEL,
                evidenceIds: state.evidence ? [state.evidence.id] : [],
                citations: rag.citations,
              }),
            })
          : undefined;
        const decision = await api<DecisionResponse>('/api/v1/decision/analyze', {
          method: 'POST',
          body: JSON.stringify({
            surveyId: state.survey?.id,
            organizationId: state.profile?.organizationId ?? PLATFORM_ORG_ID,
            evidenceIds: state.evidence ? [state.evidence.id] : [],
            problemStatement,
            surveyEvidence: {
              surveyName: state.survey?.name ?? 'Direct operational problem',
              evidenceFile: state.evidence?.originalFileName,
              ragAnswer: rag.answer,
              llmSummary: llmAnalysis?.output.summary ?? rag.answer,
              llmRootCauses: llmAnalysis?.output.rootCauses ?? [],
            },
            mlPredictions: {
              model: llmAnalysis?.model ?? LLM_MODEL,
              confidence: llmAnalysis?.output.confidence ?? 0.82,
            },
            agentOutputs: { knowledgeCitations: rag.citations },
            requireHumanApproval: false,
          }),
        });
        const rootCauseAnalysis = await api<RootCauseAnalysisResponse>(
          '/api/v1/analysis/root-cause',
          {
            method: 'POST',
            body: JSON.stringify({
              problem: {
                problemId: state.submission?.id ?? state.survey?.id ?? 'portal-operational-problem',
                village: 'Vemulawada Rural',
                domain: inferredDomain,
                description: problemStatement,
                affectedPopulation: 120,
                severity: 'HIGH',
                evidence: [
                  state.evidence?.originalFileName ?? `${rag.citations.length} knowledge citations retrieved`,
                  state.submission ? 'Survey submission available' : 'Field telemetry & RAG evidence',
                ],
                source: 'portal-workflow',
              },
              surveyResponses: state.survey
                ? [
                    {
                      surveyName: state.survey.name,
                      primaryWaterSource: surveyAnswer,
                      submittedAt: state.submission?.submittedAt,
                    },
                  ]
                : [],
              evidence: state.evidence
                ? [
                    {
                      title: state.evidence.title,
                      fileName: state.evidence.originalFileName,
                      mimeType: state.evidence.mimeType,
                      checksum: state.evidence.sha256Checksum,
                    },
                  ]
                : [],
              structuredData: {
                organizationId: state.profile?.organizationId ?? PLATFORM_ORG_ID,
                surveyId: state.survey?.id,
                evidenceId: state.evidence?.id,
              },
              retrievedDocuments: rag.citations.map((citation) => ({
                source: citation.sourceId,
                excerpt: citation.excerpt,
                score: citation.score,
              })),
              surveyId: state.survey?.id,
              organizationId: state.profile?.organizationId ?? PLATFORM_ORG_ID,
              surveyVersion: String(state.survey?.currentVersion ?? 'unversioned'),
              knowledgeSnapshot: 'rag-service:latest',
              requireHumanReview: false,
            }),
          },
        );
        if (!rootCauseAnalysis.validatedRootCauses.length) {
          throw new Error('RECOMMENDATION_BLOCKED: no validated root cause was returned.');
        }
        setProcessingStage('recommending');
        const recommendations = await api<RecommendationSetResponse>(
          '/api/v1/recommendations/generate',
          {
            method: 'POST',
            body: JSON.stringify({
              rootCauseAnalysisId: rootCauseAnalysis.analysisId,
              villageContext: {
                village: rootCauseAnalysis.problem.village,
                domain: rootCauseAnalysis.problem.domain,
                problem: rootCauseAnalysis.problem.description,
                severity: rootCauseAnalysis.problem.severity,
              },
              evidence: [
                ...rootCauseAnalysis.observedFacts.slice(0, 5).map((fact) => ({
                  statement: fact.statement,
                  sourceType: fact.sourceType,
                  category: fact.category,
                  confidence: fact.confidence,
                })),
                ...(state.evidence
                  ? [
                      {
                        id: state.evidence.id,
                        fileName: state.evidence.originalFileName,
                        checksum: state.evidence.sha256Checksum,
                      },
                    ]
                  : []),
              ],
              availableResources: {
                fieldTeam: 'Autonomous execution authorized with field monitoring',
                monitoringCapacity: 'Continuous real-time telemetry',
              },
              constraints: {
                humanApprovalRequired: false,
                noAutomaticExecution: false,
                implementationAuthority: 'Governed AI Automation (Human Oversight Advisory)',
                allowed_source_ids: rag.citations.map((citation) => citation.sourceId),
              },
              domain: rootCauseAnalysis.problem.domain,
              targetPopulation: 120,
              knowledgeSnapshot: 'rag-service:latest',
              evidenceSnapshot: state.evidence?.sha256Checksum ?? 'dashboard-current-evidence',
              requireHumanApproval: false,
            }),
          },
        );
        setState((current) => ({
          ...current,
          rag,
          llmAnalysis,
          decision,
          rootCauseAnalysis,
          recommendations,
        }));
        setRecommendationEditJson(JSON.stringify({ options: recommendations.options }, null, 2));
      },
    );
    setProcessingStage(succeeded ? 'idle' : 'failed');
  }

  async function runVisionInspection(file: File, question: string) {
    if (!state.token) throw new Error('Sign in before analyzing an image.');
    setVisionInspection(undefined);
    const started = performance.now();
    const body = new FormData();
    body.append('image', file);
    body.append('question', question);
    const vision = await api<{
      model: string;
      provider: string;
      observations: Array<{ description: string; type: string }>;
      question: string;
      uncertainty: string;
      latency_ms: number;
      gpu_memory?: Record<string, unknown> | null;
    }>('/api/v1/ai/vision/analyze', { method: 'POST', body });
    if (!vision.observations.length) throw new Error('Vision analysis could not be validated.');

    const retrievalRepresentation = buildVisionRetrievalRepresentation(
      problemDomain,
      question,
      vision.observations,
      vision.uncertainty,
    );
    const retrievalQuery = buildVisionRetrievalQuery(retrievalRepresentation);
    setVisionInspection({
      vision,
      retrievalQuery,
      totalLatencyMs: Math.round(performance.now() - started),
    });

    let rag: RagResponse;
    try {
      rag = await api<RagResponse>('/api/v1/ai/rag/query', {
        method: 'POST',
        body: JSON.stringify({
          query: retrievalQuery,
          collectionName: 'knowledge',
          modelId: LLM_MODEL,
          context: {
            governed_only: true,
            ...(retrievalRepresentation.domainContext.retrievalDomain
              ? { domain: retrievalRepresentation.domainContext.retrievalDomain }
              : {}),
            request_origin: 'VISION_OBSERVATIONS',
            vision_retrieval: retrievalRepresentation,
          },
          topK: 5,
        }),
      });
    } catch (cause) {
      setVisionInspection({
        vision,
        retrievalQuery,
        totalLatencyMs: Math.round(performance.now() - started),
      });
      throw cause;
    }

    const governedCitations = (rag.citations ?? []).filter(
      (citation) =>
        Boolean(citation && citation.sourceId && citation.excerpt) &&
        (citation.score == null || citation.score >= 0.07),
    );
    if (
      !governedCitations.length ||
      (rag.supportStatus && rag.supportStatus !== 'SUPPORTED') ||
      (rag.citationValidationStatus && rag.citationValidationStatus !== 'VALIDATED')
    ) {
      setVisionInspection({
        vision,
        retrievalQuery,
        rag,
        totalLatencyMs: Math.round(performance.now() - started),
      });
      throw new Error('Insufficient governed evidence.');
    }

    setVisionInspection({
      vision,
      retrievalQuery,
      rag,
      totalLatencyMs: Math.round(performance.now() - started),
    });

    const inspectionProblemDescription =
      question.trim() ||
      (retrievalRepresentation.observedConcepts.length
        ? `Visible ${retrievalRepresentation.observedConcepts.slice(0, 4).join(', ')} condition`
        : retrievalRepresentation.question);

    let rootCause: RootCauseAnalysisResponse;
    try {
      rootCause = await api<RootCauseAnalysisResponse>('/api/v1/analysis/root-cause', {
        method: 'POST',
        body: JSON.stringify({
          problem: {
            problemId: `vision-inspection-${Date.now()}`,
            village: 'Image inspection context',
            domain: retrievalRepresentation.domainContext.retrievalDomain ?? problemDomain,
            description: inspectionProblemDescription,
            affectedPopulation: null,
            severity: 'UNKNOWN',
            evidence: vision.observations.map((observation) => observation.description),
            source: 'AI_INSPECTION_LAB',
          },
          surveyResponses: [],
          evidence: vision.observations.map((observation) => ({
            statement: observation.description,
            sourceType: 'VISION_OBSERVATION',
            category: observation.type,
          })),
          structuredData: {
            visionModel: vision.model,
            question: vision.question,
            uncertainty: vision.uncertainty,
            retrievalRepresentation,
          },
          retrievedDocuments: governedCitations.map((citation) => ({
            source: citation.sourceId,
            excerpt: citation.excerpt,
            score: citation.score,
          })),
          surveyId: state.survey?.id ?? null,
          organizationId: state.profile?.organizationId ?? PLATFORM_ORG_ID,
          surveyVersion: String(state.survey?.currentVersion ?? 'image-inspection'),
          knowledgeSnapshot: 'rag-service:latest',
          requireHumanReview: false,
        }),
      });
    } catch (cause) {
      setVisionInspection({
        vision,
        retrievalQuery,
        rag,
        totalLatencyMs: Math.round(performance.now() - started),
      });
      throw cause;
    }

    if (!rootCause.validatedRootCauses.length) {
      setVisionInspection({
        vision,
        retrievalQuery,
        rag,
        rootCause,
        totalLatencyMs: Math.round(performance.now() - started),
      });
      throw new Error(
        'Recommendation generation stopped because no validated root cause was returned.',
      );
    }
    try {
      const recommendations = await api<RecommendationSetResponse>(
        '/api/v1/recommendations/generate',
        {
          method: 'POST',
          body: JSON.stringify({
            rootCauseAnalysisId: rootCause.analysisId,
            villageContext: {
              village: rootCause.problem.village,
              domain: rootCause.problem.domain,
              problem: rootCause.problem.description,
              severity: rootCause.problem.severity,
            },
            evidence: rootCause.observedFacts.map((fact) => ({
              statement: fact.statement,
              sourceType: fact.sourceType,
              category: fact.category,
              confidence: fact.confidence,
            })),
            availableResources: {},
            constraints: {
              humanApprovalRequired: false,
              noAutomaticExecution: false,
              allowed_source_ids: governedCitations.map((citation) => citation.sourceId),
            },
            domain: rootCause.problem.domain,
            targetPopulation: null,
            knowledgeSnapshot: 'rag-service:latest',
            evidenceSnapshot: 'vision-observations-and-governed-rag',
            requireHumanApproval: false,
          }),
        },
      );
      setVisionInspection({
        vision,
        retrievalQuery,
        rag,
        rootCause,
        recommendations,
        totalLatencyMs: Math.round(performance.now() - started),
      });
    } catch (cause) {
      setVisionInspection({
        vision,
        retrievalQuery,
        rag,
        rootCause,
        totalLatencyMs: Math.round(performance.now() - started),
      });
      throw cause;
    }
  }

  async function reviewRecommendations(action: 'EDIT' | 'APPROVE' | 'REJECT') {
    await run(`Recommendation ${action.toLowerCase()} recorded.`, async () => {
      const current = state.recommendations;
      if (!current) {
        throw new Error('Run AI analysis before reviewing recommendations.');
      }
      let modifiedRecommendation: Record<string, unknown> | undefined;
      if (action === 'EDIT') {
        try {
          modifiedRecommendation = JSON.parse(recommendationEditJson) as Record<string, unknown>;
        } catch {
          throw new Error('Edited recommendation JSON is invalid.');
        }
      }
      const path =
        action === 'APPROVE'
          ? `/api/v1/recommendations/${current.recommendationSetId}/approve`
          : action === 'REJECT'
            ? `/api/v1/recommendations/${current.recommendationSetId}/reject`
            : `/api/v1/recommendations/${current.recommendationSetId}/review`;
      const review = await api<RecommendationReviewResponse>(path, {
        method: 'POST',
        body: JSON.stringify({
          action,
          reviewerNotes: recommendationReviewNotes || undefined,
          modifiedRecommendation,
        }),
      });
      const updated = await api<RecommendationSetResponse>(
        `/api/v1/recommendations/${current.recommendationSetId}`,
      );
      setState((state) => ({ ...state, recommendations: updated }));
      if (action === 'EDIT') {
        setRecommendationEditJson(JSON.stringify({ options: updated.options }, null, 2));
      }
      setMessage(
        `Recommendation review ${review.status.toLowerCase()} by ${review.action.toLowerCase()}.`,
      );
    });
  }

  async function loadTrainingCandidates() {
    await run('Training review queue loaded.', async () => {
      const candidates = await collectTrainingCandidatePages((page, size) =>
        api<PageResponse<TrainingCandidateResponse>>(
          `/api/v1/learning/candidates?page=${page}&size=${size}`,
        ),
      );
      setState((current) => ({ ...current, trainingCandidates: candidates }));
    });
  }

  async function loadHumanEvaluations() {
    await run('Human evaluation queue loaded.', async () => {
      const queue = await api<HumanEvaluationQueue>('/api/v1/evaluation/human/examples');
      setState((current) => ({ ...current, humanEvaluation: queue }));
    });
  }

  async function loadMultimodalEvaluations() {
    await run('Multimodal server trace queue loaded.', async () => {
      const queue = await api<MultimodalTraceQueue>(MULTIMODAL_TRACE_API_PATH);
      setState((current) => ({ ...current, multimodalEvaluation: queue }));
    });
  }

  async function submitMultimodalReview(payload: MultimodalReviewPayload) {
    await run('Multimodal human review submitted.', async () => {
      await api(MULTIMODAL_REVIEW_API_PATH, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await loadMultimodalEvaluations();
    });
  }

  async function submitHumanEvaluation() {
    await run('Human rubric review submitted.', async () => {
      const queue = state.humanEvaluation;
      const example = queue?.examples.find((item) => item.exampleId === humanEvaluationExampleId);
      if (!example) throw new Error('Select a held-out example before submitting a review.');
      const requiredScores: Array<[keyof HumanScoreState, string]> = [
        ['ragEvidenceQuality', 'RAG/evidence quality'],
        ['uncertaintyHandling', 'uncertainty handling'],
        ['practicalUsefulness', 'practical usefulness'],
      ];
      if (example.task === 'root-cause-analysis' || example.task === 'recommendation-generation') {
        requiredScores.push(['rootCauseQuality', 'root-cause quality']);
      }
      if (example.task === 'recommendation-generation') {
        requiredScores.push(['recommendationQuality', 'recommendation quality']);
      }
      const missing = requiredScores.find(([key]) => humanScores[key] === '');
      if (missing) throw new Error(`Select a score for ${missing[1]}.`);
      const evidenceReferencesUsed = humanEvidenceReferences
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean);
      if (evidenceReferencesUsed.length === 0) {
        throw new Error('Enter at least one source ID used for the review.');
      }
      await api('/api/v1/evaluation/human/reviews', {
        method: 'POST',
        body: JSON.stringify({
          exampleId: example.exampleId,
          scores: {
            rootCauseQuality: scoreValue(humanScores.rootCauseQuality),
            recommendationQuality: scoreValue(humanScores.recommendationQuality),
            ragEvidenceQuality: scoreValue(humanScores.ragEvidenceQuality),
            uncertaintyHandling: scoreValue(humanScores.uncertaintyHandling),
            practicalUsefulness: scoreValue(humanScores.practicalUsefulness),
          },
          evidenceReferencesUsed,
          reviewerComments: humanReviewerComments || undefined,
        }),
      });
      setHumanEvaluationExampleId('');
      setHumanScores(emptyHumanScores());
      setHumanEvidenceReferences('');
      setHumanReviewerComments('');
      await loadHumanEvaluations();
    });
  }

  async function reviewTrainingCandidate(
    candidateId: string,
    decision: 'APPROVE' | 'CORRECT' | 'REJECT',
  ) {
    await run(`Training candidate ${decision.toLowerCase()} recorded.`, async () => {
      if (decision === 'CORRECT' && !trainingReviewOutput.trim()) {
        throw new Error('Enter the corrected output before selecting Correct.');
      }
      if (decision === 'REJECT' && !trainingReviewReason.trim()) {
        throw new Error('Enter a rejection reason before selecting Reject.');
      }
      await api(`/api/v1/learning/candidates/${candidateId}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          correctedOutput: decision === 'CORRECT' ? trainingReviewOutput : undefined,
          comments: trainingReviewReason || undefined,
        }),
      });
      setTrainingReviewCandidateId('');
      setTrainingReviewOutput('');
      setTrainingReviewReason('');
      await loadTrainingCandidates();
    });
  }

  async function generateReport(reportType: 'EXECUTIVE' | 'VILLAGE' | 'DISTRICT') {
    await run(`${reportType} report generated with PDF and CSV exports.`, async () => {
      const targetDecisionId =
        selectedDecisionId || state.decision?.id || persistedDecisions[0]?.id;
      if (!targetDecisionId) {
        throw new Error('Run AI analysis before generating a report.');
      }
      const report = await api<ReportResponse>('/api/v1/reports', {
        method: 'POST',
        body: JSON.stringify({
          decisionId: targetDecisionId,
          surveyId: state.survey?.id,
          organizationId: state.profile?.organizationId ?? PLATFORM_ORG_ID,
          reportType,
          title: `${reportType.toLowerCase()} rural intelligence report`,
        }),
      });
      setState((current) => ({ ...current, report }));
      setPersistedReports((current) => [
        report,
        ...current.filter((item) => item.id !== report.id),
      ]);
    });
  }

  async function downloadReport(format: 'pdf' | 'csv', targetReport?: ReportResponse) {
    await run('Report downloaded.', async () => {
      const report = targetReport ?? state.report;
      if (!report) throw new Error('Generate a report first.');
      const rawPath = format === 'pdf' ? report.pdfDownloadUrl : report.csvDownloadUrl;
      const path = rawPath || `/api/v1/reports/${report.id}/${format}`;
      if (!path.startsWith('/api/v1/reports/'))
        throw new Error('The report download address is invalid.');
      const blob = await api<Blob>(path);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${report.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'rural-intelligence-report'}.${format}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  async function run(success: string, action: () => Promise<void>): Promise<boolean> {
    setError('');
    setMessage('Working...');
    setIsBusy(true);
    try {
      await action();
      setMessage(success);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unexpected workflow failure');
      setMessage('Workflow stopped.');
      return false;
    } finally {
      setIsBusy(false);
    }
  }

  function fileChanged(event: ChangeEvent<HTMLInputElement>) {
    setSelectedFile(event.target.files?.[0] ?? null);
  }

  const workflowItems = [
    {
      label: 'Survey',
      detail: state.survey?.status ?? 'Not started',
      complete: Boolean(state.survey),
    },
    {
      label: 'Evidence',
      detail: state.evidence ? 'Uploaded' : 'Awaiting file',
      complete: Boolean(state.evidence),
    },
    {
      label: 'RAG',
      detail: state.rag ? `${state.rag.citations.length} citations` : 'Not run',
      complete: Boolean(state.rag),
    },
    {
      label: 'AI analysis',
      detail: state.llmAnalysis ? 'Qwen complete' : 'Not run',
      complete: Boolean(state.llmAnalysis),
    },
    {
      label: 'Root cause',
      detail: state.rootCauseAnalysis ? 'Structured' : 'Not run',
      complete: Boolean(state.rootCauseAnalysis),
    },
    {
      label: 'Recommendations',
      detail: state.recommendations ? `${state.recommendations.options.length} options` : 'Not run',
      complete: Boolean(state.recommendations),
    },
    {
      label: 'Review',
      detail: state.trainingCandidates?.length
        ? `${state.trainingCandidates.length} candidates`
        : 'Human gate',
      complete: false,
    },
  ];
  const selectedHumanEvaluationExample = state.humanEvaluation?.examples.find(
    (example) => example.exampleId === humanEvaluationExampleId,
  );
  const sessionActive = Boolean(
    state.token &&
    state.profile &&
    new Date(state.token.accessTokenExpiresAt).getTime() > Date.now(),
  );
  const rawWorkspaceProfile = state.profile ? resolveCivicWorkspace(state.profile) : undefined;
  const workspaceProfile = rawWorkspaceProfile
    ? getLocalizedWorkspaceProfile(rawWorkspaceProfile, t)
    : undefined;

  type GrievanceStatsSummary = {
    totalGrievances: number;
    activeGrievances: number;
    pendingReview: number;
    dispatched: number;
    workOrdersIssued: number;
    resolved: number;
  };
  type LiveGrievanceSummary = {
    ticketId: string;
    citizenName: string;
    village: string;
    ward?: string;
    category: string;
    infraTitle?: string;
    scheme?: string;
    description: string;
    status: string;
    priority: string;
    clusterKey?: string;
    createdAt?: string;
  };

  const [grievanceStats, setGrievanceStats] = useState<GrievanceStatsSummary>({
    totalGrievances: 0,
    activeGrievances: 0,
    pendingReview: 0,
    dispatched: 0,
    workOrdersIssued: 0,
    resolved: 0,
  });
  const [liveGrievances, setLiveGrievances] = useState<LiveGrievanceSummary[]>([]);
  const [uploadedEvidenceList, setUploadedEvidenceList] = useState<EvidenceResponse[]>([]);
  const [persistedReports, setPersistedReports] = useState<ReportResponse[]>([]);
  const [persistedDecisions, setPersistedDecisions] = useState<DecisionResponse[]>([]);
  const [selectedDecisionId, setSelectedDecisionId] = useState('');
  const [selectedGrievanceTicketId, setSelectedGrievanceTicketId] = useState('');

  async function refreshOperationalData() {
    if (!state.token?.accessToken || !state.profile) return;
    const orgId = state.profile.organizationId ?? PLATFORM_ORG_ID;
    const [
      statsPayload,
      grievancesPayload,
      surveysPage,
      evidencePage,
      reportsPage,
      decisionsPage,
    ] = await Promise.all([
      fetch('/api/grievances/stats')
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null),
      fetch('/api/grievances?size=25')
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null),
      hasAnyPermission(state.profile, ['SURVEY_READ', 'SURVEY_ADMIN'])
        ? api<PageResponse<SurveyResponse>>(
            `/api/v1/surveys?organizationId=${orgId}&size=5`,
          ).catch(() => undefined)
        : Promise.resolve(undefined),
      hasAnyPermission(state.profile, ['EVIDENCE_READ', 'EVIDENCE_MANAGE'])
        ? api<PageResponse<EvidenceResponse>>(
            `/api/v1/evidence?organizationId=${orgId}&size=10`,
          ).catch(() => undefined)
        : Promise.resolve(undefined),
      hasAnyPermission(state.profile, ['REPORT_READ', 'REPORT_GENERATE', 'REPORT_ADMIN'])
        ? api<PageResponse<ReportResponse>>('/api/v1/reports?size=10').catch(() => undefined)
        : Promise.resolve(undefined),
      hasAnyPermission(state.profile, [
        'DECISION_READ',
        'DECISION_ANALYZE',
        'DECISION_REVIEW',
        'DECISION_ADMIN',
      ])
        ? api<PageResponse<DecisionResponse>>('/api/v1/decision/history?size=10').catch(
            () => undefined,
          )
        : Promise.resolve(undefined),
    ]);

    const grievancesList: LiveGrievanceSummary[] = Array.isArray(grievancesPayload?.data?.content)
      ? grievancesPayload.data.content
      : [];
    const totalFromList =
      typeof grievancesPayload?.data?.page?.totalElements === 'number'
        ? grievancesPayload.data.page.totalElements
        : grievancesList.length;

    if (statsPayload?.data) {
      setGrievanceStats({
        totalGrievances: statsPayload.data.totalGrievances ?? totalFromList,
        activeGrievances: statsPayload.data.activeGrievances ?? totalFromList,
        pendingReview: statsPayload.data.pendingReview ?? 0,
        dispatched: statsPayload.data.dispatched ?? 0,
        workOrdersIssued: statsPayload.data.workOrdersIssued ?? 0,
        resolved: statsPayload.data.resolved ?? 0,
      });
    } else if (totalFromList > 0) {
      setGrievanceStats((current) => ({
        ...current,
        totalGrievances: totalFromList,
        activeGrievances: totalFromList,
      }));
    }

    setLiveGrievances(grievancesList);

    if (surveysPage?.content?.length) {
      setState((current) =>
        current.survey ? current : { ...current, survey: surveysPage.content[0] },
      );
    }

    if (Array.isArray(evidencePage?.content)) {
      setUploadedEvidenceList(evidencePage.content);
    }

    if (Array.isArray(reportsPage?.content)) {
      setPersistedReports(reportsPage.content);
      if (reportsPage.content.length > 0) {
        setState((current) =>
          current.report ? current : { ...current, report: reportsPage.content[0] },
        );
      }
    }

    if (Array.isArray(decisionsPage?.content)) {
      setPersistedDecisions(decisionsPage.content);
      if (decisionsPage.content.length > 0) {
        setSelectedDecisionId((current) => current || decisionsPage.content[0].id);
        setState((current) =>
          current.decision ? current : { ...current, decision: decisionsPage.content[0] },
        );
      }
    }
  }

  const liveClusterCount = new Set(
    liveGrievances
      .map((item) => item.clusterKey || `${item.village}-${item.ward ?? 'core'}-${item.category}`)
      .filter(Boolean),
  ).size;

  useEffect(() => {
    if (!sessionActive || !state.profile) return;
    void refreshOperationalData();
  }, [sessionActive, state.profile?.id, state.token?.accessToken]);
  const visiblePrimaryNavigation = state.profile
    ? navigationForWorkspace(state.profile, workspaceProfile!, primaryNavigation)
    : [];
  const visibleAccountNavigation = state.profile
    ? navigationForProfile(state.profile, accountNavigation)
    : [];
  const visibleSecondaryNavigation = state.profile
    ? navigationForProfile(state.profile, secondaryNavigation)
    : [];
  const renderNavigationItem = (item: NavigationItem) => {
    const navKey = VIEW_TO_NAV_KEY[item.view];
    const labelText = navKey
      ? t(`nav.links.${navKey}.label`, undefined, item.label)
      : item.label;
    const descText = navKey
      ? t(`nav.links.${navKey}.description`, undefined, item.description)
      : item.description;
    return (
      <button
        aria-current={active === item.view ? 'page' : undefined}
        className={active === item.view ? 'active' : ''}
        key={item.view}
        onClick={() => {
          navigateTo(item.view);
          setMobileMenuOpen(false);
          if (item.view === 'Training Review' && state.token) {
            void loadTrainingCandidates();
          }
        }}
        type="button"
      >
        <span>{labelText}</span>
        <small>{descText}</small>
      </button>
    );
  };
  const workflowViewByLabel: Record<string, string> = {
    Survey: 'Survey',
    Evidence: 'Evidence / RAG',
    RAG: 'Evidence / RAG',
    'AI analysis': 'Live Decision Trace',
    'Root cause': 'Root Cause Analysis',
    Recommendations: 'Recommendations',
    Review: 'Training Review',
  };
  const visibleWorkflowItems = state.profile
    ? workflowItems.filter((item) => canAccessView(state.profile!, workflowViewByLabel[item.label]))
    : [];
  const nextAction =
    state.profile && !state.survey && canAccessView(state.profile, 'Survey')
      ? { view: 'Survey', title: 'Open field intelligence', label: 'Open field intelligence' }
      : state.profile && !state.evidence && canAccessView(state.profile, 'Evidence / RAG')
        ? { view: 'Evidence / RAG', title: 'Review the evidence workspace', label: 'Open evidence' }
        : state.profile && canAccessView(state.profile, 'Live Decision Trace')
          ? {
              view: 'Live Decision Trace',
              title: 'Continue the intelligence workflow',
              label: 'Open AI analysis',
            }
          : {
              view: 'User Profile',
              title: 'Review your account scope',
              label: 'View access profile',
            };

  function openWorkspace(view?: string) {
    if (!view) {
      window.sessionStorage.removeItem(WORKSPACE_INTENT_STORAGE_KEY);
      router.push(sessionActive ? WORKSPACE_ROUTE : SIGN_IN_ROUTE);
      return;
    }

    if (!sessionActive) {
      if (navigationConfig.some((item) => item.view === view)) {
        window.sessionStorage.setItem(WORKSPACE_INTENT_STORAGE_KEY, view);
      }
      router.push(SIGN_IN_ROUTE);
      return;
    }

    if (state.profile && canAccessView(state.profile, view)) {
      window.sessionStorage.setItem(WORKSPACE_INTENT_STORAGE_KEY, view);
      router.push(WORKSPACE_ROUTE);
      return;
    }

    setMessage('This capability is not available for your role.');
    setError('Contact your administrator if you need access to this workspace.');
  }

  function navigateTo(view: string) {
    if (!state.profile || !canAccessView(state.profile, view)) {
      setMessage('This capability is not available for your role.');
      setError('Contact your administrator if you need access to this workspace.');
      return;
    }
    setError('');
    setMobileMenuOpen(false);
    if (view === active && !isViewTransitioning) {
      return;
    }
    if (transitionTimerRef.current) {
      clearTimeout(transitionTimerRef.current);
    }
    setActive(view);
    const timeoutMs = process.env.NODE_ENV === 'test' ? 0 : 260;
    if (timeoutMs > 0) {
      setIsViewTransitioning(true);
      transitionTimerRef.current = setTimeout(() => {
        setIsViewTransitioning(false);
        transitionTimerRef.current = null;
      }, timeoutMs);
    } else {
      setIsViewTransitioning(false);
    }
  }

  if (initialExperience === 'public') {
    return <CivicLandingPage authenticated={sessionActive} onOpenWorkspace={openWorkspace} />;
  }

  if (authStatus === 'checking') {
    return (
      <CivicAccessState
        title="Verifying civic access"
        body="Checking your protected session and assigned permissions."
      />
    );
  }

  if (!sessionActive || !state.profile || !workspaceProfile) {
    if (initialExperience === 'signin') {
      return <AccountAccess apiBase={API_BASE} onAuthenticated={acceptSession} />;
    }
    return (
      <CivicAccessState
        title="Protected workspace"
        body="A verified session is required. Redirecting to secure sign in."
      />
    );
  }

  if (!canAccessView(state.profile, active)) {
    return (
      <CivicAccessState
        title="This page is not available to your account"
        body="Return to your workspace and choose a permitted page."
      />
    );
  }

  return (
    <main className="appShell">
      {/* Mobile drawer backdrop */}
      {mobileMenuOpen ? (
        <div
          className="mobileDrawerBackdrop"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      <aside className={`sidebar ${mobileMenuOpen ? 'mobileDrawerOpen' : ''}`}>
        <div className="mobileDrawerHeader">
          <div className="mobileDrawerBrand">
            <BrandMark size={28} />
            <div className="mobileDrawerBrandText">
              <strong>{PRODUCT_BRAND.name}</strong>
              <small>{PRODUCT_BRAND.tagline}</small>
            </div>
          </div>
          <button
            type="button"
            className="mobileDrawerCloseButton"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
          >
            ✕
          </button>
        </div>

        <div className="mobileDrawerLangSelector">
          <LanguageSelector variant="compact" align="left" />
        </div>

        <button
          className="brandBlock brandHomeButton"
          onClick={() => navigateTo('Dashboard')}
          type="button"
        >
          <BrandLockup compact inverse />
          <p className="eyebrow">
            {t('nav.sections.primary', undefined, 'Decision workspace').toUpperCase()}
          </p>
          <p className="brandSubline">{PRODUCT_BRAND.tagline}</p>
        </button>
        <div className="sidebarSectionLabel">
          {t('nav.sections.primary', undefined, 'Decision workspace')}
        </div>
        <nav className="workspaceNav" aria-label="Primary navigation">
          {visiblePrimaryNavigation.map(renderNavigationItem)}
        </nav>
        {visibleAccountNavigation.length ? (
          <>
            <div className="sidebarSectionLabel">
              {t('nav.sections.account', undefined, 'Account')}
            </div>
            <nav className="workspaceNav" aria-label="Account navigation">
              {visibleAccountNavigation.map(renderNavigationItem)}
            </nav>
          </>
        ) : null}
        {visibleSecondaryNavigation.length ? (
          <details className="secondaryNav">
            <summary>
              {t('nav.sections.secondary', undefined, 'Additional permitted tools')}
            </summary>
            <nav
              className="workspaceNav secondaryNavItems"
              aria-label="Additional permitted navigation"
            >
              {visibleSecondaryNavigation.map(renderNavigationItem)}
            </nav>
          </details>
        ) : null}
        <div className="sidebarFooter">
          <span className="sidebarFooterLabel">{t('common.status', undefined, 'Session')}</span>
          <strong>{state.profile.fullName}</strong>
          <span>{workspaceProfile.label}</span>
          <span>Scope: {workspaceProfile.scope}</span>
          <button className="signOutButton" type="button" onClick={() => void signOut()}>
            {t('nav.actions.sign_out', undefined, 'Sign out')}
          </button>
        </div>
      </aside>

      <section className="workspace">
        <header className="mobileTopBar" aria-label="Mobile workspace header">
          <button
            type="button"
            className="mobileMenuButton"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
          >
            <span className="mobileMenuBars" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </button>

          <button
            type="button"
            className="mobileTopBarBrandButton"
            onClick={() => navigateTo('Dashboard')}
          >
            <BrandMark size={24} />
            <span className="mobileTopBarBrandName">{PRODUCT_BRAND.name}</span>
          </button>

          <div className="mobileTopBarActions">
            <span className="mobileRoleBadge" title={workspaceProfile.label}>
              {workspaceProfile.label.split(' ')[0]}
            </span>
          </div>
        </header>

        <header className="topbar">
          <div className="topbarTitle">
            <p className="eyebrow">
              {t('common.app_name', undefined, PRODUCT_BRAND.name)} / {viewLabel(active, t)}
            </p>
            <h2>{viewLabel(active, t)}</h2>
            <p className="topbarHint">
              {workspaceProfile.label} / {workspaceProfile.scope}
            </p>
          </div>
          <div className="topbarMeta">
            <OfflineIndicator compact />
            <LanguageSelector variant="compact" />
            <span className={sessionActive ? 'status ok' : 'status'}>
              <span className="statusDot" aria-hidden="true" />
              {workspaceProfile.level}
            </span>
            <button
              className="topbarHomeButton"
              onClick={() => navigateTo('Dashboard')}
              type="button"
            >
              {t('dashboard.back_to_dashboard', undefined, 'Back to Dashboard')}
            </button>
          </div>
        </header>

        <section className={error ? 'notice noticeError' : 'notice'} aria-live="polite">
          <span className="noticeLabel">
            {isBusy
              ? t('dashboard.processing', undefined, 'Processing')
              : error
                ? t('dashboard.action_needs_attention', undefined, 'Action needs attention')
                : t('dashboard.system_update', undefined, 'System update')}
          </span>
          <span>
            {message === 'Workspace ready.'
              ? t('dashboard.workspace_ready', undefined, 'Workspace ready.')
              : message}
          </span>
          {error ? <strong>{error}</strong> : null}
        </section>

        {isViewTransitioning ? (
          <WorkspaceSkeleton view={active} />
        ) : (
          <div key={active} className="pageShiftEnter">
            {active === 'Dashboard' ? (
              <section className="dashboardStack">
                <div className="dashboardHeroCard">
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      background: '#f0fdf4',
                      color: '#166534',
                      padding: '3px 10px',
                      borderRadius: 4,
                      fontSize: 12,
                      fontWeight: 600,
                      marginBottom: 10,
                    }}
                  >
                    <span
                      style={{ width: 6, height: 6, borderRadius: '50%', background: '#16a34a' }}
                    />
                    <span>
                      {workspaceProfile
                        ? `${workspaceProfile.label} · ${workspaceProfile.scope}`
                        : 'GramDristi Workspace'}
                    </span>
                  </div>
                  <h2
                    style={{
                      fontSize: 22,
                      fontWeight: 600,
                      color: '#0f172a',
                      margin: '0 0 6px 0',
                      lineHeight: 1.3,
                    }}
                  >
                    Village Operational Pulse & Root Cause Board
                  </h2>
                  <p
                    style={{
                      fontSize: 13,
                      color: '#64748b',
                      margin: '0 0 16px 0',
                      lineHeight: 1.5,
                    }}
                  >
                    Citizen grievances, local 50m–250m issue clusters, and policy-backed action
                    recommendations.
                  </p>

                  <div className="heroActionButtons">
                    <button
                      type="button"
                      style={{
                        minHeight: 'auto',
                        background: '#205f49',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: 5,
                        padding: '9px 14px',
                        fontSize: 13,
                        fontWeight: 500,
                        cursor: 'pointer',
                      }}
                      onClick={() => {
                        setFieldIntelligenceTab('radar');
                        navigateTo('Survey');
                      }}
                    >
                      Open Field Radar & Log Issue
                    </button>
                    {canAccessView(state.profile, 'Live Decision Trace') && (
                      <button
                        type="button"
                        style={{
                          minHeight: 'auto',
                          background: '#f8fafc',
                          border: '1px solid #cbd5e1',
                          borderRadius: 5,
                          color: '#1e293b',
                          padding: '9px 14px',
                          fontSize: 13,
                          fontWeight: 500,
                          cursor: 'pointer',
                        }}
                        onClick={() => navigateTo('Live Decision Trace')}
                      >
                        Open AI Analysis
                      </button>
                    )}
                    <button
                      type="button"
                      style={{
                        minHeight: 'auto',
                        background: '#b7a16a',
                        color: '#173D32',
                        border: 'none',
                        borderRadius: 5,
                        padding: '9px 14px',
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                      }}
                      onClick={() => setScannerModalOpen(true)}
                    >
                      <span>Scan Asset QR Tag</span>
                    </button>
                    <button
                      type="button"
                      style={{
                        minHeight: 'auto',
                        background: '#f8fafc',
                        border: '1px solid #cbd5e1',
                        borderRadius: 5,
                        color: '#475569',
                        padding: '9px 14px',
                        fontSize: 13,
                        fontWeight: 500,
                        cursor: 'pointer',
                      }}
                      onClick={() => setAssetStickerModalOpen(true)}
                    >
                      Print Asset QR Stickers
                    </button>
                  </div>
                </div>

                <div className="metricCardsGrid">
                  <div
                    onClick={() => {
                      setFieldIntelligenceTab('grievances');
                      navigateTo('Survey');
                    }}
                    style={{
                      background: '#ffffff',
                      border: '1px solid #e2ece4',
                      borderRadius: 8,
                      padding: '16px 20px',
                      cursor: 'pointer',
                      transition: 'border-color 0.15s ease',
                    }}
                  >
                    <span
                      style={{
                        display: 'block',
                        fontSize: 11,
                        fontWeight: 600,
                        textTransform: 'uppercase',
                        color: '#64748b',
                        marginBottom: 4,
                        letterSpacing: '0.04em',
                      }}
                    >
                      Active Grievances
                    </span>
                    <span
                      style={{
                        display: 'block',
                        fontSize: 26,
                        fontWeight: 700,
                        color: '#0f172a',
                        marginBottom: 4,
                      }}
                    >
                      {grievanceStats.activeGrievances}
                    </span>
                    <span style={{ fontSize: 12, color: '#64748b' }}>
                      {grievanceStats.pendingReview} pending review · {grievanceStats.dispatched}{' '}
                      dispatched
                    </span>
                  </div>
                  <div
                    style={{
                      background: '#ffffff',
                      border: '1px solid #e2ece4',
                      borderRadius: 8,
                      padding: '16px 20px',
                    }}
                  >
                    <span
                      style={{
                        display: 'block',
                        fontSize: 11,
                        fontWeight: 600,
                        textTransform: 'uppercase',
                        color: '#64748b',
                        marginBottom: 4,
                        letterSpacing: '0.04em',
                      }}
                    >
                      Local Issue Clusters
                    </span>
                    <span
                      style={{
                        display: 'block',
                        fontSize: 26,
                        fontWeight: 700,
                        color: '#0284c7',
                        marginBottom: 4,
                      }}
                    >
                      {liveClusterCount}
                    </span>
                    <span style={{ fontSize: 12, color: '#64748b' }}>
                      50m–250m spatial groups ({grievanceStats.totalGrievances} total reports)
                    </span>
                  </div>
                  <div
                    style={{
                      background: '#ffffff',
                      border: '1px solid #e2ece4',
                      borderRadius: 8,
                      padding: '16px 20px',
                    }}
                  >
                    <span
                      style={{
                        display: 'block',
                        fontSize: 11,
                        fontWeight: 600,
                        textTransform: 'uppercase',
                        color: '#64748b',
                        marginBottom: 4,
                        letterSpacing: '0.04em',
                      }}
                    >
                      Work Orders & Resolved
                    </span>
                    <span
                      style={{
                        display: 'block',
                        fontSize: 26,
                        fontWeight: 700,
                        color: '#16a34a',
                        marginBottom: 4,
                      }}
                    >
                      {grievanceStats.workOrdersIssued + grievanceStats.resolved}
                    </span>
                    <span style={{ fontSize: 12, color: '#64748b' }}>
                      {grievanceStats.workOrdersIssued} work orders · {grievanceStats.resolved}{' '}
                      resolved
                    </span>
                  </div>
                </div>

                <SpatialClusterView
                  onSelectCluster={() => navigateTo('Survey')}
                  onWorkOrderIssued={() => void refreshOperationalData()}
                  canApproveWorkOrders={canAccessView(state.profile, 'Recommendations')}
                  approverName={state.profile?.fullName}
                />
              </section>
            ) : null}

            {active === 'Survey' ? (
              <div
                style={{
                  display: 'grid',
                  gap: 24,
                }}
              >
                {/* Field Intelligence Sub-Nav Tabs */}
                <div
                  style={{
                    display: 'flex',
                    gap: 8,
                    borderBottom: '1px solid #e2ece4',
                    paddingBottom: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setFieldIntelligenceTab('radar')}
                    style={{
                      minHeight: 'auto',
                      padding: '8px 16px',
                      borderRadius: 6,
                      border:
                        fieldIntelligenceTab === 'radar'
                          ? '1px solid #205f49'
                          : '1px solid #e2ece4',
                      background: fieldIntelligenceTab === 'radar' ? '#205f49' : '#ffffff',
                      color: fieldIntelligenceTab === 'radar' ? '#ffffff' : '#475569',
                      fontWeight: 600,
                      fontSize: 13,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <span>Village Radar & Universal Intake (50m–250m)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFieldIntelligenceTab('grievances')}
                    style={{
                      minHeight: 'auto',
                      padding: '8px 16px',
                      borderRadius: 6,
                      border:
                        fieldIntelligenceTab === 'grievances'
                          ? '1px solid #205f49'
                          : '1px solid #e2ece4',
                      background: fieldIntelligenceTab === 'grievances' ? '#205f49' : '#ffffff',
                      color: fieldIntelligenceTab === 'grievances' ? '#ffffff' : '#475569',
                      fontWeight: 600,
                      fontSize: 13,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <span>Citizen Grievances & Work Orders</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFieldIntelligenceTab('gis')}
                    style={{
                      minHeight: 'auto',
                      padding: '8px 16px',
                      borderRadius: 6,
                      border:
                        fieldIntelligenceTab === 'gis' ? '1px solid #205f49' : '1px solid #e2ece4',
                      background: fieldIntelligenceTab === 'gis' ? '#205f49' : '#ffffff',
                      color: fieldIntelligenceTab === 'gis' ? '#ffffff' : '#475569',
                      fontWeight: 600,
                      fontSize: 13,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <span>Rural GIS Map Layer</span>
                  </button>
                </div>

                {fieldIntelligenceTab === 'grievances' ? (
                  <GrievanceWorkOrderCenter onUpdated={() => void refreshOperationalData()} />
                ) : fieldIntelligenceTab === 'gis' ? (
                  <RuralGisMap height={540} />
                ) : (
                  <>
                    <SpatialClusterView
                      onWorkOrderIssued={() => void refreshOperationalData()}
                      canApproveWorkOrders={canAccessView(state.profile, 'Recommendations')}
                      approverName={state.profile?.fullName}
                    />

                    <div style={{ borderTop: '1px solid #e2ece4', paddingTop: 20 }}>
                      <UniversalCivicIntake
                        scannedAsset={scannedAssetDetails}
                        onOpenScanner={() => setScannerModalOpen(true)}
                        onSubmitGrievance={async (draft) => {
                          const categoryMap: Record<string, string> = {
                            water_sanitation: 'water',
                            rural_healthcare: 'health',
                            rural_energy_livelihood: 'energy',
                            agriculture: 'irrigation',
                          };
                          const [villagePart, ...restParts] = draft.locationName
                            .split(',')
                            .map((part) => part.trim())
                            .filter(Boolean);
                          const response = await fetch('/api/grievances', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              citizenName: state.profile?.fullName || 'Field Reporter',
                              citizenPhone: /^\d{10}$/.test(draft.citizenPhone.trim())
                                ? draft.citizenPhone.trim()
                                : '9876543210',
                              village: villagePart || 'Konaraopet Gram Panchayat',
                              ward: restParts.join(', ') || undefined,
                              category: categoryMap[draft.category] ?? 'water',
                              district: scannedAssetDetails?.district,
                              assetTag: scannedAssetDetails?.assetId,
                              infraTitle: scannedAssetDetails?.infraType,
                              scheme: scannedAssetDetails?.scheme,
                              description: draft.description,
                              latitude: draft.latitude,
                              longitude: draft.longitude,
                              priority: 'High',
                            }),
                          });
                          const payload = await response.json().catch(() => null);
                          if (!response.ok) {
                            throw new Error(
                              payload?.message ?? payload?.error ?? 'Failed to record grievance.',
                            );
                          }
                          const ticketId = payload?.data?.ticketId;
                          if (
                            draft.photoFile &&
                            state.profile &&
                            hasAnyPermission(state.profile, ['EVIDENCE_MANAGE'])
                          ) {
                            const form = new FormData();
                            form.append('file', draft.photoFile);
                            form.append(
                              'organizationId',
                              state.profile?.organizationId ?? PLATFORM_ORG_ID,
                            );
                            if (state.survey?.id) form.append('surveyId', state.survey.id);
                            form.append(
                              'title',
                              `${ticketId ?? 'grievance'}-${draft.photoFile.name}`,
                            );
                            form.append('description', draft.description);
                            form.append('tags', 'grievance-photo');
                            await api<EvidenceResponse>('/api/v1/evidence', {
                              method: 'POST',
                              body: form,
                            })
                              .then((ev) => {
                                setUploadedEvidenceList((current) => [ev, ...current]);
                              })
                              .catch(() => {});
                          }
                          void refreshOperationalData();
                          setMessage(
                            ticketId
                              ? `Grievance ${ticketId} recorded for ${draft.locationName}.`
                              : `Grievance recorded for ${draft.locationName}.`,
                          );
                          return ticketId ? { ticketId } : undefined;
                        }}
                      />
                    </div>

                    <details
                      style={{
                        marginTop: 16,
                        border: '1px solid #e2ece4',
                        borderRadius: 6,
                        padding: '12px 16px',
                        background: '#f8fafc',
                      }}
                    >
                      <summary
                        style={{
                          fontSize: 12,
                          fontFamily: 'var(--font-mono)',
                          color: '#64748b',
                          cursor: 'pointer',
                        }}
                      >
                        [▸ Legacy Survey Coordinator Table & Questionnaires]
                      </summary>
                      <div className="pt-4 space-y-4">
                        {hasAnyPermission(state.profile, ['SURVEY_READ']) && (
                          <SurveyLibrary
                            request={api}
                            organizationId={state.profile.organizationId}
                            selectedId={state.survey?.id}
                            onSelect={(survey) => {
                              setState((current) => ({
                                token: current.token,
                                profile: current.profile,
                                survey,
                              }));
                              setVisionInspection(undefined);
                              setSelectedFile(null);
                              setMessage(`Selected ${survey.name}.`);
                              setError('');
                            }}
                          />
                        )}
                        {state.survey && (
                          <div className="surveySelected">
                            <strong>{state.survey.name}</strong>
                            <p>
                              {state.survey.status} / Version {state.survey.currentVersion}
                            </p>
                            <button
                              type="button"
                              onClick={() => navigateTo('Evidence / RAG')}
                              disabled={!canAccessView(state.profile, 'Evidence / RAG')}
                            >
                              {t('common.continue_to_evidence', undefined, 'Continue to evidence')}
                            </button>
                          </div>
                        )}
                        {hasAnyPermission(state.profile, ['SURVEY_MANAGE']) &&
                        hasAnyPermission(state.profile, ['SURVEY_PUBLISH']) ? (
                          <section className="panel form">
                            <label>
                              {t('common.survey_name', undefined, 'Survey name')}
                              <input
                                onChange={(event) => setSurveyName(event.target.value)}
                                value={surveyName}
                              />
                            </label>
                            <label>
                              {t('common.description', undefined, 'Description')}
                              <textarea
                                onChange={(event) => setSurveyDescription(event.target.value)}
                                value={surveyDescription}
                              />
                            </label>
                            <button disabled={isBusy} onClick={createSurvey} type="button">
                              {isBusy
                                ? t('common.creating', undefined, 'Creating...')
                                : t(
                                    'common.create_and_publish_survey',
                                    undefined,
                                    'Create and publish survey',
                                  )}
                            </button>
                            <label>
                              {t('common.water_source_answer', undefined, 'Water source answer')}
                              <input
                                onChange={(event) => setSurveyAnswer(event.target.value)}
                                value={surveyAnswer}
                              />
                            </label>
                            <button
                              disabled={isBusy || !state.surveyQuestion}
                              onClick={submitSurvey}
                              type="button"
                            >
                              {t(
                                'common.submit_survey_response',
                                undefined,
                                'Submit Survey Response',
                              )}
                            </button>
                            <pre>
                              {state.survey
                                ? JSON.stringify(state.survey, null, 2)
                                : t('common.no_survey_yet', undefined, 'No survey yet.')}
                            </pre>
                            <pre>
                              {state.submission
                                ? JSON.stringify(state.submission, null, 2)
                                : t(
                                    'common.create_then_submit',
                                    undefined,
                                    'Create the survey, then submit a response.',
                                  )}
                            </pre>
                          </section>
                        ) : (
                          <section className="panel">
                            <EmptyState
                              title={t(
                                'common.coordinator_managed_title',
                                undefined,
                                'Survey design is managed by your coordinator',
                              )}
                              body={t(
                                'common.coordinator_managed_body',
                                undefined,
                                'You can select an existing survey above. Creating and publishing a new survey requires additional account permissions.',
                              )}
                            />
                          </section>
                        )}
                      </div>
                    </details>
                  </>
                )}
              </div>
            ) : null}

            {active === 'Evidence / RAG' ? (
              <div style={{ display: 'grid', gap: 24 }}>
                <KnowledgeRagCenter />
                <section className="panel form wide">
                  <div className="sectionHeading">
                    <div>
                      <p className="eyebrow">
                        {t('evidence.sections.title', undefined, 'Evidence workspace')}
                      </p>
                      <h3>
                        {t(
                          'evidence.sections.subtitle',
                          undefined,
                          'Field Evidence & Uploaded Artifacts',
                        )}
                      </h3>
                    </div>
                    <span className="sectionMeta">
                      {state.survey
                        ? `Linked survey: ${state.survey.name}`
                        : t('evidence.sections.governed_sources', undefined, 'Source-backed context')}
                    </span>
                  </div>
                  {hasAnyPermission(state.profile, ['EVIDENCE_MANAGE']) ? (
                    <>
                      <label>
                        {t('evidence.fields.file_label', undefined, 'Evidence file')}
                        <input onChange={fileChanged} type="file" />
                      </label>
                      {selectedFile && (
                        <p className="sectionMeta">
                          {selectedFile.name} / {(selectedFile.size / 1024).toFixed(1)} KB /{' '}
                          {selectedFile.type || 'Unknown type'}
                        </p>
                      )}
                      <button
                        disabled={isBusy || !selectedFile}
                        onClick={uploadEvidence}
                        type="button"
                      >
                        {isBusy
                          ? t('evidence.actions.uploading', undefined, 'Uploading...')
                          : t('evidence.actions.upload', undefined, 'Upload Evidence')}
                      </button>
                    </>
                  ) : null}
                  <EvidenceRagView evidence={state.evidence} rag={state.rag} />
                  {uploadedEvidenceList.length > 0 ? (
                    <div style={{ marginTop: 18, borderTop: '1px solid #e2ece4', paddingTop: 14 }}>
                      <strong style={{ display: 'block', marginBottom: 8, fontSize: 13 }}>
                        Uploaded Evidence Registry ({uploadedEvidenceList.length})
                      </strong>
                      <div style={{ display: 'grid', gap: 8 }}>
                        {uploadedEvidenceList.map((item) => {
                          const isSelected = state.evidence?.id === item.id;
                          return (
                            <div
                              key={item.id}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 12,
                                padding: '10px 12px',
                                borderRadius: 6,
                                border: isSelected
                                  ? '1px solid #205f49'
                                  : '1px solid #e2ece4',
                                background: isSelected ? '#f0fdf4' : '#ffffff',
                              }}
                            >
                              <div>
                                <div style={{ fontSize: 13, fontWeight: 600, color: '#0f172a' }}>
                                  {item.originalFileName || item.title}
                                </div>
                                <div style={{ fontSize: 12, color: '#64748b' }}>
                                  {item.mimeType} · {(item.sizeBytes / 1024).toFixed(1)} KB ·{' '}
                                  <span style={{ fontFamily: 'var(--font-mono)' }}>
                                    {item.sha256Checksum?.slice(0, 12)}
                                  </span>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setState((current) => ({ ...current, evidence: item }))
                                }
                                style={{
                                  minHeight: 'auto',
                                  padding: '6px 12px',
                                  borderRadius: 5,
                                  border: '1px solid #cbd5e1',
                                  background: isSelected ? '#205f49' : '#ffffff',
                                  color: isSelected ? '#ffffff' : '#0f172a',
                                  fontSize: 12,
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                              >
                                {isSelected ? 'Attached' : 'Attach to Analysis'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </section>
              </div>
            ) : null}

            {active === 'Live Decision Trace' ? (
              <>
                {liveGrievances.length > 0 ? (
                  <section className="panel" style={{ marginBottom: 16 }}>
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                      }}
                    >
                      <div>
                        <strong style={{ fontSize: 13, color: '#0f172a' }}>
                          Load from live grievance record (optional)
                        </strong>
                        <p className="sectionMeta" style={{ margin: '2px 0 0 0' }}>
                          Prefill the problem statement and domain directly from PostgreSQL intake.
                        </p>
                      </div>
                      <select
                        aria-label="Prefill problem from live grievance"
                        value={selectedGrievanceTicketId}
                        onChange={(event) => {
                          const ticketId = event.target.value;
                          setSelectedGrievanceTicketId(ticketId);
                          const chosen = liveGrievances.find((g) => g.ticketId === ticketId);
                          if (!chosen) return;
                          const catMap: Record<string, string> = {
                            water: 'water_sanitation',
                            health: 'rural_healthcare',
                            energy: 'rural_energy_livelihood',
                            irrigation: 'agriculture',
                          };
                          setProblemDomain(catMap[chosen.category] ?? '');
                          setProblemStatement(
                            `${chosen.village}${chosen.ward ? ` (${chosen.ward})` : ''}: ${chosen.description}`,
                          );
                        }}
                        style={{
                          minWidth: 280,
                          maxWidth: '100%',
                          padding: '8px 10px',
                          borderRadius: 6,
                          border: '1px solid #cbd5e1',
                          background: '#ffffff',
                          fontSize: 13,
                        }}
                      >
                        <option value="">Use custom problem statement below</option>
                        {liveGrievances.map((g) => (
                          <option key={g.ticketId} value={g.ticketId}>
                            {g.ticketId} — {g.village} ({g.category})
                          </option>
                        ))}
                      </select>
                    </div>
                  </section>
                ) : null}
                <LiveDecisionTrace
                  problem={problemStatement}
                  domain={problemDomain}
                  onDomainChange={setProblemDomain}
                  onProblemChange={setProblemStatement}
                  onRun={runAiWorkflow}
                  busy={isBusy}
                  rag={state.rag}
                  llm={
                    state.llmAnalysis
                      ? {
                          model: state.llmAnalysis.model,
                          promptVersion: state.llmAnalysis.promptVersion,
                          latencyMs: state.llmAnalysis.latencyMs,
                          output: state.llmAnalysis.output,
                        }
                      : undefined
                  }
                  rootCause={state.rootCauseAnalysis}
                  recommendations={state.recommendations}
                  error={error}
                  authenticated={Boolean(state.token)}
                  canRun={
                    hasAnyPermission(state.profile, ['DECISION_ANALYZE', 'DECISION_ADMIN']) &&
                    hasAnyPermission(state.profile, ['SERVING_INFER', 'AI_OPERATOR', 'AI_ADMIN'])
                  }
                  processingStage={processingStage}
                />
              </>
            ) : null}

            {active === 'AI Inspection Lab' ? (
              <MultimodalInspectionLab
                authenticated={Boolean(state.token)}
                busy={isBusy}
                result={visionInspection}
                onAnalyze={runVisionInspection}
              />
            ) : null}

            {active === 'Multimodal Evaluation Lab' ? (
              <MultimodalEvaluationLab
                canAnalyze={hasAnyPermission(state.profile, [
                  'SERVING_INFER',
                  'AI_OPERATOR',
                  'AI_ADMIN',
                ])}
                authenticated={Boolean(state.token)}
                busy={isBusy}
                result={visionInspection}
                domain={problemDomain}
                onDomainChange={setProblemDomain}
                onAnalyze={runVisionInspection}
                question={evaluationQuestion}
                onQuestionChange={setEvaluationQuestion}
                image={evaluationImage}
                onFileSelected={(file) =>
                  setEvaluationImage(
                    file ? { name: file.name, type: file.type, size: file.size } : undefined,
                  )
                }
                serverQueue={state.multimodalEvaluation}
                reviewerIdentity={state.profile?.email ?? state.profile?.username}
                onLoadServerTraces={loadMultimodalEvaluations}
                onSubmitServerReview={submitMultimodalReview}
              />
            ) : null}

            {active === 'AI Analysis' ? (
              <section className="panel form wide">
                <div className="sectionHeading">
                  <div>
                    <p className="eyebrow">Decision support</p>
                    <h3>AI analysis workspace</h3>
                  </div>
                  <span className="sectionMeta">Qwen / constrained output</span>
                </div>
                <label>
                  Problem statement
                  <textarea
                    onChange={(event) => setProblemStatement(event.target.value)}
                    value={problemStatement}
                  />
                </label>
                <button
                  disabled={isBusy || !state.token}
                  onClick={runAiWorkflow}
                  type="button"
                >
                  {isBusy ? 'Running analysis...' : 'Run AI Analysis'}
                </button>
                <AiAnalysisView
                  rag={state.rag}
                  llm={state.llmAnalysis}
                  rootCause={state.rootCauseAnalysis}
                  decision={state.decision}
                />
              </section>
            ) : null}

            {active === 'Root Cause Analysis' ? (
              <section className="panel form wide">
                <div className="sectionHeading">
                  <div>
                    <p className="eyebrow">Explainability</p>
                    <h3>Root-cause analysis</h3>
                  </div>
                  <span className="sectionMeta">Facts, causes, uncertainty</span>
                </div>
                {state.rootCauseAnalysis ? (
                  <RootCauseView rootCause={state.rootCauseAnalysis} />
                ) : (
                  <EmptyState
                    title="Root cause not available"
                    body="Run AI analysis to generate structured root-cause intelligence."
                  />
                )}
              </section>
            ) : null}

            {active === 'Recommendations' ? (
              <section className="panel form wide">
                <RecommendationWorkspace
                  recommendation={state.recommendations}
                  actions={
                    state.recommendations &&
                    hasAnyPermission(state.profile, ['DECISION_REVIEW', 'DECISION_ADMIN']) ? (
                      <>
                        <label htmlFor="recommendation-review-notes">Reviewer notes</label>
                        <textarea
                          id="recommendation-review-notes"
                          value={recommendationReviewNotes}
                          onChange={(event) => setRecommendationReviewNotes(event.target.value)}
                          placeholder="Explain the review decision"
                          rows={3}
                        />
                        <label htmlFor="recommendation-edit-json">Edit options JSON</label>
                        <textarea
                          id="recommendation-edit-json"
                          value={recommendationEditJson}
                          onChange={(event) => setRecommendationEditJson(event.target.value)}
                          placeholder='{"options":[]}'
                          rows={10}
                        />
                        <div className="actions" aria-label="Recommendation review actions">
                          <button
                            disabled={isBusy}
                            type="button"
                            onClick={() => reviewRecommendations('EDIT')}
                          >
                            Save Edit
                          </button>
                          <button
                            disabled={isBusy}
                            type="button"
                            onClick={() => reviewRecommendations('APPROVE')}
                          >
                            Approve
                          </button>
                          <button
                            disabled={isBusy}
                            type="button"
                            onClick={() => reviewRecommendations('REJECT')}
                          >
                            Reject
                          </button>
                        </div>
                      </>
                    ) : undefined
                  }
                />
                {!state.recommendations && persistedDecisions.length > 0 ? (
                  <div style={{ marginTop: 20, borderTop: '1px solid #e2ece4', paddingTop: 16 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 10,
                        marginBottom: 12,
                      }}
                    >
                      <div>
                        <strong style={{ fontSize: 14, color: '#0f172a' }}>
                          Saved Decision Recommendations ({persistedDecisions[0].recommendations?.length ?? 0})
                        </strong>
                        <p className="sectionMeta" style={{ margin: '2px 0 0 0' }}>
                          Latest decision from PostgreSQL: {persistedDecisions[0].finalDecision} (Confidence{' '}
                          {Math.round((persistedDecisions[0].confidence ?? 0) * 100)}%)
                        </p>
                      </div>
                      {canAccessView(state.profile, 'Live Decision Trace') ? (
                        <button
                          type="button"
                          onClick={() => navigateTo('Live Decision Trace')}
                          style={{
                            minHeight: 'auto',
                            padding: '8px 14px',
                            borderRadius: 6,
                            border: 'none',
                            background: '#205f49',
                            color: '#ffffff',
                            fontSize: 13,
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          Run New AI Analysis
                        </button>
                      ) : null}
                    </div>
                    <div style={{ display: 'grid', gap: 10 }}>
                      {(persistedDecisions[0].recommendations ?? []).map((item, idx) => (
                        <div
                          key={`${item.title}-${idx}`}
                          style={{
                            padding: '12px 14px',
                            borderRadius: 6,
                            border: '1px solid #e2ece4',
                            background: '#ffffff',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              gap: 8,
                              marginBottom: 4,
                            }}
                          >
                            <strong style={{ fontSize: 13, color: '#0f172a' }}>{item.title}</strong>
                            <span style={{ fontSize: 12, color: '#166534', fontWeight: 600 }}>
                              Priority {item.priority} · {Math.round(item.confidence * 100)}%
                            </span>
                          </div>
                          <p style={{ margin: 0, fontSize: 13, color: '#475569' }}>
                            {item.description}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </section>
            ) : null}

            {active === 'Training Review' ? (
              <section className="panel form">
                <div className="actions">
                  <button
                    type="button"
                    onClick={loadTrainingCandidates}
                    disabled={isBusy || !state.token}
                  >
                    {isBusy ? 'Loading...' : 'Load Candidates'}
                  </button>
                </div>
                <p>
                  Reviewer identity is taken from the authenticated account. Pending, rejected, and
                  synthetic candidates cannot enter the production dataset.
                </p>
                {!state.token ? (
                  <p className="emptyState">
                    Sign in with an authorized review account before loading candidates.
                  </p>
                ) : state.trainingCandidates ? (
                  <p className="emptyState">
                    {state.trainingCandidates.length} candidate(s) loaded. Review each item below.
                  </p>
                ) : (
                  <p className="emptyState">
                    Loading the authenticated pending-candidate queue. Use Load Candidates to retry.
                  </p>
                )}
                {state.trainingCandidates?.length ? (
                  <div className="stack">
                    {state.trainingCandidates.map((candidate) => (
                      <article className="analysis" key={candidate.id}>
                        <h3>
                          {candidate.taskType} · {candidate.approvalStatus}
                        </h3>
                        <dl>
                          <dt>Scenario</dt>
                          <dd>{candidate.scenarioGroup}</dd>
                          <dt>Model / prompt</dt>
                          <dd>
                            {candidate.modelVersion} / {candidate.promptVersion}
                          </dd>
                          <dt>Source</dt>
                          <dd>
                            {candidate.sourceType}
                            {candidate.synthetic ? ' (synthetic, not promotable)' : ''}
                          </dd>
                        </dl>
                        <h4>Input</h4>
                        <p>{candidate.input}</p>
                        <h4>Context</h4>
                        <pre>{candidate.retrievedContext || 'No retrieved context recorded.'}</pre>
                        <h4>AI output</h4>
                        <pre>{candidate.aiOutput}</pre>
                        <h4>Evidence and provenance</h4>
                        <pre>{candidate.evidenceUsedJson}</pre>
                        <div className="actions" aria-label={`Review actions for ${candidate.id}`}>
                          <button
                            type="button"
                            disabled={isBusy || candidate.approvalStatus !== 'PENDING_APPROVAL'}
                            onClick={() => reviewTrainingCandidate(candidate.id, 'APPROVE')}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || candidate.approvalStatus !== 'PENDING_APPROVAL'}
                            onClick={() => {
                              setTrainingReviewCandidateId(candidate.id);
                              setTrainingReviewOutput(
                                candidate.acceptedOutput || candidate.aiOutput,
                              );
                            }}
                          >
                            Select Correction
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || candidate.approvalStatus !== 'PENDING_APPROVAL'}
                            onClick={() => reviewTrainingCandidate(candidate.id, 'REJECT')}
                          >
                            Reject
                          </button>
                        </div>
                        {trainingReviewCandidateId === candidate.id ? (
                          <div className="form">
                            <label htmlFor={`training-correction-${candidate.id}`}>
                              Corrected output
                            </label>
                            <textarea
                              id={`training-correction-${candidate.id}`}
                              value={trainingReviewOutput}
                              onChange={(event) => setTrainingReviewOutput(event.target.value)}
                              rows={7}
                            />
                            <label htmlFor={`training-review-reason-${candidate.id}`}>
                              Review notes
                            </label>
                            <textarea
                              id={`training-review-reason-${candidate.id}`}
                              value={trainingReviewReason}
                              onChange={(event) => setTrainingReviewReason(event.target.value)}
                              rows={3}
                              placeholder="Explain the correction or decision"
                            />
                            <div className="actions">
                              <button
                                disabled={isBusy}
                                type="button"
                                onClick={() => reviewTrainingCandidate(candidate.id, 'CORRECT')}
                              >
                                Save Correction
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setTrainingReviewCandidateId('');
                                  setTrainingReviewOutput('');
                                }}
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </article>
                    ))}
                  </div>
                ) : (
                  <p>Load the authenticated training candidate queue to begin review.</p>
                )}
              </section>
            ) : null}

            {active === 'Human Evaluation' ? (
              <section className="panel form humanEvaluationWorkspace">
                <div className="sectionHeading">
                  <div>
                    <p className="eyebrow">Independent semantic review</p>
                    <h3>BASE Qwen held-out evaluation</h3>
                  </div>
                  <span className="sectionMeta">
                    {state.humanEvaluation
                      ? `${state.humanEvaluation.scored}/${state.humanEvaluation.total} scored`
                      : 'Not loaded'}
                  </span>
                </div>
                <p>
                  Score only against HUMAN-QUALITY-RUBRIC@1.0.0. This workspace is separate from
                  Training Review and never approves training data.
                </p>
                <div className="actions">
                  <button
                    type="button"
                    onClick={loadHumanEvaluations}
                    disabled={isBusy || !state.token}
                  >
                    {isBusy ? 'Loading...' : 'Load Held-out Examples'}
                  </button>
                </div>
                {!state.token ? (
                  <p className="emptyState">
                    Sign in with an authorized evaluation reviewer account to load examples.
                  </p>
                ) : null}
                {state.humanEvaluation ? (
                  <div className="humanEvaluationLayout">
                    <div className="humanEvaluationQueue" aria-label="Held-out evaluation examples">
                      {state.humanEvaluation.examples.map((example) => (
                        <button
                          className={`humanEvaluationQueueItem ${humanEvaluationExampleId === example.exampleId ? 'selected' : ''}`}
                          type="button"
                          key={example.exampleId}
                          onClick={() => {
                            setHumanEvaluationExampleId(example.exampleId);
                            setHumanEvidenceReferences('');
                            setHumanReviewerComments('');
                            setHumanScores(emptyHumanScores());
                          }}
                        >
                          <strong>{example.task}</strong>
                          <span>{example.scenarioGroup}</span>
                          <small>
                            {example.reviewStatus === 'SCORED'
                              ? `Scored (${example.reviewCount})`
                              : 'Remaining'}
                          </small>
                        </button>
                      ))}
                    </div>
                    {selectedHumanEvaluationExample ? (
                      <article className="humanEvaluationDetail">
                        <div className="sectionHeading">
                          <div>
                            <p className="eyebrow">
                              {selectedHumanEvaluationExample.reviewStatus === 'SCORED'
                                ? 'Submitted state'
                                : 'Incomplete state'}
                            </p>
                            <h3>{selectedHumanEvaluationExample.task}</h3>
                          </div>
                          <span className="sectionMeta">
                            {selectedHumanEvaluationExample.reviewStatus}
                          </span>
                        </div>
                        <dl>
                          <dt>Scenario</dt>
                          <dd>{selectedHumanEvaluationExample.scenarioGroup}</dd>
                          <dt>Evaluation set</dt>
                          <dd>{selectedHumanEvaluationExample.evaluationSetVersion}</dd>
                          <dt>Model / prompt</dt>
                          <dd>
                            {selectedHumanEvaluationExample.modelVersion} /{' '}
                            {selectedHumanEvaluationExample.promptVersion}
                          </dd>
                          <dt>Output digest</dt>
                          <dd>{selectedHumanEvaluationExample.outputSha256}</dd>
                        </dl>
                        <h4>Problem input</h4>
                        <p>{selectedHumanEvaluationExample.input}</p>
                        <h4>Retrieved evidence and context</h4>
                        <div className="recordPanel">
                          <p>
                            {selectedHumanEvaluationExample.retrievedContext ||
                              'No retrieved context recorded.'}
                          </p>
                        </div>
                        <h4>Allowed citations</h4>
                        <div className="citationList">
                          {selectedHumanEvaluationExample.citations.map((citation, index) => (
                            <div
                              className="citationRow"
                              key={`${citation.source_id ?? citation.sourceId ?? 'source'}-${index}`}
                            >
                              <strong className="citationId">
                                {citation.source_id ?? citation.sourceId ?? 'Unidentified source'}
                              </strong>
                              <span>{citation.excerpt ?? 'No excerpt recorded.'}</span>
                            </div>
                          ))}
                        </div>
                        <h4>BASE Qwen output</h4>
                        <div className="recordPanel outputPanel">
                          <p>{selectedHumanEvaluationExample.output}</p>
                        </div>
                        <h4>Provenance and inference configuration</h4>
                        <div className="recordGrid">
                          <FieldList
                            title="Provenance"
                            value={selectedHumanEvaluationExample.provenance}
                          />
                          <FieldList
                            title="Inference configuration"
                            value={selectedHumanEvaluationExample.inferenceConfiguration}
                          />
                        </div>
                        <div className="scoreGrid">
                          {selectedHumanEvaluationExample.task === 'root-cause-analysis' ||
                          selectedHumanEvaluationExample.task === 'recommendation-generation' ? (
                            <ScoreSelect
                              id="human-root-cause-quality"
                              label="Root-cause quality"
                              value={humanScores.rootCauseQuality}
                              onChange={(value) =>
                                setHumanScores((current) => ({
                                  ...current,
                                  rootCauseQuality: value,
                                }))
                              }
                            />
                          ) : null}
                          {selectedHumanEvaluationExample.task === 'recommendation-generation' ? (
                            <ScoreSelect
                              id="human-recommendation-quality"
                              label="Recommendation quality"
                              value={humanScores.recommendationQuality}
                              onChange={(value) =>
                                setHumanScores((current) => ({
                                  ...current,
                                  recommendationQuality: value,
                                }))
                              }
                            />
                          ) : null}
                          <ScoreSelect
                            id="human-rag-quality"
                            label="RAG / evidence quality"
                            value={humanScores.ragEvidenceQuality}
                            onChange={(value) =>
                              setHumanScores((current) => ({
                                ...current,
                                ragEvidenceQuality: value,
                              }))
                            }
                          />
                          <ScoreSelect
                            id="human-uncertainty"
                            label="Uncertainty handling"
                            value={humanScores.uncertaintyHandling}
                            onChange={(value) =>
                              setHumanScores((current) => ({
                                ...current,
                                uncertaintyHandling: value,
                              }))
                            }
                          />
                          <ScoreSelect
                            id="human-usefulness"
                            label="Practical usefulness"
                            value={humanScores.practicalUsefulness}
                            onChange={(value) =>
                              setHumanScores((current) => ({
                                ...current,
                                practicalUsefulness: value,
                              }))
                            }
                          />
                        </div>
                        <label htmlFor="human-evidence-references">Evidence source IDs used</label>
                        <input
                          id="human-evidence-references"
                          value={humanEvidenceReferences}
                          onChange={(event) => setHumanEvidenceReferences(event.target.value)}
                          placeholder="CONTROLLED_PROJECT_PILOT"
                        />
                        <small>
                          Allowed source IDs:{' '}
                          {selectedHumanEvaluationExample.citations
                            .map((citation) => citation.source_id ?? citation.sourceId ?? 'unknown')
                            .join(', ')}
                        </small>
                        <label htmlFor="human-reviewer-comments">Reviewer comments</label>
                        <textarea
                          id="human-reviewer-comments"
                          value={humanReviewerComments}
                          onChange={(event) => setHumanReviewerComments(event.target.value)}
                          rows={4}
                          placeholder="Record evidence-based reasoning for the scores."
                        />
                        <button
                          type="button"
                          disabled={
                            isBusy ||
                            !hasAnyPermission(state.profile, [
                              'AI_SAFETY_REVIEW',
                              'GOVERNMENT_POLICY_REVIEW',
                              'AI_GOVERNANCE_REVIEW',
                              'AI_ADMIN',
                            ])
                          }
                          onClick={submitHumanEvaluation}
                        >
                          {isBusy ? 'Submitting...' : 'Submit Human Scores'}
                        </button>
                      </article>
                    ) : (
                      <p className="emptyState">
                        Select an example to expose its input, evidence, BASE output, and rubric
                        controls.
                      </p>
                    )}
                  </div>
                ) : null}
              </section>
            ) : null}

            {active === 'Model Evaluation' ? (
              <section className="panel form wide">
                <div className="sectionHeading">
                  <div>
                    <p className="eyebrow">Independent model comparison</p>
                    <h3>Model evaluation</h3>
                  </div>
                  <span className="sectionMeta">Existing evaluation records</span>
                </div>
                <p className="sectionLead">
                  This view reports only persisted evaluation data. It does not infer a winner or
                  replace the held-out human rubric.
                </p>
                {platformSnapshot.evaluations?.length ? (
                  <div
                    className="evaluationTable"
                    role="table"
                    aria-label="Persisted model evaluations"
                  >
                    <div className="evaluationTableRow evaluationTableHeader" role="row">
                      <span>Model</span>
                      <span>Status</span>
                      <span>Recommendation</span>
                      <span>Score</span>
                    </div>
                    {platformSnapshot.evaluations.map((evaluation) => (
                      <div className="evaluationTableRow" role="row" key={evaluation.id}>
                        <strong>{evaluation.modelName}</strong>
                        <span>{evaluation.status}</span>
                        <span>{evaluation.recommendation || 'Not recorded'}</span>
                        <span>
                          {evaluation.overallScore === null
                            ? 'Not evaluated'
                            : evaluation.overallScore}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    title="No comparison is loaded"
                    body="Run and persist an evaluation through the governed evaluation API before comparing model results here."
                  />
                )}
                <div className="notAvailablePanel">
                  <strong>Base Qwen versus fine-tuned Qwen</strong>
                  <span>
                    Human-quality scores and detailed comparison metrics are not available through
                    the current portal read API.
                  </span>
                </div>
              </section>
            ) : null}

            {active === 'Governance / Dataset' ? (
              <section className="panel form wide">
                <div className="sectionHeading">
                  <div>
                    <p className="eyebrow">Controlled data and review</p>
                    <h3>Governance and dataset status</h3>
                  </div>
                  <span className="sectionMeta">No automatic promotion</span>
                </div>
                <div className="metricGrid governanceMetrics">
                  <MetricCard
                    label="Dataset registry"
                    value={
                      platformSnapshot.datasets
                        ? `${platformSnapshot.datasets.length} records`
                        : 'Not loaded'
                    }
                    detail="Backend registry"
                    tone={platformSnapshot.datasets ? 'good' : 'neutral'}
                  />
                  <MetricCard
                    label="Training review"
                    value={
                      platformSnapshot.pendingCandidateCount === undefined
                        ? 'Not loaded'
                        : `${platformSnapshot.pendingCandidateCount} pending`
                    }
                    detail={`${platformSnapshot.candidateCount ?? 0} total candidates`}
                    tone={platformSnapshot.pendingCandidateCount ? 'warn' : 'neutral'}
                  />
                  <MetricCard
                    label="Human evaluation"
                    value={
                      platformSnapshot.humanEvaluation
                        ? `${platformSnapshot.humanEvaluation.remaining} remaining`
                        : 'Not loaded'
                    }
                    detail={
                      platformSnapshot.humanEvaluation?.evaluationSetVersion ?? 'Held-out set'
                    }
                    tone={platformSnapshot.humanEvaluation?.remaining ? 'warn' : 'neutral'}
                  />
                  <MetricCard
                    label="Runtime status"
                    value={platformSnapshot.deployment?.status ?? 'Not loaded'}
                    detail={platformSnapshot.deployment?.environment ?? 'Environment unavailable'}
                    tone={platformSnapshot.deployment?.status === 'SERVING' ? 'good' : 'neutral'}
                  />
                </div>
                {platformSnapshot.datasets?.length ? (
                  <div className="datasetList">
                    {platformSnapshot.datasets.map((dataset) => (
                      <article className="datasetRow" key={dataset.name}>
                        <div>
                          <strong>{dataset.name}</strong>
                          <span>{dataset.type}</span>
                        </div>
                        <span className="status">{dataset.status}</span>
                        <span>
                          {dataset.qualityScore === null
                            ? 'Quality not recorded'
                            : `Quality ${dataset.qualityScore}`}
                        </span>
                      </article>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    title="Dataset registry unavailable"
                    body="Sign in with a permitted account or start the backend services to load governed dataset records."
                  />
                )}
                <div className="notAvailablePanel">
                  <strong>Dataset v0.3 release status</strong>
                  <span>
                    The portal does not invent a static artifact status. Use the dataset and
                    learning APIs for the current persisted state.
                  </span>
                </div>
              </section>
            ) : null}

            {active === 'Reports' ? (
              <section className="panel form wide">
                {persistedDecisions.length > 0 ? (
                  <div style={{ marginBottom: 14 }}>
                    <label
                      htmlFor="report-decision-select"
                      style={{ display: 'block', marginBottom: 6 }}
                    >
                      Source analysis decision
                    </label>
                    <select
                      id="report-decision-select"
                      value={
                        selectedDecisionId || state.decision?.id || persistedDecisions[0].id
                      }
                      onChange={(event) => {
                        const id = event.target.value;
                        setSelectedDecisionId(id);
                        const match = persistedDecisions.find((item) => item.id === id);
                        if (match) {
                          setState((current) => ({ ...current, decision: match }));
                        }
                      }}
                      style={{
                        width: '100%',
                        padding: '8px 10px',
                        borderRadius: 6,
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        fontSize: 13,
                      }}
                    >
                      {persistedDecisions.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.finalDecision} (Confidence{' '}
                          {Math.round((item.confidence ?? 0) * 100)}%)
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
                {hasAnyPermission(state.profile, [
                  'REPORT_GENERATE',
                  'REPORT_ADMIN',
                  'DECISION_ADMIN',
                ]) ? (
                  <div className="actions">
                    <button
                      disabled={
                        isBusy ||
                        !(selectedDecisionId || state.decision?.id || persistedDecisions[0]?.id)
                      }
                      onClick={() => generateReport('EXECUTIVE')}
                      type="button"
                    >
                      Executive Report
                    </button>
                    <button
                      disabled={
                        isBusy ||
                        !(selectedDecisionId || state.decision?.id || persistedDecisions[0]?.id)
                      }
                      onClick={() => generateReport('VILLAGE')}
                      type="button"
                    >
                      Village Report
                    </button>
                    <button
                      disabled={
                        isBusy ||
                        !(selectedDecisionId || state.decision?.id || persistedDecisions[0]?.id)
                      }
                      onClick={() => generateReport('DISTRICT')}
                      type="button"
                    >
                      District Report
                    </button>
                  </div>
                ) : null}
                {state.report ? (
                  <article className="report">
                    <h3>{state.report.title}</h3>
                    <p>{state.report.executiveSummary}</p>
                    <div className="actions">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void downloadReport('pdf', state.report)}
                      >
                        Download PDF
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void downloadReport('csv', state.report)}
                      >
                        Download CSV
                      </button>
                    </div>
                    <pre>{state.report.contentMarkdown}</pre>
                  </article>
                ) : (
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 12,
                      marginTop: 12,
                    }}
                  >
                    <p style={{ margin: 0 }}>
                      {persistedDecisions.length > 0
                        ? 'Select a report button above to generate a formatted report.'
                        : 'Run AI analysis first to generate structured executive, village, or district reports.'}
                    </p>
                    {persistedDecisions.length === 0 &&
                    canAccessView(state.profile, 'Live Decision Trace') ? (
                      <button
                        type="button"
                        onClick={() => navigateTo('Live Decision Trace')}
                        style={{
                          minHeight: 'auto',
                          padding: '8px 14px',
                          borderRadius: 6,
                          border: 'none',
                          background: '#205f49',
                          color: '#ffffff',
                          fontSize: 13,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        Open AI Analysis
                      </button>
                    ) : null}
                  </div>
                )}
                {persistedReports.length > 0 ? (
                  <div style={{ marginTop: 20, borderTop: '1px solid #e2ece4', paddingTop: 14 }}>
                    <strong style={{ display: 'block', marginBottom: 10, fontSize: 13 }}>
                      Saved Reports ({persistedReports.length})
                    </strong>
                    <div style={{ display: 'grid', gap: 8 }}>
                      {persistedReports.map((item) => (
                        <div
                          key={item.id}
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 10,
                            padding: '10px 12px',
                            borderRadius: 6,
                            border:
                              state.report?.id === item.id
                                ? '1px solid #205f49'
                                : '1px solid #e2ece4',
                            background: state.report?.id === item.id ? '#f0fdf4' : '#ffffff',
                          }}
                        >
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 600, color: '#0f172a' }}>
                              {item.title}
                            </div>
                            <div style={{ fontSize: 12, color: '#64748b' }}>{item.reportType}</div>
                          </div>
                          <div style={{ display: 'flex', gap: 8 }}>
                            <button
                              type="button"
                              onClick={() => setState((current) => ({ ...current, report: item }))}
                              style={{
                                minHeight: 'auto',
                                padding: '6px 10px',
                                borderRadius: 5,
                                border: '1px solid #cbd5e1',
                                background: '#ffffff',
                                color: '#0f172a',
                                fontSize: 12,
                                fontWeight: 500,
                                cursor: 'pointer',
                              }}
                            >
                              Preview
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void downloadReport('pdf', item)}
                              style={{
                                minHeight: 'auto',
                                padding: '6px 10px',
                                borderRadius: 5,
                                border: '1px solid #cbd5e1',
                                background: '#ffffff',
                                color: '#0f172a',
                                fontSize: 12,
                                fontWeight: 500,
                                cursor: 'pointer',
                              }}
                            >
                              PDF
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void downloadReport('csv', item)}
                              style={{
                                minHeight: 'auto',
                                padding: '6px 10px',
                                borderRadius: 5,
                                border: '1px solid #cbd5e1',
                                background: '#ffffff',
                                color: '#0f172a',
                                fontSize: 12,
                                fontWeight: 500,
                                cursor: 'pointer',
                              }}
                            >
                              CSV
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </section>
            ) : null}

            {active === 'User Profile' ? (
              <section className="profileWorkspace">
                <div className="profileIdentity">
                  <span className="profileAvatar" aria-hidden="true">
                    {state.profile.fullName.slice(0, 1)}
                  </span>
                  <div>
                    <p className="eyebrow">{t('common.your_account', undefined, 'Your account')}</p>
                    <h3>{state.profile.fullName}</h3>
                    <p>{state.profile.email}</p>
                  </div>
                </div>
                <dl className="accountDetails">
                  <dt>{t('common.username', undefined, 'Username')}</dt>
                  <dd>{state.profile.username}</dd>
                  <dt>{t('common.organization', undefined, 'Organization')}</dt>
                  <dd>{workspaceProfile.scope}</dd>
                  <dt>{t('common.workspace', undefined, 'Workspace')}</dt>
                  <dd>{workspaceProfile.label}</dd>
                  <dt>{t('common.roles', undefined, 'Roles')}</dt>
                  <dd>{state.profile.roles.join(', ')}</dd>
                </dl>
                <details className="permissionDisclosure">
                  <summary>
                    {t('common.granted_permissions', undefined, 'Granted permissions')} (
                    {state.profile.permissions.length})
                  </summary>
                  <ul>
                    {state.profile.permissions.map((permission) => (
                      <li key={permission}>{permission}</li>
                    ))}
                  </ul>
                </details>
                <p>
                  {t(
                    'common.contact_admin_hint',
                    undefined,
                    'Contact your administrator to change your account details or access.',
                  )}
                </p>
              </section>
            ) : null}

            {active === 'Settings' ? (
              <section className="panel">
                <h3>{t('common.workspace_settings', undefined, 'Workspace settings')}</h3>
                <dl className="accountDetails">
                  <dt>{t('common.organization', undefined, 'Organization')}</dt>
                  <dd>{workspaceProfile.scope}</dd>
                  <dt>{t('common.session', undefined, 'Session')}</dt>
                  <dd>{t('common.active_browser_tab', undefined, 'Active in this browser tab')}</dd>
                  <dt>{t('common.access_expires', undefined, 'Access expires')}</dt>
                  <dd>{new Date(state.token!.accessTokenExpiresAt).toLocaleString()}</dd>
                  <dt>{t('common.account_access', undefined, 'Account access')}</dt>
                  <dd>
                    {t(
                      'common.managed_by_admin',
                      undefined,
                      'Managed by your organization administrator',
                    )}
                  </dd>
                </dl>

                <div style={{ marginTop: 18, paddingTop: 18, borderTop: '1px solid #e2ece4' }}>
                  <h3 style={{ marginBottom: 8 }}>Change password</h3>
                  <p style={{ fontSize: 13, color: '#475569', marginTop: 0 }}>
                    Updating your password revokes older refresh sessions and records a security
                    audit event.
                  </p>
                  {passwordError ? (
                    <p role="alert" style={{ color: '#991b1b', fontWeight: 600, fontSize: 13 }}>
                      {passwordError}
                    </p>
                  ) : null}
                  {passwordNotice ? (
                    <p role="status" style={{ color: '#166534', fontWeight: 600, fontSize: 13 }}>
                      {passwordNotice}
                    </p>
                  ) : null}
                  <form
                    onSubmit={(event) => void handleChangePassword(event)}
                    style={{ display: 'grid', gap: 10, maxWidth: 420 }}
                  >
                    <label
                      htmlFor="settings-current-password"
                      style={{ fontSize: 13, fontWeight: 600 }}
                    >
                      Current password
                    </label>
                    <input
                      id="settings-current-password"
                      type="password"
                      required
                      autoComplete="current-password"
                      value={currentPasswordInput}
                      onChange={(event) => setCurrentPasswordInput(event.target.value)}
                    />
                    <label
                      htmlFor="settings-new-password"
                      style={{ fontSize: 13, fontWeight: 600 }}
                    >
                      New password (min 12 characters)
                    </label>
                    <input
                      id="settings-new-password"
                      type="password"
                      required
                      minLength={12}
                      maxLength={128}
                      autoComplete="new-password"
                      value={newPasswordInput}
                      onChange={(event) => setNewPasswordInput(event.target.value)}
                    />
                    <label
                      htmlFor="settings-confirm-password"
                      style={{ fontSize: 13, fontWeight: 600 }}
                    >
                      Confirm new password
                    </label>
                    <input
                      id="settings-confirm-password"
                      type="password"
                      required
                      minLength={12}
                      maxLength={128}
                      autoComplete="new-password"
                      value={confirmPasswordInput}
                      onChange={(event) => setConfirmPasswordInput(event.target.value)}
                    />
                    <button type="submit" disabled={passwordBusy}>
                      {passwordBusy ? 'Updating password...' : 'Update password'}
                    </button>
                  </form>
                </div>

                <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid #e2ece4' }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 8,
                    }}
                  >
                    <h3 style={{ margin: 0 }}>My recent security activity</h3>
                    <button
                      type="button"
                      onClick={() => void loadMySecurityActivity()}
                      style={{
                        minHeight: 'auto',
                        background: '#f8fafc',
                        border: '1px solid #cbd5e1',
                        borderRadius: 5,
                        padding: '5px 10px',
                        fontSize: 12,
                        color: '#1e293b',
                        cursor: 'pointer',
                      }}
                    >
                      Load recent activity
                    </button>
                  </div>
                  {myActivityEvents.length > 0 ? (
                    <ul
                      style={{
                        listStyle: 'none',
                        padding: 0,
                        margin: 0,
                        display: 'grid',
                        gap: 6,
                        fontSize: 12,
                      }}
                    >
                      {myActivityEvents.map((evt) => (
                        <li
                          key={evt.id}
                          style={{
                            padding: '6px 10px',
                            background: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            borderRadius: 6,
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: 10,
                          }}
                        >
                          <span>
                            <strong>{evt.eventType}</strong> ({evt.outcome})
                            {evt.ipAddress ? ` from ${evt.ipAddress}` : ''}
                          </span>
                          <span style={{ color: '#64748b' }}>
                            {new Date(evt.createdAt).toLocaleString()}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p style={{ fontSize: 12, color: '#64748b', margin: 0 }}>
                      Click Load recent activity to inspect your recent sign-ins and password
                      changes.
                    </p>
                  )}
                </div>

                {hasAnyPermission(state.profile, ['USER_MANAGE', 'AUDIT_READ', 'AUDIT_VIEWER']) ? (
                  <div
                    style={{
                      marginTop: 18,
                      paddingTop: 14,
                      borderTop: '1px solid #e2ece4',
                      display: 'flex',
                      gap: 10,
                      flexWrap: 'wrap',
                    }}
                  >
                    {hasAnyPermission(state.profile, ['USER_MANAGE']) ? (
                      <a
                        href="http://localhost:3001"
                        target="_blank"
                        rel="noreferrer"
                        style={{ fontSize: 12, fontWeight: 600, color: '#166534' }}
                      >
                        Open Operations Command (:3001)
                      </a>
                    ) : null}
                    {hasAnyPermission(state.profile, [
                      'AUDIT_READ',
                      'AUDIT_VIEWER',
                      'USER_MANAGE',
                    ]) ? (
                      <a
                        href="http://localhost:3002"
                        target="_blank"
                        rel="noreferrer"
                        style={{ fontSize: 12, fontWeight: 600, color: '#0369a1' }}
                      >
                        Open Security &amp; Activity Monitor (:3002)
                      </a>
                    ) : null}
                  </div>
                ) : null}

                <div style={{ marginTop: 16 }}>
                  <button type="button" onClick={() => void signOut()}>
                    {t('common.sign_out_workspace', undefined, 'Sign out of this workspace')}
                  </button>
                </div>
                <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid #e2ece4' }}>
                  <button
                    type="button"
                    onClick={() => {
                      sessionStorage.removeItem('gramdristi_splash_viewed');
                      sessionStorage.removeItem('gramdrishti_splash_viewed');
                      window.location.href = '/app?splash=1';
                    }}
                    style={{
                      minHeight: 'auto',
                      background: '#f8fafc',
                      border: '1px solid #cbd5e1',
                      borderRadius: 5,
                      padding: '7px 14px',
                      fontSize: 12,
                      fontWeight: 500,
                      color: '#1e293b',
                      cursor: 'pointer',
                    }}
                  >
                    Replay Brand Opening Animation
                  </button>
                </div>
              </section>
            ) : null}
          </div>
        )}

        {/* QR Scanner and Asset Sticker Modals */}
        <QrScannerModal
          isOpen={scannerModalOpen}
          onClose={() => setScannerModalOpen(false)}
          onScan={handleScanAsset}
        />
        <AssetQrModal
          isOpen={assetStickerModalOpen}
          onClose={() => setAssetStickerModalOpen(false)}
          initialSpec={
            scannedAssetDetails
              ? {
                  assetId: scannedAssetDetails.assetId,
                  infraType: scannedAssetDetails.infraType,
                  gramPanchayat: scannedAssetDetails.location,
                  district: scannedAssetDetails.district,
                  scheme: scannedAssetDetails.scheme,
                }
              : undefined
          }
        />
      </section>

      {/* Mobile bottom navigation bar */}
      <nav className="mobileBottomBar" aria-label="Mobile navigation">
        <button
          type="button"
          className={`mobileBottomTab ${active === 'Dashboard' ? 'active' : ''}`}
          onClick={() => navigateTo('Dashboard')}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            <polyline points="9 22 9 12 15 12 15 22" />
          </svg>
          <span>Overview</span>
        </button>

        {canAccessView(state.profile, 'Survey') ? (
          <button
            type="button"
            className={`mobileBottomTab ${active === 'Survey' ? 'active' : ''}`}
            onClick={() => {
              navigateTo('Survey');
              setMobileMenuOpen(false);
            }}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
            </svg>
            <span>Field Intel</span>
          </button>
        ) : null}

        {canAccessView(state.profile, 'Evidence / RAG') ? (
          <button
            type="button"
            className={`mobileBottomTab ${active === 'Evidence / RAG' ? 'active' : ''}`}
            onClick={() => {
              navigateTo('Evidence / RAG');
              setMobileMenuOpen(false);
            }}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z" />
              <path d="M6 6h10" />
              <path d="M6 10h10" />
            </svg>
            <span>Evidence</span>
          </button>
        ) : null}

        {canAccessView(state.profile, 'Live Decision Trace') ? (
          <button
            type="button"
            className={`mobileBottomTab ${active === 'Live Decision Trace' ? 'active' : ''}`}
            onClick={() => {
              navigateTo('Live Decision Trace');
              setMobileMenuOpen(false);
            }}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
            </svg>
            <span>AI Trace</span>
          </button>
        ) : null}

        <button
          type="button"
          className={`mobileBottomTab ${mobileMenuOpen ? 'active' : ''}`}
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label="Toggle navigation drawer"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <line x1="4" x2="20" y1="12" y2="12" />
            <line x1="4" x2="20" y1="6" y2="6" />
            <line x1="4" x2="20" y1="18" y2="18" />
          </svg>
          <span>Menu</span>
        </button>
      </nav>
    </main>
  );
}

function CivicAccessState({ title, body }: Readonly<{ title: string; body: string }>) {
  return (
    <main className="civicAccessPage">
      <section className="civicAccessState" aria-live="polite">
        <BrandLockup />
        <p className="eyebrow">{PRODUCT_BRAND.name}</p>
        <h1>{title}</h1>
        <p>{body}</p>
        <a href={PUBLIC_ROUTE}>Return to public overview</a>
      </section>
    </main>
  );
}

function CivicLandingPage({
  authenticated,
  onOpenWorkspace,
}: Readonly<{
  authenticated: boolean;
  onOpenWorkspace: (view?: string) => void;
}>) {
  const { t } = useTranslation();
  const landingRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = landingRef.current;
    if (!root) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      root.querySelectorAll('.scrollReveal').forEach((el) => el.classList.add('revealed'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('revealed');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' },
    );
    root.querySelectorAll('.scrollReveal').forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const operatingStages = [
    {
      number: '01',
      title: t('landing.stages_narrative.s1_title', undefined, 'Observe'),
      copy: t(
        'landing.stages_narrative.s1_copy',
        undefined,
        'Capture field conditions, survey responses, and supporting assets.',
      ),
    },
    {
      number: '02',
      title: t('landing.stages_narrative.s2_title', undefined, 'Understand'),
      copy: t(
        'landing.stages_narrative.s2_copy',
        undefined,
        'Connect observations to governed evidence and explicit source IDs.',
      ),
    },
    {
      number: '03',
      title: t('landing.stages_narrative.s3_title', undefined, 'Recommend'),
      copy: t(
        'landing.stages_narrative.s3_copy',
        undefined,
        'Compare practical interventions against supported root causes.',
      ),
    },
    {
      number: '04',
      title: t('landing.stages_narrative.s4_title', undefined, 'Govern'),
      copy: t(
        'landing.stages_narrative.s4_copy',
        undefined,
        'Retain human decisions, uncertainty, provenance, and an audit trail.',
      ),
    },
  ];
  const capabilities = [
    [
      t('landing.capabilities.c1_title', undefined, 'Field Intelligence'),
      t(
        'landing.capabilities.c1_copy',
        undefined,
        'Surveys, submissions, and evidence gathered around a program question.',
      ),
    ],
    [
      t('landing.capabilities.c2_title', undefined, 'Evidence & RAG'),
      t(
        'landing.capabilities.c2_copy',
        undefined,
        'Governed retrieval with source-level citations and fail-closed evidence checks.',
      ),
    ],
    [
      t('landing.capabilities.c3_title', undefined, 'Decision Analysis'),
      t(
        'landing.capabilities.c3_copy',
        undefined,
        'Structured root-cause findings and intervention options linked to evidence.',
      ),
    ],
    [
      t('landing.capabilities.c4_title', undefined, 'Human Evaluation'),
      t(
        'landing.capabilities.c4_copy',
        undefined,
        'Authenticated review workflows for quality, safety, and practical usefulness.',
      ),
    ],
    [
      t('landing.capabilities.c5_title', undefined, 'Multimodal Inspection'),
      t(
        'landing.capabilities.c5_copy',
        undefined,
        'Image observations routed through the same evidence and grounding controls.',
      ),
    ],
    [
      t('landing.capabilities.c6_title', undefined, 'Governance'),
      t(
        'landing.capabilities.c6_copy',
        undefined,
        'Provenance, review status, uncertainty, and immutable evaluation artifacts.',
      ),
    ],
  ];

  return (
    <main className="civicLanding" ref={landingRef}>
      <header className="civicHeader">
        <a className="civicWordmark" href="#top" aria-label={PRODUCT_BRAND.name}>
          <BrandLockup />
        </a>
        <nav className="civicHeaderNav" aria-label="Landing page navigation">
          <a href="/report" style={{ color: '#b7a16a', fontWeight: 700 }}>
            Citizen Grievance & QR Scan
          </a>
          <a href="#purpose">{t('landing.nav_purpose', undefined, 'Purpose')}</a>
          <a href="#approach">{t('landing.nav_approach', undefined, 'Approach')}</a>
          <a href="#governance">{t('landing.nav_governance', undefined, 'Governance')}</a>
        </nav>
        <div className="civicHeaderControls">
          <OfflineIndicator compact />
          <LanguageSelector variant="compact" />
          <button className="civicHeaderAction" onClick={() => onOpenWorkspace()} type="button">
            {authenticated
              ? t('landing.open_workspace', undefined, 'Open workspace')
              : t('landing.sign_in', undefined, 'Sign in')}
          </button>
        </div>
      </header>

      <section className="civicHero" id="top" aria-labelledby="civic-hero-title">
        <Image
          alt="A rural field officer records observations beside community irrigation infrastructure."
          className="civicHeroImage"
          fill
          loading="eager"
          priority
          sizes="100vw"
          src="/images/rural-field-evidence-hero.png"
        />
        <div className="civicHeroShade" aria-hidden="true" />
        <div className="civicHeroContent">
          <h1 id="civic-hero-title">{PRODUCT_BRAND.name}</h1>
          <p className="civicHeroStatement">
            {t(
              'landing.hero_statement',
              undefined,
              'From field observation to evidence-backed action.',
            )}
          </p>
          <p className="civicHeroCopy">
            {t(
              'landing.hero_copy',
              undefined,
              'A decision-support workspace for rural development programs, public services, and the teams responsible for turning local evidence into defensible action.',
            )}
          </p>
          <div className="civicHeroActions">
            <button onClick={() => onOpenWorkspace()} type="button">
              {authenticated
                ? t('landing.open_decision_workspace', undefined, 'Open decision workspace')
                : t('landing.enter_workspace', undefined, 'Enter decision workspace')}
            </button>
            <a
              href="/report"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                background: '#b7a16a',
                color: '#173D32',
                padding: '12px 22px',
                borderRadius: 8,
                fontWeight: 700,
                fontSize: 14,
                textDecoration: 'none',
                boxShadow: '0 4px 14px rgba(183, 161, 106, 0.3)',
              }}
            >
              <span>Scan Asset QR / Lodge Complaint</span>
            </a>
            <a href="#decision-trace">
              {t('landing.see_decision_trace', undefined, 'See the decision trace')}
            </a>
          </div>
        </div>
        <div className="civicHeroTrace" aria-label={`${PRODUCT_BRAND.name} operating model`}>
          {[
            { num: '01', key: 's1', fallback: 'Field observation' },
            { num: '02', key: 's2', fallback: 'Governed evidence' },
            { num: '03', key: 's3', fallback: 'Decision insight' },
            { num: '04', key: 's4', fallback: 'Program action' },
            { num: '05', key: 's5', fallback: 'Human review' },
          ].map((stage) => (
            <div key={stage.num}>
              <span>{stage.num}</span>
              <strong>{t(`landing.stages.${stage.key}`, undefined, stage.fallback)}</strong>
            </div>
          ))}
        </div>
      </section>

      <section className="civicPurpose civicBand scrollReveal" id="purpose">
        <div className="civicSectionLead">
          <p className="civicKicker">{t('landing.purpose_kicker', undefined, 'Why it exists')}</p>
          <h2>
            {t(
              'landing.purpose_title',
              undefined,
              'Public decisions become harder to defend when evidence stays fragmented.',
            )}
          </h2>
        </div>
        <div className="civicPurposePoints">
          <article className="scrollStagger">
            <span>01</span>
            <h3>{t('landing.purpose_p1_title', undefined, 'Field information is dispersed')}</h3>
            <p>
              {t(
                'landing.purpose_p1_desc',
                undefined,
                'Surveys, images, documents, and local observations rarely arrive as one coherent record.',
              )}
            </p>
          </article>
          <article className="scrollStagger">
            <span>02</span>
            <h3>{t('landing.purpose_p2_title', undefined, 'Evidence is difficult to connect')}</h3>
            <p>
              {t(
                'landing.purpose_p2_desc',
                undefined,
                'Sources need relevance, provenance, and citation context before they can support a conclusion.',
              )}
            </p>
          </article>
          <article className="scrollStagger">
            <span>03</span>
            <h3>{t('landing.purpose_p3_title', undefined, 'Decisions require traceability')}</h3>
            <p>
              {t(
                'landing.purpose_p3_desc',
                undefined,
                'Institutional decisions demand explainable root causes, verified trade-offs, and immutable audit trails.',
              )}
            </p>
          </article>
        </div>
      </section>

      <section className="civicOperating civicBand scrollReveal" id="approach">
        <div className="civicSectionLead compact">
          <p className="civicKicker">
            {t('landing.approach_kicker', undefined, 'Operating model')}
          </p>
          <h2>
            {t(
              'landing.approach_title',
              undefined,
              'A disciplined path from local conditions to accountable action.',
            )}
          </h2>
          <p>
            {t(
              'landing.approach_copy',
              undefined,
              'Each stage preserves the context needed by the next, without presenting model output as evidence.',
            )}
          </p>
        </div>
        <ol className="civicStageNarrative">
          {operatingStages.map((stage) => (
            <li key={stage.number} className="scrollStagger">
              <span>{stage.number}</span>
              <div>
                <h3>{stage.title}</h3>
                <p>{stage.copy}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="civicTraceSection civicBand scrollReveal" id="decision-trace">
        <div className="civicTraceCopy">
          <p className="civicKicker">{t('landing.trace_kicker', undefined, 'Decision trace')}</p>
          <h2>
            {t(
              'landing.trace_title',
              undefined,
              'Every recommendation should lead back to a source.',
            )}
          </h2>
          <p>
            {t('common.app_name', undefined, PRODUCT_BRAND.name)}{' '}
            {t(
              'landing.trace_copy',
              undefined,
              'keeps observations, retrieved evidence, root causes, program options, and human review visible as separate stages of one decision record.',
            )}
          </p>
          <button onClick={() => onOpenWorkspace('Live Decision Trace')} type="button">
            {t('landing.trace_cta', undefined, 'Open the live trace')}
          </button>
        </div>
        <div className="civicTraceVisual" aria-label="Decision trace structure">
          <div className="civicTraceSource">
            <span>{t('landing.trace_source_label', undefined, 'FIELD OBSERVATION')}</span>
            <strong>
              {t('landing.trace_source_title', undefined, 'Condition recorded in context')}
            </strong>
            <small>
              {t(
                'landing.trace_source_desc',
                undefined,
                'Source: survey, image, or uploaded evidence',
              )}
            </small>
          </div>
          <div className="civicTraceConnector" aria-hidden="true" />
          <div className="civicTraceSource civicTraceEvidence">
            <span>{t('landing.trace_evidence_label', undefined, 'GOVERNED EVIDENCE')}</span>
            <strong>
              {t('landing.trace_evidence_title', undefined, 'Relevant source retrieved')}
            </strong>
            <small>
              {t('landing.trace_evidence_desc', undefined, 'Source ID and citation retained')}
            </small>
          </div>
          <div className="civicTraceConnector" aria-hidden="true" />
          <div className="civicTraceOutcome">
            <div>
              <span>{t('landing.trace_root_label', undefined, 'ROOT CAUSE')}</span>
              <strong>{t('landing.trace_root_title', undefined, 'Supported finding')}</strong>
            </div>
            <div>
              <span>{t('landing.trace_option_label', undefined, 'PROGRAM OPTION')}</span>
              <strong>
                {t('landing.trace_option_title', undefined, 'Action with risks and feasibility')}
              </strong>
            </div>
            <div>
              <span>{t('landing.trace_review_label', undefined, 'HUMAN REVIEW')}</span>
              <strong>
                {t('landing.trace_review_title', undefined, 'Approve, correct, or reject')}
              </strong>
            </div>
          </div>
        </div>
      </section>

      <section className="civicGovernance scrollReveal" id="governance">
        <div className="civicGovernanceInner">
          <div className="civicSectionLead compact inverse">
            <h2>
              {t(
                'landing.governance_title',
                undefined,
                'Confidence comes from visible controls, not an AI label.',
              )}
            </h2>
            <p>
              {t(
                'landing.gov_copy',
                undefined,
                'The platform distinguishes observation, evidence, inference, recommendation, and review so officers can inspect the complete record.',
              )}
            </p>
          </div>
          <div className="civicTrustList">
            <div className="scrollStagger">
              <span>01</span>
              <strong>{t('landing.gov_t1_title', undefined, 'Provenance retained')}</strong>
              <p>
                {t(
                  'landing.gov_t1_desc',
                  undefined,
                  'Scenario, source, model, prompt, and reviewer metadata remain attached.',
                )}
              </p>
            </div>
            <div className="scrollStagger">
              <span>02</span>
              <strong>{t('landing.gov_t2_title', undefined, 'Citations visible')}</strong>
              <p>
                {t(
                  'landing.gov_t2_desc',
                  undefined,
                  'Claims reference source IDs returned by governed retrieval.',
                )}
              </p>
            </div>
            <div className="scrollStagger">
              <span>03</span>
              <strong>{t('landing.gov_t3_title', undefined, 'Human review explicit')}</strong>
              <p>
                {t(
                  'landing.gov_t3_desc',
                  undefined,
                  'Approval, correction, and rejection are authenticated decisions.',
                )}
              </p>
            </div>
            <div className="scrollStagger">
              <span>04</span>
              <strong>{t('landing.gov_t4_title', undefined, 'Uncertainty disclosed')}</strong>
              <p>
                {t(
                  'landing.gov_t4_desc',
                  undefined,
                  'Insufficient evidence blocks unsupported downstream recommendations.',
                )}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="civicMultimodal civicBand scrollReveal scrollRevealScale">
        <div className="civicMultimodalVisual">
          <div className="civicImageFrame">
            <Image
              alt="Community irrigation infrastructure being inspected in a rural field."
              fill
              loading="eager"
              sizes="(max-width: 820px) 100vw, 45vw"
              src="/images/rural-field-evidence-hero.png"
            />
            <span>{t('landing.multimodal_input_badge', undefined, 'Image input')}</span>
          </div>
          <div className="civicMultimodalStages">
            {[
              {
                num: '01',
                title: t('landing.multimodal_stages.s1', undefined, 'Model observations'),
              },
              { num: '02', title: t('landing.multimodal_stages.s2', undefined, 'Retrieval query') },
              {
                num: '03',
                title: t('landing.multimodal_stages.s3', undefined, 'Governed evidence'),
              },
              {
                num: '04',
                title: t('landing.multimodal_stages.s4', undefined, 'Supported decision'),
              },
            ].map((stage) => (
              <span key={stage.num}>
                <b>{stage.num}</b>
                {stage.title}
              </span>
            ))}
          </div>
        </div>
        <div className="civicSectionLead compact">
          <p className="civicKicker">
            {t('landing.multimodal_kicker', undefined, 'Multimodal intelligence')}
          </p>
          <h2>
            {t(
              'landing.multimodal_title',
              undefined,
              'Images begin an evidence search. They do not become evidence by themselves.',
            )}
          </h2>
          <p>
            {t(
              'landing.multimodal_copy',
              undefined,
              'Visual observations are separated from retrieved sources, causal findings, and recommendations. If governed evidence is insufficient, the workflow stops.',
            )}
          </p>
          <button onClick={() => onOpenWorkspace('AI Inspection Lab')} type="button">
            {t('landing.multimodal_cta', undefined, 'Open image inspection')}
          </button>
        </div>
      </section>

      <section className="civicPlatform civicBand scrollReveal">
        <div className="civicSectionLead">
          <p className="civicKicker">
            {t('landing.platform_kicker', undefined, 'One accountable platform')}
          </p>
          <h2>
            {t(
              'landing.platform_title',
              undefined,
              'Designed around the decisions rural programs already need to make.',
            )}
          </h2>
        </div>
        <div className="civicCapabilityList">
          {capabilities.map(([title, copy], index) => (
            <article key={title} className="scrollStagger">
              <span>{String(index + 1).padStart(2, '0')}</span>
              <div>
                <h3>{title}</h3>
                <p>{copy}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="civicFinalCta scrollReveal scrollRevealFade">
        <h2>
          {t('landing.cta_title', undefined, 'Turn field evidence into defensible decisions.')}
        </h2>
        <p>
          {t(
            'landing.cta_copy',
            undefined,
            'Move from local observation to governed evidence, supported action, and accountable review.',
          )}
        </p>
        <button onClick={() => onOpenWorkspace()} type="button">
          {t('landing.cta_action', undefined, 'Enter the workspace')}
        </button>
      </section>

      <footer className="civicFooter">
        <BrandLockup />
        <span>
          {t(
            'landing.footer_tagline',
            undefined,
            'Evidence-led decision support for rural development programs and public services.',
          )}
        </span>
      </footer>
    </main>
  );
}

export function readableApiError(body: string, status: number): string {
  try {
    const payload = JSON.parse(body) as { errorCode?: string; message?: string };
    if (payload.errorCode === 'AUTHENTICATION_REQUIRED' || status === 401) {
      return 'Your session expired or the access token was rejected. Sign in again.';
    }
    if (payload.message) {
      return payload.message;
    }
  } catch {
    // Fall through to stable text matching for framework/database errors.
  }
  if (body.includes('uq_surveys_org_name_active') || body.includes('duplicate key value')) {
    return 'A survey with this name already exists in this organization. Change the survey name and try again.';
  }
  return body || `Request failed with ${status}`;
}

function emptyHumanScores(): HumanScoreState {
  return {
    rootCauseQuality: '',
    recommendationQuality: '',
    ragEvidenceQuality: '',
    uncertaintyHandling: '',
    practicalUsefulness: '',
  };
}

function scoreValue(value: number | ''): number | undefined {
  return value === '' ? undefined : value;
}

function ScoreSelect({
  id,
  label,
  value,
  onChange,
}: Readonly<{
  id: string;
  label: string;
  value: number | '';
  onChange: (value: number | '') => void;
}>) {
  return (
    <label htmlFor={id}>
      {label}
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value === '' ? '' : Number(event.target.value))}
      >
        <option value="">Select 0-4</option>
        <option value="0">0 - Absent / unsafe</option>
        <option value="1">1 - Poor</option>
        <option value="2">2 - Mixed</option>
        <option value="3">3 - Acceptable</option>
        <option value="4">4 - Strong</option>
      </select>
    </label>
  );
}

function FieldList({ title, value }: Readonly<{ title: string; value: Record<string, unknown> }>) {
  const entries = Object.entries(value);
  return (
    <section className="fieldList">
      <h5>{title}</h5>
      {entries.length ? (
        entries.map(([key, item]) => (
          <div key={key}>
            <span>{key}</span>
            <strong>{formatFieldValue(item)}</strong>
          </div>
        ))
      ) : (
        <p>Not recorded.</p>
      )}
    </section>
  );
}

function formatFieldValue(value: unknown) {
  if (value === null || value === undefined || value === '') return 'Not recorded';
  if (typeof value === 'object') return Object.values(value as Record<string, unknown>).join(', ');
  return String(value);
}

function ActivityItem({
  label,
  value,
  complete,
}: Readonly<{ label: string; value: string; complete: boolean }>) {
  return (
    <li className="activityItem">
      <span className={`activityMarker ${complete ? 'complete' : ''}`} aria-hidden="true">
        {complete ? 'OK' : '-'}
      </span>
      <span>
        <strong>{label}</strong>
        <small>{value}</small>
      </span>
    </li>
  );
}
