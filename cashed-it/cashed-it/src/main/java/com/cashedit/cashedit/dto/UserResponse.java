package com.cashedit.cashedit.dto;

import com.cashedit.cashedit.entity.Preferences;
import java.time.Instant;

public record UserResponse(Long id, String fullName, String email, Instant createdAt,
                           Preferences preferences) {}
