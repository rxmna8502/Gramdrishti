/*
 * Purpose: Coordinates model registry, prompt management, embedding, RAG, usage, and inference APIs.
 * Why it exists: Controllers need a cohesive application facade without embedding persistence logic in REST adapters.
 * Architecture fit: Milestone 8 AI foundation service layer.
 */
package com.airural.platform.core.ai.application;

import com.airural.platform.core.ai.domain.*;
import com.airural.platform.core.ai.infrastructure.*;
import com.airural.platform.core.ai.web.dto.AiDtos.*;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import org.springframework.data.domain.*;
import org.springframework.http.HttpStatus;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.client.RestTemplateBuilder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

/** Facade service for AI foundation workflows. */
@Service
public class AiFoundationService {
    private final AIModelRepository modelRepository;
    private final ModelVersionRepository versionRepository;
    private final PromptCategoryRepository categoryRepository;
    private final PromptTemplateRepository promptRepository;
    private final PromptVersionRepository promptVersionRepository;
    private final RAGRequestRepository ragRequestRepository;
    private final RAGCitationRepository citationRepository;
    private final InferenceLogRepository inferenceLogRepository;
    private final TokenUsageRepository usageRepository;
    private final EmbeddingService embeddingService;
    private final VectorSearchService vectorSearchService;
    private final AiGatewayService gatewayService;
    private final AiSafetyService safetyService;
    private final ObjectMapper objectMapper;
    private final String ragServiceUrl;
    private final RestTemplate restTemplate;

    public AiFoundationService(AIModelRepository modelRepository, ModelVersionRepository versionRepository, PromptCategoryRepository categoryRepository, PromptTemplateRepository promptRepository, PromptVersionRepository promptVersionRepository, RAGRequestRepository ragRequestRepository, RAGCitationRepository citationRepository, InferenceLogRepository inferenceLogRepository, TokenUsageRepository usageRepository, EmbeddingService embeddingService, VectorSearchService vectorSearchService, AiGatewayService gatewayService, AiSafetyService safetyService, ObjectMapper objectMapper, @Value("${airural.ai.gateway.rag-service-url:http://localhost:8102}") String ragServiceUrl, @Value("${airural.ai.gateway.timeout-seconds:130}") int timeoutSeconds, RestTemplateBuilder restTemplateBuilder) {
        this.modelRepository = modelRepository;
        this.versionRepository = versionRepository;
        this.categoryRepository = categoryRepository;
        this.promptRepository = promptRepository;
        this.promptVersionRepository = promptVersionRepository;
        this.ragRequestRepository = ragRequestRepository;
        this.citationRepository = citationRepository;
        this.inferenceLogRepository = inferenceLogRepository;
        this.usageRepository = usageRepository;
        this.embeddingService = embeddingService;
        this.vectorSearchService = vectorSearchService;
        this.gatewayService = gatewayService;
        this.safetyService = safetyService;
        this.objectMapper = objectMapper;
        this.ragServiceUrl = ragServiceUrl;
        this.restTemplate = restTemplateBuilder.setConnectTimeout(Duration.ofSeconds(3)).setReadTimeout(Duration.ofSeconds(Math.max(10, timeoutSeconds))).build();
    }

    public ChatResponse chat(ChatRequest request, UUID userId) { return gatewayService.chat(request, userId); }
    public EmbedResponse embed(EmbedRequest request) { return embeddingService.embed(request); }

    /** Registers a model and its initial version. */
    @Transactional
    public ModelResponse registerModel(RegisterModelRequest request) {
        if (modelRepository.existsByModelId(request.modelId())) {
            throw new AiException("AI_MODEL_EXISTS", "Model ID is already registered", HttpStatus.CONFLICT);
        }
        AIModelEntity model = modelRepository.save(new AIModelEntity(request.modelId(), request.name(), request.family(), request.provider(), value(request.status(), "APPROVED")));
        ModelVersionEntity version = versionRepository.save(new ModelVersionEntity(
                model,
                request.version(),
                value(request.parameterCount(), "UNKNOWN"),
                request.quantization(),
                request.license(),
                json(request.capabilities() == null ? List.of() : request.capabilities()),
                json(request.supportedLanguages() == null ? List.of("en") : request.supportedLanguages()),
                request.memoryRequirement(),
                request.gpuRequirement(),
                request.contextLength() == null ? 4096 : request.contextLength(),
                Boolean.TRUE.equals(request.embeddingSupport()),
                value(request.status(), "APPROVED")));
        return modelResponse(model, version);
    }

    /** Lists model registry entries. */
    @Transactional(readOnly = true)
    public Page<ModelResponse> models(Pageable pageable) {
        return versionRepository.findAll(pageable).map(version -> modelResponse(version.model(), version));
    }

    /** Creates a prompt template with version one. */
    @Transactional
    public PromptResponse createPrompt(PromptRequest request, UUID userId) {
        if (promptRepository.existsByName(request.name())) {
            throw new AiException("PROMPT_EXISTS", "Prompt template already exists", HttpStatus.CONFLICT);
        }
        safetyService.validateAndMask(request.templateText());
        PromptCategoryEntity category = categoryRepository.findByName(value(request.category(), "General"))
                .orElseGet(() -> categoryRepository.save(new PromptCategoryEntity(value(request.category(), "General"), request.description())));
        PromptTemplateEntity template = promptRepository.save(new PromptTemplateEntity(category, request.name(), value(request.status(), "DRAFT"), userId));
        PromptVersionEntity version = promptVersionRepository.save(new PromptVersionEntity(template, 1, request.templateText(), json(request.variables() == null ? Map.of() : request.variables()), value(request.status(), "DRAFT")));
        return promptResponse(template, version);
    }

    /** Lists prompt templates with their latest version. */
    @Transactional(readOnly = true)
    public Page<PromptResponse> prompts(Pageable pageable) {
        return promptRepository.findAll(pageable).map(template -> {
            PromptVersionEntity version = promptVersionRepository.findByTemplateOrderByVersionNumberDesc(template).stream().findFirst().orElseThrow();
            return promptResponse(template, version);
        });
    }

    /** Executes a citation-preserving RAG query. */
    @Transactional
    public RagQueryResponse rag(RagQueryRequest request, UUID userId) {
        Instant retrievalStarted = Instant.now();
        String safeQuery = safetyService.validateAndMask(request.query());
        boolean governedEvidence = isGovernedEvidenceRequest(request.context());
        RagServiceResult retrieved = callRagService(request, safeQuery, request.topK() == null ? 5 : request.topK());
        List<CitationResponse> citations = retrieved.citations();
        boolean insufficientEvidence = "INSUFFICIENT_EVIDENCE".equalsIgnoreCase(retrieved.supportStatus());
        if (governedEvidence && retrieved.unavailable()) {
            long retrievalLatency = Duration.between(retrievalStarted, Instant.now()).toMillis();
            String modelId = value(request.modelId(), "gramdrishti-sovereign:0.5b");
            String answer = "Trusted RAG retrieval service is currently unavailable. No grounded answer can be generated.";
            RAGRequestEntity rag = ragRequestRepository.save(new RAGRequestEntity(
                    userId, safeQuery, value(request.collectionName(), "knowledge"), modelId, "FAILED", answer, retrievalLatency, 0L));
            return new RagQueryResponse(
                    rag.id(),
                    answer,
                    List.of(),
                    retrievalLatency,
                    0L,
                    "RAG_SERVICE_UNAVAILABLE",
                    "FAILED",
                    "Governed RAG retrieval failed closed because rag-service was unreachable.",
                    retrieved.promptVersion(),
                    modelId);
        }
        if (citations.isEmpty() && !insufficientEvidence && !governedEvidence) {
            citations = vectorSearchService.hybridSearch(value(request.collectionName(), "knowledge"), safeQuery, request.topK() == null ? 5 : request.topK());
        }
        long retrievalLatency = Duration.between(retrievalStarted, Instant.now()).toMillis();
        Instant inferenceStarted = Instant.now();
        String supportStatus = retrieved.unavailable()
                ? (citations.isEmpty() ? "INSUFFICIENT_EVIDENCE" : "SUPPORTED")
                : value(retrieved.supportStatus(), citations.isEmpty() ? "INSUFFICIENT_EVIDENCE" : "SUPPORTED");
        String validationStatus = retrieved.unavailable()
                ? (citations.isEmpty() ? "NOT_APPLICABLE" : "VALIDATED")
                : value(retrieved.citationValidationStatus(), citations.isEmpty() ? "NOT_APPLICABLE" : "VALIDATED");
        String answer = citations.isEmpty()
                ? (retrieved.unavailable()
                        ? "Insufficient trusted evidence was retrieved to answer this question."
                        : value(retrieved.answer(), "Insufficient trusted evidence was retrieved to answer this question."))
                : (retrieved.unavailable()
                        ? "RAG answer grounded in " + citations.size() + " citation(s): " + safeQuery
                        : value(retrieved.answer(), "RAG answer grounded in " + citations.size() + " citation(s): " + safeQuery));
        long inferenceLatency = Duration.between(inferenceStarted, Instant.now()).toMillis();
        String modelId = value(request.modelId(), "gramdrishti-sovereign:0.5b");
        gatewayService.recordRagInference(userId, modelId, safeQuery, answer, inferenceLatency);
        RAGRequestEntity rag = ragRequestRepository.save(new RAGRequestEntity(
                userId, safeQuery, value(request.collectionName(), "knowledge"), modelId,
                citations.isEmpty() ? "INSUFFICIENT_EVIDENCE" : "SUCCEEDED", answer, retrievalLatency, inferenceLatency));
        for (CitationResponse citation : citations) {
            citationRepository.save(new RAGCitationEntity(rag, citation.sourceType(), citation.sourceId(), citation.excerpt(), citation.score()));
        }
        return new RagQueryResponse(
                rag.id(),
                answer,
                citations,
                retrievalLatency,
                inferenceLatency,
                supportStatus,
                validationStatus,
                retrieved.reasoningSummary(),
                retrieved.promptVersion(),
                value(retrieved.modelId(), modelId));
    }

    public Page<UsageResponse> usage(Pageable pageable) {
        return usageRepository.findAll(pageable).map(u -> new UsageResponse(u.id(), u.modelId(), u.totalTokens(), u.estimatedCost(), u.createdAt()));
    }

    public Page<InferenceResponse> inferences(Pageable pageable) {
        return inferenceLogRepository.findAll(pageable).map(i -> new InferenceResponse(i.id(), i.modelId(), i.requestType(), i.status(), i.promptTokens(), i.completionTokens(), i.latencyMs(), i.safetyBlocked(), i.createdAt()));
    }

    /** Lists recent citation records validated by the RAG service. */
    public Map<String, Object> ragCitations() {
        try {
            Map<?, ?> body = restTemplate.getForObject(ragServiceUrl + "/v1/citations", Map.class);
            Map<String, Object> result = new LinkedHashMap<>();
            if (body != null) {
                body.forEach((key, value) -> result.put(String.valueOf(key), value));
            }
            return result;
        } catch (RestClientException ex) {
            throw new AiException("RAG_SERVICE_UNAVAILABLE", "RAG citation service is unavailable", HttpStatus.BAD_GATEWAY);
        }
    }

    private ModelResponse modelResponse(AIModelEntity model, ModelVersionEntity version) {
        return new ModelResponse(model.id(), model.modelId(), model.name(), version.versionName(), model.family(), version.parameterCount(), version.quantization(), model.provider(), version.licenseName(), version.status(), list(version.capabilities()), list(version.supportedLanguages()), version.memoryRequirement(), version.gpuRequirement(), version.contextLength(), version.embeddingSupport());
    }

    private PromptResponse promptResponse(PromptTemplateEntity template, PromptVersionEntity version) {
        return new PromptResponse(template.id(), template.name(), template.category() == null ? "General" : template.category().name(), template.status(), version.versionNumber(), version.templateText(), map(version.variablesJson()));
    }

    private String value(String text, String fallback) { return text == null || text.isBlank() ? fallback : text; }

    private RagServiceResult callRagService(RagQueryRequest request, String query, int topK) {
        try {
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("query", query);
            payload.put("top_k", topK);
            payload.put("filters", ragFilters(request.context()));
            Map<?, ?> body = restTemplate.postForObject(ragServiceUrl + "/v1/query", payload, Map.class);
            if (body == null) {
                return RagServiceResult.empty();
            }
            List<CitationResponse> citations = new ArrayList<>();
            Object rawCitations = body.get("citations");
            if (rawCitations instanceof List<?> items) {
                for (Object item : items) {
                    if (item instanceof Map<?, ?> citation) {
                        citations.add(new CitationResponse(
                                "rag-service",
                                Objects.toString(citation.get("source_id"), "unknown"),
                                Objects.toString(citation.get("excerpt"), ""),
                                parseScore(citation.get("score")),
                                Objects.toString(citation.get("citation_id"), Objects.toString(citation.get("chunk_id"), null)),
                                Objects.toString(citation.get("document_id"), null),
                                Objects.toString(citation.get("title"), null),
                                Objects.toString(citation.get("source_url"), null),
                                Objects.toString(citation.get("publisher"), null),
                                parseInteger(citation.get("page")),
                                Objects.toString(citation.get("section"), null)));
                    }
                }
            }
            return new RagServiceResult(
                    Objects.toString(body.get("answer"), ""),
                    citations,
                    Objects.toString(body.get("support_status"), ""),
                    Objects.toString(body.get("citation_validation_status"), ""),
                    Objects.toString(body.get("reasoning_summary"), ""),
                    Objects.toString(body.get("prompt_version"), ""),
                    Objects.toString(body.get("model_id"), ""),
                    false);
        } catch (RestClientException ex) {
            return RagServiceResult.unavailableResult();
        }
    }

    private Map<String, Object> ragFilters(Map<String, Object> context) {
        if (context == null || context.isEmpty()) {
            return Map.of();
        }
        Map<String, Object> filters = new LinkedHashMap<>();
        for (String key : List.of("domain", "language", "source", "document_type", "publisher", "document_version", "geography", "allowed_source_ids", "governed_only")) {
            Object value = context.get(key);
            if (value != null && (!String.valueOf(value).isBlank() || value instanceof Boolean)) {
                String normalized = String.valueOf(value).trim();
                filters.put(key, "domain".equals(key) || "language".equals(key) ? normalized.toLowerCase(Locale.ROOT) : value);
            }
        }
        return filters;
    }

    private boolean isGovernedEvidenceRequest(Map<String, Object> context) {
        if (context == null) {
            return false;
        }
        if (Boolean.parseBoolean(String.valueOf(context.getOrDefault("governed_only", false)))) {
            return true;
        }
        return Boolean.parseBoolean(String.valueOf(context.getOrDefault("governed_evaluation", false)))
                && context.get("allowed_source_ids") instanceof List<?> sources && !sources.isEmpty();
    }

    private double parseScore(Object value) {
        if (value instanceof Number number) {
            return number.doubleValue();
        }
        try {
            return Double.parseDouble(String.valueOf(value));
        } catch (Exception ex) {
            return 0.0;
        }
    }

    private Integer parseInteger(Object value) {
        if (value instanceof Number number) {
            return number.intValue();
        }
        try {
            return value == null ? null : Integer.valueOf(String.valueOf(value));
        } catch (Exception ex) {
            return null;
        }
    }

    private record RagServiceResult(
            String answer,
            List<CitationResponse> citations,
            String supportStatus,
            String citationValidationStatus,
            String reasoningSummary,
            String promptVersion,
            String modelId,
            boolean unavailable) {
        private static RagServiceResult empty() {
            return new RagServiceResult("", List.of(), "", "", "", "", "", false);
        }

        private static RagServiceResult unavailableResult() {
            return new RagServiceResult("", List.of(), "RAG_SERVICE_UNAVAILABLE", "FAILED", "", "", "", true);
        }
    }

    private String json(Object value) {
        try { return objectMapper.writeValueAsString(value); } catch (Exception ex) { return "{}"; }
    }

    private List<String> list(String json) {
        try { return objectMapper.readValue(json, new TypeReference<List<String>>() {}); } catch (Exception ex) { return List.of(); }
    }

    private Map<String, Object> map(String json) {
        try { return objectMapper.readValue(json, new TypeReference<Map<String, Object>>() {}); } catch (Exception ex) { return Map.of(); }
    }
}
