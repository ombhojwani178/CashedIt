package com.cashedit.cashedit.entity;

import jakarta.persistence.Embeddable;
import jakarta.validation.constraints.*;

@Embeddable
public record Preferences(
        @NotNull @Pattern(regexp = "dark|light|system") String appearance,
        @NotNull @Pattern(regexp = "medium|dmy|mdy|iso") String dateFormat,
        @NotNull @Pattern(regexp = "month|week") String dashboardRange,
        @NotNull @Pattern(regexp = "monday|sunday") String weekStart,
        @Min(1) @Max(28) int monthStart,
        @NotNull @Pattern(regexp = "INR") String currency) {

    public static Preferences defaults() {
        return new Preferences("dark", "medium", "month", "monday", 1, "INR");
    }
}
