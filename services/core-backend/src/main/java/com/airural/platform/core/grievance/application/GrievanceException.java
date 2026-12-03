/*
 * Purpose: Represents domain and lifecycle errors from the Citizen Grievance module.
 * Why it exists: Controllers need deterministic HTTP statuses (404, 409, 400) for missing tickets and invalid stage transitions.
 * Architecture fit: Module-specific exception handled by GlobalExceptionHandler.
 */
package com.airural.platform.core.grievance.application;

import org.springframework.http.HttpStatus;

/** Runtime exception carrying a grievance error code and HTTP status. */
public class GrievanceException extends RuntimeException {
    private final String code;
    private final HttpStatus status;

    public GrievanceException(String code, String message, HttpStatus status) {
        super(message);
        this.code = code;
        this.status = status;
    }

    public String code() {
        return code;
    }

    public HttpStatus status() {
        return status;
    }
}
