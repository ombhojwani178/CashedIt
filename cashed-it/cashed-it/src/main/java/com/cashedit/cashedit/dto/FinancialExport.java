package com.cashedit.cashedit.dto;

import java.util.List;

public record FinancialExport(String currency, List<CategoryResponse> categories,
                              List<ExpenseResponse> expenses) {}
