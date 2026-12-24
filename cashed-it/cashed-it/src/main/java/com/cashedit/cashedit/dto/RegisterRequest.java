package com.cashedit.cashedit.dto;

import jakarta.validation.constraints.*;

public record RegisterRequest(
        @NotBlank @Size(max = 100) String fullName,
        @NotBlank @Email @Size(max = 254) String email,
        @NotBlank @Size(min = 12, max = 72, message = "Password must be 12 to 72 characters long") String password) {
    @Override public String toString() { return "RegisterRequest[redacted]"; }
}
