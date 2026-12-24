package com.cashedit.cashedit.dto;

import jakarta.validation.constraints.*;

public record ProfileRequest(@NotBlank @Size(max = 100) String fullName) {}
