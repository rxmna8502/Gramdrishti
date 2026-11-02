package com.airural.platform.core.identity;

import static org.assertj.core.api.Assertions.assertThat;
import com.airural.platform.core.common.RateLimitingFilter;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.*;

class EmailAuthRateLimitTests {
    @Test void emailRequestsHaveStrictLimitAndCannotSpoofTheirAddress() throws Exception {
        RateLimitingFilter filter = new RateLimitingFilter(new ObjectMapper().findAndRegisterModules(), true, 240, 60);
        for (int i = 0; i < 11; i++) {
            MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/v1/auth/email/login");
            request.setRemoteAddr("127.0.0.1");
            request.addHeader("X-Forwarded-For", "192.0.2." + i);
            MockHttpServletResponse response = new MockHttpServletResponse();
            filter.doFilter(request, response, new MockFilterChain());
            assertThat(response.getStatus()).isEqualTo(i < 10 ? 200 : 429);
            assertThat(response.getHeader("Cache-Control")).isEqualTo("no-store");
        }
    }
}
