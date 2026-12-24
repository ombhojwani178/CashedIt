package com.cashedit.cashedit.mapper;

import com.cashedit.cashedit.dto.ExpenseRequest;
import com.cashedit.cashedit.dto.ExpenseResponse;
import com.cashedit.cashedit.entity.Category;
import com.cashedit.cashedit.entity.Expense;

public final class ExpenseMapper {

    private ExpenseMapper() {
    }

    public static ExpenseResponse toResponse(
            Expense expense) {

        return new ExpenseResponse(
                expense.getId(),
                expense.getTitle(),
                expense.getAmount(),
                expense.getDescription(),
                expense.getExpenseDate(),
                expense.getCategory().getId(),
                expense.getCategory().getName()
        );
    }

    public static Expense toEntity(
            ExpenseRequest request,
            Category category) {

        return new Expense(
                request.title().trim(),
                request.amount(),
                request.description(),
                request.expenseDate(),
                category
        );
    }

    public static void updateEntity(
            Expense expense,
            ExpenseRequest request,
            Category category) {

        expense.setTitle(request.title().trim());
        expense.setAmount(request.amount());
        expense.setDescription(request.description());
        expense.setExpenseDate(request.expenseDate());
        expense.setCategory(category);
    }
}