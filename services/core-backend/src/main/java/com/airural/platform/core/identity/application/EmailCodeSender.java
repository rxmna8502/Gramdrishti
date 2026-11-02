package com.airural.platform.core.identity.application;

/** Delivery boundary. Production codes are never returned by an API or written to logs. */
public interface EmailCodeSender {
    void send(String email, String code);
}
