package com.cashedit.cashedit.dto;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.List;

public final class Ledger {
    private Ledger() {}

    public record AccountInput(@NotBlank @Size(max=70) String name,
            @NotNull @Pattern(regexp="SAVINGS|CURRENT|CASH|CREDIT_CARD|WALLET|OTHER") String kind,
            @NotNull @Digits(integer=14,fraction=2) BigDecimal opening,
            @Size(max=300) String description, @Pattern(regexp="#[0-9a-fA-F]{6}") String colour,
            @Size(max=20) String icon, Boolean archived, Boolean preferred,
            @Positive @Digits(integer=14,fraction=2) BigDecimal creditLimit,
            @Min(1) @Max(31) Integer billingDay, @Min(1) @Max(31) Integer dueDay) {
        public AccountInput { archived=Boolean.TRUE.equals(archived); preferred=Boolean.TRUE.equals(preferred); }
    }

    public record Account(long id, String name, String kind, BigDecimal opening, String description,
            String colour, String icon, boolean archived, Boolean preferred, BigDecimal creditLimit,
            Integer billingDay, Integer dueDay, LocalDateTime createdAt, BigDecimal balance,
            BigDecimal outstanding, BigDecimal income, BigDecimal spending, long movements) {}

    public record Input(@NotBlank @Size(max=100) String title,
            @NotNull @Positive @Digits(integer=10,fraction=2) BigDecimal amount,
            @NotNull @Pattern(regexp="INCOME|EXPENSE|TRANSFER") String kind,
            @NotNull LocalDate date, @Size(max=500) String description,
            Long categoryId, @NotNull Long accountId, Long destinationId,
            @NotNull @Pattern(regexp="UPI|CASH|DEBIT_CARD|CREDIT_CARD|NET_BANKING|BANK_TRANSFER|OTHER") String paymentMethod) {}

    public record Entry(long id,String title,BigDecimal amount,String kind,LocalDate date,
            String description,Long categoryId,String categoryName,long accountId,Long destinationId,
            String paymentMethod,LocalDateTime createdAt,LocalDateTime updatedAt) {}

    public record Filter(LocalDate start, LocalDate end, Long accountId, Long categoryId,
                         String kind, String paymentMethod, String search) {}

    public record Page(List<Entry> items,long total,int page,int size) {}
    public record Summary(BigDecimal income, BigDecimal expenses, BigDecimal cashFlow,
            BigDecimal assets, BigDecimal liabilities, BigDecimal netWorth,
            BigDecimal savings, BigDecimal savingsRate, BigDecimal cardOutstanding) {}
}
