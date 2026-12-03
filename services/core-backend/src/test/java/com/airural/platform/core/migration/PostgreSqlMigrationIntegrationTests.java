/*
 * Purpose: Verifies every production Flyway migration against a clean PostgreSQL instance.
 * Why it exists: H2-backed tests intentionally bypass Flyway and cannot prove PostgreSQL DDL compatibility.
 * Architecture fit: Exercises the production migration path through Testcontainers without booting unrelated services.
 */
package com.airural.platform.core.migration;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Clean-database PostgreSQL migration contract. */
@Testcontainers
class PostgreSqlMigrationIntegrationTests {
    private static final Pattern VERSIONED_MIGRATION = Pattern.compile(".*/V(\\d+)__.*\\.sql");

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine")
            .withDatabaseName("airural_migration_test")
            .withUsername("airural")
            .withPassword("migration_test_only");

    @Test
    void allProductionMigrationsApplyAndValidateOnCleanPostgreSql() throws Exception {
        Flyway flyway = Flyway.configure()
                .dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
                .locations("classpath:db/migration")
                .load();

        flyway.migrate();
        flyway.validate();

        List<String> expectedVersions = expectedMigrationVersions();
        List<String> appliedVersions = Arrays.stream(flyway.info().applied())
                .filter(info -> info.getVersion() != null)
                .map(info -> info.getVersion().toString())
                .sorted(Comparator.comparingInt(Integer::parseInt))
                .toList();

        assertThat(expectedVersions).hasSize(38);
        assertThat(appliedVersions).containsExactlyElementsOf(expectedVersions);
        assertThat(flyway.info().pending()).isEmpty();
        assertThat(flyway.info().current().getVersion().toString())
                .isEqualTo(expectedVersions.get(expectedVersions.size() - 1));
        assertThat(tableExists("identity", "users")).isTrue();
        assertThat(tableExists("identity", "email_challenges")).isTrue();
        assertThat(tableExists("survey", "survey_submissions")).isTrue();
        assertThat(tableExists("evaluation", "multimodal_human_reviews")).isTrue();
        assertThat(tableExists("civic", "citizen_grievances")).isTrue();
        assertThat(tableExists("civic", "panchayat_work_orders")).isTrue();
        assertGdCiv22535CoordinatesTelangana();
    }

    private void assertGdCiv22535CoordinatesTelangana() throws SQLException {
        try (Connection connection = DriverManager.getConnection(
                        POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
                Statement statement = connection.createStatement();
                ResultSet grievance = statement.executeQuery(
                        "SELECT latitude, longitude FROM civic.citizen_grievances WHERE ticket_id = 'GD-CIV-22535'")) {
            assertThat(grievance.next()).isTrue();
            assertThat(grievance.getBigDecimal("latitude")).isEqualByComparingTo("18.4865");
            assertThat(grievance.getBigDecimal("longitude")).isEqualByComparingTo("78.7652");
        }
        try (Connection connection = DriverManager.getConnection(
                        POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
                Statement statement = connection.createStatement();
                ResultSet workOrder = statement.executeQuery(
                        "SELECT coordinates FROM civic.panchayat_work_orders WHERE order_id = 'GP-PIP-2026-089'")) {
            assertThat(workOrder.next()).isTrue();
            assertThat(workOrder.getString("coordinates")).isEqualTo("18.48650 N, 78.76520 E");
        }
    }

    private List<String> expectedMigrationVersions() throws Exception {
        PathMatchingResourcePatternResolver resolver = new PathMatchingResourcePatternResolver();
        return Arrays.stream(resolver.getResources("classpath*:db/migration/V*.sql"))
                .map(Resource::getFilename)
                .map(filename -> {
                    Matcher matcher = VERSIONED_MIGRATION.matcher("/" + filename);
                    if (!matcher.matches()) {
                        throw new IllegalStateException("Unexpected migration filename: " + filename);
                    }
                    return matcher.group(1);
                })
                .sorted(Comparator.comparingInt(Integer::parseInt))
                .toList();
    }

    private boolean tableExists(String schema, String table) throws SQLException {
        try (Connection connection = DriverManager.getConnection(
                        POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
                Statement statement = connection.createStatement();
                ResultSet result = statement.executeQuery(
                        "SELECT to_regclass('" + schema + "." + table + "') IS NOT NULL")) {
            result.next();
            return result.getBoolean(1);
        }
    }
}
