package com.airural.platform.core.identity.infrastructure;

import com.airural.platform.core.identity.application.EmailCodeSender;
import com.airural.platform.core.identity.application.IdentityException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.mail.*;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

@Component
public class SmtpEmailCodeSender implements EmailCodeSender {
    private final JavaMailSender sender;
    private final String from;
    public SmtpEmailCodeSender(JavaMailSender sender, @Value("${airural.security.email.from}") String from) {
        this.sender = sender;
        this.from = from;
    }
    @Override
    public void send(String email, String code) {
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(email);
        message.setSubject("Your Rural Intelligence verification code");
        message.setText("Your verification code is: " + code
                + "\n\nIt expires in 10 minutes and can be used once. Do not share this code."
                + "\nIf you did not request this code, ignore this message.");
        try {
            sender.send(message);
        } catch (MailException exception) {
            throw new IdentityException("EMAIL_DELIVERY_UNAVAILABLE", "Email delivery is unavailable. Try again later.", HttpStatus.SERVICE_UNAVAILABLE);
        }
    }
}
