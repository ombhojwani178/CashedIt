package com.cashedit.cashedit.dto;

import jakarta.validation.constraints.*;

public record PasswordRequest(
        @NotBlank @Size(max = 72) String currentPassword,
        @NotBlank @Size(min = 12, max = 72) String newPassword,
        @NotBlank @Size(max = 72) String confirmPassword) {
    @Override public String toString() { return "PasswordRequest[redacted]"; }
}
