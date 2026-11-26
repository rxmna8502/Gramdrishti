package com.airural.platform.core.identity.web;

import com.airural.platform.core.common.*;
import com.airural.platform.core.identity.application.EmailAuthenticationService;
import com.airural.platform.core.identity.web.dto.AuthDtos.*;
import com.airural.platform.core.identity.web.dto.EmailAuthDtos.*;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth/email")
public class EmailAuthenticationController {
    private final EmailAuthenticationService service;
    public EmailAuthenticationController(EmailAuthenticationService service) { this.service = service; }
    @GetMapping("/capabilities")
    @Operation(summary = "Available email authentication methods")
    public ApiResponse<Capabilities> capabilities(HttpServletRequest http) {
        return ApiResponse.success(service.capabilities(), RequestIds.from(http));
    }
    @PostMapping("/login")
    @Operation(summary = "Send a one-time email sign-in code", description = "Rate limited; does not issue tokens or disclose account existence.")
    public ApiResponse<ChallengeResponse> login(@Valid @RequestBody EmailRequest request, HttpServletRequest http) {
        return ApiResponse.success(
                service.requestLogin(request, RequestMetadata.clientIp(http), RequestMetadata.userAgent(http)),
                RequestIds.from(http));
    }
    @PostMapping("/register")
    @Operation(summary = "Start email-verified registration", description = "No account is created until verification. New accounts receive FIELD_SURVEYOR only.")
    public ApiResponse<ChallengeResponse> register(@Valid @RequestBody RegisterRequest request, HttpServletRequest http) {
        return ApiResponse.success(
                service.requestRegistration(request, RequestMetadata.clientIp(http), RequestMetadata.userAgent(http)),
                RequestIds.from(http));
    }
    @PostMapping("/verify")
    @Operation(summary = "Verify a single-use email code", description = "Maximum five attempts per email/purpose per hour; ten-minute expiry.")
    public ApiResponse<TokenResponse> verify(@Valid @RequestBody VerifyRequest request, HttpServletRequest http) {
        return ApiResponse.success(
                service.verify(request, RequestMetadata.clientIp(http), RequestMetadata.userAgent(http)),
                RequestIds.from(http));
    }
}
