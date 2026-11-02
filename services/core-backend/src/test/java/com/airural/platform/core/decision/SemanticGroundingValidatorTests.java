package com.airural.platform.core.decision;

import com.airural.platform.core.ai.web.dto.AiDtos.CitationResponse;
import com.airural.platform.core.decision.application.SemanticGroundingValidator;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class SemanticGroundingValidatorTests {

    private final SemanticGroundingValidator validator = new SemanticGroundingValidator();

    @Test
    @DisplayName("Accepts citations at or above 0.07 threshold and rejects below")
    void verifiesRetrievalScoreThreshold() {
        CitationResponse highCitation = new CitationResponse(
                "KNOWLEDGE_BASE",
                "ICAR_IIMR_MAIZE_DIAGNOSTICS_2025",
                "High quality crop diagnostics citation for maize and corn",
                0.095
        );
        CitationResponse boundaryCitation = new CitationResponse(
                "KNOWLEDGE_BASE",
                "CRIDA_IMD_WEATHER_CONTINGENCY_GUIDELINES",
                "Contingency guidelines for weather and climate stress on crop",
                0.075
        );
        CitationResponse rejectedCitation = new CitationResponse(
                "KNOWLEDGE_BASE",
                "LOW_QUALITY_SOURCE",
                "Low score crop citation",
                0.05
        );

        List<CitationResponse> relevant = validator.relevantCitations(
                "Visible corn and crop conditions",
                List.of(highCitation, boundaryCitation, rejectedCitation)
        );

        assertThat(relevant).hasSize(2);
        assertThat(relevant).extracting(CitationResponse::sourceId)
                .containsExactly("ICAR_IIMR_MAIZE_DIAGNOSTICS_2025", "CRIDA_IMD_WEATHER_CONTINGENCY_GUIDELINES");
    }

    @Test
    @DisplayName("Normalizes agricultural domain synonyms such as corn, maize, plant, weather, leaves")
    void normalizesAgriculturalSynonyms() {
        CitationResponse maizeCitation = new CitationResponse(
                "KNOWLEDGE_BASE",
                "ICAR_MAIZE",
                "Maize crop disease and leaf blight management",
                0.12
        );

        // Context contains "cornfield" and "plants", which should normalize to "crop" and match "crop" in citation
        List<CitationResponse> relevant = validator.relevantCitations(
                "Observation of cornfield with green plants and damaged leaves",
                List.of(maizeCitation)
        );

        assertThat(relevant).isNotEmpty();
    }

    @Test
    @DisplayName("Validates root cause support from citations and observed facts")
    void validatesRootCauseSupport() {
        CitationResponse citation = new CitationResponse(
                "KNOWLEDGE_BASE",
                "ICAR_DIAGNOSTICS",
                "Severe crop disease and leaf blight damage in corn crops",
                0.15
        );

        boolean supported = validator.supportsRootCause(
                "crop disease or climate stress may contribute to Visible plants, green condition",
                List.of("fact-1"),
                List.of(new SemanticGroundingValidator.FactText("fact-1", "Row of green plants in cornfield")),
                List.of(citation)
        );

        assertThat(supported).isTrue();
    }

    @Test
    @DisplayName("Rejects root cause when neither facts nor citations match meaningful terms")
    void rejectsUnsupportedRootCause() {
        CitationResponse unrelatedCitation = new CitationResponse(
                "KNOWLEDGE_BASE",
                "UNRELATED_SOURCE",
                "Bridge structural steel maintenance standards",
                0.15
        );

        boolean supported = validator.supportsRootCause(
                "crop disease or climate stress may contribute to Visible plants condition",
                List.of("fact-1"),
                List.of(new SemanticGroundingValidator.FactText("fact-1", "Concrete pavement section")),
                List.of(unrelatedCitation)
        );

        assertThat(supported).isFalse();
    }

    @Test
    @DisplayName("Validates recommendations grounded in aligned root cause and citations")
    void validatesGroundedRecommendations() {
        CitationResponse citation = new CitationResponse(
                "KNOWLEDGE_BASE",
                "ICAR_MAIZE",
                "Crop disease scouting and treatment verification for corn blight",
                0.16
        );

        boolean supported = validator.supportsRecommendation(
                "Crop disease scouting and treatment verification",
                "crop disease or climate stress may contribute to Visible plants condition",
                List.of(citation)
        );

        assertThat(supported).isTrue();
    }

    @Test
    @DisplayName("Handles null and blank inputs defensively without throwing exceptions")
    void handlesDefensiveBoundaryCases() {
        assertThat(validator.relevantCitations(null, null)).isEmpty();
        assertThat(validator.relevantCitations("", List.of())).isEmpty();
        assertThat(validator.supportsRootCause(null, null, null, null)).isFalse();
        assertThat(validator.supportsRecommendation(null, null, null)).isFalse();

        // Edge case: Fact statement or Citation excerpt is null/blank
        assertThat(validator.supportsRootCause(
                "crop disease or climate stress",
                List.of("fact-1"),
                List.of(new SemanticGroundingValidator.FactText("fact-1", null)),
                null
        )).isFalse();

        assertThat(validator.supportsRootCause(
                "crop disease or climate stress",
                List.of("fact-1"),
                List.of(new SemanticGroundingValidator.FactText("fact-1", "Visible condition")),
                List.of(new CitationResponse("KB", "SRC-1", null, 0.15))
        )).isFalse();

        assertThat(validator.supportsRecommendation(
                "Crop disease scouting and treatment verification",
                "crop disease or climate stress",
                List.of(new CitationResponse("KB", "SRC-1", null, 0.15))
        )).isFalse();
    }

    @Test
    @DisplayName("Validates cross-domain semantic grounding for solar/energy and sanitation")
    void validatesCrossDomainGrounding() {
        CitationResponse solarCitation = new CitationResponse(
                "KNOWLEDGE_BASE",
                "MNRE_SOLAR_MINIGRID_GUIDELINES",
                "Rural solar mini-grid transformer and solar panel maintenance standards",
                0.14
        );

        boolean solarSupported = validator.supportsRootCause(
                "faulty transformer or grid failure may contribute to Visible solar panels condition",
                List.of("fact-1"),
                List.of(new SemanticGroundingValidator.FactText("fact-1", "Solar panel array in village cluster")),
                List.of(solarCitation)
        );
        assertThat(solarSupported).isTrue();

        CitationResponse sanitationCitation = new CitationResponse(
                "KNOWLEDGE_BASE",
                "SBM_GRAMIN_CONTAINMENT_2024",
                "Rural sanitation containment capacity and waste water management",
                0.13
        );

        boolean sanitationSupported = validator.supportsRecommendation(
                "Collection and containment scheduling",
                "sanitation containment capacity may contribute to waste overflow",
                List.of(sanitationCitation)
        );
        assertThat(sanitationSupported).isTrue();
    }
}
